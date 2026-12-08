import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AlertSeverity,
  DeviceCommandType,
  EVENT_CLIP,
  OrganizationType,
  PlanTier,
  RoleName,
  SafetyClipStatus,
  TelemetryAlertType,
  TruckType,
} from '@saarthi/shared';
import { prisma } from '../src/database/prisma';
import { storageProvider } from '../src/providers/storage';
import {
  requestSafetyClips,
  runSafetyClipSweep,
} from '../src/modules/telemetry/safety-clip.service';
import {
  closeApp,
  createOrganization,
  createUser,
  getApp,
  multipart,
  request,
  requestRaw,
  resetDatabase,
  unique,
  type TestOrganization,
  type TestUser,
} from './helpers';

/**
 * Safety clips: a harsh brake asks the road camera for the seconds around it,
 * the camera uploads them, and the fleet watches them from the alert.
 *
 * Most of what is asserted is what must not happen: a clip from a device that
 * was not asked, a file that is not a video, a second upload over the first,
 * another fleet watching, and footage outliving its retention.
 */

/** The smallest bytes that sniff as an MP4: a `ftyp` box at byte 4. */
function sampleMp4(sizeBytes = 2048): Buffer {
  const head = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom', 'latin1')]);
  return Buffer.concat([head, Buffer.alloc(sizeBytes - head.length, 0x20)]);
}

function deviceAuth(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}

describe('Safety clips', () => {
  let fleet: TestOrganization;
  let owner: TestUser;
  let vehicleId: string;
  let plate = 0;

  beforeAll(async () => {
    await getApp();
  });

  afterAll(async () => {
    await closeApp();
  });

  beforeEach(async () => {
    await resetDatabase();
    fleet = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS, {
      trackers: 25,
    });
    owner = await createUser({ role: RoleName.FLEET_OWNER, organizationId: fleet.id });
    vehicleId = await makeVehicle(fleet.id);
  });

  async function makeVehicle(organizationId: string): Promise<string> {
    plate += 1;
    const truck = await prisma.truck.create({
      data: {
        organizationId,
        registrationNumber: `MH12SC${String(plate).padStart(4, '0')}`,
        truckType: TruckType.TIPPER,
        capacityTons: 25,
      },
    });
    return truck.id;
  }

  /** A phone running the Saarthi Device app, enrolled and paired to the vehicle as a fleet does it. */
  async function pairCamera(
    user: TestUser,
    toVehicle: string,
  ): Promise<{ deviceId: string; token: string }> {
    const enrolled = await request<{ token: { accessToken: string } }>({
      method: 'POST',
      url: '/api/v1/device-gateway/enroll',
      payload: {
        installationId: unique('install-0000000000000000'),
        platform: 'ANDROID',
        deviceModel: 'Pixel 7a',
        osVersion: '14',
        appVersion: '1.0.0',
      },
    });
    expect(enrolled.status).toBe(201);

    const issued = await request<{ token: string }>({
      method: 'POST',
      url: `/api/v1/fleet/vehicles/${toVehicle}/pairing-token`,
      user,
      payload: { deviceType: 'MOBILE_TEST_DEVICE' },
    });
    const paired = await request<{
      identity: { deviceId: string };
      token: { accessToken: string };
    }>({
      method: 'POST',
      url: '/api/v1/device-gateway/pair',
      headers: deviceAuth(enrolled.body.data.token.accessToken),
      payload: { token: issued.body.data.token },
    });
    expect(paired.status).toBe(201);
    return {
      deviceId: paired.body.data.identity.deviceId,
      token: paired.body.data.token.accessToken,
    };
  }

  async function raiseAlert(type: TelemetryAlertType = TelemetryAlertType.HARSH_BRAKING) {
    return prisma.telemetryAlert.create({
      data: {
        organizationId: fleet.id,
        vehicleId,
        type,
        severity: AlertSeverity.WARNING,
        message: 'Harsh braking detected at -0.62 g.',
        occurredAt: new Date(),
      },
    });
  }

  function upload(token: string, clipId: string, content: Buffer, durationMs = '20000') {
    const body = multipart(
      { durationMs },
      {
        fieldName: 'clip',
        fileName: 'clip.mp4',
        contentType: 'video/mp4',
        content,
      },
    );
    return request<{ status: string; sizeBytes: number; durationMs: number | null }>({
      method: 'POST',
      url: `/api/v1/device-gateway/clips/${clipId}`,
      headers: { ...deviceAuth(token), ...body.headers },
      payload: body.payload,
    });
  }

  async function onlyClip() {
    return prisma.safetyEventClip.findFirstOrThrow({ where: { vehicleId } });
  }

  it('asks the road camera for the seconds around a harsh brake', async () => {
    const camera = await pairCamera(owner, vehicleId);
    const alert = await raiseAlert();

    expect(await requestSafetyClips(alert)).toBe(1);

    const clip = await onlyClip();
    expect(clip.status).toBe(SafetyClipStatus.REQUESTED);
    expect(clip.deviceId).toBe(camera.deviceId);
    expect(clip.windowEnd.getTime() - clip.windowStart.getTime()).toBe(
      (EVENT_CLIP.beforeSeconds + EVENT_CLIP.afterSeconds) * 1000,
    );

    const commands = await request<Array<{ type: string; payload: Record<string, unknown> }>>({
      method: 'GET',
      url: '/api/v1/device-gateway/commands',
      headers: deviceAuth(camera.token),
    });
    const capture = commands.body.data.find((c) => c.type === DeviceCommandType.CAPTURE_EVENT_CLIP);
    expect(capture?.payload).toMatchObject({ clipId: clip.id, channel: 1 });
  });

  it('asks nothing for an alert that is a state rather than a moment', async () => {
    await pairCamera(owner, vehicleId);
    expect(await requestSafetyClips(await raiseAlert(TelemetryAlertType.OVERSPEED))).toBe(0);
    expect(await prisma.safetyEventClip.count()).toBe(0);
  });

  it('asks nothing of a vehicle with no Saarthi camera', async () => {
    expect(await requestSafetyClips(await raiseAlert())).toBe(0);
  });

  it('asks nothing of a Terminal or a driver phone, which keep no rolling recording', async () => {
    const camera = await pairCamera(owner, vehicleId);
    await prisma.hardwareDevice.update({
      where: { id: camera.deviceId },
      data: { deviceType: 'VEHICLE_TERMINAL' },
    });
    expect(await requestSafetyClips(await raiseAlert())).toBe(0);
  });

  it('keeps the clip and lets the fleet watch it from the alert', async () => {
    const camera = await pairCamera(owner, vehicleId);
    const alert = await raiseAlert();
    await requestSafetyClips(alert);
    const clip = await onlyClip();
    const video = sampleMp4();

    const uploaded = await upload(camera.token, clip.id, video);
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.data).toMatchObject({
      status: SafetyClipStatus.UPLOADED,
      sizeBytes: video.length,
      durationMs: 20000,
    });

    const listed = await request<{ items: Array<{ id: string; clip: { status: string } | null }> }>(
      {
        method: 'GET',
        url: '/api/v1/telemetry/alerts',
        user: owner,
      },
    );
    expect(listed.body.data.items.find((a) => a.id === alert.id)?.clip?.status).toBe(
      SafetyClipStatus.UPLOADED,
    );

    const watched = await requestRaw({
      method: 'GET',
      url: `/api/v1/telemetry/alerts/${alert.id}/clip`,
      user: owner,
    });
    expect(watched.status).toBe(200);
    expect(watched.headers['content-type']).toBe('video/mp4');
    expect(watched.headers['cache-control']).toBe('private, no-store');
    expect(watched.body.equals(video)).toBe(true);
  });

  it('refuses a file that is not a video, and a second upload over the first', async () => {
    const camera = await pairCamera(owner, vehicleId);
    await requestSafetyClips(await raiseAlert());
    const clip = await onlyClip();

    const notVideo = await upload(
      camera.token,
      clip.id,
      Buffer.from('%PDF-1.7 not a video at all'),
    );
    expect(notVideo.status).toBe(400);
    expect((await onlyClip()).status).toBe(SafetyClipStatus.REQUESTED);

    expect((await upload(camera.token, clip.id, sampleMp4())).status).toBe(200);
    expect((await upload(camera.token, clip.id, sampleMp4(4096))).status).toBe(409);
    expect((await onlyClip()).sizeBytes).toBe(2048);
  });

  it('accepts a clip only from the device it was asked of', async () => {
    await pairCamera(owner, vehicleId);
    await requestSafetyClips(await raiseAlert());
    const clip = await onlyClip();

    const otherVehicle = await makeVehicle(fleet.id);
    const stranger = await pairCamera(owner, otherVehicle);
    expect((await upload(stranger.token, clip.id, sampleMp4())).status).toBe(404);
    expect((await onlyClip()).status).toBe(SafetyClipStatus.REQUESTED);
  });

  it('keeps another fleet, and a driver who was not driving, away from the video', async () => {
    const camera = await pairCamera(owner, vehicleId);
    const alert = await raiseAlert();
    await requestSafetyClips(alert);
    await upload(camera.token, (await onlyClip()).id, sampleMp4());

    const otherFleet = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS);
    const outsider = await createUser({
      role: RoleName.FLEET_OWNER,
      organizationId: otherFleet.id,
    });
    const driver = await createUser({
      role: RoleName.DRIVER,
      organizationId: fleet.id,
      driver: true,
    });

    // Another fleet is told the alert does not exist, so ids cannot be probed.
    const fromOutside = await requestRaw({
      method: 'GET',
      url: `/api/v1/telemetry/alerts/${alert.id}/clip`,
      user: outsider,
    });
    expect(fromOutside.status).toBe(404);
    // A driver may not read the fleet's alerts at all.
    const fromDriver = await requestRaw({
      method: 'GET',
      url: `/api/v1/telemetry/alerts/${alert.id}/clip`,
      user: driver,
    });
    expect([403, 404]).toContain(fromDriver.status);
  });

  it('records a camera that had nothing to give', async () => {
    const camera = await pairCamera(owner, vehicleId);
    await requestSafetyClips(await raiseAlert());
    const clip = await onlyClip();

    const answered = await request({
      method: 'POST',
      url: `/api/v1/device-gateway/clips/${clip.id}/unavailable`,
      headers: deviceAuth(camera.token),
      payload: { reason: 'The camera was in use for live view.' },
    });
    expect(answered.status).toBe(200);
    const stored = await onlyClip();
    expect(stored.status).toBe(SafetyClipStatus.UNAVAILABLE);
    expect(stored.reason).toBe('The camera was in use for live view.');
  });

  it('lapses unanswered requests and deletes video past its retention', async () => {
    const camera = await pairCamera(owner, vehicleId);
    await requestSafetyClips(await raiseAlert());
    await requestSafetyClips(await raiseAlert());
    const [kept, unanswered] = await prisma.safetyEventClip.findMany({
      orderBy: { requestedAt: 'asc' },
    });
    await upload(camera.token, kept!.id, sampleMp4());
    const storageKey = (await prisma.safetyEventClip.findUniqueOrThrow({ where: { id: kept!.id } }))
      .storageKey!;

    // Nothing is due yet.
    expect(await runSafetyClipSweep()).toEqual({ expired: 0, purged: 0 });

    const later = new Date(Date.now() + 400 * 86_400_000);
    expect(await runSafetyClipSweep(later)).toEqual({ expired: 1, purged: 1 });

    const purged = await prisma.safetyEventClip.findUniqueOrThrow({ where: { id: kept!.id } });
    expect(purged.status).toBe(SafetyClipStatus.PURGED);
    expect(purged.storageKey).toBeNull();
    expect(await storageProvider.exists(storageKey)).toBe(false);
    expect(
      (await prisma.safetyEventClip.findUniqueOrThrow({ where: { id: unanswered!.id } })).status,
    ).toBe(SafetyClipStatus.EXPIRED);
  });

  it('does not let a person issue a clip capture by hand', async () => {
    const camera = await pairCamera(owner, vehicleId);
    const admin = await createUser({ role: RoleName.PLATFORM_ADMIN, organizationId: fleet.id });
    const issued = await request({
      method: 'POST',
      url: `/api/v1/devices/${camera.deviceId}/commands`,
      user: admin,
      payload: { type: DeviceCommandType.CAPTURE_EVENT_CLIP, payload: {} },
    });
    expect(issued.status).toBeGreaterThanOrEqual(400);
    expect(issued.status).toBeLessThan(500);
  });
});
