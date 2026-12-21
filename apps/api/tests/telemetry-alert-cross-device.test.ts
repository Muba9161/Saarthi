import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_DEVICE_HEALTH,
  EMPTY_MOTION,
  EMPTY_VEHICLE_DATA,
  TelemetryAlertType,
  TelemetryMetric,
  type NormalizedTelemetry,
} from '@saarthi/shared';
import type * as PrismaModule from '../src/database/prisma';
import { evaluateTelemetryRules, type RuleContext } from '../src/modules/telemetry/alert-engine';

/**
 * Alert rules on a vehicle whose engine and movement arrive from different
 * devices: an ESP32-CAM relaying the OBD adapter (engine, no GPS) beside the
 * driver's phone (position and speed, no engine).
 *
 * Idling needs both and was never detected; fuel drop compared figures from
 * different devices, or an invented level against a measured one, and could
 * report a theft that never happened. No database: the queries are pinned
 * against a mocked client, and everything an alert sets off is stubbed.
 */

const db = vi.hoisted(() => ({
  telemetryAlertRule: { findMany: vi.fn() },
  telemetryAlert: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  telemetryReading: { findFirst: vi.fn(), count: vi.fn() },
  geofence: { findMany: vi.fn() },
}));

vi.mock('../src/database/prisma', async (importOriginal) => ({
  ...(await importOriginal<typeof PrismaModule>()),
  prisma: db,
}));
vi.mock('../src/modules/devices/cab-warning.service', () => ({ warnCab: vi.fn() }));
vi.mock('../src/modules/notifications/notification.service', () => ({
  notifyOrganization: vi.fn(),
}));
vi.mock('../src/modules/telemetry/safety-clip.service', () => ({ requestSafetyClips: vi.fn() }));
vi.mock('../src/realtime/realtime.service', () => ({ broadcastTelemetryAlert: vi.fn() }));

const M = TelemetryMetric;
const NOW = Date.parse('2026-12-21T10:00:00.000Z');

function reading(overrides: Partial<NormalizedTelemetry>): NormalizedTelemetry {
  return {
    deviceId: 'DEVICE-1',
    vehicleId: 'vehicle-1',
    recordedAt: new Date(NOW),
    metrics: [],
    simulatedMetrics: [],
    location: null,
    vehicleData: { ...EMPTY_VEHICLE_DATA },
    motion: { ...EMPTY_MOTION },
    deviceHealth: { ...EMPTY_DEVICE_HEALTH },
    diagnostics: [],
    sequence: null,
    raw: null,
    ...overrides,
  };
}

/** The ESP32 relaying the OBD adapter: the engine idling, and no GPS at all. */
const idlingEngine = reading({
  metrics: [M.RPM],
  vehicleData: { ...EMPTY_VEHICLE_DATA, rpm: 780 },
});

/** The driver's phone, standing still: position and speed, no engine. */
const stationaryPhone = reading({
  metrics: [M.LOCATION, M.SPEED],
  location: {
    latitude: 28.61,
    longitude: 77.2,
    speed: 0,
    heading: null,
    altitude: null,
    accuracy: null,
    satellites: null,
  },
});

function context(subject: NormalizedTelemetry, deviceId: string): RuleContext {
  return {
    readingId: 'reading-1',
    reading: subject,
    deviceId,
    vehicle: {
      id: 'vehicle-1',
      organizationId: 'org-1',
      registrationNumber: 'UP32ES0001',
      // No driver, so no score event: the rule is what is under test.
      driverId: null,
      tripId: null,
    },
  };
}

const raisedTypes = (): string[] =>
  db.telemetryAlert.create.mock.calls.map(
    ([args]) => (args as { data: { type: string } }).data.type,
  );

beforeEach(() => {
  vi.resetAllMocks();
  db.telemetryAlertRule.findMany.mockResolvedValue([]);
  db.telemetryAlert.findFirst.mockResolvedValue(null);
  db.telemetryAlert.create.mockImplementation(async ({ data }: { data: object }) => ({
    id: 'alert-1',
    ...data,
  }));
  db.geofence.findMany.mockResolvedValue([]);
});

describe('excessive idling across two devices', () => {
  it('fires on the engine reading, with the speed and position the phone just reported', async () => {
    db.telemetryReading.findFirst
      .mockResolvedValueOnce({ speedKph: 0, latitude: 28.61, longitude: 77.2 })
      .mockResolvedValueOnce(null);
    db.telemetryReading.count.mockResolvedValueOnce(120);

    await expect(evaluateTelemetryRules(context(idlingEngine, 'esp32'))).resolves.toBe(1);

    // The speed is borrowed only from a reading taken at about the same time.
    expect(db.telemetryReading.findFirst).toHaveBeenNthCalledWith(1, {
      where: {
        vehicleId: 'vehicle-1',
        metrics: { has: M.SPEED },
        speedKph: { not: null },
        recordedAt: { gte: new Date(NOW - 30_000), lte: new Date(NOW + 30_000) },
      },
      orderBy: { recordedAt: 'desc' },
      select: { speedKph: true, latitude: true, longitude: true },
    });
    expect(db.telemetryReading.count).toHaveBeenCalledWith({
      where: {
        vehicleId: 'vehicle-1',
        recordedAt: { gte: new Date(NOW - 10 * 60_000), lt: new Date(NOW) },
        metrics: { has: M.SPEED },
      },
    });
    expect(db.telemetryAlert.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: TelemetryAlertType.EXCESSIVE_IDLING,
        deviceId: 'esp32',
        latitude: 28.61,
        longitude: 77.2,
      }),
    });
  });

  it('does not guess when no device reported the speed recently', async () => {
    db.telemetryReading.findFirst.mockResolvedValueOnce(null);

    await expect(evaluateTelemetryRules(context(idlingEngine, 'esp32'))).resolves.toBe(0);
    expect(db.telemetryReading.count).not.toHaveBeenCalled();
  });

  it('does not fire while the phone says the vehicle is moving', async () => {
    db.telemetryReading.findFirst.mockResolvedValueOnce({
      speedKph: 38,
      latitude: 28.61,
      longitude: 77.2,
    });

    await expect(evaluateTelemetryRules(context(idlingEngine, 'esp32'))).resolves.toBe(0);
    expect(db.telemetryReading.findFirst).toHaveBeenCalledTimes(1);
  });

  it('needs the speed watched across the window, not just engine frames in it', async () => {
    db.telemetryReading.findFirst
      .mockResolvedValueOnce({ speedKph: 0, latitude: 28.61, longitude: 77.2 })
      .mockResolvedValueOnce(null);
    // The OBD unit reported all along; the phone only for the last few seconds.
    db.telemetryReading.count.mockResolvedValueOnce(2);

    await expect(evaluateTelemetryRules(context(idlingEngine, 'esp32'))).resolves.toBe(0);
  });

  it('is left to the engine reading, so the phone’s frames cannot race it to a second alert', async () => {
    await expect(evaluateTelemetryRules(context(stationaryPhone, 'phone'))).resolves.toBe(0);
    expect(db.telemetryReading.findFirst).not.toHaveBeenCalled();
    expect(db.telemetryReading.count).not.toHaveBeenCalled();
  });

  it('ignores an idling engine the phone’s simulator invented', async () => {
    // A real GPS standstill beside a made-up idle: no alert, no score penalty,
    // and no second device evaluating the rule.
    const simulatingPhone = reading({
      ...stationaryPhone,
      metrics: [M.LOCATION, M.SPEED, M.RPM],
      simulatedMetrics: [M.RPM],
      vehicleData: { ...EMPTY_VEHICLE_DATA, rpm: 780 },
    });

    await expect(evaluateTelemetryRules(context(simulatingPhone, 'phone'))).resolves.toBe(0);
    expect(db.telemetryReading.findFirst).not.toHaveBeenCalled();
    expect(db.telemetryReading.count).not.toHaveBeenCalled();
  });

  it('uses a reading’s own speed when it carries both, as a single device always did', async () => {
    const both = reading({
      metrics: [M.RPM, M.SPEED, M.LOCATION],
      vehicleData: { ...EMPTY_VEHICLE_DATA, rpm: 780 },
      location: stationaryPhone.location,
    });
    db.telemetryReading.findFirst.mockResolvedValueOnce(null);
    db.telemetryReading.count.mockResolvedValueOnce(120);

    await expect(evaluateTelemetryRules(context(both, 'tracker'))).resolves.toBe(1);
    // Only the "did it move" check — nothing borrowed from another device.
    expect(db.telemetryReading.findFirst).toHaveBeenCalledTimes(1);
    expect(db.telemetryReading.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ speedKph: { gte: 5 } }) }),
    );
    expect(raisedTypes()).toEqual([TelemetryAlertType.EXCESSIVE_IDLING]);
  });
});

describe('fuel drop across two devices', () => {
  const measuredFuel = reading({
    metrics: [M.FUEL_LEVEL],
    vehicleData: { ...EMPTY_VEHICLE_DATA, fuelLevel: 40 },
  });
  const simulatedFuel = reading({
    metrics: [M.FUEL_LEVEL],
    simulatedMetrics: [M.FUEL_LEVEL],
    vehicleData: { ...EMPTY_VEHICLE_DATA, fuelLevel: 40 },
  });

  it('compares a measured level only with the same device’s previous measured level', async () => {
    db.telemetryReading.findFirst.mockResolvedValueOnce({ fuelLevel: 60 });

    await expect(evaluateTelemetryRules(context(measuredFuel, 'esp32'))).resolves.toBe(1);

    expect(db.telemetryReading.findFirst).toHaveBeenCalledWith({
      where: {
        vehicleId: 'vehicle-1',
        deviceId: 'esp32',
        recordedAt: { lt: new Date(NOW) },
        fuelLevel: { not: null },
        NOT: { simulatedMetrics: { has: M.FUEL_LEVEL } },
      },
      orderBy: { recordedAt: 'desc' },
      select: { fuelLevel: true },
    });
    expect(raisedTypes()).toEqual([TelemetryAlertType.FUEL_DROP]);
  });

  it('compares an invented level only with the same simulator’s previous one', async () => {
    db.telemetryReading.findFirst.mockResolvedValueOnce(null);

    await expect(evaluateTelemetryRules(context(simulatedFuel, 'phone'))).resolves.toBe(0);

    expect(db.telemetryReading.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deviceId: 'phone',
          simulatedMetrics: { has: M.FUEL_LEVEL },
        }),
      }),
    );
  });

  it('raises nothing without a like-for-like previous level', async () => {
    db.telemetryReading.findFirst.mockResolvedValueOnce(null);

    await expect(evaluateTelemetryRules(context(measuredFuel, 'esp32'))).resolves.toBe(0);
    expect(db.telemetryAlert.create).not.toHaveBeenCalled();
  });
});
