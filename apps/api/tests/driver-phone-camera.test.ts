import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DeviceCommandStatus,
  DeviceCommandType,
  OrganizationType,
  PlanTier,
  RoleName,
  TerminalSessionStatus,
  TruckType,
} from '@saarthi/shared';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/database/prisma';
import { videoProvider } from '../src/providers/video';
import { invalidateEntitlements } from '../src/modules/subscriptions/entitlements.service';
import {
  keepStreamSessionAlive,
  runStreamSessionSweep,
  startPublishing,
} from '../src/modules/devices/camera.service';
import {
  authHeaders,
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
 * A driver's phone as a camera the owner starts.
 *
 * The rules under test are Sir's: the phone streams only during its driver's
 * approved shift, and the owner (anyone who may control the vehicle's devices)
 * starts it by opening the camera. Stopping when the last viewer leaves is what
 * keeps a phone from spending the driver's data on a stream nobody watches.
 */
describe('Driver phone camera', () => {
  let fleet: TestOrganization;
  let owner: TestUser;
  let driver: TestUser;
  let vehicleId: string;
  let device: { id: string; deviceIdentifier: string; organizationId: string };
  let cameraId: string;

  beforeAll(async () => {
    await getApp();
    // Whatever the local .env selects, these tests need a gateway that issues
    // real (non-simulated) tickets, and must never reach one.
    const provider = videoProvider as unknown as Record<string, unknown>;
    provider.supportsLive = true;
    provider.supportsPublishing = true;
    vi.spyOn(videoProvider, 'issueTicket').mockImplementation(async (input) => ({
      gatewayUrl: `https://video.test/${input.cameraId}/whep`,
      token: 'watch-ticket',
      protocol: 'webrtc',
      expiresAt: new Date(Date.now() + 120_000).toISOString(),
      iceServers: [],
      simulated: false,
    }));
    vi.spyOn(videoProvider, 'issuePublishTicket').mockImplementation(async (input) => ({
      ingestUrl: `https://video.test/${input.cameraId}/whip`,
      token: 'publish-ticket',
      protocol: 'whip',
      expiresAt: new Date(Date.now() + 120_000).toISOString(),
      iceServers: [],
      constraints: { maxWidth: 1280, maxHeight: 720, maxFrameRate: 15, maxBitrateKbps: 1500 },
      simulated: false,
    }));
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await closeApp();
  });

  beforeEach(async () => {
    await resetDatabase();

    fleet = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS, {
      trackers: 5,
    });
    owner = await createUser({ role: RoleName.FLEET_OWNER, organizationId: fleet.id });
    driver = await createUser({ role: RoleName.DRIVER, organizationId: fleet.id, driver: true });

    const truck = await prisma.truck.create({
      data: {
        organizationId: fleet.id,
        registrationNumber: unique('UP32').toUpperCase().slice(0, 10),
        truckType: TruckType.TIPPER,
        capacityTons: 25,
      },
    });
    vehicleId = truck.id;

    const row = await prisma.hardwareDevice.create({
      data: {
        organizationId: fleet.id,
        deviceIdentifier: unique('PHN-').toUpperCase().slice(0, 16),
        provider: 'MOBILE',
        deviceType: 'VEHICLE_TERMINAL',
        role: 'TELEMETRY',
        serialNumber: unique('SN-'),
        secretHash: await bcrypt.hash('device-secret', 4),
        status: 'ACTIVE',
        supportedMetrics: [],
        observedMetrics: [],
      },
    });
    device = { id: row.id, deviceIdentifier: row.deviceIdentifier, organizationId: fleet.id };

    const camera = await prisma.deviceCamera.create({
      data: {
        deviceId: row.id,
        organizationId: fleet.id,
        channel: 1,
        position: 'FRONT',
        label: 'Road-facing camera',
        continuousRecording: false,
      },
    });
    cameraId = camera.id;
  });

  /** Pair the phone to the vehicle, for the driver (a phone) or for nobody (a fitted unit). */
  async function pair(forDriver: boolean) {
    await prisma.deviceAssignment.create({
      data: {
        deviceId: device.id,
        vehicleId,
        organizationId: fleet.id,
        status: 'ACTIVE',
        driverId: forDriver ? driver.driverId : null,
      },
    });
  }

  async function approveShift() {
    await prisma.terminalSession.create({
      data: {
        organizationId: fleet.id,
        terminalDeviceId: device.id,
        vehicleId,
        driverId: driver.driverId!,
        driverUserId: driver.id,
        status: TerminalSessionStatus.READY,
        submittedAt: new Date(),
        decidedAt: new Date(),
        checklistCompletedAt: new Date(),
      },
    });
  }

  function openCamera(user: TestUser = owner) {
    return request<{ sessionId: string; starting: boolean }>({
      method: 'POST',
      url: `/api/v1/cameras/${cameraId}/live`,
      headers: authHeaders(user),
    });
  }

  /** Answered with no body, which `request` cannot parse. */
  async function closeCamera(sessionId: string) {
    const response = await (
      await getApp()
    ).inject({
      method: 'POST',
      url: `/api/v1/cameras/sessions/${sessionId}/end`,
      headers: authHeaders(owner),
    });
    expect(response.statusCode).toBeLessThan(300);
  }

  function commands(type: DeviceCommandType) {
    return prisma.deviceCommand.findMany({ where: { deviceId: device.id, type } });
  }

  const publisher = () => ({ ...device, vehicleId });

  /**
   * Sir's rule: a driver's phone streams to the fleet owner on any paid plan.
   * Fitted recorders still need a tracker.
   */
  describe('on a paid plan with no tracker', () => {
    beforeEach(async () => {
      await prisma.vehicleTracker.deleteMany({ where: { organizationId: fleet.id } });
      invalidateEntitlements(fleet.id);
    });

    function listCameras() {
      return request<{ id: string }[]>({
        method: 'GET',
        url: `/api/v1/fleet/vehicles/${vehicleId}/cameras`,
        headers: authHeaders(owner),
      });
    }

    it("lists and opens the driver's phone cameras", async () => {
      await pair(true);
      await approveShift();

      const listed = await listCameras();
      const opened = await openCamera();

      expect(listed.status).toBe(200);
      expect(listed.body.data.map((camera) => camera.id)).toEqual([cameraId]);
      expect(opened.status).toBe(200);
      expect(opened.body.data.starting).toBe(true);
    });

    it('keeps fitted recorders out of reach', async () => {
      await pair(false);

      const listed = await listCameras();
      const opened = await openCamera();

      expect(listed.body.data).toEqual([]);
      expect(opened.status).toBe(403);
    });
  });

  it('refuses to open the camera outside an approved shift, and records the refusal', async () => {
    await pair(true);

    const response = await openCamera();

    expect(response.status).toBe(422);
    expect(await commands(DeviceCommandType.START_CAMERA)).toHaveLength(0);
    const denied = await prisma.videoStreamSession.findFirst({
      where: { cameraId, status: 'DENIED' },
    });
    expect(denied?.reason).toBe('Driver not on an approved shift.');
  });

  it('asks the phone to start once, however many times the camera is opened', async () => {
    await pair(true);
    await approveShift();

    const first = await openCamera();
    const second = await openCamera();

    expect(first.status).toBe(200);
    expect(first.body.data.starting).toBe(true);
    expect(second.body.data.starting).toBe(true);
    const starts = await commands(DeviceCommandType.START_CAMERA);
    expect(starts).toHaveLength(1);
    expect(starts[0]!.payload).toEqual({ cameraId, channel: 1 });
    expect(starts[0]!.issuedById).toBe(owner.id);
  });

  it('asks the phone again when a stop has overtaken its start', async () => {
    await pair(true);
    await approveShift();
    const first = await openCamera();
    // The phone collected the start; the view then gave up and was ended, which stops it.
    await prisma.deviceCommand.updateMany({
      where: { deviceId: device.id },
      data: { status: DeviceCommandStatus.DELIVERED, deliveredAt: new Date() },
    });
    await closeCamera(first.body.data.sessionId);
    expect(await commands(DeviceCommandType.STOP_CAMERA)).toHaveLength(1);

    const again = await openCamera();

    expect(again.body.data.starting).toBe(true);
    expect(await commands(DeviceCommandType.START_CAMERA)).toHaveLength(2);
  });

  it('does not start the phone for someone who may only watch', async () => {
    await pair(true);
    await approveShift();
    const dispatcher = await createUser({ role: RoleName.DISPATCHER, organizationId: fleet.id });

    const response = await openCamera(dispatcher);

    expect(response.status).toBe(200);
    expect(response.body.data.starting).toBe(false);
    expect(await commands(DeviceCommandType.START_CAMERA)).toHaveLength(0);
  });

  it('leaves cameras that are not a driver phone alone', async () => {
    await pair(false);

    const response = await openCamera();

    expect(response.status).toBe(200);
    expect(response.body.data.starting).toBe(false);
    expect(await commands(DeviceCommandType.START_CAMERA)).toHaveLength(0);
  });

  it('withdraws a start the phone never collected when the viewer leaves', async () => {
    await pair(true);
    await approveShift();
    const opened = await openCamera();

    await closeCamera(opened.body.data.sessionId);

    const [start] = await commands(DeviceCommandType.START_CAMERA);
    expect(start!.expiresAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(await commands(DeviceCommandType.STOP_CAMERA)).toHaveLength(0);
  });

  it('stops a streaming phone when the last viewer leaves, not before', async () => {
    await pair(true);
    await approveShift();
    const first = await openCamera();
    await prisma.deviceCommand.updateMany({
      where: { deviceId: device.id },
      data: { status: DeviceCommandStatus.DELIVERED, deliveredAt: new Date() },
    });
    await startPublishing(publisher(), 1);
    const second = await openCamera();
    expect(second.body.data.starting).toBe(false);

    await closeCamera(first.body.data.sessionId);
    expect(await commands(DeviceCommandType.STOP_CAMERA)).toHaveLength(0);

    await closeCamera(second.body.data.sessionId);
    const stops = await commands(DeviceCommandType.STOP_CAMERA);
    expect(stops).toHaveLength(1);
    expect(stops[0]!.payload).toEqual({ cameraId, channel: 1 });
  });

  it('refuses a publish ticket outside an approved shift', async () => {
    await pair(true);

    await expect(startPublishing(publisher(), 1)).rejects.toMatchObject({ statusCode: 422 });
  });

  it('tells a publishing phone how many people are watching', async () => {
    await pair(true);
    await approveShift();
    const grant = await startPublishing(publisher(), 1);

    expect((await keepStreamSessionAlive(grant.sessionId, { deviceId: device.id })).viewers).toBe(
      0,
    );
    await openCamera();
    expect((await keepStreamSessionAlive(grant.sessionId, { deviceId: device.id })).viewers).toBe(
      1,
    );
  });

  it('marks a camera offline when its publisher goes quiet, unless it reconnected', async () => {
    await pair(true);
    await approveShift();
    const lost = await startPublishing(publisher(), 1);
    await prisma.videoStreamSession.update({
      where: { id: lost.sessionId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    const reconnected = await startPublishing(publisher(), 1);

    await runStreamSessionSweep();
    expect((await prisma.deviceCamera.findUniqueOrThrow({ where: { id: cameraId } })).status).toBe(
      'ONLINE',
    );

    await prisma.videoStreamSession.update({
      where: { id: reconnected.sessionId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await runStreamSessionSweep();
    expect((await prisma.deviceCamera.findUniqueOrThrow({ where: { id: cameraId } })).status).toBe(
      'OFFLINE',
    );
  });
});
