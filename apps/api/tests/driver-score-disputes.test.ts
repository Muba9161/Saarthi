import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  OrganizationType,
  PlanTier,
  RoleName,
  TripStatus,
  TruckType,
  cleanDrivingStreak,
  isDisputableScoreEvent,
  streakProgress,
} from '@saarthi/shared';
import { prisma } from '../src/database/prisma';
import {
  awardSafeTripBonus,
  cleanDrivingStreakFor,
} from '../src/modules/drivers/driver-safe-driving.service';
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

interface DisputeBody {
  id: string;
  status: string;
}

interface ScoreBody {
  categories: { SAFETY: number };
  recentEvents: { id: string; disputable: boolean; dispute: { status: string } | null }[];
  streak: { current: number; next: number | null };
}

describe('driver safety rules', () => {
  it('lets only measured deductions be disputed', () => {
    expect(isDisputableScoreEvent({ eventType: 'HARSH_BRAKING', points: -2 })).toBe(true);
    expect(isDisputableScoreEvent({ eventType: 'MANUAL_ADJUSTMENT', points: -5 })).toBe(false);
    expect(isDisputableScoreEvent({ eventType: 'DISPUTE_UPHELD', points: 2 })).toBe(false);
    // A reward is never disputed, whatever its type.
    expect(isDisputableScoreEvent({ eventType: 'HARSH_BRAKING', points: 0 })).toBe(false);
  });

  it('counts the streak back from the newest trip to the first unsafe one', () => {
    expect(cleanDrivingStreak([])).toBe(0);
    expect(cleanDrivingStreak([{ unsafe: false }, { unsafe: false }, { unsafe: true }])).toBe(2);
    expect(cleanDrivingStreak([{ unsafe: true }, { unsafe: false }])).toBe(0);
  });

  it('places the streak between milestones', () => {
    expect(streakProgress(0)).toMatchObject({
      milestones: [5, 10, 25, 50, 100],
      reached: [],
      next: 5,
      progressToNext: 0,
    });
    expect(streakProgress(7)).toMatchObject({ reached: [5], next: 10, progressToNext: 0.4 });
    expect(streakProgress(120)).toMatchObject({ next: null, progressToNext: 1 });
  });
});

describe('driver score disputes', () => {
  let fleet: TestOrganization;
  let otherFleet: TestOrganization;
  let owner: TestUser;
  let otherOwner: TestUser;
  let driver: TestUser;
  let otherDriver: TestUser;
  let truckId: string;

  beforeAll(async () => {
    await getApp();
  });

  afterAll(async () => {
    await closeApp();
  });

  beforeEach(async () => {
    await resetDatabase();
    fleet = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS);
    otherFleet = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS);
    owner = await createUser({ role: RoleName.FLEET_OWNER, organizationId: fleet.id });
    otherOwner = await createUser({ role: RoleName.FLEET_OWNER, organizationId: otherFleet.id });
    driver = await createUser({ role: RoleName.DRIVER, organizationId: fleet.id, driver: true });
    otherDriver = await createUser({
      role: RoleName.DRIVER,
      organizationId: fleet.id,
      driver: true,
    });
    const truck = await prisma.truck.create({
      data: {
        organizationId: fleet.id,
        registrationNumber: unique('UP32').toUpperCase().slice(-12),
        truckType: TruckType.OPEN_BODY,
        capacityTons: 20,
      },
    });
    truckId = truck.id;
  });

  async function deduction(
    driverId: string,
    overrides: { eventType?: string; points?: number; sourceType?: string; sourceId?: string } = {},
  ) {
    return prisma.driverScoreEvent.create({
      data: {
        driverId,
        eventType: (overrides.eventType ?? 'HARSH_BRAKING') as never,
        category: 'SAFETY',
        points: overrides.points ?? -2,
        reason: 'Harsh braking detected at -0.62 g.',
        sourceType: overrides.sourceType ?? 'TRACKING',
        sourceId: overrides.sourceId ?? null,
      },
    });
  }

  async function completedTrip(arrivedMinutesAgo: number) {
    return prisma.trip.create({
      data: {
        reference: unique('TRP-'),
        organizationId: fleet.id,
        truckId,
        driverId: driver.driverId!,
        status: TripStatus.COMPLETED,
        originAddress: 'Lucknow',
        originLatitude: 26.85,
        originLongitude: 80.95,
        destinationAddress: 'Kanpur',
        destinationLatitude: 26.45,
        destinationLongitude: 80.33,
        actualArrivalAt: new Date(Date.now() - arrivedMinutesAgo * 60_000),
        createdById: owner.id,
      },
    });
  }

  async function raise(user: TestUser, driverId: string, scoreEventId: string) {
    return request<DisputeBody>({
      method: 'POST',
      url: `/api/v1/drivers/${driverId}/score/disputes`,
      user,
      payload: { scoreEventId, reason: 'A cow stepped onto the road; I braked to avoid it.' },
    });
  }

  it('lets a driver dispute their own measured deduction once', async () => {
    const event = await deduction(driver.driverId!);

    const first = await raise(driver, driver.driverId!, event.id);
    expect(first.status).toBe(201);
    expect(first.body.data.status).toBe('PENDING');

    const again = await raise(driver, driver.driverId!, event.id);
    expect(again.status).toBe(409);

    const score = await request<ScoreBody>({
      method: 'GET',
      url: `/api/v1/drivers/${driver.driverId}/score`,
      user: driver,
    });
    const row = score.body.data.recentEvents.find((entry) => entry.id === event.id);
    expect(row?.dispute?.status).toBe('PENDING');
    expect(row?.disputable).toBe(false);
  });

  it('refuses disputes the driver has no standing to raise', async () => {
    const event = await deduction(driver.driverId!);
    const manual = await deduction(driver.driverId!, { eventType: 'MANUAL_ADJUSTMENT' });

    // Another driver, even naming the right driver id.
    expect((await raise(otherDriver, driver.driverId!, event.id)).status).toBe(403);
    // Another driver's event under their own id reads as missing.
    expect((await raise(otherDriver, otherDriver.driverId!, event.id)).status).toBe(404);
    // A manager deciding their own case.
    expect((await raise(owner, driver.driverId!, event.id)).status).toBe(403);
    // A person already decided a manual adjustment.
    expect((await raise(driver, driver.driverId!, manual.id)).status).toBe(422);
  });

  it('returns the points when a manager upholds the dispute', async () => {
    const event = await deduction(driver.driverId!);
    const dispute = await raise(driver, driver.driverId!, event.id);

    const queue = await request<{ items: { id: string }[] }>({
      method: 'GET',
      url: '/api/v1/drivers/score-disputes?status=PENDING',
      user: owner,
    });
    expect(queue.body.data.items.map((item) => item.id)).toEqual([dispute.body.data.id]);

    const decided = await request<DisputeBody>({
      method: 'POST',
      url: `/api/v1/drivers/score-disputes/${dispute.body.data.id}/decision`,
      user: owner,
      payload: { decision: 'ACCEPTED' },
    });
    expect(decided.status).toBe(200);
    expect(decided.body.data.status).toBe('ACCEPTED');

    const reversal = await prisma.driverScoreEvent.findFirst({
      where: { driverId: driver.driverId!, eventType: 'DISPUTE_UPHELD' },
    });
    expect(reversal?.points).toBe(2);

    const score = await request<ScoreBody>({
      method: 'GET',
      url: `/api/v1/drivers/${driver.driverId}/score`,
      user: driver,
    });
    // Baseline 75, minus 2, plus the 2 returned.
    expect(score.body.data.categories.SAFETY).toBe(75);

    // Deciding twice cannot return the points twice.
    const twice = await request({
      method: 'POST',
      url: `/api/v1/drivers/score-disputes/${dispute.body.data.id}/decision`,
      user: owner,
      payload: { decision: 'ACCEPTED' },
    });
    expect(twice.status).toBe(409);
    expect(
      await prisma.driverScoreEvent.count({
        where: { driverId: driver.driverId!, eventType: 'DISPUTE_UPHELD' },
      }),
    ).toBe(1);
  });

  it('owes the driver a reason when the dispute is rejected', async () => {
    const event = await deduction(driver.driverId!);
    const dispute = await raise(driver, driver.driverId!, event.id);
    const url = `/api/v1/drivers/score-disputes/${dispute.body.data.id}/decision`;

    const bare = await request({
      method: 'POST',
      url,
      user: owner,
      payload: { decision: 'REJECTED' },
    });
    expect(bare.status).toBe(400);

    const rejected = await request<DisputeBody>({
      method: 'POST',
      url,
      user: owner,
      payload: { decision: 'REJECTED', note: 'The dashcam shows a clear road ahead.' },
    });
    expect(rejected.body.data.status).toBe('REJECTED');
    expect(await prisma.driverScoreEvent.count({ where: { eventType: 'DISPUTE_UPHELD' } })).toBe(0);
  });

  it('keeps another fleet out of the dispute queue', async () => {
    const event = await deduction(driver.driverId!);
    const dispute = await raise(driver, driver.driverId!, event.id);

    const queue = await request<{ items: unknown[] }>({
      method: 'GET',
      url: '/api/v1/drivers/score-disputes',
      user: otherOwner,
    });
    expect(queue.body.data.items).toHaveLength(0);

    const decided = await request({
      method: 'POST',
      url: `/api/v1/drivers/score-disputes/${dispute.body.data.id}/decision`,
      user: otherOwner,
      payload: { decision: 'ACCEPTED' },
    });
    expect([403, 404]).toContain(decided.status);
    // The driver cannot decide their own dispute either.
    const self = await request({
      method: 'POST',
      url: `/api/v1/drivers/score-disputes/${dispute.body.data.id}/decision`,
      user: driver,
      payload: { decision: 'ACCEPTED' },
    });
    expect(self.status).toBe(403);
  });

  it('breaks the streak at an unsafe trip and restores it when the dispute is upheld', async () => {
    await completedTrip(300);
    const unsafeTrip = await completedTrip(200);
    await completedTrip(100);
    await completedTrip(10);
    const event = await deduction(driver.driverId!, {
      eventType: 'SPEED_VIOLATION',
      points: -5,
      sourceType: 'TRIP',
      sourceId: unsafeTrip.id,
    });

    expect(await cleanDrivingStreakFor(driver.driverId!)).toBe(2);

    const dispute = await raise(driver, driver.driverId!, event.id);
    await request({
      method: 'POST',
      url: `/api/v1/drivers/score-disputes/${dispute.body.data.id}/decision`,
      user: owner,
      payload: { decision: 'ACCEPTED' },
    });

    expect(await cleanDrivingStreakFor(driver.driverId!)).toBe(4);
  });

  it('pays the safe-trip bonus once, and only for a monitored clean trip', async () => {
    const device = await prisma.hardwareDevice.create({
      data: {
        organizationId: fleet.id,
        deviceIdentifier: unique('SAARTHI-SAFE-'),
        provider: 'MOBILE',
        serialNumber: unique('SN'),
        secretHash: 'not-used-by-these-tests',
      },
    });
    const unmonitored = await completedTrip(60);
    const monitored = await completedTrip(30);
    await prisma.telemetryReading.create({
      data: {
        deviceId: device.id,
        vehicleId: truckId,
        organizationId: fleet.id,
        tripId: monitored.id,
        recordedAt: new Date(),
        receivedAt: new Date(),
        simulated: false,
      },
    });

    expect(await awardSafeTripBonus(unmonitored, driver.driverId!)).toBe(false);
    expect(await awardSafeTripBonus(monitored, driver.driverId!)).toBe(true);
    expect(await awardSafeTripBonus(monitored, driver.driverId!)).toBe(false);

    const unsafe = await completedTrip(5);
    await prisma.telemetryReading.create({
      data: {
        deviceId: device.id,
        vehicleId: truckId,
        organizationId: fleet.id,
        tripId: unsafe.id,
        recordedAt: new Date(),
        receivedAt: new Date(),
        simulated: false,
      },
    });
    await deduction(driver.driverId!, { sourceType: 'TRIP', sourceId: unsafe.id });
    expect(await awardSafeTripBonus(unsafe, driver.driverId!)).toBe(false);
  });
});
