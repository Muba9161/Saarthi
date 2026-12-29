import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE } from '../domain/languages';
import { OrganizationType, PlanTier, RoleName } from '../domain/enums';
import {
  FREE_PLAN_ROLE,
  PERSONAL_PLAN_ROLE,
  SUPPLIER_PLAN_ROLE,
  isIndividualSeatRegistration,
  planAsksAccountType,
  registerSchema,
  registrationOrganizationType,
  registrationRole,
  registrationRunsVehicles,
} from './auth';
import { phoneSchema } from './common';
import { addDriverLicenceSchema } from './fleet';

/**
 * Registration, as the rules rather than as the form.
 *
 * `registerSchema` is the boundary: the wizard is a convenience on top of it,
 * and anything the schema accepts can arrive over HTTP whether or not a screen
 * would have offered it. So the workflow rules that matter — which plans ask
 * what, and who may be sold a vehicle or a tracker — are asserted here against
 * the schema itself, not against the React form.
 */

/** A complete, valid registration, which each test then varies one field of. */
function registration(overrides: Record<string, unknown> = {}) {
  return {
    firstName: 'Ravi',
    lastName: 'Kumar',
    email: `ravi.${Math.random().toString(36).slice(2, 10)}@example.com`,
    emailCode: '123456',
    phone: '9876543210',
    password: 'Monsoon2026road',
    preferredLanguage: DEFAULT_LOCALE,
    acceptedTerms: true as const,
    ...overrides,
  };
}

/** The paths of every issue a failed parse produced. */
function issuePaths(result: ReturnType<typeof registerSchema.safeParse>): string[] {
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

describe('registration answers', () => {
  it('judges the business name before the terms, phone and code are given', () => {
    const early = registerSchema.safeParse(
      registration({
        planTier: PlanTier.BUSINESS,
        role: RoleName.FLEET_OWNER,
        organizationName: '',
        phone: '98',
        password: '',
        emailCode: '',
        acceptedTerms: false,
      }),
    );

    expect(issuePaths(early)).toEqual(
      expect.arrayContaining(['organizationName', 'phone', 'password', 'acceptedTerms']),
    );
  });

  it('refuses a registration without the terms, and says so', () => {
    for (const acceptedTerms of [false, undefined]) {
      const result = registerSchema.safeParse(
        registration({ planTier: PlanTier.PERSONAL, acceptedTerms }),
      );
      expect(result.error?.issues.map((issue) => issue.message)).toEqual([
        'You must accept the terms to create an account.',
      ]);
    }
  });

  it('stores every way of writing one mobile number the same', () => {
    for (const phone of ['9876543210', '+919876543210', '+91 98765 43210', '(98765) 43-210']) {
      expect(phoneSchema.parse(phone)).toBe('+919876543210');
    }
    for (const phone of ['', '98765', '5876543210', '919876543210', '+9198765432101']) {
      expect(phoneSchema.safeParse(phone).success).toBe(false);
    }
  });
});

describe('registration plans', () => {
  it('resolves the role each plan registers as', () => {
    // Personal and Free never pick an account type, so theirs is implied.
    expect(registrationRole({ planTier: PlanTier.PERSONAL })).toBe(PERSONAL_PLAN_ROLE);
    expect(registrationRole({ planTier: PlanTier.FREE })).toBe(FREE_PLAN_ROLE);
    expect(registrationRole({ planTier: PlanTier.SUPPLIER })).toBe(SUPPLIER_PLAN_ROLE);
    // Business picks, and what it picked wins.
    expect(
      registrationRole({ planTier: PlanTier.BUSINESS, role: RoleName.MOBILITY_PROVIDER }),
    ).toBe(RoleName.MOBILITY_PROVIDER);
  });

  it('pairs the Supplier plan with the supplier account type, both ways', () => {
    const supplier = registerSchema.safeParse(
      registration({ planTier: PlanTier.SUPPLIER, organizationName: 'Kumar Building Materials' }),
    );
    expect(supplier.success).toBe(true);
    expect(registrationOrganizationType({ planTier: PlanTier.SUPPLIER })).toBe(
      OrganizationType.SUPPLIER,
    );

    // A supplier is not sold the Business plan...
    const onBusiness = registerSchema.safeParse(
      registration({
        planTier: PlanTier.BUSINESS,
        role: RoleName.SUPPLIER,
        organizationName: 'Kumar Building Materials',
      }),
    );
    expect(issuePaths(onBusiness)).toContain('role');

    // ...and nobody else is sold the Supplier plan.
    const fleetOnSupplier = registerSchema.safeParse(
      registration({
        planTier: PlanTier.SUPPLIER,
        role: RoleName.FLEET_OWNER,
        organizationName: 'Kumar Roadways',
      }),
    );
    expect(issuePaths(fleetOnSupplier)).toContain('role');
  });

  it('offers each plan only the account types it is sold to', () => {
    const accepts = (planTier: PlanTier, role: RoleName) =>
      !issuePaths(
        registerSchema.safeParse(
          registration({ planTier, role, organizationName: 'Sharma Transport Company' }),
        ),
      ).includes('role');

    expect(accepts(PlanTier.BUSINESS, RoleName.FLEET_OWNER)).toBe(true);
    expect(accepts(PlanTier.BUSINESS, RoleName.MOBILITY_PROVIDER)).toBe(true);
    // A customer is on Free, not on Business.
    expect(accepts(PlanTier.BUSINESS, RoleName.CUSTOMER)).toBe(false);
    expect(accepts(PlanTier.FREE, RoleName.CUSTOMER)).toBe(true);
    expect(accepts(PlanTier.FREE, RoleName.FLEET_OWNER)).toBe(false);
    expect(accepts(PlanTier.PERSONAL, RoleName.MOBILITY_PROVIDER)).toBe(false);
  });

  it('asks only Business what kind of business it is', () => {
    expect(planAsksAccountType(PlanTier.BUSINESS)).toBe(true);
    expect(planAsksAccountType(PlanTier.PERSONAL)).toBe(false);
    expect(planAsksAccountType(PlanTier.FREE)).toBe(false);
  });

  it('resolves the organization each registration creates', () => {
    expect(registrationOrganizationType({ planTier: PlanTier.FREE })).toBe(
      OrganizationType.CUSTOMER,
    );
    expect(registrationOrganizationType({ planTier: PlanTier.PERSONAL })).toBe(
      OrganizationType.FLEET_OWNER,
    );
    expect(
      registrationOrganizationType({ planTier: PlanTier.BUSINESS, role: RoleName.SUPPLIER }),
    ).toBe(OrganizationType.SUPPLIER);

    // Business before the account type is chosen has no answer yet, and must
    // not be guessed at — guessing FLEET_OWNER is what priced suppliers for
    // trucks.
    expect(registrationOrganizationType({ planTier: PlanTier.BUSINESS })).toBeNull();
  });

  it('marks Personal and an individual Free account as one person’s seat', () => {
    expect(isIndividualSeatRegistration({ planTier: PlanTier.PERSONAL })).toBe(true);
    expect(isIndividualSeatRegistration({ planTier: PlanTier.FREE })).toBe(true);

    // A purchasing office that named its company is a business, and files a
    // business's documents.
    expect(
      isIndividualSeatRegistration({
        planTier: PlanTier.FREE,
        organizationName: 'Kumar Constructions',
      }),
    ).toBe(false);
    expect(isIndividualSeatRegistration({ planTier: PlanTier.BUSINESS })).toBe(false);
  });

  it('creates a Free account without asking it anything about vehicles', () => {
    const result = registerSchema.safeParse(registration({ planTier: PlanTier.FREE }));

    expect(result.success).toBe(true);
    if (result.success) {
      // No account type was demanded, and the role was implied.
      expect(registrationRole(result.data)).toBe(RoleName.CUSTOMER);
      expect(registrationRunsVehicles(result.data)).toBe(false);
      // The defaults are what "nothing ordered" looks like on the wire.
      expect(result.data.planVehicles).toBe(1);
      expect(result.data.planTrackers).toBe(0);
    }
  });

  it('refuses to sell vehicles or trackers to a Free account', () => {
    // Bug 1 and bug 2, at the boundary rather than in the form: a hand-built
    // request must not be able to buy what the plan cannot hold.
    const vehicles = registerSchema.safeParse(
      registration({ planTier: PlanTier.FREE, planVehicles: 9 }),
    );
    expect(vehicles.success).toBe(false);
    expect(issuePaths(vehicles)).toContain('planVehicles');

    const trackers = registerSchema.safeParse(
      registration({ planTier: PlanTier.FREE, planTrackers: 3, planVehicles: 3 }),
    );
    expect(trackers.success).toBe(false);
    expect(issuePaths(trackers)).toContain('planTrackers');
  });

  it('refuses to sell a supplier a tracker', () => {
    // Bug 2. A supplier is a paid account that owns no vehicle.
    const result = registerSchema.safeParse(
      registration({
        planTier: PlanTier.SUPPLIER,
        organizationName: 'Kumar Building Materials',
        planVehicles: 4,
        planTrackers: 4,
      }),
    );

    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain('planTrackers');
    expect(issuePaths(result)).toContain('planVehicles');
  });

  it('sells vehicles and trackers to the business types that run them', () => {
    for (const role of [RoleName.FLEET_OWNER, RoleName.MOBILITY_PROVIDER]) {
      const result = registerSchema.safeParse(
        registration({
          planTier: PlanTier.BUSINESS,
          role,
          organizationName: 'Sharma Transport Company',
          planVehicles: 9,
          planTrackers: 3,
        }),
      );
      expect(result.success).toBe(true);
      if (result.success) expect(registrationRunsVehicles(result.data)).toBe(true);
    }
  });

  it('still makes a Business registration say what kind of business it is', () => {
    const result = registerSchema.safeParse(registration({ planTier: PlanTier.BUSINESS }));
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain('role');
  });

  it('never asks an owner at registration whether they drive', () => {
    // An owner who drives one of their own vehicles says so when assigning it
    // ("Assign to yourself"), on Personal and Business alike — see
    // `selfDriverSchema`. Registration neither asks nor carries the answer.
    for (const input of [
      registration({ planTier: PlanTier.PERSONAL }),
      registration({
        planTier: PlanTier.BUSINESS,
        role: RoleName.FLEET_OWNER,
        organizationName: 'Sharma Transport Company',
      }),
    ]) {
      const result = registerSchema.safeParse({ ...input, driveMyself: true });
      expect(result.success).toBe(true);
      if (result.success) expect('driveMyself' in result.data).toBe(false);
    }
  });

  it('never asks a driver to buy a plan', () => {
    // Bug 8. A driver with an invite code is covered by their employer's
    // subscription, and one without sits in a seat of their own until they are.
    const result = registerSchema.safeParse(
      registration({ role: RoleName.DRIVER, licenseNumber: 'DL-1420-20100000000' }),
    );

    expect(result.success).toBe(true);
    if (result.success) expect(result.data.planTier).toBeUndefined();
  });

  it('lets a driver register without a licence and add it later', () => {
    // "I'll do it later": the licence arrives afterwards from the app, via
    // `addDriverLicenceSchema`. A blank answer is "not added", never "".
    for (const licenseNumber of [undefined, '', '   ']) {
      const result = registerSchema.safeParse(registration({ role: RoleName.DRIVER, licenseNumber }));

      expect(result.success).toBe(true);
      if (result.success) expect(result.data.licenseNumber).toBeUndefined();
    }
  });
});

describe('a driver adding their licence later', () => {
  it('trims and uppercases the number', () => {
    const result = addDriverLicenceSchema.safeParse({ licenseNumber: '  up32 2014 0012345 ' });

    expect(result.success).toBe(true);
    if (result.success) expect(result.data.licenseNumber).toBe('UP32 2014 0012345');
  });

  it('refuses a missing, blank, too short or too long number', () => {
    for (const payload of [
      {},
      { licenseNumber: '   ' },
      { licenseNumber: 'AB1' },
      { licenseNumber: 'A'.repeat(41) },
    ]) {
      expect(addDriverLicenceSchema.safeParse(payload).success).toBe(false);
    }
  });
});
