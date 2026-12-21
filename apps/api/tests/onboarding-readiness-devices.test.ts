import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TelemetryMetric } from '@saarthi/shared';
import type * as PrismaModule from '../src/database/prisma';
import { readiness } from '../src/modules/sales/onboarding.service';
import type { TelemetryReadingSummary } from '../src/modules/telemetry/reading-summary';

/**
 * The first-vehicle readiness check on a vehicle with a phone and an in-cab OBD
 * unit paired at once.
 *
 * It used to take the single newest reading, so "OBD connected" flipped between
 * confirmed and "no engine data" depending on which device had posted last, and
 * the newest pairing alone decided whether the Driver App counted as connected.
 * No database: the reads are mocked, and the merged latest reading is the
 * telemetry module's own (tested with it).
 */

const db = vi.hoisted(() => ({
  truck: { findUnique: vi.fn() },
  vehicleTracker: { findFirst: vi.fn() },
  deviceAssignment: { findMany: vi.fn() },
  terminalSession: { findFirst: vi.fn() },
}));
const latestReadingForVehicle = vi.hoisted(() => vi.fn());

vi.mock('../src/database/prisma', async (importOriginal) => ({
  ...(await importOriginal<typeof PrismaModule>()),
  prisma: db,
}));
vi.mock('../src/modules/telemetry/telemetry.service', () => ({ latestReadingForVehicle }));

const M = TelemetryMetric;
const NOW = Date.parse('2026-12-21T10:00:00.000Z');

/** Only the fields the readiness steps read; the rest of the summary is irrelevant here. */
function latest(
  metrics: TelemetryMetric[],
  simulatedMetrics: TelemetryMetric[] = [],
): TelemetryReadingSummary {
  return {
    recordedAt: new Date(NOW).toISOString(),
    metrics,
    simulatedMetrics,
  } as TelemetryReadingSummary;
}

const esp32Pairing = {
  assignedAt: new Date(NOW - 60_000),
  device: {
    id: 'esp32',
    deviceIdentifier: 'ESP32CAM-1',
    provider: 'ESP32_CAM',
    deviceType: 'DASHCAM',
    lastHeartbeatAt: null,
    platform: null,
    appVersion: null,
  },
};
const phonePairing = {
  assignedAt: new Date(NOW - 3_600_000),
  device: {
    id: 'phone',
    deviceIdentifier: 'PHONE-1',
    provider: 'MOBILE',
    deviceType: 'MOBILE_TEST_DEVICE',
    lastHeartbeatAt: new Date(NOW - 5_000),
    platform: 'Android',
    appVersion: '2.4.0',
  },
};

const step = (report: Awaited<ReturnType<typeof readiness>>, name: string) =>
  report.steps.find((entry) => entry.step === name);

beforeEach(() => {
  vi.resetAllMocks();
  db.truck.findUnique.mockResolvedValue({
    id: 'vehicle-1',
    organizationId: 'org-1',
    registrationNumber: 'UP32ES0001',
    lastLocationAt: null,
    lastLatitude: null,
    lastLongitude: null,
  });
  db.vehicleTracker.findFirst.mockResolvedValue(null);
  db.terminalSession.findFirst.mockResolvedValue(null);
  // Newest pairing first, as the query orders them: the OBD unit went in last.
  db.deviceAssignment.findMany.mockResolvedValue([esp32Pairing, phonePairing]);
});

describe('onboarding readiness with a phone and an OBD unit', () => {
  it('confirms the OBD from the vehicle’s merged reading, whichever device posted last', async () => {
    latestReadingForVehicle.mockResolvedValue(
      latest([M.LOCATION, M.SPEED, M.RPM, M.COOLANT_TEMPERATURE, M.SIGNAL_STRENGTH]),
    );

    const report = await readiness('vehicle-1');

    expect(latestReadingForVehicle).toHaveBeenCalledWith('vehicle-1');
    expect(step(report, 'OBD_CONNECTED')).toMatchObject({
      state: 'CONFIRMED',
      detail: 'The vehicle is reporting 2 engine values from its OBD port.',
      observedAt: new Date(NOW).toISOString(),
    });
    expect(step(report, 'TELEMETRY_RECEIVED')).toMatchObject({ state: 'CONFIRMED' });
  });

  it('finds the Driver App among the pairings, not only in the newest one', async () => {
    latestReadingForVehicle.mockResolvedValue(latest([M.LOCATION, M.SPEED]));

    const report = await readiness('vehicle-1');

    expect(step(report, 'DRIVER_APP_CONNECTED')).toMatchObject({
      state: 'CONFIRMED',
      detail: 'Android 2.4.0 last reported in.',
    });
    // The newest pairing still answers "is anything paired".
    expect(step(report, 'VEHICLE_CONNECTED')?.detail).toContain('ESP32CAM-1');
  });

  it('still refuses to count the app simulator’s engine figures as an OBD', async () => {
    latestReadingForVehicle.mockResolvedValue(latest([M.LOCATION, M.SPEED, M.RPM], [M.RPM]));

    const report = await readiness('vehicle-1');

    expect(step(report, 'OBD_CONNECTED')).toMatchObject({ state: 'PENDING' });
    expect(step(report, 'OBD_CONNECTED')?.detail).toContain('app simulator');
  });

  it('waits for the first reading when there is none', async () => {
    latestReadingForVehicle.mockResolvedValue(null);

    const report = await readiness('vehicle-1');

    expect(step(report, 'OBD_CONNECTED')).toMatchObject({ state: 'PENDING', observedAt: null });
    expect(step(report, 'TELEMETRY_RECEIVED')).toMatchObject({ state: 'PENDING' });
  });

  it('reports the app as unknown when only fitted hardware is paired', async () => {
    db.deviceAssignment.findMany.mockResolvedValue([esp32Pairing]);
    latestReadingForVehicle.mockResolvedValue(latest([M.RPM]));

    const report = await readiness('vehicle-1');

    expect(step(report, 'DRIVER_APP_CONNECTED')).toMatchObject({ state: 'UNKNOWN' });
  });
});
