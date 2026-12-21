import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthContext } from '../src/auth/context';
import type * as PrismaModule from '../src/database/prisma';
import { TERMINAL_TOOLS } from '../src/modules/ai/tools/terminal.tools';
import type { ToolContext } from '../src/modules/ai/tools/tool.types';
import type { TelemetryReadingSummary } from '../src/modules/telemetry/reading-summary';

/**
 * How old the in-cab assistant says the vehicle's position is.
 *
 * With a phone and an OBD unit on one vehicle, the latest reading carries the
 * newest device's time, and that device may have no GPS: an ESP32 posting
 * every five seconds made a phone's position look current however old it was.
 * The age is the position's own. No database: the reads are mocked.
 */

const db = vi.hoisted(() => ({ terminalSession: { findFirst: vi.fn() } }));
const latestReadingForVehicle = vi.hoisted(() => vi.fn());

vi.mock('../src/database/prisma', async (importOriginal) => ({
  ...(await importOriginal<typeof PrismaModule>()),
  prisma: db,
}));
vi.mock('../src/modules/telemetry/telemetry.service', () => ({ latestReadingForVehicle }));
vi.mock('../src/modules/terminal/navigation.service', () => ({ findServices: vi.fn() }));

const NOW = Date.parse('2026-12-21T10:00:00.000Z');
const at = (offsetMs: number): string => new Date(NOW + offsetMs).toISOString();

const positionTool = TERMINAL_TOOLS.find((tool) => tool.name === 'get_current_vehicle_position');
const context = {
  auth: { driverId: 'driver-1' } as AuthContext,
  organizationId: 'org-1',
} satisfies ToolContext;

/** Only the fields the position tool reads. */
function reading(fields: Partial<TelemetryReadingSummary>): TelemetryReadingSummary {
  return {
    recordedAt: at(0),
    metrics: [],
    simulatedMetrics: [],
    latitude: 28.61,
    longitude: 77.2,
    speedKph: 0,
    heading: null,
    ...fields,
  } as TelemetryReadingSummary;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db.terminalSession.findFirst.mockResolvedValue({
    id: 'session-1',
    vehicleId: 'vehicle-1',
    organizationId: 'org-1',
    status: 'ACTIVE',
    vehicle: { registrationNumber: 'UP32ES0001', vehicleType: 'TRUCK' },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('get_current_vehicle_position', () => {
  it('dates the position by the frame it came from, not the newest device’s', async () => {
    latestReadingForVehicle.mockResolvedValueOnce(
      reading({ recordedAt: at(0), locationRecordedAt: at(-140_000) }),
    );

    const answer = await positionTool?.handler(context, {});

    expect(answer?.data).toMatchObject({ recordedAt: at(-140_000), ageSeconds: 140 });
  });

  it('warns when that position is stale, however fresh the engine data is', async () => {
    latestReadingForVehicle.mockResolvedValueOnce(
      reading({ recordedAt: at(-5_000), locationRecordedAt: at(-7 * 60_000) }),
    );

    const answer = await positionTool?.handler(context, {});

    expect(answer?.caveats).toEqual([
      'The last position is 7 minutes old. Say so rather than implying it is live.',
    ]);
  });

  it('dates a single device’s position by the reading itself, as before', async () => {
    latestReadingForVehicle.mockResolvedValueOnce(reading({ recordedAt: at(-30_000) }));

    const answer = await positionTool?.handler(context, {});

    expect(answer?.data).toMatchObject({ recordedAt: at(-30_000), ageSeconds: 30 });
    expect(answer?.caveats).toEqual([]);
  });
});
