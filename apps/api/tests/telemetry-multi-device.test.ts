import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DeviceRole,
  DeviceStatus,
  MOBILE_DEVICE_METRICS,
  RoleName,
  TelemetryMetric,
} from '@saarthi/shared';
import type { AuthContext } from '../src/auth/context';
import type * as PrismaModule from '../src/database/prisma';
import {
  LIVE_MERGE_WINDOW_MS,
  combineDeviceCapabilities,
  mergeLatestReadings,
  type DeviceCapabilityRecord,
} from '../src/modules/telemetry/multi-device';
import type { TelemetryReadingSummary } from '../src/modules/telemetry/reading-summary';
import {
  latestReadingForVehicle,
  latestReadingOnPlan,
  telemetryHistory,
  vehicleCapabilities,
} from '../src/modules/telemetry/telemetry.service';

/**
 * A vehicle reporting through two devices at once.
 *
 * The driver's phone posts position, speed and motion; an ESP32-CAM relaying
 * the OBD adapter posts engine, fuel and fault codes with no position. The live
 * panel used to show whichever posted last, so it flipped every few seconds
 * between a frame with no engine and a frame with no position, and the
 * capability card described only the phone.
 *
 * No database: the merge is pure, and the service reads run against a mocked
 * client so the queries they make are pinned as well.
 */

const db = vi.hoisted(() => ({
  telemetryReading: { findFirst: vi.fn(), findMany: vi.fn(), groupBy: vi.fn(), count: vi.fn() },
  deviceAssignment: { findMany: vi.fn() },
  truck: { findUnique: vi.fn() },
}));

vi.mock('../src/database/prisma', async (importOriginal) => ({
  ...(await importOriginal<typeof PrismaModule>()),
  prisma: db,
}));

const M = TelemetryMetric;
const NOW = Date.parse('2026-12-21T10:00:00.000Z');
const at = (offsetMs: number): string => new Date(NOW + offsetMs).toISOString();

function frame(overrides: Partial<TelemetryReadingSummary>): TelemetryReadingSummary {
  return {
    id: 'reading',
    deviceId: 'device',
    vehicleId: 'vehicle-1',
    recordedAt: at(0),
    receivedAt: at(0),
    metrics: [],
    simulatedMetrics: [],
    latitude: null,
    longitude: null,
    speedKph: null,
    heading: null,
    altitude: null,
    satellites: null,
    rpm: null,
    engineLoad: null,
    coolantTemperature: null,
    intakeTemperature: null,
    fuelLevel: null,
    fuelRate: null,
    throttlePosition: null,
    batteryVoltage: null,
    odometerKm: null,
    accelerationX: null,
    accelerationY: null,
    accelerationZ: null,
    harshBraking: false,
    harshAcceleration: false,
    suddenMovement: false,
    deviceTemperature: null,
    signalStrength: null,
    diagnostics: [],
    simulated: false,
    ...overrides,
  };
}

/** The driver's phone: a real position, speed and motion, and its own signal. */
function phone(offsetMs: number, overrides: Partial<TelemetryReadingSummary> = {}) {
  return frame({
    id: `phone@${offsetMs}`,
    deviceId: 'phone',
    recordedAt: at(offsetMs),
    receivedAt: at(offsetMs + 400),
    metrics: [M.LOCATION, M.SPEED, M.HEADING, M.ACCELEROMETER, M.SIGNAL_STRENGTH],
    latitude: 28.61,
    longitude: 77.2,
    speedKph: 42,
    heading: 90,
    accelerationX: -0.42,
    accelerationY: 0.02,
    accelerationZ: 0.98,
    harshBraking: true,
    signalStrength: -71,
    ...overrides,
  });
}

/** The ESP32-CAM relaying the OBD adapter: engine, fuel and faults, no position. */
function esp32(offsetMs: number, overrides: Partial<TelemetryReadingSummary> = {}) {
  return frame({
    id: `esp32@${offsetMs}`,
    deviceId: 'esp32',
    recordedAt: at(offsetMs),
    receivedAt: at(offsetMs + 300),
    metrics: [
      M.RPM,
      M.ENGINE_LOAD,
      M.COOLANT_TEMPERATURE,
      M.INTAKE_TEMPERATURE,
      M.FUEL_LEVEL,
      M.FUEL_RATE,
      M.THROTTLE_POSITION,
      M.BATTERY_VOLTAGE,
      M.ODOMETER,
      M.DTC,
      M.SIGNAL_STRENGTH,
    ],
    rpm: 1850,
    engineLoad: 35,
    coolantTemperature: 88,
    intakeTemperature: 32,
    fuelLevel: 61,
    fuelRate: 4.2,
    throttlePosition: 18,
    batteryVoltage: 13.9,
    odometerKm: 48_210,
    diagnostics: [{ code: 'P0171', description: 'System too lean (bank 1)', confirmed: true }],
    signalStrength: -58,
    ...overrides,
  });
}

/**
 * A summary as the stored row Prisma would return for it, with its device's
 * role: the phone is the vehicle's telemetry device, the ESP32-CAM a camera.
 */
function row(summary: TelemetryReadingSummary) {
  return {
    ...summary,
    recordedAt: new Date(summary.recordedAt),
    receivedAt: new Date(summary.receivedAt),
    device: { role: summary.deviceId === 'esp32' ? DeviceRole.CAMERA : DeviceRole.TELEMETRY },
  };
}

const MERGEABLE = { diagnostics: true, device: { select: { role: true } } };

describe('mergeLatestReadings', () => {
  it('shows the phone position and the ESP32 engine together, whichever posted last', () => {
    for (const [newest, older] of [
      [phone(0), esp32(-3_000)],
      [esp32(0), phone(-3_000)],
    ] as const) {
      const merged = mergeLatestReadings([newest, older]);

      expect(merged).toMatchObject({
        id: newest.id,
        deviceId: newest.deviceId,
        recordedAt: at(0),
        receivedAt: newest.receivedAt,
        latitude: 28.61,
        longitude: 77.2,
        speedKph: 42,
        heading: 90,
        accelerationX: -0.42,
        harshBraking: true,
        rpm: 1850,
        engineLoad: 35,
        coolantTemperature: 88,
        intakeTemperature: 32,
        fuelLevel: 61,
        fuelRate: 4.2,
        throttlePosition: 18,
        batteryVoltage: 13.9,
        odometerKm: 48_210,
        diagnostics: [{ code: 'P0171', description: 'System too lean (bank 1)', confirmed: true }],
        simulatedMetrics: [],
        simulated: false,
        // When the position itself was taken, whichever device is newest.
        locationRecordedAt: newest.deviceId === 'phone' ? newest.recordedAt : older.recordedAt,
      });
      expect([...(merged?.metrics ?? [])].sort()).toEqual(
        [...new Set([...phone(0).metrics, ...esp32(0).metrics])].sort(),
      );
    }
  });

  it('takes a vehicle figure both devices report from the newer of the two', () => {
    const phoneOdometer = (offsetMs: number) =>
      phone(offsetMs, { metrics: [...phone(0).metrics, M.ODOMETER], odometerKm: 48_200 });
    expect(mergeLatestReadings([phoneOdometer(0), esp32(-3_000)])?.odometerKm).toBe(48_200);
    expect(mergeLatestReadings([esp32(0), phoneOdometer(-3_000)])?.odometerKm).toBe(48_210);
  });

  describe('device health', () => {
    const warmPhone = (offsetMs: number) =>
      phone(offsetMs, {
        metrics: [...phone(0).metrics, M.DEVICE_TEMPERATURE],
        deviceTemperature: 41,
      });

    it('comes from the designated device, however often the other one posts', () => {
      for (const frames of [
        [warmPhone(0), esp32(-3_000)],
        [esp32(0), warmPhone(-3_000)],
      ]) {
        expect(mergeLatestReadings(frames, { healthDeviceId: 'phone' })).toMatchObject({
          signalStrength: -71,
          deviceTemperature: 41,
        });
      }
    });

    it('comes from the newest device when none is designated, never mixed', () => {
      const merged = mergeLatestReadings([esp32(0), warmPhone(-3_000)]);

      // The ESP32's Wi-Fi signal, and not the phone's temperature beside it.
      expect(merged).toMatchObject({ signalStrength: -58, deviceTemperature: null });
      expect(merged?.metrics).toContain(M.SIGNAL_STRENGTH);
      expect(merged?.metrics).not.toContain(M.DEVICE_TEMPERATURE);
    });

    it('is not reported when the designated device does not report it', () => {
      const quietPhone = phone(-3_000, {
        metrics: phone(0).metrics.filter((metric) => metric !== M.SIGNAL_STRENGTH),
        signalStrength: null,
      });

      const merged = mergeLatestReadings([esp32(0), quietPhone], { healthDeviceId: 'phone' });

      expect(merged?.signalStrength).toBeNull();
      expect(merged?.metrics).not.toContain(M.SIGNAL_STRENGTH);
    });

    it('falls back to the newest frame when the designated device is not reporting', () => {
      const merged = mergeLatestReadings([esp32(0), phone(-3_000)], { healthDeviceId: 'tracker' });
      expect(merged?.signalStrength).toBe(-58);
    });
  });

  describe('fault codes', () => {
    const inventedFault = { code: 'P0300', description: 'Random misfire', confirmed: false };
    const simulatingPhone = phone(0, {
      metrics: [...phone(0).metrics, M.RPM, M.DTC],
      simulatedMetrics: [M.RPM, M.DTC],
      rpm: 900,
      diagnostics: [inventedFault],
    });
    // The generic adapter lists DTC only when the ECU has codes stored.
    const healthyEngine = esp32(-3_000, {
      metrics: esp32(0).metrics.filter((metric) => metric !== M.DTC),
      diagnostics: [],
    });

    it('drops invented codes when a device in the merge measured the engine', () => {
      const merged = mergeLatestReadings([simulatingPhone, healthyEngine]);

      expect(merged?.diagnostics).toEqual([]);
      expect(merged?.metrics).not.toContain(M.DTC);
      expect(merged?.simulatedMetrics).toEqual([]);
      expect(merged?.rpm).toBe(1850);
    });

    it('keeps them, flagged, when nothing measured the engine', () => {
      const gpsOnly = frame({
        id: 'tracker@-2000',
        deviceId: 'tracker',
        recordedAt: at(-2_000),
        metrics: [M.LOCATION, M.SPEED],
        latitude: 28.6,
        longitude: 77.1,
        speedKph: 40,
      });

      const merged = mergeLatestReadings([simulatingPhone, gpsOnly]);

      expect(merged?.diagnostics).toEqual([inventedFault]);
      expect(merged?.simulatedMetrics).toContain(M.DTC);
    });

    it('keeps codes the OBD unit itself read', () => {
      const merged = mergeLatestReadings([simulatingPhone, esp32(-3_000)]);
      expect(merged?.diagnostics).toEqual([
        { code: 'P0171', description: 'System too lean (bank 1)', confirmed: true },
      ]);
      expect(merged?.simulatedMetrics).not.toContain(M.DTC);
    });
  });

  it('never lets a newer simulated figure shadow one the OBD adapter measured', () => {
    const simulatingPhone = phone(0, {
      metrics: [...phone(0).metrics, M.RPM, M.FUEL_LEVEL],
      simulatedMetrics: [M.RPM, M.FUEL_LEVEL],
      rpm: 900,
      fuelLevel: 20,
    });

    const merged = mergeLatestReadings([simulatingPhone, esp32(-4_000)]);

    expect(merged?.rpm).toBe(1850);
    expect(merged?.fuelLevel).toBe(61);
    expect(merged?.simulatedMetrics).toEqual([]);
  });

  it('keeps a simulated figure, flagged, when no device measured it', () => {
    const simulatingPhone = phone(0, {
      metrics: [...phone(0).metrics, M.FUEL_LEVEL],
      simulatedMetrics: [M.FUEL_LEVEL],
      fuelLevel: 20,
    });
    const noFuelSender = esp32(-2_000, {
      metrics: esp32(0).metrics.filter((metric) => metric !== M.FUEL_LEVEL),
      fuelLevel: null,
    });

    const merged = mergeLatestReadings([simulatingPhone, noFuelSender]);

    expect(merged?.fuelLevel).toBe(20);
    expect(merged?.metrics).toContain(M.FUEL_LEVEL);
    expect(merged?.simulatedMetrics).toEqual([M.FUEL_LEVEL]);
  });

  it('flags every figure from a simulator frame, and the whole only when all of it is', () => {
    const partly = mergeLatestReadings([phone(0), esp32(-2_000, { simulated: true })]);
    expect(partly?.simulated).toBe(false);
    expect(partly?.simulatedMetrics).toEqual(expect.arrayContaining([M.RPM, M.DTC, M.ODOMETER]));
    expect(partly?.simulatedMetrics).not.toContain(M.LOCATION);
    // The phone is newer and measured its own signal, so that one is real.
    expect(partly?.simulatedMetrics).not.toContain(M.SIGNAL_STRENGTH);

    const wholly = mergeLatestReadings([
      phone(0, { simulated: true }),
      esp32(-2_000, { simulated: true }),
    ]);
    expect(wholly?.simulated).toBe(true);
  });

  it('stops showing the engine soon after it is switched off', () => {
    // The OBD unit goes quiet when the engine stops; a parked phone still
    // reports once a minute. Its last RPM must not stay on screen as current.
    const merged = mergeLatestReadings([phone(0), esp32(-3 * 60_000)]);

    expect(merged?.rpm).toBeNull();
    expect(merged?.metrics).not.toContain(M.RPM);
  });

  it('stops showing a dead phone’s position as current', () => {
    const lastFix = phone(-3 * 60_000, { speedKph: 80 });
    const merged = mergeLatestReadings([esp32(0), lastFix]);

    expect(merged?.latitude).toBeNull();
    expect(merged?.speedKph).toBeNull();
  });

  it('keeps a parked phone’s position through one missed report, saying how old it is', () => {
    const merged = mergeLatestReadings([esp32(0), phone(-2 * 60_000)]);

    expect(merged).toMatchObject({
      recordedAt: at(0),
      latitude: 28.61,
      locationRecordedAt: at(-2 * 60_000),
    });
  });

  it('ignores a device that stopped reporting, in either direction', () => {
    const silentEsp32 = esp32(-(LIVE_MERGE_WINDOW_MS + 1_000));
    const live = phone(0);
    expect(mergeLatestReadings([live, silentEsp32])).toBe(live);

    const silentPhone = phone(-(LIVE_MERGE_WINDOW_MS + 1_000));
    const engine = esp32(0);
    const merged = mergeLatestReadings([engine, silentPhone]);
    expect(merged).toBe(engine);
    expect(merged?.latitude).toBeNull();
    expect(merged?.metrics).not.toContain(M.LOCATION);
  });

  it('still merges a device right at the edge of the window', () => {
    const merged = mergeLatestReadings([phone(0), esp32(-LIVE_MERGE_WINDOW_MS)]);
    expect(merged?.rpm).toBe(1850);
    expect(merged?.speedKph).toBe(42);
  });

  it('measures the window from the newest reading, so a parked vehicle keeps its last full picture', () => {
    const twoDaysAgo = -2 * 86_400_000;
    const merged = mergeLatestReadings([phone(twoDaysAgo), esp32(twoDaysAgo - 30_000)]);

    expect(merged?.recordedAt).toBe(at(twoDaysAgo));
    expect(merged?.speedKph).toBe(42);
    expect(merged?.rpm).toBe(1850);
  });

  it('returns a single device’s newest reading untouched', () => {
    const only = esp32(0);
    expect(mergeLatestReadings([only])).toBe(only);

    // Several frames from one device are still one device.
    expect(mergeLatestReadings([esp32(-5_000), only, esp32(-10_000)])).toBe(only);
  });

  it('answers null when there is nothing to merge', () => {
    expect(mergeLatestReadings([])).toBeNull();
  });
});

describe('combineDeviceCapabilities', () => {
  const phoneDevice: DeviceCapabilityRecord = {
    status: DeviceStatus.OFFLINE,
    observedMetrics: [M.LOCATION, M.SPEED, M.SIGNAL_STRENGTH],
    supportedMetrics: [M.LOCATION, M.SPEED, M.ACCELEROMETER, M.SIGNAL_STRENGTH],
    lastTelemetryAt: new Date(NOW - 60_000),
    readingCount: 1_200,
  };
  const esp32Device: DeviceCapabilityRecord = {
    status: DeviceStatus.ACTIVE,
    observedMetrics: [M.RPM, M.FUEL_RATE, M.ODOMETER, M.SIGNAL_STRENGTH],
    supportedMetrics: [M.RPM, M.FUEL_RATE, M.ODOMETER, M.DTC, M.SIGNAL_STRENGTH],
    lastTelemetryAt: new Date(NOW),
    readingCount: 300,
  };

  it('describes every device on the vehicle, not just the first', () => {
    const combined = combineDeviceCapabilities([phoneDevice, esp32Device]);

    expect([...(combined?.observedMetrics ?? [])].sort()).toEqual(
      [M.FUEL_RATE, M.LOCATION, M.ODOMETER, M.RPM, M.SIGNAL_STRENGTH, M.SPEED].sort(),
    );
    // Signal strength is reported by both, and listed once.
    expect([...(combined?.supportedMetrics ?? [])].sort()).toEqual(
      [
        M.ACCELEROMETER,
        M.DTC,
        M.FUEL_RATE,
        M.LOCATION,
        M.ODOMETER,
        M.RPM,
        M.SIGNAL_STRENGTH,
        M.SPEED,
      ].sort(),
    );
    expect(combined?.readingCount).toBe(1_500);
    expect(combined?.lastReadingAt).toEqual(new Date(NOW));
  });

  it('calls the vehicle active while any of its devices is', () => {
    expect(combineDeviceCapabilities([phoneDevice, esp32Device])?.deviceStatus).toBe(
      DeviceStatus.ACTIVE,
    );
    expect(
      combineDeviceCapabilities([phoneDevice, { ...esp32Device, status: DeviceStatus.REGISTERED }])
        ?.deviceStatus,
    ).toBe(DeviceStatus.OFFLINE);
  });

  it('keeps a single device’s answer as it was', () => {
    expect(combineDeviceCapabilities([esp32Device])).toEqual({
      deviceStatus: esp32Device.status,
      observedMetrics: esp32Device.observedMetrics,
      supportedMetrics: esp32Device.supportedMetrics,
      lastReadingAt: esp32Device.lastTelemetryAt,
      readingCount: esp32Device.readingCount,
    });
  });

  it('answers null when no device is fitted', () => {
    expect(combineDeviceCapabilities([])).toBeNull();
  });
});

describe('telemetry service reads for a two-device vehicle', () => {
  const admin = {
    isPlatformAdmin: true,
    organizationId: null,
    driverId: null,
    user: { roles: [RoleName.PLATFORM_ADMIN] },
    permissions: [],
    subscription: null,
  } as unknown as AuthContext;

  // A fleet owner whose plan has no live telemetry: the phone-only view.
  const phoneOnlyOwner = {
    isPlatformAdmin: false,
    organizationId: 'org-1',
    driverId: null,
    user: { roles: [RoleName.FLEET_OWNER] },
    permissions: [],
    subscription: { features: [], limits: { telemetryRetentionDays: 7 } },
  } as unknown as AuthContext;

  beforeEach(() => {
    vi.resetAllMocks();
    db.truck.findUnique.mockResolvedValue({ organizationId: 'org-1', currentDriverId: null });
  });

  it('reads one device exactly as before, after looking for others inside the window', async () => {
    db.telemetryReading.findFirst.mockResolvedValueOnce(row(phone(0)));
    db.telemetryReading.groupBy.mockResolvedValueOnce([]);

    await expect(latestReadingForVehicle('vehicle-1')).resolves.toEqual(phone(0));

    expect(db.telemetryReading.findFirst).toHaveBeenCalledWith({
      where: { vehicleId: 'vehicle-1' },
      include: MERGEABLE,
      orderBy: { recordedAt: 'desc' },
    });
    expect(db.telemetryReading.groupBy).toHaveBeenCalledWith({
      by: ['deviceId'],
      where: {
        vehicleId: 'vehicle-1',
        deviceId: { not: 'phone' },
        recordedAt: { gte: new Date(NOW - LIVE_MERGE_WINDOW_MS) },
      },
    });
    expect(db.telemetryReading.findFirst).toHaveBeenCalledTimes(1);
  });

  it('merges the newest reading of every other device still reporting', async () => {
    db.telemetryReading.findFirst
      .mockResolvedValueOnce(row(phone(0)))
      .mockResolvedValueOnce(row(esp32(-3_000)));
    db.telemetryReading.groupBy.mockResolvedValueOnce([{ deviceId: 'esp32' }]);

    const reading = await latestReadingForVehicle('vehicle-1');

    expect(db.telemetryReading.findFirst).toHaveBeenLastCalledWith({
      where: { vehicleId: 'vehicle-1', deviceId: 'esp32' },
      include: MERGEABLE,
      orderBy: { recordedAt: 'desc' },
    });
    expect(reading).toMatchObject({
      deviceId: 'phone',
      recordedAt: at(0),
      speedKph: 42,
      rpm: 1850,
      fuelRate: 4.2,
      odometerKm: 48_210,
      diagnostics: [{ code: 'P0171' }],
    });
    // The stored row's device never leaks into the response.
    expect(reading).not.toHaveProperty('device');
  });

  it('shows the telemetry device’s own signal, even while the camera unit posts last', async () => {
    db.telemetryReading.findFirst
      .mockResolvedValueOnce(row(esp32(0)))
      .mockResolvedValueOnce(row(phone(-3_000)));
    db.telemetryReading.groupBy.mockResolvedValueOnce([{ deviceId: 'phone' }]);

    const reading = await latestReadingForVehicle('vehicle-1');

    expect(reading).toMatchObject({ deviceId: 'esp32', signalStrength: -71 });
  });

  it('answers null for a vehicle that has never reported', async () => {
    db.telemetryReading.findFirst.mockResolvedValueOnce(null);

    await expect(latestReadingForVehicle('vehicle-1')).resolves.toBeNull();
    expect(db.telemetryReading.groupBy).not.toHaveBeenCalled();
  });

  it('reports the capabilities of every assigned device together', async () => {
    db.deviceAssignment.findMany.mockResolvedValueOnce([
      {
        device: {
          role: DeviceRole.TELEMETRY,
          status: DeviceStatus.OFFLINE,
          observedMetrics: [M.LOCATION, M.SPEED],
          supportedMetrics: [M.LOCATION, M.SPEED],
          lastTelemetryAt: new Date(NOW - 60_000),
          readingCount: 10,
        },
      },
      {
        device: {
          role: DeviceRole.CAMERA,
          status: DeviceStatus.ACTIVE,
          observedMetrics: [M.RPM, M.FUEL_RATE, M.ODOMETER, M.SIGNAL_STRENGTH],
          supportedMetrics: [M.RPM, M.FUEL_RATE, M.ODOMETER, M.SIGNAL_STRENGTH],
          lastTelemetryAt: new Date(NOW),
          readingCount: 5,
        },
      },
    ]);

    const capabilities = await vehicleCapabilities(admin, 'vehicle-1');

    expect(capabilities).toMatchObject({
      hasDevice: true,
      deviceStatus: DeviceStatus.ACTIVE,
      lastReadingAt: at(0),
      readingCount: 15,
    });
    expect(capabilities.observedMetrics).toEqual(
      expect.arrayContaining([M.LOCATION, M.SPEED, M.FUEL_RATE, M.ODOMETER]),
    );
    expect(db.deviceAssignment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { vehicleId: 'vehicle-1', status: 'ACTIVE' } }),
    );
  });

  describe('without live telemetry', () => {
    const phoneDevice = {
      role: DeviceRole.TELEMETRY,
      status: DeviceStatus.OFFLINE,
      observedMetrics: [M.LOCATION, M.SPEED],
      supportedMetrics: [M.LOCATION, M.SPEED, M.ACCELEROMETER],
      lastTelemetryAt: new Date(NOW - 60_000),
      readingCount: 10,
    };
    const esp32Device = {
      role: DeviceRole.CAMERA,
      status: DeviceStatus.ACTIVE,
      observedMetrics: [M.RPM, M.FUEL_RATE, M.SIGNAL_STRENGTH],
      supportedMetrics: [M.RPM, M.FUEL_RATE, M.SIGNAL_STRENGTH],
      lastTelemetryAt: new Date(NOW),
      readingCount: 5,
    };

    it('leaves out the camera unit, and its own Wi-Fi signal with it', async () => {
      db.deviceAssignment.findMany.mockResolvedValueOnce([
        { device: phoneDevice },
        { device: esp32Device },
      ]);

      await expect(vehicleCapabilities(phoneOnlyOwner, 'vehicle-1')).resolves.toEqual({
        hasDevice: true,
        deviceStatus: DeviceStatus.OFFLINE,
        observedMetrics: [M.LOCATION, M.SPEED],
        supportedMetrics: [M.LOCATION, M.SPEED, M.ACCELEROMETER],
        lastReadingAt: at(-60_000),
        readingCount: 10,
      });
    });

    it('still says a device is fitted when the only one is a camera unit', async () => {
      db.deviceAssignment.findMany.mockResolvedValueOnce([{ device: esp32Device }]);

      await expect(vehicleCapabilities(phoneOnlyOwner, 'vehicle-1')).resolves.toEqual({
        hasDevice: true,
        deviceStatus: DeviceStatus.ACTIVE,
        observedMetrics: [],
        supportedMetrics: [],
        lastReadingAt: null,
        readingCount: 0,
      });
    });

    it('describes a GPS tracker as it always did', async () => {
      db.deviceAssignment.findMany.mockResolvedValueOnce([
        {
          device: {
            role: DeviceRole.TELEMETRY,
            status: DeviceStatus.ACTIVE,
            observedMetrics: [M.LOCATION, M.SPEED, M.SIGNAL_STRENGTH],
            supportedMetrics: [M.LOCATION, M.SPEED, M.HEADING, M.SIGNAL_STRENGTH],
            lastTelemetryAt: new Date(NOW),
            readingCount: 40,
          },
        },
      ]);

      await expect(vehicleCapabilities(phoneOnlyOwner, 'vehicle-1')).resolves.toEqual({
        hasDevice: true,
        deviceStatus: DeviceStatus.ACTIVE,
        observedMetrics: [M.LOCATION, M.SPEED, M.SIGNAL_STRENGTH],
        supportedMetrics: [M.LOCATION, M.SPEED, M.HEADING, M.SIGNAL_STRENGTH],
        lastReadingAt: at(0),
        readingCount: 40,
      });
    });

    it('takes the latest reading from anything but a camera unit, unmerged', async () => {
      db.telemetryReading.findFirst.mockResolvedValueOnce(row(phone(0)));

      const reading = await latestReadingOnPlan('vehicle-1', false);

      expect(db.telemetryReading.findFirst).toHaveBeenCalledWith({
        where: {
          vehicleId: 'vehicle-1',
          metrics: { hasSome: MOBILE_DEVICE_METRICS },
          device: { role: { not: DeviceRole.CAMERA } },
        },
        include: { diagnostics: true },
        orderBy: { recordedAt: 'desc' },
      });
      expect(db.telemetryReading.groupBy).not.toHaveBeenCalled();
      expect(reading?.speedKph).toBe(42);
      expect(reading?.rpm).toBeNull();
    });

    it('reads history from anything but a camera unit', async () => {
      db.telemetryReading.count.mockResolvedValueOnce(1);
      db.telemetryReading.findMany.mockResolvedValueOnce([row(phone(0))]);

      const history = await telemetryHistory(phoneOnlyOwner, {
        vehicleId: 'vehicle-1',
        page: 1,
        pageSize: 50,
      });

      expect(db.telemetryReading.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: 'org-1',
            vehicleId: 'vehicle-1',
            metrics: { hasSome: MOBILE_DEVICE_METRICS },
            device: { role: { not: DeviceRole.CAMERA } },
          }),
        }),
      );
      expect(history.items).toHaveLength(1);
      expect(history.items[0]?.signalStrength).toBe(-71);
      expect(history.items[0]?.rpm).toBeNull();
    });
  });

  it('reports no device when none is assigned', async () => {
    db.deviceAssignment.findMany.mockResolvedValueOnce([]);

    await expect(vehicleCapabilities(admin, 'vehicle-1')).resolves.toEqual({
      hasDevice: false,
      deviceStatus: null,
      observedMetrics: [],
      supportedMetrics: [],
      lastReadingAt: null,
      readingCount: 0,
    });
  });

  describe('sampled history', () => {
    const FIVE_MINUTES = 300_000;
    // NOW sits on a five-minute (and an hour) boundary, so the newest slot starts at NOW.
    const newestSlot = Math.floor(NOW / FIVE_MINUTES);
    const sampled = { vehicleId: 'vehicle-1', intervalSeconds: 300, page: 1, pageSize: 3 };

    type Stored = ReturnType<typeof row>;
    interface Condition {
      deviceId?: string;
      recordedAt?: { gte?: Date; lt?: Date };
      id?: { in: string[] };
    }
    type Where = { AND?: unknown[] };

    /**
     * The readings table, for the queries sampled history makes. The caller's
     * scope (the first `AND` term) is pinned by assertion, not evaluated.
     */
    function storeReadings(...readings: TelemetryReadingSummary[]) {
      const stored = readings
        .map(row)
        .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime());
      const matches = (reading: Stored, { AND = [] }: Where): boolean =>
        AND.slice(1).every((term) => {
          const { deviceId, recordedAt, id } = term as Condition;
          return (
            (deviceId === undefined || reading.deviceId === deviceId) &&
            (!recordedAt?.gte || reading.recordedAt >= recordedAt.gte) &&
            (!recordedAt?.lt || reading.recordedAt < recordedAt.lt) &&
            (!id || id.in.includes(reading.id))
          );
        });

      db.telemetryReading.findFirst.mockImplementation(async ({ where }: { where: Where }) => {
        const found = stored.find((reading) => matches(reading, where));
        return found ? { id: found.id, recordedAt: found.recordedAt } : null;
      });
      db.telemetryReading.groupBy.mockImplementation(async ({ where }: { where: Where }) =>
        [
          ...new Set(
            stored.filter((reading) => matches(reading, where)).map(({ deviceId }) => deviceId),
          ),
        ].map((deviceId) => ({ deviceId })),
      );
      db.telemetryReading.findMany.mockImplementation(async ({ where }: { where: Where }) =>
        stored.filter((reading) => matches(reading, where)),
      );
    }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW + 3 * 60_000);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('fills every interval of the page with the vehicle’s combined picture', async () => {
      storeReadings(
        phone(120_000),
        esp32(118_000),
        // Older in the same interval: the interval shows each device's newest.
        esp32(60_000, { rpm: 700 }),
        // Only the OBD unit was reporting five minutes earlier; nothing ten
        // minutes earlier; and an older reading beyond this page.
        esp32(-100_000),
        phone(-20 * 60_000),
      );

      const history = await telemetryHistory(admin, sampled);

      expect(history.items).toHaveLength(2);
      expect(history.items[0]).toMatchObject({
        recordedAt: at(120_000),
        speedKph: 42,
        rpm: 1850,
        fuelLevel: 61,
      });
      expect(history.items[1]).toMatchObject({
        recordedAt: at(-100_000),
        speedKph: null,
        rpm: 1850,
      });

      // The rows fetched are only the chosen ones, still under the caller's scope.
      expect(db.telemetryReading.findMany).toHaveBeenCalledTimes(1);
      expect(db.telemetryReading.findMany).toHaveBeenCalledWith({
        where: {
          AND: [
            expect.objectContaining({ vehicleId: 'vehicle-1' }),
            { id: { in: ['phone@120000', 'esp32@118000', 'esp32@-100000'] } },
          ],
        },
        include: MERGEABLE,
      });
      expect(db.telemetryReading.count).not.toHaveBeenCalled();

      // Older readings exist, so the slots run back to the start of the window.
      const oldestSlot = Math.floor((NOW + 3 * 60_000 - 86_400_000) / FIVE_MINUTES);
      expect(history.pagination).toMatchObject({
        page: 1,
        pageSize: 3,
        total: newestSlot - oldestSlot + 1,
        hasNextPage: true,
      });
    });

    it('finds the page’s devices once, then looks up one row per device per interval', async () => {
      storeReadings(phone(120_000), esp32(118_000), esp32(-100_000));

      await telemetryHistory(admin, sampled);

      expect(db.telemetryReading.groupBy).toHaveBeenCalledTimes(1);
      expect(db.telemetryReading.groupBy).toHaveBeenCalledWith({
        by: ['deviceId'],
        where: {
          AND: [
            expect.objectContaining({ vehicleId: 'vehicle-1' }),
            {
              recordedAt: {
                gte: new Date((newestSlot - 2) * FIVE_MINUTES),
                lt: new Date((newestSlot + 1) * FIVE_MINUTES),
              },
            },
          ],
        },
      });
      // The newest reading, the "anything older" check, and 3 intervals × 2 devices.
      expect(db.telemetryReading.findFirst).toHaveBeenCalledTimes(8);
      expect(db.telemetryReading.findFirst).toHaveBeenCalledWith({
        where: {
          AND: [
            expect.objectContaining({ vehicleId: 'vehicle-1' }),
            { deviceId: 'esp32' },
            {
              recordedAt: {
                gte: new Date((newestSlot - 1) * FIVE_MINUTES),
                lt: new Date(newestSlot * FIVE_MINUTES),
              },
            },
          ],
        },
        orderBy: { recordedAt: 'desc' },
        select: { id: true },
      });
    });

    it('runs the lookups a few at a time', async () => {
      storeReadings(phone(120_000), esp32(118_000), esp32(-40 * 60_000));
      let running = 0;
      let most = 0;
      const lookup = db.telemetryReading.findFirst.getMockImplementation();
      db.telemetryReading.findFirst.mockImplementation(async (args: unknown) => {
        running += 1;
        most = Math.max(most, running);
        await Promise.resolve();
        running -= 1;
        return lookup?.(args);
      });

      await telemetryHistory(admin, { ...sampled, pageSize: 20 });

      // 20 intervals × 2 devices, never more than a batch in flight.
      expect(db.telemetryReading.findFirst.mock.calls.length).toBeGreaterThan(40);
      expect(most).toBeLessThanOrEqual(8);
    });

    it('merges every device in an interval longer than the live window', async () => {
      vi.setSystemTime(NOW + 60 * 60_000);
      // The phone outlived the OBD unit by nineteen minutes inside one hour.
      storeReadings(phone(59 * 60_000), esp32(40 * 60_000));

      const history = await telemetryHistory(admin, {
        ...sampled,
        intervalSeconds: 3_600,
      });

      expect(history.items).toHaveLength(1);
      expect(history.items[0]).toMatchObject({ speedKph: 42, rpm: 1850, fuelLevel: 61 });
    });

    it('is the last page when nothing older exists', async () => {
      storeReadings(phone(120_000), esp32(-100_000));

      const history = await telemetryHistory(admin, sampled);

      expect(history.pagination).toMatchObject({
        total: 3,
        totalPages: 1,
        hasNextPage: false,
      });
    });

    it('pages back through time by interval, not by row', async () => {
      storeReadings(phone(120_000), esp32(-20 * 60_000));

      const history = await telemetryHistory(admin, { ...sampled, page: 2 });

      // Page 2 is the three intervals before page 1's.
      expect(db.telemetryReading.groupBy).toHaveBeenCalledWith({
        by: ['deviceId'],
        where: {
          AND: [
            expect.anything(),
            {
              recordedAt: {
                gte: new Date((newestSlot - 5) * FIVE_MINUTES),
                lt: new Date((newestSlot - 2) * FIVE_MINUTES),
              },
            },
          ],
        },
      });
      expect(history.items).toMatchObject([{ recordedAt: at(-20 * 60_000), rpm: 1850 }]);
      expect(history.pagination).toMatchObject({ page: 2, hasNextPage: false });
    });

    it('stops at the start of the retention window', async () => {
      storeReadings(phone(120_000));

      const history = await telemetryHistory(admin, { ...sampled, page: 1_000 });

      expect(history.items).toEqual([]);
      expect(history.pagination.hasNextPage).toBe(false);
      expect(db.telemetryReading.groupBy).not.toHaveBeenCalled();
    });

    it('answers an empty page when nothing matches', async () => {
      storeReadings();

      const history = await telemetryHistory(admin, sampled);

      expect(history.items).toEqual([]);
      expect(history.pagination.total).toBe(0);
      expect(db.telemetryReading.groupBy).not.toHaveBeenCalled();
    });
  });
});
