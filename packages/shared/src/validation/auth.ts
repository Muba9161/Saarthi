import { z } from 'zod';
import { accountRunsVehicles } from '../domain/entitlements';
import { OrganizationType, PlanTier, RoleName, TrackerProduct } from '../domain/enums';
import { DEFAULT_TRACKER_PRODUCT } from '../domain/pricing';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '../domain/languages';
import {
  emailSchema,
  optionalTrimmedString,
  passwordSchema,
  phoneSchema,
  trimmedString,
} from './common';

/**
 * Registration is role-driven: the account type decides which organization is
 * created alongside the user. A driver may name their employer's fleet with an
 * invite code, but is not required to: somebody downloading Saarthi before an
 * owner has a code for them still gets an account, and joins a fleet later
 * from their own home screen (`joinFleetSchema`).
 */
export const registrableRoleSchema = z.enum([
  RoleName.FLEET_OWNER,
  RoleName.SUPPLIER,
  RoleName.CUSTOMER,
  RoleName.DRIVER,
  RoleName.MOBILITY_PROVIDER,
  RoleName.ASSOCIATION_ADMIN,
]);
export type RegistrableRole = z.infer<typeof registrableRoleSchema>;

/**
 * Account types that must name a business.
 *
 * A customer need not be one. Somebody booking a cab, or ordering a load of
 * sand for a house they are building, is an individual — demanding a company
 * name turns the field into something they invent an answer for, and every
 * order then carries that invention. They still get an organization, because
 * memberships, orders and bookings all hang off one; it is simply named after
 * them (see `registerUser`).
 *
 * Drivers are absent for a different reason: they are asked for a licence
 * rather than a business. A driver who names a fleet by invite code joins that
 * organization; one who does not is seated in a single-member organization
 * carrying their own name, exactly as an individual customer is.
 */
export const ORGANIZATION_NAME_REQUIRED_ROLES: readonly RegistrableRole[] = [
  RoleName.FLEET_OWNER,
  RoleName.SUPPLIER,
  RoleName.MOBILITY_PROVIDER,
  RoleName.ASSOCIATION_ADMIN,
];

export const ROLE_TO_ORGANIZATION_TYPE: Record<RegistrableRole, OrganizationType | null> = {
  [RoleName.FLEET_OWNER]: OrganizationType.FLEET_OWNER,
  [RoleName.SUPPLIER]: OrganizationType.SUPPLIER,
  [RoleName.CUSTOMER]: OrganizationType.CUSTOMER,
  [RoleName.DRIVER]: null,
  [RoleName.MOBILITY_PROVIDER]: OrganizationType.MOBILITY_PROVIDER,
  [RoleName.ASSOCIATION_ADMIN]: OrganizationType.TRUCK_ASSOCIATION,
};

/**
 * Organization types a driver may join with an invite code.
 *
 * A driver signs on to a business that runs vehicles and employs people to
 * drive them. That is as true of a taxi or tour operator as it is of a freight
 * fleet — the same licence, the same documents, the same terminal approval at
 * the start of a shift — so a mobility provider's invite code is accepted
 * here. Before this list existed the check named FLEET_OWNER and ENTERPRISE
 * directly, and a travel operator's own drivers were told their employer's
 * code 'does not belong to a fleet'.
 */
export const DRIVER_JOINABLE_ORGANIZATION_TYPES: readonly OrganizationType[] = [
  OrganizationType.FLEET_OWNER,
  OrganizationType.ENTERPRISE,
  OrganizationType.MOBILITY_PROVIDER,
];

/**
 * The role a Personal subscription registers as.
 *
 * A Personal customer is never asked what kind of business they are, because
 * they are not one — they own vehicles. They still need a role and an
 * organization, since every membership, vehicle, document and driver row hangs
 * off one, so they are seated as the owner of an organization carrying their
 * own name. It is a household, not a company.
 */
export const PERSONAL_PLAN_ROLE = RoleName.FLEET_OWNER;

/**
 * The role a Free subscription registers as.
 *
 * A Free account is somebody using Saarthi without operating a vehicle: they
 * look up what is nearby, post what they need and follow an order somebody
 * else is delivering. That is exactly what CUSTOMER already means here, and
 * reusing it rather than inventing a seventh role is what lets the Free plan
 * arrive without a second copy of the buying surface - the customer
 * navigation, the requirements board, order tracking and the travel booking
 * flow are all already built against this role.
 *
 * The plan and the role stay separate questions, which is section 11 of the
 * workflow specification: a customer may be Free, Personal or Business. This
 * only says which role a *Free* registration creates.
 */
export const FREE_PLAN_ROLE = RoleName.CUSTOMER;

/**
 * The role a Supplier subscription registers as.
 *
 * The Supplier plan is sold to exactly one kind of account, so choosing it is
 * the account-type answer — the registrant is not asked twice.
 */
export const SUPPLIER_PLAN_ROLE = RoleName.SUPPLIER;

/**
 * The account types each plan is sold to.
 *
 * The plan is the bill and the account type is the business, but they are not
 * free to combine: Free is a customer, Personal is a person with their own
 * vehicle, Supplier is a materials business, and Business is a vehicle
 * operator — a truck fleet or a tour, travel and mobility provider — or a
 * district truck association. A driver takes out no plan at all.
 */
export const PLAN_ACCOUNT_TYPES: Record<PlanTier, readonly RegistrableRole[]> = {
  [PlanTier.FREE]: [RoleName.CUSTOMER],
  [PlanTier.PERSONAL]: [RoleName.FLEET_OWNER],
  [PlanTier.SUPPLIER]: [RoleName.SUPPLIER],
  [PlanTier.BUSINESS]: [
    RoleName.FLEET_OWNER,
    RoleName.MOBILITY_PROVIDER,
    RoleName.ASSOCIATION_ADMIN,
  ],
};

/**
 * Whether this plan asks the registrant what kind of business they are.
 *
 * Only Business does. Personal is a person with vehicles and Free is a person
 * with none, and asking either of them to declare themselves a fleet owner, a
 * supplier or an association was the single most confusing moment on the form.
 */
export function planAsksAccountType(tier: PlanTier | undefined): boolean {
  return tier === PlanTier.BUSINESS;
}

/**
 * Whether this registration creates one person's seat rather than a business.
 *
 * Personal always is. Free is too unless the registrant named a company -
 * somebody ordering material for a site they are building is an individual,
 * and a purchasing office at a construction firm is not, and the company name
 * is the only thing that distinguishes them.
 *
 * What hangs off this is `Organization.isPersonalSeat`, which is what keeps
 * the GSTIN, the registration certificate and the bank mandate out of an
 * account that was never asked to be a business.
 */
export function isIndividualSeatRegistration(input: {
  planTier?: PlanTier | undefined;
  organizationName?: string | undefined;
}): boolean {
  if (input.planTier === PlanTier.PERSONAL) return true;
  if (input.planTier === PlanTier.FREE) return !input.organizationName?.trim();
  return false;
}

/**
 * Whether this registration should be asked about vehicles and trackers.
 *
 * Delegates to `accountRunsVehicles`, so the form, the schema and the API
 * cannot disagree about it. A Free registrant is never asked; a Business
 * registrant is asked only once they have said what kind of business they are,
 * and only if that kind runs vehicles.
 */
export function registrationRunsVehicles(input: {
  role?: RegistrableRole | undefined;
  planTier?: PlanTier | undefined;
}): boolean {
  return accountRunsVehicles({
    tier: input.planTier,
    organizationType: registrationOrganizationType(input),
  });
}

/**
 * Whether a registration creates a person's own account rather than a business.
 *
 * The Personal plan is sold to a person who owns vehicles, not to a company:
 * they are never asked what kind of business they are, never asked for a
 * business name, and have no registration certificate, GSTIN or bank mandate
 * to file. The plan is therefore the whole test — a Personal registrant is
 * still seated as the owner of an organization carrying their own name (see
 * `PERSONAL_PLAN_ROLE`), so the role says nothing useful here and checking it
 * would answer "fleet owner" for a man with two cars.
 *
 * Named and exported for the same reason `registrationRole` is: the schema,
 * the registration form and the API all have to agree about it, and the one
 * place the API reads it is where the organization is created — a Personal
 * account's organization is marked `isPersonalSeat`, which is what keeps the
 * business-only surfaces out of it.
 */
export function isPersonalRegistration(input: { planTier?: PlanTier | undefined }): boolean {
  return input.planTier === PlanTier.PERSONAL;
}

/** Digits in the code emailed to a registrant to prove they hold the mailbox. */
export const EMAIL_VERIFICATION_CODE_LENGTH = 6;

export const emailVerificationCodeSchema = z
  .string()
  .trim()
  .regex(
    new RegExp(`^\\d{${EMAIL_VERIFICATION_CODE_LENGTH}}$`),
    `Enter the ${EMAIL_VERIFICATION_CODE_LENGTH}-digit code we emailed you.`,
  );

const ACCEPT_TERMS_MESSAGE = 'You must accept the terms to create an account.';

export const registerSchema = z
  .object({
    firstName: trimmedString(2, 60, 'Enter your first name, at least 2 letters.'),
    lastName: trimmedString(1, 60, 'Enter your last name.'),
    email: emailSchema,
    /**
     * The one-time code emailed to `email` before the account is created.
     *
     * Required for every registration: an account is only opened for an
     * address its owner has proved they can read, which keeps throwaway and
     * mistyped addresses — and the spam accounts behind them — out.
     */
    emailCode: emailVerificationCodeSchema,
    phone: phoneSchema,
    password: passwordSchema,
    /**
     * The account type.
     *
     * Optional because a Personal registration is never asked it — see
     * `registrationRole`, which resolves the effective role and is what the API
     * uses. Still required for a Business registration, where it decides which
     * organization is created and cannot be guessed.
     */
    role: registrableRoleSchema.optional(),
    /**
     * The subscription being taken out.
     *
     * Absent for a driver, who does not buy one: a driver with an invite code
     * joins their employer's subscription, and one without sits in a seat of
     * their own until they do.
     */
    planTier: z.nativeEnum(PlanTier).optional(),
    /**
     * Vehicles the registrant said they run, from the pricing card.
     *
     * The plan covers one, so anything above that is provisioned as `+1`
     * top-ups. Carried through registration rather than left for the settings
     * screen because the price on the card was for this many vehicles — a
     * customer who priced nine and got capacity for one has been sold
     * something else.
     */
    planVehicles: z.coerce.number().int().min(1).max(500).default(1),
    /**
     * Trackers ordered at signup.
     *
     * Capped at the vehicle count, since a tracker is fitted to a vehicle. They
     * arrive unassigned — there are no vehicles on the account yet — and are
     * fitted from the subscription screen once the fleet is added.
     */
    planTrackers: z.coerce.number().int().min(0).max(500).default(0),
    /** Which tracker the signup order is for — see `TRACKER_PRODUCTS`. */
    planTrackerProduct: z.nativeEnum(TrackerProduct).default(DEFAULT_TRACKER_PRODUCT),
    /**
     * The language Saarthi speaks to this person in, stored on their profile
     * as `preferences.locale`. Asked first at registration rather than left to
     * a settings screen, because somebody who cannot read the form is not
     * going to find the setting that fixes it.
     */
    preferredLanguage: z
      .enum(SUPPORTED_LOCALES as [string, ...string[]])
      .default(DEFAULT_LOCALE),
    /** Required for the roles in `ORGANIZATION_NAME_REQUIRED_ROLES`. */
    organizationName: optionalTrimmedString(160),
    /** Optional business registration number for the new organization. */
    registrationNumber: optionalTrimmedString(60),
    /**
     * The employer's invite code, for a driver who already has one.
     *
     * Optional on purpose. Requiring it made registration impossible for the
     * driver who finds Saarthi first and the owner second — the commonest way
     * a driver arrives — and there was nothing useful to tell them but "go and
     * ask". Left blank, the account is created unattached and the same code is
     * accepted later from the driver's home screen; see `joinFleetSchema`.
     */
    fleetInviteCode: optionalTrimmedString(32),
    /**
     * The Saarthi Rahi to credit this account to, as a GODID.
     *
     * Carried through registration rather than collected afterwards, because
     * the moment a customer has an account is the only moment the referral they
     * arrived through is still on the page. It is optional and untrusted: the
     * API re-resolves the code against a verified Saarthi Rahi profile and ignores
     * anything it cannot stand behind, so a made-up value costs the registrant
     * nothing and earns nobody a commission.
     *
     * A code that arrives here never overwrites an existing valid attribution —
     * see `captureRegistrationReferral` on the API side.
     */
    referralCode: optionalTrimmedString(32),
    /**
     * The driver's commercial driving licence number — optional.
     *
     * Asked of a DRIVER but not demanded: a driver who does not have the card
     * to hand chooses "I'll do it later" and adds it afterwards from the app
     * (`addDriverLicenceSchema`, `PUT /drivers/me/licence`). Until then the
     * driver row carries no licence, and nothing is sent to a licensing
     * authority on their behalf.
     *
     * An owner who drives one of their own vehicles is not asked here: they
     * choose "Assign to yourself" when assigning the vehicle, and give their
     * licence there — see `selfDriverSchema`.
     */
    // A blank or whitespace-only answer is "not added", never an empty licence.
    licenseNumber: optionalTrimmedString(40).transform((value) => value || undefined),
    licenseExpiryDate: z.coerce.date().optional(),
    /*
     * A refined boolean rather than `z.literal(true)`. A literal that does not
     * match abandons the whole object, so the cross-field rules below stayed
     * silent until the terms were ticked: a business left without a name heard
     * about it only on the last step.
     */
    acceptedTerms: z
      .boolean({ errorMap: () => ({ message: ACCEPT_TERMS_MESSAGE }) })
      .refine((accepted): accepted is true => accepted, ACCEPT_TERMS_MESSAGE),
  })
  .superRefine((value, ctx) => {
    const personal = isPersonalRegistration(value);
    const role = registrationRole(value);
    const runsVehicles = registrationRunsVehicles(value);

    // A Business registration must say what kind of business it is: the choice
    // decides which organization is created, and several surfaces belong to
    // exactly one kind. Personal and Free are never asked - a person with
    // three cars is not a business, and neither is somebody ordering a load of
    // sand for their own house.
    if (planAsksAccountType(value.planTier) && !value.role) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['role'],
        message: 'Choose the kind of business you run.',
      });
    }

    /*
     * A Personal registrant is not asked for a business name — they were never
     * asked to be a business. Their organization is named after them, exactly
     * as an individual customer's is.
     */
    if (!personal && role && ORGANIZATION_NAME_REQUIRED_ROLES.includes(role) && !value.organizationName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['organizationName'],
        message: 'A business or organization name is required for this account type.',
      });
    }

    /*
     * The account type has to be one the plan is sold to — see
     * `PLAN_ACCOUNT_TYPES`. Refused rather than quietly creating, say, a
     * supplier priced as a truck fleet.
     */
    if (value.planTier && value.role && !PLAN_ACCOUNT_TYPES[value.planTier].includes(value.role)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['role'],
        message:
          value.role === RoleName.SUPPLIER
            ? 'Suppliers register on the Saarthi Supplier plan.'
            : 'This account type is not offered on the plan you chose.',
      });
    }

    // Every account that takes out a subscription must say which one. A driver
    // does not, so the field stays absent for them.
    if (role !== RoleName.DRIVER && !value.planTier) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['planTier'],
        message: 'Choose a subscription to continue.',
      });
    }

    // A tracker is fitted to a vehicle, so ordering more than the fleet size
    // would charge for hardware with nothing to fit it to.
    if (value.planTrackers > value.planVehicles) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['planTrackers'],
        message: 'You cannot order more trackers than vehicles — one tracker covers one vehicle.',
      });
    }

    /*
     * An account that runs no vehicle is never sold one, and never sold a
     * tracker for it.
     *
     * This is the rule behind two of the workflow bugs this schema exists to
     * stop: a Free account being asked how many vehicles it has, and a supplier
     * being sold a tracker. Neither has anywhere to fit hardware - a supplier
     * sells material out of a yard and a Free user is not operating anything -
     * so the order is refused here rather than charged and refunded.
     *
     * Checked on the values rather than only hidden in the form, because the
     * form is not the boundary: these fields arrive over HTTP and a client that
     * skips the wizard must not be able to buy what the account cannot hold.
     *
     * Both fields default rather than being optional, so the test is against
     * the defaults - one vehicle, no trackers - and not against absence.
     */
    if (!runsVehicles && role !== RoleName.DRIVER) {
      if (value.planVehicles > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['planVehicles'],
          message: 'This account does not run vehicles, so there are none to add to it.',
        });
      }
      if (value.planTrackers > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['planTrackers'],
          message:
            'A tracker is fitted to a vehicle. This account does not run one, so there is nothing to fit it to.',
        });
      }
    }

    // No driver-specific checks. `fleetInviteCode` is optional, and a code
    // that is given but wrong is rejected by the API, which is the only side
    // that can tell a real fleet from a typo. `licenseNumber` is optional too:
    // a driver may register first and add their licence later from the app.
  });
export type RegisterInput = z.infer<typeof registerSchema>;

/**
 * The role a registration actually creates.
 *
 * A Personal registrant never picks an account type, so their role is implied:
 * they own vehicles, which is what `PERSONAL_PLAN_ROLE` means. Resolved through
 * one exported function rather than defaulted inside the schema, so the rule is
 * a named thing the API, the form and the tests all read the same way — and so
 * `registerSchema.shape` stays introspectable, which the registration guide's
 * own test depends on.
 */
export function registrationRole(input: {
  role?: RegistrableRole | undefined;
  planTier?: PlanTier | undefined;
}): RegistrableRole {
  if (input.role) return input.role;
  if (input.planTier === PlanTier.PERSONAL) return PERSONAL_PLAN_ROLE;
  if (input.planTier === PlanTier.FREE) return FREE_PLAN_ROLE;
  if (input.planTier === PlanTier.SUPPLIER) return SUPPLIER_PLAN_ROLE;
  // Unreachable through the schema, which requires a role for Business.
  // FLEET_OWNER is the safe fallback for a caller that bypassed validation: it
  // creates a commercial organization, which is the conservative answer.
  return RoleName.FLEET_OWNER;
}

/**
 * The kind of organization a registration creates.
 *
 * Resolved through the role, which is itself resolved from the plan for the two
 * plans that do not ask - so this one function answers the question for every
 * registration regardless of how it arrived. Returns `null` for a driver, who
 * joins somebody else's organization or is seated in a placeholder, and for a
 * Business registration that has not yet said what kind of business it is.
 */
export function registrationOrganizationType(input: {
  role?: RegistrableRole | undefined;
  planTier?: PlanTier | undefined;
}): OrganizationType | null {
  // Business must choose, and until it has there is no type to report. Saying
  // FLEET_OWNER here would be how a supplier ends up priced for trucks.
  if (input.planTier === PlanTier.BUSINESS && !input.role) return null;
  return ROLE_TO_ORGANIZATION_TYPE[registrationRole(input)] ?? null;
}

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(128),
  rememberMe: z.boolean().optional().default(true),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});
export type RefreshInput = z.infer<typeof refreshSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/** Asks for a registration code to be emailed. The name only personalises the greeting. */
export const registrationEmailCodeRequestSchema = z.object({
  email: emailSchema,
  firstName: optionalTrimmedString(60),
});
export type RegistrationEmailCodeRequest = z.infer<typeof registrationEmailCodeRequestSchema>;

/**
 * Registration answers only the server can judge, asked about while the form
 * is still being filled in. Any subset may be sent. A licence is unique within
 * a fleet, so it is judged only together with that fleet's code.
 */
export const registrationCheckSchema = z.object({
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  fleetInviteCode: optionalTrimmedString(32),
  licenseNumber: optionalTrimmedString(40),
});
export type RegistrationCheckInput = z.infer<typeof registrationCheckSchema>;
export type RegistrationCheckField = keyof RegistrationCheckInput;

/** Why each answer would be refused. A field that is absent is fine. */
export interface RegistrationCheckResult {
  problems: Partial<Record<RegistrationCheckField, string>>;
}

export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'This password reset link is not valid.'),
  password: passwordSchema,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(128),
    newPassword: passwordSchema,
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: 'The new password must be different from the current password.',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const updateProfileSchema = z.object({
  firstName: trimmedString(2, 60).optional(),
  lastName: trimmedString(1, 60).optional(),
  phone: phoneSchema.optional(),
  avatarUrl: z.string().url().max(500).optional().nullable(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const switchOrganizationSchema = z.object({
  organizationId: z.string().uuid(),
});
export type SwitchOrganizationInput = z.infer<typeof switchOrganizationSchema>;
