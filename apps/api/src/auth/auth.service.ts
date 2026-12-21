import {
  accountRunsVehicles,
  type AuthResult,
  type ChangePasswordInput,
  isIndividualSeatRegistration,
  type LoginInput,
  MembershipStatus,
  OrganizationType,
  PlanTier,
  type RegisterInput,
  registrationRole,
  ROLE_TO_ORGANIZATION_TYPE,
  RoleName,
  type SessionPayload,
  type UpdateProfileInput,
  UserStatus,
  VerificationStatus,
} from '@saarthi/shared';
import { prisma } from '../database/prisma';
import { errors } from '../lib/errors';
import { config } from '../config/env';
import { logger } from '../lib/logger';
import { passwordHasher, verifyWithTimingGuard } from './password';
import {
  generateOpaqueToken,
  generateRefreshToken,
  hashToken,
  refreshTokenExpiry,
  signAccessToken,
} from './tokens';
import {
  buildSessionPayload,
  loadUser,
  resolveActiveMembership,
  resolveWorkingMembership,
} from './session.service';
import { createDefaultSubscription } from '../modules/subscriptions/entitlements.service';
import { provisionSignupOrder } from '../modules/subscriptions/signup-order.service';
import { provisionDriverCodeOnRegistration } from '../modules/qr/qr.service';
import {
  allocateInviteCode,
  resolveJoinableFleet,
} from '../modules/organizations/fleet-invite.service';
import { assertLicenceFreeInOrganization } from '../modules/drivers/driver-licence.service';
import { attributeRegistration, liveAttributionFor } from '../modules/sales/referral.service';
import { linkLeadToOrganization } from '../modules/sales/lead.service';
import { recordSignup as recordReferralProgramSignup } from '../modules/referral-program/referral-program.service';
import { AuditAction, recordAudit } from '../modules/audit/audit.service';
import { emailConfigured, sendEmail } from '../providers/email/smtp-email';
import { actionEmail } from '../providers/email/action-email';
import {
  consumeRegistrationEmailCode,
  verifyRegistrationEmailCode,
} from './email-verification.service';

/**
 * Authentication use-cases.
 *
 * Everything that mutates identity state runs inside a transaction so a
 * half-created account can never exist, and every outcome — including failures
 * — produces an audit record.
 */

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
  requestId?: string | null;
}

export interface IssuedSession {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
  sessionId: string;
}

async function issueSession(
  userId: string,
  organizationId: string | null,
  roles: RoleName[],
  meta: RequestMeta,
): Promise<IssuedSession> {
  const refresh = generateRefreshToken();
  const expiresAt = refreshTokenExpiry();

  const session = await prisma.session.create({
    data: {
      userId,
      refreshTokenHash: refresh.hash,
      organizationId,
      userAgent: meta.userAgent?.slice(0, 400) ?? null,
      ipAddress: meta.ipAddress,
      expiresAt,
    },
  });

  const access = signAccessToken({
    userId,
    sessionId: session.id,
    organizationId,
    roles,
  });

  return {
    accessToken: access.token,
    expiresIn: access.expiresIn,
    refreshToken: refresh.token,
    refreshExpiresAt: expiresAt,
    sessionId: session.id,
  };
}

async function toAuthResult(
  issued: IssuedSession,
  userId: string,
  organizationId: string | null,
): Promise<AuthResult & { refreshToken: string; refreshExpiresAt: Date }> {
  const session: SessionPayload = await buildSessionPayload(userId, organizationId);
  return {
    accessToken: issued.accessToken,
    expiresIn: issued.expiresIn,
    tokenType: 'Bearer',
    session,
    refreshToken: issued.refreshToken,
    refreshExpiresAt: issued.refreshExpiresAt,
  };
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export async function register(input: RegisterInput, meta: RequestMeta) {
  // Before anything else, and outside the transaction: a wrong guess has to
  // be counted even though no account is created.
  const emailCodeId = await verifyRegistrationEmailCode(input.email, input.emailCode);
  const passwordHash = await passwordHasher.hash(input.password);

  /*
   * The account type this registration creates.
   *
   * A Personal registrant is never asked, because they are not a business —
   * they own vehicles. `registrationRole` is the one place that rule lives, so
   * the form, the schema and this function cannot disagree about it.
   */
  const registrantRole = registrationRole(input);

  /*
   * Whether this is a person rather than a business.
   *
   * A Personal registrant is still seated as the owner of an organization
   * carrying their own name, because every membership, vehicle, document and
   * driver row hangs off one. It is a seat, not a company — and until this was
   * recorded, nothing downstream could tell the difference: the only question
   * anything could ask was "is there an organization?", and the answer is
   * always yes. That is why somebody who signed up for their own two cars was
   * offered the business documents screen and asked for a registration
   * certificate, a GSTIN and a bank mandate they will never have.
   *
   * A Free registrant is the same case and now resolves the same way, unless
   * they named a company: somebody ordering a load of sand for a house they
   * are building is an individual, and a purchasing office at a construction
   * firm is not, and the business name is the only thing that tells them
   * apart. See `isIndividualSeatRegistration`.
   */
  const personalRegistration = isIndividualSeatRegistration(input);

  const result = await prisma.$transaction(async (tx) => {
    const existingEmail = await tx.user.findUnique({ where: { email: input.email } });
    if (existingEmail) {
      throw errors.duplicate('An account already exists for this email address.', {
        fields: { email: ['An account already exists for this email address.'] },
      });
    }
    const existingPhone = await tx.user.findUnique({ where: { phone: input.phone } });
    if (existingPhone) {
      throw errors.duplicate('An account already exists for this mobile number.', {
        fields: { phone: ['An account already exists for this mobile number.'] },
      });
    }

    const role = await tx.role.findUnique({ where: { name: registrantRole } });
    if (!role) throw errors.internal('Role catalogue is not seeded. Run `npm run db:seed`.');

    await consumeRegistrationEmailCode(tx, emailCodeId);

    const user = await tx.user.create({
      data: {
        email: input.email,
        phone: input.phone,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        roles: { create: { roleId: role.id } },
      },
    });

    let organizationId: string;
    let createdOrganization = false;
    /*
     * Carried out of the transaction for the payment descriptor: a customer
     * reading their bank statement should see the name they registered, not an
     * organization id.
     */
    const personalOrganizationName = `${input.firstName} ${input.lastName}`.trim();
    let organizationName = personalOrganizationName;
    // Set by the driver branch below. Carried out of the transaction so the QR
    // badge is issued once the rows are actually committed. An owner who drives
    // is not made a driver here — they assign themselves to a vehicle later.
    let driverId: string | null = null;

    if (registrantRole === RoleName.DRIVER) {
      const code = (input.fleetInviteCode ?? '').trim().toUpperCase();

      if (code) {
        // A driver who has their employer's code joins that fleet directly.
        const fleet = await resolveJoinableFleet(code, tx);
        organizationId = fleet.id;
      } else {
        /*
         * No code: the driver is signing up before an employer has one for
         * them, which is the commonest way a driver arrives.
         *
         * They still need an organization — every membership, driver row,
         * document and QR badge hangs off one — so they get a single-member
         * organization carrying their own name, exactly as an individual
         * customer does below. It is a seat, not a business: no Pro trial is
         * started on it, and `joinFleet` re-parents the driver out of it and
         * archives it the moment a real fleet's code is entered.
         */
        const personal = await tx.organization.create({
          data: {
            name: personalOrganizationName,
            type: OrganizationType.FLEET_OWNER,
            email: input.email,
            phone: input.phone,
            inviteCode: await allocateInviteCode(tx),
            // Recorded, not just described above. Without this the only
            // question anything downstream could ask was "is there an
            // organization?", and the answer is always yes — which is how a
            // driver ended up being asked for a GST number and a business
            // registration certificate on the business documents screen.
            isPersonalSeat: true,
            verificationStatus: VerificationStatus.PENDING,
          },
        });
        organizationId = personal.id;
      }

      /*
       * The licence is optional: a driver may choose "I'll do it later" and
       * add it from the app afterwards (`PUT /drivers/me/licence`). Only a
       * licence that was actually given can clash with another driver's.
       */
      const licenseNumber = input.licenseNumber || null;
      if (licenseNumber) await assertLicenceFreeInOrganization(tx, organizationId, licenseNumber);

      const driver = await tx.driver.create({
        data: {
          userId: user.id,
          organizationId,
          licenseNumber,
          licenseExpiryDate: input.licenseExpiryDate ?? null,
          // Same rule as Fleet → Add driver in driver.service.ts: with checks
          // enforced a new driver starts PENDING until an authority confirms
          // their licence and identity. Hardcoding PENDING here meant a driver
          // who signed up themselves ignored the setting entirely, so the two
          // ways of arriving at the same record disagreed.
          verificationStatus: config.verification.driverChecksEnforced
            ? VerificationStatus.PENDING
            : VerificationStatus.VERIFIED,
        },
      });
      driverId = driver.id;
    } else {
      const organizationType =
        ROLE_TO_ORGANIZATION_TYPE[registrantRole] ?? OrganizationType.CUSTOMER;
      const organization = await tx.organization.create({
        data: {
          // A customer may register as an individual — see
          // `ORGANIZATION_NAME_REQUIRED_ROLES`. The organization is still
          // created, because every membership, order and booking hangs off
          // one; it just carries the person's own name.
          name: input.organizationName?.trim() || `${input.firstName} ${input.lastName}`.trim(),
          type: organizationType,
          registrationNumber: input.registrationNumber ?? null,
          email: input.email,
          phone: input.phone,
          inviteCode: await allocateInviteCode(tx),
          // A Personal account is one person's seat, exactly as an unattached
          // driver's is — see `personalRegistration` above. Business-only
          // destinations read this flag, so setting it here is what keeps
          // GST, the registration certificate and the bank mandate out of an
          // account that was never asked to be a business.
          isPersonalSeat: personalRegistration,
          verificationStatus: VerificationStatus.PENDING,
        },
      });
      organizationId = organization.id;
      createdOrganization = true;
      organizationName = organization.name;

      // Marketplace participants get their domain profile immediately so the
      // supplier/customer dashboards have something to hang data off.
      if (organizationType === OrganizationType.SUPPLIER) {
        await tx.supplier.create({ data: { organizationId } });
      } else if (organizationType === OrganizationType.CUSTOMER) {
        await tx.customer.create({ data: { organizationId, primaryUserId: user.id } });
      }
    }

    await tx.membership.create({
      data: {
        userId: user.id,
        organizationId,
        role: registrantRole,
        status: MembershipStatus.ACTIVE,
        isPrimary: true,
      },
    });

    // The language chosen on the first step of registration. Written here
    // rather than left for the profile screen, so the very first authenticated
    // render is already in it — the account is created and read back in one
    // round trip, and a locale applied a screen later would mean the dashboard
    // arrives in English for somebody who just said they do not read it.
    await tx.userProfile.create({
      data: { userId: user.id, preferences: { locale: input.preferredLanguage } },
    });

    return { user, organizationId, createdOrganization, driverId, organizationName };
  });

  /*
   * The subscription the registrant chose.
   *
   * Only for an organization this registration created. A driver joining an
   * employer's fleet with an invite code must not be given a subscription of
   * their own — they are covered by their employer's — and a driver seated in a
   * placeholder organization has nothing to bill.
   *
   * The trial length is configuration rather than a constant, so a launch
   * promotion is an env change and not a deploy.
   */
  if (result.createdOrganization) {
    const tier = input.planTier ?? PlanTier.BUSINESS;

    await createDefaultSubscription(result.organizationId, tier);

    /*
     * The Saarthi Rahi who brought this customer, if there was one.
     *
     * **Before `provisionSignupOrder` below**, and that ordering is
     * load-bearing rather than tidy. That call charges for the trackers and
     * vehicle top-ups priced on the signup card and, on success, calls
     * `qualifyPayment` — which credits whoever holds a live attribution *at
     * that moment*. Run afterwards it found nobody, so every digital referral
     * signup silently earned its Saarthi Rahi nothing on the add-ons they had
     * just sold.
     *
     * After `createDefaultSubscription` for the opposite reason: linking the
     * Saarthi Rahi's lead recomputes its stage from the customer's
     * subscription, so the subscription has to exist first. The trackers do
     * not need to — `qualifyPayment` recomputes every lead for the
     * organization once the charge lands, from the tracker state as it is by
     * then (see `advanceSalesRecords`).
     *
     * Still outside the registration transaction, so **a referral problem can
     * never cost somebody their account**: the user, the organization and the
     * membership are committed by here, and `captureRegistrationReferral`
     * swallows its own failures for the same reason
     * `provisionDriverCodeOnRegistration` does. A mistyped GODID, an
     * unverified Saarthi Rahi or a customer another colleague already signed up
     * are all outcomes an operator can correct afterwards, and none of them is
     * worth losing a registration over.
     *
     * Only reached for an organization this registration created, so a driver
     * joining an employer's fleet is never credited as a new customer.
     *
     * The one field carries both referral channels. A Refer & Earn code (its
     * `SAARTHI-` prefix is what identifies it) is recorded by that program and
     * is never tried as a GODID; anything else goes to the Saarthi Rahi channel.
     */
    if (input.referralCode) {
      const handledByReferralProgram = await recordReferralProgramSignup({
        code: input.referralCode,
        organizationId: result.organizationId,
        referredUserId: result.user.id,
        planTier: tier,
      });

      if (!handledByReferralProgram) {
        await captureRegistrationReferral({
          code: input.referralCode,
          organizationId: result.organizationId,
          userId: result.user.id,
          phone: input.phone,
          email: input.email,
        });
      }
    }

    /*
     * The fleet size and trackers the registrant priced on the pricing card.
     *
     * After the subscription rather than inside it, because the top-ups hang
     * off a subscription that has to exist first. Deliberately not awaited
     * inside the registration transaction either: this talks to a payment
     * gateway, and a gateway timeout must not roll back somebody's account.
     *
     * It never throws — a declined charge leaves the tenant on the base plan
     * with a notification and a row to point at. See `provisionSignupOrder`.
     *
     * Guarded by `accountRunsVehicles`, and that guard is the point rather
     * than a tidy-up. Registration used to price vehicles and trackers before
     * it had asked what kind of business this was, so a supplier or a customer
     * — neither of whom owns a vehicle — could arrive here carrying an order
     * for nine trucks and three trackers and be charged for all of it. The
     * schema now refuses that at the door; this refuses it again for any caller
     * that did not come through the schema, because the second half of this
     * block takes somebody's money.
     */
    const runsVehicles = accountRunsVehicles({
      tier,
      organizationType: ROLE_TO_ORGANIZATION_TYPE[registrantRole] ?? null,
    });

    if (runsVehicles && (input.planVehicles > 1 || input.planTrackers > 0)) {
      // The account is already committed at this point. A gateway error on the
      // add-on order must not turn a created account into a failed signup —
      // the owner can order the extras again from the activation screen.
      try {
        await provisionSignupOrder({
          organizationId: result.organizationId,
          userId: result.user.id,
          organizationName: result.organizationName,
          customer: {
            name: `${input.firstName} ${input.lastName}`.trim(),
            email: input.email,
            phone: input.phone,
          },
          tier,
          order: {
            vehicles: input.planVehicles,
            trackers: input.planTrackers,
            trackerProduct: input.planTrackerProduct,
          },
        });
      } catch (error) {
        logger.error(
          { err: error, organizationId: result.organizationId },
          'Signup add-on order could not be opened; the account was created without it',
        );
      }
    }
  }

  /*
   * A driver's badge is issued with the account, not on request.
   *
   * Reached by both driver registrations: either way there is now a driver
   * profile, and a profile without a badge is a driver who cannot be
   * identified at a gate.
   *
   * After the transaction on purpose: the subscription lookup and the QR row
   * are not part of what makes a registration valid, and a driver must never
   * fail to get an account because their badge could not be written. The
   * helper swallows its own failures for that reason, and the badge screen
   * mints one on first open if this did not manage it.
   */
  if (result.driverId) {
    await provisionDriverCodeOnRegistration(result.driverId, result.organizationId, result.user.id);
  }

  const issued = await issueSession(result.user.id, result.organizationId, [registrantRole], meta);

  await recordAudit({
    action: AuditAction.USER_REGISTERED,
    entityType: 'User',
    entityId: result.user.id,
    actorUserId: result.user.id,
    organizationId: result.organizationId,
    after: { email: input.email, role: registrantRole, plan: input.planTier ?? null },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    requestId: meta.requestId ?? null,
  });

  return toAuthResult(issued, result.user.id, result.organizationId);
}

/**
 * Credit a new registration to the Saarthi Rahi whose referral it arrived
 * through.
 *
 * Never throws. Every failure is logged and swallowed, because by the time this
 * runs the user, the organization and the subscription are committed and the
 * customer is signing in — see the call site.
 *
 * It does two things, in this order:
 *
 *   1. Attribute the customer, which refuses if a colleague already has a live
 *      attribution on them. "First valid attribution wins" is enforced by a
 *      partial unique index, not by this code, so a simultaneous registration
 *      cannot slip past it.
 *   2. Link the Saarthi Rahi's own lead to the new organization, matched on the
 *      phone number or email they captured, so their pipeline connects to the
 *      real customer rather than sitting at SIGNUP_PENDING forever.
 *
 * Note what it does *not* do: create a commission. That waits for a successful
 * payment — see `qualifyCommissionForPayment`.
 */
async function captureRegistrationReferral(input: {
  code: string;
  organizationId: string;
  userId: string;
  phone: string;
  email: string;
}): Promise<void> {
  try {
    const outcome = await attributeRegistration({
      code: input.code,
      organizationId: input.organizationId,
      customerUserId: input.userId,
    });

    if (!outcome.attributed) {
      logger.info(
        { organizationId: input.organizationId, reason: outcome.reason },
        'Registration referral was not credited',
      );
      return;
    }

    const attribution = await liveAttributionFor(input.organizationId);
    if (attribution) {
      await linkLeadToOrganization({
        salesmanId: attribution.salesmanId,
        organizationId: input.organizationId,
        attributionId: attribution.id,
        phone: input.phone,
        email: input.email,
      });
    }
  } catch (error) {
    logger.error(
      { err: error, organizationId: input.organizationId },
      'Registration referral could not be recorded',
    );
  }
}

// ---------------------------------------------------------------------------
// Login / refresh / logout
// ---------------------------------------------------------------------------

export async function login(input: LoginInput, meta: RequestMeta) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: { roles: { include: { role: true } } },
  });

  const passwordMatches = await verifyWithTimingGuard(input.password, user?.passwordHash);

  if (!user || !passwordMatches) {
    await recordAudit({
      action: AuditAction.USER_LOGIN_FAILED,
      entityType: 'User',
      entityId: user?.id ?? null,
      after: { email: input.email, reason: user ? 'bad_password' : 'unknown_email' },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId ?? null,
    });
    throw errors.invalidCredentials();
  }

  assertAccountActive(user);

  // Opportunistically upgrade the stored hash if the cost factor has changed.
  if (passwordHasher.needsRehash(user.passwordHash)) {
    const rehashed = await passwordHasher.hash(input.password);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: rehashed } });
  }

  return startSignedInSession(user, meta, 'password');
}

/**
 * Sign in somebody whose fingerprint or face has already been checked against
 * a passkey on their account — see `modules/secure-access/passkey.service.ts`.
 * From here on it is the same sign-in a password gives.
 */
export async function signInWithPasskey(userId: string, meta: RequestMeta) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { roles: { include: { role: true } } },
  });
  assertAccountActive(user);
  return startSignedInSession(user, meta, 'passkey');
}

function assertAccountActive(user: { status: string }): void {
  if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.DISABLED) {
    throw errors.forbidden(
      'This account is not active. Please contact Saarthi support for assistance.',
    );
  }
}

/** Everything after the person has proven who they are, however they proved it. */
async function startSignedInSession(
  user: { id: string; roles: { role: { name: string } }[] },
  meta: RequestMeta,
  method: 'password' | 'passkey',
) {
  const loaded = await loadUser(user.id);
  const membership = loaded ? resolveActiveMembership(loaded, null) : null;
  const organizationId = membership?.organizationId ?? null;
  const roles = user.roles.map((entry) => entry.role.name as RoleName);

  const issued = await issueSession(user.id, organizationId, roles, meta);

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  await recordAudit({
    action: AuditAction.USER_LOGGED_IN,
    entityType: 'User',
    entityId: user.id,
    actorUserId: user.id,
    organizationId,
    // Recorded only when it is not the password, so the trail says which way in.
    ...(method === 'passkey' ? { after: { method } } : {}),
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    requestId: meta.requestId ?? null,
  });

  return toAuthResult(issued, user.id, organizationId);
}

export async function refresh(refreshToken: string, meta: RequestMeta) {
  const session = await prisma.session.findUnique({
    where: { refreshTokenHash: hashToken(refreshToken) },
    include: { user: { include: { roles: { include: { role: true } } } } },
  });

  if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) {
    throw errors.tokenInvalid('Your session has expired. Please sign in again.');
  }
  if (session.user.status !== UserStatus.ACTIVE) {
    throw errors.forbidden('This account is not active.');
  }

  // Rotate the refresh token on every use so a stolen token is single-use.
  const rotated = generateRefreshToken();
  const expiresAt = refreshTokenExpiry();

  await prisma.session.update({
    where: { id: session.id },
    data: {
      refreshTokenHash: rotated.hash,
      expiresAt,
      lastUsedAt: new Date(),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent?.slice(0, 400) ?? session.userAgent,
    },
  });

  const roles = session.user.roles.map((entry) => entry.role.name as RoleName);
  const access = signAccessToken({
    userId: session.userId,
    sessionId: session.id,
    organizationId: session.organizationId,
    roles,
  });

  return {
    accessToken: access.token,
    expiresIn: access.expiresIn,
    tokenType: 'Bearer' as const,
    session: await buildSessionPayload(session.userId, session.organizationId),
    refreshToken: rotated.token,
    refreshExpiresAt: expiresAt,
  };
}

export async function logout(refreshToken: string | undefined, sessionId?: string): Promise<void> {
  if (sessionId) {
    await prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return;
  }
  if (!refreshToken) return;
  await prisma.session.updateMany({
    where: { refreshTokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllSessions(userId: string, exceptSessionId?: string): Promise<number> {
  const result = await prisma.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { NOT: { id: exceptSessionId } } : {}),
    },
    data: { revokedAt: new Date() },
  });
  return result.count;
}

/**
 * Point an existing session at a different organization: one the user belongs
 * to, or, for a platform admin, any organization they need to work in (see
 * `resolveWorkingMembership`). An admin entering an organization they are not
 * a member of is audited against that organization.
 */
export async function switchOrganization(
  userId: string,
  sessionId: string,
  organizationId: string,
  meta?: RequestMeta,
) {
  const membership = await prisma.membership.findUnique({
    where: { userId_organizationId: { userId, organizationId } },
  });
  const isMember = membership?.status === MembershipStatus.ACTIVE;
  if (!isMember) {
    const loaded = await loadUser(userId);
    const working = loaded ? await resolveWorkingMembership(loaded, organizationId) : null;
    if (!working) throw errors.forbidden('You are not an active member of that organization.');
    await recordAudit({
      action: AuditAction.ORGANIZATION_ENTERED_BY_ADMIN,
      entityType: 'Organization',
      entityId: organizationId,
      actorUserId: userId,
      organizationId,
      after: { actingAs: working.role },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
      requestId: meta?.requestId ?? null,
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { roles: { include: { role: true } } },
  });
  if (!user) throw errors.unauthenticated();

  await prisma.session.update({ where: { id: sessionId }, data: { organizationId } });

  const access = signAccessToken({
    userId,
    sessionId,
    organizationId,
    roles: user.roles.map((entry) => entry.role.name as RoleName),
  });

  return {
    accessToken: access.token,
    expiresIn: access.expiresIn,
    tokenType: 'Bearer' as const,
    session: await buildSessionPayload(userId, organizationId),
  };
}

// ---------------------------------------------------------------------------
// Password management
// ---------------------------------------------------------------------------

export async function changePassword(
  userId: string,
  sessionId: string,
  input: ChangePasswordInput,
  meta: RequestMeta,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw errors.unauthenticated();

  const matches = await passwordHasher.verify(input.currentPassword, user.passwordHash);
  if (!matches) {
    throw errors.validation('Your current password is incorrect.', {
      fields: { currentPassword: ['Your current password is incorrect.'] },
    });
  }

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await passwordHasher.hash(input.newPassword) },
  });

  // Changing a password invalidates every other device.
  await revokeAllSessions(userId, sessionId);

  await recordAudit({
    action: AuditAction.USER_PASSWORD_CHANGED,
    entityType: 'User',
    entityId: userId,
    actorUserId: userId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    requestId: meta.requestId ?? null,
  });
}

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

/**
 * Always resolves successfully so the endpoint cannot be used to discover
 * which email addresses have accounts — including when the email itself fails
 * to send, which is logged rather than reported. The token is returned only
 * outside production, for a developer without a mailbox to hand.
 *
 * `appUrl` is the web app origin the request came through, so the link opens
 * on the host the person is actually using rather than a configured default.
 */
export async function requestPasswordReset(
  email: string,
  meta: RequestMeta,
  appUrl: string,
): Promise<{ devToken?: string }> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return {};

  const { token, hash } = generateOpaqueToken(32);

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hash,
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    },
  });

  await recordAudit({
    action: AuditAction.USER_PASSWORD_RESET_REQUESTED,
    entityType: 'User',
    entityId: user.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    requestId: meta.requestId ?? null,
  });

  const resetUrl = `${appUrl.replace(/\/$/, '')}/reset-password?token=${token}`;

  if (emailConfigured()) {
    await sendEmail(
      actionEmail({
        to: user.email,
        subject: 'Reset your VorldX Saarthi password',
        greeting: `Hello ${user.firstName},`,
        intro:
          'We received a request to reset the password for your VorldX Saarthi account. ' +
          'Choose a new password with the button below.',
        actionLabel: 'Reset password',
        actionUrl: resetUrl,
        footnote:
          'This link works once and expires in 1 hour. If you did not ask for this, you can ' +
          'ignore this email; your password will not change.',
      }),
    ).catch(() => undefined);
  } else {
    logger.info({ email, resetUrl }, 'Password reset link generated (email is not configured)');
  }

  // Only a developer with no mailbox needs the link handed back.
  return config.isProduction || emailConfigured() ? {} : { devToken: token };
}

export async function resetPassword(
  token: string,
  newPassword: string,
  meta: RequestMeta,
): Promise<void> {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
  });

  if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
    throw errors.validation('This password reset link is invalid or has expired.');
  }

  /*
   * A pending account becomes active here. Its only way in was an emailed
   * link — a Saarthi Rahi's self-signup — so following one proves the person
   * holds the mailbox the account belongs to. Suspended and disabled accounts
   * are left as they are: a password change is not a reinstatement.
   */
  const owner = await prisma.user.findUnique({
    where: { id: record.userId },
    select: { status: true },
  });

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: {
        passwordHash: await passwordHasher.hash(newPassword),
        ...(owner?.status === UserStatus.PENDING ? { status: UserStatus.ACTIVE } : {}),
      },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.session.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await recordAudit({
    action: AuditAction.USER_PASSWORD_RESET_COMPLETED,
    entityType: 'User',
    entityId: record.userId,
    actorUserId: record.userId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    requestId: meta.requestId ?? null,
  });
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
  organizationId: string | null,
): Promise<SessionPayload> {
  const before = await prisma.user.findUnique({ where: { id: userId } });
  if (!before) throw errors.notFound('User');

  if (input.phone && input.phone !== before.phone) {
    const taken = await prisma.user.findUnique({ where: { phone: input.phone } });
    if (taken && taken.id !== userId) {
      throw errors.duplicate('That mobile number is already in use.', {
        fields: { phone: ['That mobile number is already in use.'] },
      });
    }
  }

  const after = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
      ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
    },
  });

  await recordAudit({
    action: AuditAction.USER_PROFILE_UPDATED,
    entityType: 'User',
    entityId: userId,
    actorUserId: userId,
    organizationId,
    before: { firstName: before.firstName, lastName: before.lastName, phone: before.phone },
    after: { firstName: after.firstName, lastName: after.lastName, phone: after.phone },
  });

  return buildSessionPayload(userId, organizationId);
}

export async function listSessions(userId: string) {
  const sessions = await prisma.session.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: 'desc' },
    select: {
      id: true,
      userAgent: true,
      ipAddress: true,
      lastUsedAt: true,
      createdAt: true,
      expiresAt: true,
    },
  });
  return sessions;
}
