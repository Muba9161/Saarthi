import crypto from 'node:crypto';
import {
  DEFAULT_SCORING_CONFIG,
  DriverAvailability,
  MembershipStatus,
  RoleName,
  type ScoreCategory,
  TripStatus,
  VerificationStatus,
  buildPaginationMeta,
  buildScoreBreakdown,
  computeCategoryScores,
  computeOverallScore,
  evaluateAchievements,
  emptyAchievementMetrics,
  isDisputableScoreEvent,
  streakProgress,
  type StreakProgress,
  resolveDocumentValidity,
  type AdjustScoreInput,
  type CreateDriverInput,
  type DriverListQuery,
  type JoinFleetInput,
  type Paginated,
  type SelfDriverInput,
  type UpdateDriverInput,
  type AppliedScoreEvent,
} from '@saarthi/shared';
import { type Prisma, prisma } from '../../database/prisma';
import { errors } from '../../lib/errors';
import { skipTake } from '../../lib/http';
import {
  TREND_WINDOW_DAYS,
  countByDay,
  sumByDay,
  toSeries,
  trendDays,
  trendWindowStart,
  type TrendPoint,
} from '../../lib/trend';
import { assertTenantAccess } from '../../server/guards';
import { passwordHasher } from '../../auth/password';
import { generateOpaqueToken } from '../../auth/tokens';
import { config } from '../../config/env';
import { moveDriverRecords } from './driver-fleet-move';
import { driverPhotoUrls } from './driver-photo';
import { cleanDrivingStreakFor } from './driver-safe-driving.service';
import { disputesForEvents, type ScoreDisputeView } from './driver-score-dispute.service';
import { logger } from '../../lib/logger';
import type { AuthContext } from '../../auth/context';
import {
  hasEmployer,
  resolveJoinableFleet,
  type JoinableFleet,
} from '../organizations/fleet-invite.service';
import { resolveSubscription } from '../subscriptions/entitlements.service';

/**
 * Driver management.
 *
 * A driver is a person (User) plus an operational profile (Driver) inside one
 * fleet. Creating a driver from the fleet console provisions the account and
 * issues a one-time set-password link rather than inventing a password the
 * owner would have to communicate insecurely.
 */

export interface DriverSummary {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string | null;
  /** The driver's photo — their own, else the fleet's (see `driverPhotoUrls`). */
  avatarUrl: string | null;
  /** `null` while the driver has not added it — see `addOwnLicence`. */
  licenseNumber: string | null;
  licenseExpiryDate: string | null;
  licenseClass: string | null;
  experienceYears: number;
  verificationStatus: string;
  availability: string;
  currentTruck: { id: string; registrationNumber: string } | null;
  overallScore: number | null;
  totalTrips: number;
  totalDistanceKm: number;
  documentHealth: { total: number; expired: number; expiringSoon: number; pending: number };
  createdAt: string;
  archivedAt: string | null;
}

const driverInclude = {
  user: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      status: true,
      avatarUrl: true,
    },
  },
} satisfies Prisma.DriverInclude;

type DriverWithUser = Prisma.DriverGetPayload<{ include: typeof driverInclude }>;

async function documentHealthFor(
  driverIds: string[],
): Promise<Map<string, DriverSummary['documentHealth']>> {
  const map = new Map<string, DriverSummary['documentHealth']>();
  for (const id of driverIds) map.set(id, { total: 0, expired: 0, expiringSoon: 0, pending: 0 });
  if (driverIds.length === 0) return map;

  const documents = await prisma.document.findMany({
    where: { ownerType: 'DRIVER', ownerId: { in: driverIds }, deletedAt: null },
    select: { ownerId: true, expiryDate: true, verificationStatus: true },
  });

  for (const document of documents) {
    const bucket = map.get(document.ownerId);
    if (!bucket) continue;
    bucket.total += 1;
    const { validity } = resolveDocumentValidity({
      expiryDate: document.expiryDate,
      verificationStatus: document.verificationStatus,
    });
    if (validity === 'EXPIRED') bucket.expired += 1;
    else if (validity === 'EXPIRING_SOON') bucket.expiringSoon += 1;
    else if (validity === 'PENDING_VERIFICATION') bucket.pending += 1;
  }

  return map;
}

async function truckLookup(
  driverIds: string[],
): Promise<Map<string, { id: string; registrationNumber: string }>> {
  const map = new Map<string, { id: string; registrationNumber: string }>();
  if (driverIds.length === 0) return map;
  const trucks = await prisma.truck.findMany({
    where: { currentDriverId: { in: driverIds } },
    select: { id: true, registrationNumber: true, currentDriverId: true },
  });
  for (const truck of trucks) {
    if (truck.currentDriverId) {
      map.set(truck.currentDriverId, {
        id: truck.id,
        registrationNumber: truck.registrationNumber,
      });
    }
  }
  return map;
}

function toSummary(
  driver: DriverWithUser,
  truck: { id: string; registrationNumber: string } | null,
  health: DriverSummary['documentHealth'],
  photos: Map<string, string>,
): DriverSummary {
  return {
    id: driver.id,
    userId: driver.userId,
    firstName: driver.user.firstName,
    lastName: driver.user.lastName,
    fullName: `${driver.user.firstName} ${driver.user.lastName}`.trim(),
    email: driver.user.email,
    phone: driver.user.phone,
    avatarUrl: photos.get(driver.id) ?? null,
    licenseNumber: driver.licenseNumber,
    licenseExpiryDate: driver.licenseExpiryDate?.toISOString() ?? null,
    licenseClass: driver.licenseClass,
    experienceYears: driver.experienceYears,
    verificationStatus: driver.verificationStatus,
    availability: driver.availability,
    currentTruck: truck,
    overallScore: driver.overallScore,
    totalTrips: driver.totalTrips,
    totalDistanceKm: Number(driver.totalDistanceKm.toFixed(1)),
    documentHealth: health,
    createdAt: driver.createdAt.toISOString(),
    archivedAt: driver.archivedAt?.toISOString() ?? null,
  };
}

export async function listDrivers(
  auth: AuthContext,
  query: DriverListQuery,
): Promise<Paginated<DriverSummary>> {
  const where: Prisma.DriverWhereInput = {
    ...(auth.isPlatformAdmin && !auth.organizationId
      ? {}
      : { organizationId: auth.organizationId ?? '__none__' }),
    ...(query.includeArchived ? {} : { archivedAt: null }),
    ...(query.availability ? { availability: { in: query.availability as never } } : {}),
    ...(query.verificationStatus
      ? { verificationStatus: { in: query.verificationStatus as VerificationStatus[] } }
      : {}),
    ...(query.assigned === 'true' ? { currentTruckId: { not: null } } : {}),
    ...(query.assigned === 'false' ? { currentTruckId: null } : {}),
    ...(query.search
      ? {
          OR: [
            { licenseNumber: { contains: query.search, mode: 'insensitive' } },
            { user: { firstName: { contains: query.search, mode: 'insensitive' } } },
            { user: { lastName: { contains: query.search, mode: 'insensitive' } } },
            { user: { email: { contains: query.search, mode: 'insensitive' } } },
            { user: { phone: { contains: query.search } } },
          ],
        }
      : {}),
  };

  const orderBy: Prisma.DriverOrderByWithRelationInput =
    query.sortBy === 'name'
      ? { user: { firstName: query.sortOrder } }
      : query.sortBy === 'overallScore'
        ? { overallScore: query.sortOrder }
        : query.sortBy === 'totalTrips'
          ? { totalTrips: query.sortOrder }
          : { createdAt: query.sortOrder };

  const [total, drivers] = await Promise.all([
    prisma.driver.count({ where }),
    prisma.driver.findMany({
      where,
      include: driverInclude,
      orderBy,
      ...skipTake(query.page, query.pageSize),
    }),
  ]);

  const ids = drivers.map((driver) => driver.id);
  const [health, trucks, photos] = await Promise.all([
    documentHealthFor(ids),
    truckLookup(ids),
    driverPhotoUrls(drivers),
  ]);

  return {
    items: drivers.map((driver) =>
      toSummary(driver, trucks.get(driver.id) ?? null, health.get(driver.id)!, photos),
    ),
    pagination: buildPaginationMeta(query.page, query.pageSize, total),
  };
}

export async function getDriver(auth: AuthContext, driverId: string): Promise<DriverSummary> {
  const driver = await prisma.driver.findUnique({
    where: { id: driverId },
    include: driverInclude,
  });
  if (!driver) throw errors.notFound('Driver');
  assertTenantAccess(auth, driver.organizationId, 'Driver');

  const [health, trucks, photos] = await Promise.all([
    documentHealthFor([driver.id]),
    truckLookup([driver.id]),
    driverPhotoUrls([driver]),
  ]);
  return toSummary(driver, trucks.get(driver.id) ?? null, health.get(driver.id)!, photos);
}

async function assertDriverLimit(auth: AuthContext, organizationId: string): Promise<void> {
  const max = auth.subscription?.limits.maxDrivers;
  if (max === null || max === undefined) return;
  const existing = await prisma.driver.count({ where: { organizationId, archivedAt: null } });
  if (existing >= max) {
    throw errors.planLimitReached(
      'maxDrivers',
      `Your ${auth.subscription?.planName ?? 'current'} plan allows ${max} drivers. Upgrade your plan to add more.`,
    );
  }
}

export interface CreateDriverResult {
  driver: DriverSummary;
  /** One-time link the driver uses to set their own password. */
  setupUrl: string;
  /** Returned only outside production, where no email provider is configured. */
  setupToken?: string;
}

export async function createDriver(
  auth: AuthContext,
  organizationId: string,
  input: CreateDriverInput,
): Promise<CreateDriverResult> {
  await assertDriverLimit(auth, organizationId);

  const [emailTaken, phoneTaken, licenceTaken] = await Promise.all([
    prisma.user.findUnique({ where: { email: input.email } }),
    prisma.user.findUnique({ where: { phone: input.phone } }),
    prisma.driver.findFirst({ where: { organizationId, licenseNumber: input.licenseNumber } }),
  ]);

  if (emailTaken) {
    throw errors.duplicate('An account already exists for this email address.', {
      fields: { email: ['An account already exists for this email address.'] },
    });
  }
  if (phoneTaken) {
    throw errors.duplicate('An account already exists for this mobile number.', {
      fields: { phone: ['An account already exists for this mobile number.'] },
    });
  }
  if (licenceTaken) {
    throw errors.duplicate('A driver with this licence number already exists in your fleet.', {
      fields: { licenseNumber: ['This licence number is already registered in your fleet.'] },
    });
  }

  const role = await prisma.role.findUniqueOrThrow({ where: { name: RoleName.DRIVER } });
  // The account is created with an unguessable password that is never shared;
  // the driver sets their own via the one-time link below.
  const placeholderPassword = crypto.randomBytes(32).toString('base64url');
  const { token, hash } = generateOpaqueToken(32);

  const driverId = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: input.email,
        phone: input.phone,
        passwordHash: await passwordHasher.hash(placeholderPassword),
        firstName: input.firstName,
        lastName: input.lastName,
        status: 'ACTIVE',
        roles: { create: { roleId: role.id } },
      },
    });

    await tx.membership.create({
      data: {
        userId: user.id,
        organizationId,
        role: RoleName.DRIVER,
        status: MembershipStatus.ACTIVE,
        isPrimary: true,
        invitedById: auth.user.id,
      },
    });

    const driver = await tx.driver.create({
      data: {
        userId: user.id,
        organizationId,
        licenseNumber: input.licenseNumber,
        licenseExpiryDate: input.licenseExpiryDate ?? null,
        licenseClass: input.licenseClass ?? null,
        experienceYears: input.experienceYears,
        dateOfBirth: input.dateOfBirth ?? null,
        bloodGroup: input.bloodGroup ?? null,
        emergencyContactName: input.emergencyContactName ?? null,
        emergencyContactPhone: input.emergencyContactPhone ?? null,
        addressLine: input.addressLine ?? null,
        city: input.city ?? null,
        state: input.state ?? null,
        postalCode: input.postalCode ?? null,
        /*
         * PENDING until the four identity checks confirm otherwise — except
         * on a development machine with enforcement switched off, where there
         * is no real licence or Aadhaar number to check and a driver stuck at
         * PENDING cannot be assigned a truck, given a trip, or offered on the
         * marketplace. Creating them verified there means every downstream
         * gate passes on its own terms instead of each one needing a bypass.
         *
         * The four `*VerifiedAt` timestamps stay null. Each records the moment
         * an authority confirmed a number, and inventing those would put a
         * false confirmation in the audit trail to save a status field — the
         * checklist honestly reports 0 of 4 outstanding instead.
         */
        verificationStatus: config.verification.driverChecksEnforced
          ? VerificationStatus.PENDING
          : VerificationStatus.VERIFIED,
        availability: DriverAvailability.AVAILABLE,
      },
    });

    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        // Generous window: an owner may add drivers ahead of onboarding day.
        expiresAt: new Date(Date.now() + 7 * 86_400_000),
      },
    });

    return driver.id;
  });

  const setupUrl = `${config.server.frontendUrl}/reset-password?token=${token}`;
  logger.info({ email: input.email, setupUrl }, 'Driver account created; set-password link issued');

  return {
    driver: await getDriver(auth, driverId),
    setupUrl,
    ...(config.isProduction ? {} : { setupToken: token }),
  };
}

export interface SelfDriverResult {
  driver: DriverSummary;
  /** False when the owner already had a driver profile in this fleet. */
  created: boolean;
}

/**
 * The signed-in owner's own driver profile in this fleet, created on first use.
 *
 * Behind "Assign to yourself" on a vehicle, on Personal and Business alike.
 * The profile hangs off the owner's own user, so their trips, duty hours and
 * score stay on the account they already sign in with — never on a second
 * account invented to make them assignable. Their membership role is left
 * alone: they own the fleet and also drive in it.
 *
 * Idempotent: an owner who already has a profile here gets it back unchanged.
 * `Driver.userId` is unique, so a profile held in a different fleet cannot be
 * duplicated here and is refused instead.
 */
export async function ensureSelfDriver(
  auth: AuthContext,
  organizationId: string,
  input: SelfDriverInput,
): Promise<SelfDriverResult> {
  const existing = await prisma.driver.findUnique({
    where: { userId: auth.user.id },
    select: { id: true, organizationId: true },
  });
  if (existing) {
    if (existing.organizationId !== organizationId) {
      throw errors.conflict(
        'Your driver profile belongs to another fleet, so it cannot be assigned to this vehicle.',
      );
    }
    return { driver: await getDriver(auth, existing.id), created: false };
  }

  await assertDriverLimit(auth, organizationId);

  const licenceTaken = await prisma.driver.findFirst({
    where: { organizationId, licenseNumber: input.licenseNumber },
    select: { id: true },
  });
  if (licenceTaken) {
    throw errors.duplicate('A driver with this licence number already exists in your fleet.', {
      fields: { licenseNumber: ['This licence number is already registered in your fleet.'] },
    });
  }

  const driver = await prisma.driver.create({
    data: {
      userId: auth.user.id,
      organizationId,
      licenseNumber: input.licenseNumber,
      licenseExpiryDate: input.licenseExpiryDate ?? null,
      // The same rule as every other driver record: an owner who drives is
      // checked exactly like the drivers they employ — see `createDriver`.
      verificationStatus: config.verification.driverChecksEnforced
        ? VerificationStatus.PENDING
        : VerificationStatus.VERIFIED,
      availability: DriverAvailability.AVAILABLE,
    },
    select: { id: true },
  });

  return { driver: await getDriver(auth, driver.id), created: true };
}

export async function updateDriver(
  auth: AuthContext,
  driverId: string,
  input: UpdateDriverInput,
): Promise<DriverSummary> {
  const driver = await prisma.driver.findUnique({ where: { id: driverId } });
  if (!driver) throw errors.notFound('Driver');
  assertTenantAccess(auth, driver.organizationId, 'Driver');

  if (input.licenseNumber && input.licenseNumber !== driver.licenseNumber) {
    const clash = await prisma.driver.findFirst({
      where: {
        organizationId: driver.organizationId,
        licenseNumber: input.licenseNumber,
        NOT: { id: driverId },
      },
    });
    if (clash) {
      throw errors.duplicate('A driver with this licence number already exists in your fleet.', {
        fields: { licenseNumber: ['This licence number is already registered in your fleet.'] },
      });
    }
  }

  if (input.availability === DriverAvailability.ON_TRIP) {
    throw errors.businessRule(
      'Availability is set automatically while a driver is on a trip and cannot be set manually.',
    );
  }
  if (driver.availability === DriverAvailability.ON_TRIP && input.availability) {
    throw errors.businessRule('This driver is currently on a trip. Complete the trip first.');
  }

  await prisma.$transaction(async (tx) => {
    if (input.firstName !== undefined || input.lastName !== undefined) {
      await tx.user.update({
        where: { id: driver.userId },
        data: {
          ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
          ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        },
      });
    }

    await tx.driver.update({
      where: { id: driverId },
      data: {
        ...(input.licenseNumber !== undefined ? { licenseNumber: input.licenseNumber } : {}),
        ...(input.licenseExpiryDate !== undefined
          ? { licenseExpiryDate: input.licenseExpiryDate }
          : {}),
        ...(input.licenseClass !== undefined ? { licenseClass: input.licenseClass } : {}),
        ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
        ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth } : {}),
        ...(input.bloodGroup !== undefined ? { bloodGroup: input.bloodGroup } : {}),
        ...(input.emergencyContactName !== undefined
          ? { emergencyContactName: input.emergencyContactName }
          : {}),
        ...(input.emergencyContactPhone !== undefined
          ? { emergencyContactPhone: input.emergencyContactPhone }
          : {}),
        ...(input.addressLine !== undefined ? { addressLine: input.addressLine } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.postalCode !== undefined ? { postalCode: input.postalCode } : {}),
        ...(input.availability !== undefined ? { availability: input.availability } : {}),
      },
    });
  });

  return getDriver(auth, driverId);
}

// ---------------------------------------------------------------------------
// Joining a fleet
// ---------------------------------------------------------------------------

export interface JoinFleetResult {
  driverId: string;
  fleet: JoinableFleet;
  /** The single-member organization left behind, when one was archived. */
  vacatedOrganizationId: string | null;
}

/**
 * A driver moving themselves into a fleet with its invite code.
 *
 * Registration does not insist on the code — a driver who has not been given
 * one yet still gets an account, seated alone in an organization of their own
 * (see `register`). This is how that account later becomes an employee: the
 * membership and the driver row move to the fleet, and the seat they came from
 * is archived behind them.
 *
 * Only an unemployed driver may do this. Somebody already in a real fleet
 * cannot walk themselves out of it — leaving is the owner's decision, made by
 * removing them from the fleet (`releaseDriver`), which seats them back on
 * their own with their history intact.
 */
export async function joinFleet(
  auth: AuthContext,
  input: JoinFleetInput,
): Promise<JoinFleetResult> {
  const driver = await prisma.driver.findUnique({ where: { userId: auth.user.id } });
  if (!driver || driver.archivedAt) {
    throw errors.forbidden('Only a driver account can join a fleet.');
  }

  const currentOrganizationId = driver.organizationId;
  if (await hasEmployer(currentOrganizationId)) {
    throw errors.validation(
      'You already belong to a fleet. Ask them to release you before joining another.',
      {
        fields: {
          fleetInviteCode: [
            'You already belong to a fleet. Ask them to release you before joining another.',
          ],
        },
      },
    );
  }

  const fleet = await resolveJoinableFleet(input.fleetInviteCode);
  if (fleet.id === currentOrganizationId) {
    throw errors.validation('You are already part of this fleet.', {
      fields: { fleetInviteCode: ['You are already part of this fleet.'] },
    });
  }

  /*
   * The receiving fleet's plan decides whether there is room, not the driver's
   * own — they are the ones being added to, and their seat carries no plan of
   * its own. Mirrors `assertDriverLimit`, which reads the limit from the
   * caller's subscription because there the caller *is* the fleet.
   */
  const subscription = await resolveSubscription(fleet.id);
  const maxDrivers = subscription?.limits.maxDrivers;
  if (maxDrivers !== null && maxDrivers !== undefined) {
    const existing = await prisma.driver.count({
      where: { organizationId: fleet.id, archivedAt: null },
    });
    if (existing >= maxDrivers) {
      throw errors.planLimitReached(
        'maxDrivers',
        `${fleet.name} has no room for another driver on its current plan. Ask them to upgrade.`,
      );
    }
  }

  // Only a recorded licence can clash. Without this guard a driver who has not
  // added theirs yet would match every other licence-less driver in the fleet.
  const duplicateLicence = driver.licenseNumber
    ? await prisma.driver.findFirst({
        where: {
          organizationId: fleet.id,
          licenseNumber: driver.licenseNumber,
          id: { not: driver.id },
        },
      })
    : null;
  if (duplicateLicence) {
    throw errors.duplicate('This licence number is already registered with that fleet.', {
      fields: { fleetInviteCode: ['This licence number is already registered with that fleet.'] },
    });
  }

  const vacatedOrganizationId = await prisma.$transaction(async (tx) => {
    await tx.driver.update({
      where: { id: driver.id },
      data: {
        organizationId: fleet.id,
        // A vehicle from the old seat must not follow the driver into a fleet
        // that does not own it.
        currentTruckId: null,
      },
    });
    // Their documents and QR badge are theirs, and come with them.
    await moveDriverRecords(tx, {
      driverId: driver.id,
      userId: auth.user.id,
      toOrganizationId: fleet.id,
    });

    /*
     * Delete-then-upsert rather than repointing the row: `[userId,
     * organizationId]` is unique, so an update would collide with a membership
     * of this fleet the driver somehow already had — an invitation they never
     * accepted, say — and the upsert reactivates that row instead.
     */
    await tx.membership.deleteMany({
      where: { userId: auth.user.id, organizationId: currentOrganizationId },
    });
    await tx.membership.upsert({
      where: {
        userId_organizationId: { userId: auth.user.id, organizationId: fleet.id },
      },
      create: {
        userId: auth.user.id,
        organizationId: fleet.id,
        role: RoleName.DRIVER,
        status: MembershipStatus.ACTIVE,
        isPrimary: true,
      },
      update: {
        role: RoleName.DRIVER,
        status: MembershipStatus.ACTIVE,
        isPrimary: true,
      },
    });

    /*
     * Archive the seat the driver came from, but only once it is genuinely
     * empty. Anything else in it means it was never a placeholder, and an
     * organization with records in it is not something to close on the way
     * past.
     */
    const [members, drivers, trucks] = await Promise.all([
      tx.membership.count({ where: { organizationId: currentOrganizationId } }),
      tx.driver.count({ where: { organizationId: currentOrganizationId } }),
      tx.truck.count({ where: { organizationId: currentOrganizationId } }),
    ]);
    if (members === 0 && drivers === 0 && trucks === 0) {
      await tx.organization.update({
        where: { id: currentOrganizationId },
        data: { archivedAt: new Date() },
      });
      return currentOrganizationId;
    }

    /*
     * It survived, so it was never a seat — or has stopped being one.
     *
     * Something is still in there after the driver left: other members, other
     * drivers, trucks. Leaving `isPersonalSeat` set on an organization like
     * that would keep hiding its business documents from the people now
     * running it, which is the same failure as showing them to a driver, in
     * the other direction.
     */
    await tx.organization.updateMany({
      where: { id: currentOrganizationId, isPersonalSeat: true },
      data: { isPersonalSeat: false },
    });
    return null;
  });

  logger.info(
    { driverId: driver.id, fleetId: fleet.id, vacatedOrganizationId },
    'Driver joined a fleet by invite code',
  );

  return { driverId: driver.id, fleet, vacatedOrganizationId };
}
