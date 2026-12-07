import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OrganizationType, PlanTier, RoleName, ScoreDisputeStatus } from '@saarthi/shared';
import { prisma } from '../src/database/prisma';
import {
  closeApp,
  createOrganization,
  createUser,
  getApp,
  request,
  resetDatabase,
  type TestOrganization,
  type TestUser,
} from './helpers';
import {
  createFleetVehicle,
  pairDriverPhone,
  signOnDriver,
  terminalAuth,
} from './terminal-fixtures';

/**
 * My score in the driver app: the signed-on driver's score, streak and badges,
 * and disputing a deduction from the phone. Only the driver's own paired phone
 * is answered; a shared terminal in the cab is not anybody's to read a score on.
 */
describe('Terminal: my score', () => {
  let fleet: TestOrganization;
  let owner: TestUser;
  let driver: TestUser;
  let vehicle: { id: string; registration: string };

  beforeAll(async () => {
    await getApp();
  });

  afterAll(async () => {
    await closeApp();
  });

  beforeEach(async () => {
    await resetDatabase();
    fleet = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS);
    owner = await createUser({ role: RoleName.FLEET_OWNER, organizationId: fleet.id });
    driver = await createUser({ role: RoleName.DRIVER, organizationId: fleet.id, driver: true });
    vehicle = await createFleetVehicle(fleet.id);
  });

  function deduction() {
    return prisma.driverScoreEvent.create({
      data: {
        driverId: driver.driverId!,
        eventType: 'SPEED_VIOLATION',
        category: 'SAFETY',
        points: -5,
        reason: 'Overspeeding at 92 km/h.',
        sourceType: 'TRACKING',
      },
    });
  }

  it("shows the driver's own score, streak and badges on their phone", async () => {
    const token = await pairDriverPhone(owner, driver, vehicle);
    const event = await deduction();

    const response = await request<{
      score: {
        overall: number;
        streak: { current: number; milestones: number[] };
        recentEvents: Array<{ id: string; disputable: boolean; dispute: unknown }>;
      };
      achievements: Array<{ code: string; name: string; tier: string; earned: boolean }>;
    }>({
      method: 'GET',
      url: '/api/v1/device-gateway/terminal/score',
      headers: terminalAuth(token),
    });

    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const { score, achievements } = response.body.data;
    expect(score.streak).toMatchObject({ current: 0, milestones: [5, 10, 25, 50, 100] });
    expect(score.recentEvents.find((row) => row.id === event.id)).toMatchObject({
      disputable: true,
      dispute: null,
    });
    expect(achievements.length).toBeGreaterThan(0);
    expect(achievements[0]).toEqual(
      expect.objectContaining({ name: expect.any(String), tier: expect.any(String) }),
    );
  });

  it('lets the driver dispute a deduction from the phone, once', async () => {
    const token = await pairDriverPhone(owner, driver, vehicle);
    const event = await deduction();

    const raise = () =>
      request<{ id: string; status: string }>({
        method: 'POST',
        url: '/api/v1/device-gateway/terminal/score/disputes',
        headers: terminalAuth(token),
        payload: {
          scoreEventId: event.id,
          reason: 'The limit on that road was raised to 100 last month.',
        },
      });

    const first = await raise();
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    expect(first.body.data.status).toBe(ScoreDisputeStatus.PENDING);
    expect((await raise()).status).toBe(409);

    const tooShort = await request({
      method: 'POST',
      url: '/api/v1/device-gateway/terminal/score/disputes',
      headers: terminalAuth(token),
      payload: { scoreEventId: event.id, reason: 'wrong' },
    });
    expect(tooShort.status).toBe(400);
  });

  it('refuses a shared terminal, which belongs to no driver', async () => {
    const terminal = await signOnDriver(owner, driver, vehicle.id);

    const read = await request({
      method: 'GET',
      url: '/api/v1/device-gateway/terminal/score',
      headers: terminalAuth(terminal.token),
    });
    expect(read.status).toBe(403);

    const event = await deduction();
    const raise = await request({
      method: 'POST',
      url: '/api/v1/device-gateway/terminal/score/disputes',
      headers: terminalAuth(terminal.token),
      payload: { scoreEventId: event.id, reason: 'Somebody else is trying this from the cab.' },
    });
    expect(raise.status).toBe(403);
    expect(await prisma.driverScoreDispute.count()).toBe(0);
  });

  it('answers nobody without a device token', async () => {
    const response = await request({ method: 'GET', url: '/api/v1/device-gateway/terminal/score' });
    expect(response.status).toBe(401);
  });
});
