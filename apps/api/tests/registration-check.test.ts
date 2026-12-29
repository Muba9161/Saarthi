import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PlanTier, RoleName, type RegistrationCheckResult } from '@saarthi/shared';
import { prisma } from '../src/database/prisma';
import {
  TEST_PASSWORD,
  closeApp,
  getApp,
  request,
  resetDatabase,
  unique,
  uniquePhone,
} from './helpers';

/**
 * The live registration checks: what the form is told about an answer while it
 * is still being filled in has to be what registering would say about it.
 */

async function register(overrides: Record<string, unknown>) {
  const payload = {
    firstName: 'Meera',
    lastName: 'Iyer',
    email: `${unique('live-check')}@test.local`,
    phone: uniquePhone(),
    password: TEST_PASSWORD,
    acceptedTerms: true,
    ...overrides,
  };
  const { status, body } = await request({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload,
  });
  return { status, body, payload };
}

async function check(payload: Record<string, unknown>) {
  const { status, body } = await request<RegistrationCheckResult>({
    method: 'POST',
    url: '/api/v1/auth/register/check',
    payload,
  });
  return { status, body, problems: body.data?.problems };
}

describe('Live registration checks', () => {
  beforeAll(async () => {
    await resetDatabase();
    await getApp();
  });

  afterAll(async () => {
    await closeApp();
  });

  it('finds nothing wrong with an address and a number nobody has used', async () => {
    const { status, problems } = await check({
      email: `${unique('fresh')}@test.local`,
      phone: uniquePhone(),
    });
    expect(status).toBe(200);
    expect(problems).toEqual({});
  });

  it('reports a taken address and number, however they are written', async () => {
    const taken = await register({ role: RoleName.CUSTOMER, planTier: PlanTier.FREE });
    expect(taken.status).toBe(201);

    const { problems } = await check({
      email: ` ${taken.payload.email.toUpperCase()} `,
      phone: taken.payload.phone.replace('+91', ''),
    });
    expect(problems).toEqual({
      email: 'An account already exists for this email address.',
      phone: 'An account already exists for this mobile number.',
    });

    // The same words registering itself would refuse with.
    const again = await register({
      role: RoleName.CUSTOMER,
      planTier: PlanTier.FREE,
      phone: taken.payload.phone,
    });
    expect(again.status).toBe(409);
    expect(again.body.error?.message).toBe(problems.phone);
  });

  it('judges a fleet code, and a licence only within that fleet', async () => {
    const owner = await register({
      role: RoleName.FLEET_OWNER,
      planTier: PlanTier.BUSINESS,
      organizationName: 'Iyer Roadways',
    });
    expect(owner.status).toBe(201);
    const fleet = await prisma.organization.findFirstOrThrow({ where: { name: 'Iyer Roadways' } });
    const licenseNumber = 'DL-1420-20100000001';
    const driver = await register({
      role: RoleName.DRIVER,
      fleetInviteCode: fleet.inviteCode,
      licenseNumber,
    });
    expect(driver.status).toBe(201);

    expect((await check({ fleetInviteCode: fleet.inviteCode })).problems).toEqual({});
    expect((await check({ fleetInviteCode: 'SR-NOPE99', licenseNumber })).problems).toEqual({
      fleetInviteCode: 'That fleet invite code is not valid.',
    });
    expect(
      (await check({ fleetInviteCode: fleet.inviteCode, licenseNumber })).problems,
    ).toHaveProperty('licenseNumber');
    // On its own a licence says nothing, so nothing is said about whose it is.
    expect((await check({ licenseNumber })).problems).toEqual({});
  });

  it('refuses a malformed question and tells nothing beyond the problem', async () => {
    expect((await check({ email: 'not-an-email' })).status).toBe(400);
    const { body } = await check({ email: `${unique('shape')}@test.local` });
    expect(Object.keys(body.data)).toEqual(['problems']);
  });
});
