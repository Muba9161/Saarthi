import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Feature, OrganizationType, PlanTier, RoleName, TruckType } from '@saarthi/shared';
import { prisma } from '../src/database/prisma';
import { config } from '../src/config/env';
import {
  invalidateEntitlements,
  resolveSubscription,
} from '../src/modules/subscriptions/entitlements.service';
import {
  closeApp,
  createOrganization,
  createUser,
  getApp,
  request,
  resetDatabase,
  unique,
  type TestOrganization,
  type TestUser,
} from './helpers';

/**
 * A platform admin working inside a customer's organization, which is how
 * Saarthi's staff register and fit an ESP32-CAM for a customer, and the
 * switch that grants the tracker capabilities while fitted hardware is
 * trialled without a tracker.
 */

interface SwitchResult {
  accessToken: string;
  session: { organization: { id: string; membershipRole: string } | null };
}

function switchTo(user: TestUser, organizationId: string) {
  return request<SwitchResult>({
    method: 'POST',
    url: '/api/v1/auth/switch-organization',
    user,
    payload: { organizationId },
  });
}

function registerEsp32(admin: TestUser) {
  return request<{ device: { id: string } }>({
    method: 'POST',
    url: '/api/v1/devices',
    user: admin,
    payload: {
      deviceIdentifier: unique('ESP32CAM-').toUpperCase().slice(0, 24),
      provider: 'ESP32_CAM',
      deviceType: 'DASHCAM',
      serialNumber: unique('SN-'),
    },
  });
}

describe('platform admin working inside an organization', () => {
  let customer: TestOrganization;
  let admin: TestUser;

  beforeAll(async () => {
    await getApp();
  });

  afterAll(async () => {
    await closeApp();
  });

  beforeEach(async () => {
    await resetDatabase();
    customer = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS);
    await createUser({ role: RoleName.FLEET_OWNER, organizationId: customer.id });
    admin = await createUser({ role: RoleName.PLATFORM_ADMIN });
  });

  it('enters an organization it is not a member of, as its account holder', async () => {
    const response = await switchTo(admin, customer.id);

    expect(response.status).toBe(200);
    expect(response.body.data.session.organization).toMatchObject({
      id: customer.id,
      membershipRole: RoleName.FLEET_OWNER,
    });

    const me = await request<{ organization: { id: string } | null }>({
      method: 'GET',
      url: '/api/v1/auth/me',
      user: admin,
    });
    expect(me.body.data.organization?.id).toBe(customer.id);
  });

  it('records the entry in the audit log against that organization', async () => {
    await switchTo(admin, customer.id);

    const entries = await prisma.auditLog.findMany({
      where: { action: 'organization.entered_by_admin', organizationId: customer.id },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]?.actorUserId).toBe(admin.id);
  });

  it("registers an ESP32-CAM in the customer's organization and fits it to their vehicle", async () => {
    customer = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS, {
      trackers: 1,
    });
    await createUser({ role: RoleName.FLEET_OWNER, organizationId: customer.id });
    await switchTo(admin, customer.id);
    const truck = await prisma.truck.create({
      data: {
        organizationId: customer.id,
        registrationNumber: unique('DL01').toUpperCase().slice(0, 12),
        truckType: TruckType.TIPPER,
        capacityTons: 25,
      },
    });

    const registered = await registerEsp32(admin);
    expect(registered.status).toBe(201);
    const device = await prisma.hardwareDevice.findUniqueOrThrow({
      where: { id: registered.body.data.device.id },
    });
    expect(device.organizationId).toBe(customer.id);

    const assigned = await request({
      method: 'POST',
      url: `/api/v1/devices/${device.id}/assign`,
      user: admin,
      payload: { vehicleId: truck.id },
    });
    expect(assigned.status).toBeLessThan(300);
  });

  it('refuses a member of another organization', async () => {
    const other = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS);
    const outsider = await createUser({ role: RoleName.FLEET_OWNER, organizationId: other.id });

    const response = await switchTo(outsider, customer.id);

    expect(response.status).toBe(403);
    const entries = await prisma.auditLog.count({
      where: { action: 'organization.entered_by_admin' },
    });
    expect(entries).toBe(0);
  });

  it('refuses an organization that does not exist or is archived', async () => {
    expect((await switchTo(admin, '00000000-0000-4000-8000-000000000000')).status).toBe(403);

    await prisma.organization.update({
      where: { id: customer.id },
      data: { archivedAt: new Date() },
    });
    expect((await switchTo(admin, customer.id)).status).toBe(403);
  });

  it('finds organizations by name for the switcher', async () => {
    const response = await request<{ items: { id: string }[] }>({
      method: 'GET',
      url: `/api/v1/admin/organizations?search=${encodeURIComponent(customer.name)}`,
      user: admin,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.items.map((organization) => organization.id)).toEqual([customer.id]);
  });
});

describe('tracker capabilities without a tracker', () => {
  const subscription = config.subscription as { trackerFeaturesWithoutTracker: boolean };
  const original = subscription.trackerFeaturesWithoutTracker;
  let organizationId: string;
  let admin: TestUser;

  beforeAll(async () => {
    await getApp();
  });

  afterAll(async () => {
    await closeApp();
  });

  beforeEach(async () => {
    await resetDatabase();
    organizationId = (await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS)).id;
    await createUser({ role: RoleName.FLEET_OWNER, organizationId });
    admin = await createUser({ role: RoleName.PLATFORM_ADMIN });
  });

  async function registerInOrganization() {
    invalidateEntitlements(organizationId);
    await switchTo(admin, organizationId);
    return registerEsp32(admin);
  }

  afterEach(() => {
    subscription.trackerFeaturesWithoutTracker = original;
    invalidateEntitlements();
  });

  it('are sold with the tracker by default', async () => {
    subscription.trackerFeaturesWithoutTracker = false;
    invalidateEntitlements(organizationId);

    const { features } = await resolveSubscription(organizationId);

    expect(features).not.toContain(Feature.TELEMETRY_LIVE);
    expect(features).not.toContain(Feature.HARDWARE_CONNECTIVITY);
    expect((await registerInOrganization()).body.error?.code).toBe('PLAN_LIMIT_REACHED');
  });

  it('come with every active plan when switched on', async () => {
    subscription.trackerFeaturesWithoutTracker = true;
    invalidateEntitlements(organizationId);

    const { features } = await resolveSubscription(organizationId);

    expect(features).toEqual(
      expect.arrayContaining([
        Feature.HARDWARE_CONNECTIVITY,
        Feature.TELEMETRY_LIVE,
        Feature.TELEMETRY_HISTORY,
        Feature.TELEMETRY_INTELLIGENCE,
      ]),
    );
    expect((await registerInOrganization()).status).toBe(201);
  });

  it('stay off on a lapsed plan even when switched on', async () => {
    subscription.trackerFeaturesWithoutTracker = true;
    await prisma.subscription.updateMany({
      where: { organizationId },
      data: { status: 'EXPIRED', endsAt: new Date(Date.now() - 86_400_000) },
    });
    invalidateEntitlements(organizationId);

    const { features } = await resolveSubscription(organizationId);

    expect(features).not.toContain(Feature.TELEMETRY_LIVE);
  });
});
