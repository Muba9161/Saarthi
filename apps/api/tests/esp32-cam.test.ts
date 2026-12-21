import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OrganizationType, PlanTier, RoleName, TruckType } from '@saarthi/shared';
import { prisma } from '../src/database/prisma';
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
 * ESP32-CAM: a camera unit that also relays a Bluetooth OBD adapter.
 *
 * The two things worth proving are the ones that would go wrong silently. It
 * must never take the vehicle's position slot — fitted beside a phone or a
 * tracker, it would otherwise either be refused or push that source aside — and
 * the engine readings it relays must be stored even though it has no GPS.
 */

interface RegisteredEsp32 {
  id: string;
  deviceIdentifier: string;
  role: string;
  secret: string;
}

describe('ESP32-CAM devices', () => {
  let fleet: TestOrganization;
  let admin: TestUser;
  let vehicle: { id: string };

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
    admin = await createUser({ role: RoleName.PLATFORM_ADMIN, organizationId: fleet.id });
    const truck = await prisma.truck.create({
      data: {
        organizationId: fleet.id,
        registrationNumber: 'UP32ES0001',
        truckType: TruckType.TIPPER,
        capacityTons: 25,
      },
    });
    vehicle = { id: truck.id };
  });

  async function registerEsp32(): Promise<RegisteredEsp32> {
    const response = await request<{
      device: { id: string; deviceIdentifier: string; role: string };
      secret: string;
    }>({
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
    expect(response.status).toBe(201);
    return { ...response.body.data.device, secret: response.body.data.secret };
  }

  async function assign(deviceId: string) {
    return request({
      method: 'POST',
      url: `/api/v1/devices/${deviceId}/assign`,
      user: admin,
      payload: { vehicleId: vehicle.id },
    });
  }

  it('registers as a camera unit, not a position source', async () => {
    const device = await registerEsp32();
    expect(device.role).toBe('CAMERA');
  });

  it('comes with its one road-facing camera, ready to publish on channel 1', async () => {
    const device = await registerEsp32();
    const cameras = await prisma.deviceCamera.findMany({ where: { deviceId: device.id } });
    expect(cameras).toHaveLength(1);
    expect(cameras[0]).toMatchObject({
      channel: 1,
      position: 'FRONT',
      enabled: true,
      continuousRecording: false,
      organizationId: fleet.id,
    });
  });

  it('does not give a camera to hardware families without one', async () => {
    const response = await request<{ device: { id: string } }>({
      method: 'POST',
      url: '/api/v1/devices',
      user: admin,
      payload: {
        deviceIdentifier: unique('OBD-').toUpperCase().slice(0, 24),
        provider: 'GENERIC_OBD',
        serialNumber: unique('SN-'),
      },
    });
    expect(response.status).toBe(201);
    const id = response.body.data.device.id;
    expect(await prisma.deviceCamera.count({ where: { deviceId: id } })).toBe(0);
  });

  it('fits beside the vehicle’s telemetry source without displacing it', async () => {
    const tracker = await prisma.hardwareDevice.create({
      data: {
        organizationId: fleet.id,
        deviceIdentifier: unique('OBD-').toUpperCase().slice(0, 24),
        provider: 'GENERIC_OBD',
        deviceType: 'OBD_TELEMATICS',
        role: 'TELEMETRY',
        serialNumber: unique('SN-'),
        secretHash: 'unused',
        status: 'ACTIVE',
        supportedMetrics: [],
        observedMetrics: [],
      },
    });
    expect((await assign(tracker.id)).status).toBe(200);

    const camera = await registerEsp32();
    expect((await assign(camera.id)).status).toBe(200);

    const sourceAfter = await prisma.hardwareDevice.findUniqueOrThrow({
      where: { id: tracker.id },
    });
    expect(sourceAfter.role).toBe('TELEMETRY');
    expect(
      await prisma.deviceAssignment.count({ where: { vehicleId: vehicle.id, status: 'ACTIVE' } }),
    ).toBe(2);
  });

  it('stores relayed OBD readings that carry no location', async () => {
    const device = await registerEsp32();
    expect((await assign(device.id)).status).toBe(200);

    const submitted = await request<{ accepted: number }>({
      method: 'POST',
      url: '/api/v1/device-gateway/telemetry',
      headers: { 'x-device-id': device.deviceIdentifier, 'x-device-secret': device.secret },
      payload: {
        deviceId: device.deviceIdentifier,
        sequence: 1,
        payload: {
          recordedAt: new Date().toISOString(),
          vehicleData: { rpm: 850, coolantTemperature: 88, batteryVoltage: 13.9 },
          diagnostics: [{ code: 'P0171' }],
        },
      },
    });

    expect(submitted.status).toBe(200);
    expect(submitted.body.data.accepted).toBe(1);

    const reading = await prisma.telemetryReading.findFirstOrThrow({
      where: { deviceId: device.id },
    });
    expect(reading.vehicleId).toBe(vehicle.id);
    expect(reading.rpm).toBe(850);
    expect(reading.coolantTemperature).toBe(88);
    expect(reading.latitude).toBeNull();
    expect(reading.simulated).toBe(false);
  });

  it('refuses readings from an ESP32-CAM that is not fitted to a vehicle', async () => {
    const device = await registerEsp32();

    const submitted = await request({
      method: 'POST',
      url: '/api/v1/device-gateway/telemetry',
      headers: { 'x-device-id': device.deviceIdentifier, 'x-device-secret': device.secret },
      payload: {
        deviceId: device.deviceIdentifier,
        sequence: 1,
        payload: { vehicleData: { rpm: 850 } },
      },
    });

    expect(submitted.status).toBeGreaterThanOrEqual(400);
    expect(await prisma.telemetryReading.count({ where: { deviceId: device.id } })).toBe(0);
  });
});
