import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  DeviceAssignmentStatus,
  DriverWarningKind,
  OrganizationType,
  PlanTier,
  RealtimeEvent,
  RoleName,
  type DriverWarningPayload,
} from '@saarthi/shared';
import { prisma } from '../src/database/prisma';
import { cabDevicesFor } from '../src/modules/devices/cab-warning.service';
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
import {
  createFleetVehicle,
  pairDriverPhone,
  signOnDriver,
  terminalAuth,
} from './terminal-fixtures';

/**
 * Warnings said aloud in the cab: a reading that breaks a rule the driver can
 * act on reaches the phone in the cab on its own device channel, and nobody
 * else's phone.
 */
describe('Cab warnings', () => {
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

  function report(token: string, speedKph: number) {
    return request({
      method: 'POST',
      url: '/api/v1/device-gateway/location',
      headers: terminalAuth(token),
      payload: {
        points: [
          {
            eventId: unique('evt-000000000000'),
            latitude: 19.07,
            longitude: 72.87,
            speedKph,
            recordedAt: new Date().toISOString(),
          },
        ],
      },
    });
  }

  /** The phone's realtime socket, collecting what arrives on it. */
  async function listen(
    token: string,
  ): Promise<{ messages: Array<{ type: string; payload?: unknown }>; close: () => void }> {
    const app = await getApp();
    if (!app.server.listening) await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws/device?token=${token}`);
    const messages: Array<{ type: string; payload?: unknown }> = [];
    await new Promise<void>((resolve, reject) => {
      socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data)) as { type: string; payload?: unknown };
        messages.push(message);
        if (message.type === RealtimeEvent.CONNECTED) resolve();
      });
      socket.addEventListener('error', () => reject(new Error('socket failed')));
    });
    return { messages, close: () => socket.close() };
  }

  async function waitFor<T>(find: () => T | undefined, ms = 3_000): Promise<T | undefined> {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      const found = find();
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return undefined;
  }

  it("says an overspeed on the driver's own phone, with the fleet's limit", async () => {
    const token = await pairDriverPhone(owner, driver, vehicle);
    const phone = await listen(token);
    try {
      const reported = await report(token, 112);
      expect(reported.status, JSON.stringify(reported.body)).toBe(200);

      const warning = await waitFor(() =>
        phone.messages.find((message) => message.type === RealtimeEvent.DRIVER_WARNING),
      );
      expect(warning?.payload).toMatchObject({
        kind: DriverWarningKind.OVERSPEED,
        vehicleId: vehicle.id,
        observedValue: 112,
        threshold: 80,
        unit: 'km/h',
      } satisfies Partial<DriverWarningPayload>);
    } finally {
      phone.close();
    }
  });

  it('stays quiet within the speed limit', async () => {
    const token = await pairDriverPhone(owner, driver, vehicle);
    const phone = await listen(token);
    try {
      expect((await report(token, 60)).status).toBe(200);
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(phone.messages.some((message) => message.type === RealtimeEvent.DRIVER_WARNING)).toBe(
        false,
      );
    } finally {
      phone.close();
    }
  });

  it("tells the signed-on driver's phone rather than the fitted terminal, and never another driver's phone", async () => {
    const kiosk = await signOnDriver(owner, driver, vehicle.id);
    const kioskDevice = await prisma.hardwareDevice.findFirstOrThrow({
      where: { deviceIdentifier: kiosk.deviceIdentifier },
    });

    // With only the fitted terminal in the cab, it is the one that speaks.
    expect(await cabDevicesFor(vehicle.id, driver.driverId!)).toEqual([kioskDevice.id]);

    // A phone paired for somebody else does not make the terminal go quiet, and is not told.
    const other = await createUser({
      role: RoleName.DRIVER,
      organizationId: fleet.id,
      driver: true,
    });
    const otherPhone = await prisma.hardwareDevice.create({
      data: {
        organizationId: fleet.id,
        deviceIdentifier: unique('phone'),
        deviceType: kioskDevice.deviceType,
        provider: kioskDevice.provider,
        role: kioskDevice.role,
        serialNumber: unique('sn'),
        secretHash: 'not-a-real-secret',
      },
    });
    await prisma.deviceAssignment.create({
      data: {
        deviceId: otherPhone.id,
        vehicleId: vehicle.id,
        organizationId: fleet.id,
        driverId: other.driverId,
        status: DeviceAssignmentStatus.ACTIVE,
      },
    });
    expect(await cabDevicesFor(vehicle.id, driver.driverId!)).toEqual([kioskDevice.id]);

    // The signed-on driver's own phone takes over from the terminal.
    const ownPhone = await prisma.hardwareDevice.create({
      data: {
        organizationId: fleet.id,
        deviceIdentifier: unique('phone'),
        deviceType: kioskDevice.deviceType,
        provider: kioskDevice.provider,
        role: kioskDevice.role,
        serialNumber: unique('sn'),
        secretHash: 'not-a-real-secret',
      },
    });
    await prisma.deviceAssignment.create({
      data: {
        deviceId: ownPhone.id,
        vehicleId: vehicle.id,
        organizationId: fleet.id,
        driverId: driver.driverId,
        status: DeviceAssignmentStatus.ACTIVE,
      },
    });
    expect(await cabDevicesFor(vehicle.id, driver.driverId!)).toEqual([ownPhone.id]);
  });
});
