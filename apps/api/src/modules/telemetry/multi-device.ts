import { DeviceStatus, TELEMETRY_METRICS, TelemetryMetric } from '@saarthi/shared';
import type { TelemetryReadingSummary } from './reading-summary';

/**
 * One vehicle, several reporting devices.
 *
 * A vehicle can report through two devices at once: the driver's phone
 * (position, speed, motion) and an in-cab unit reading the OBD port (engine,
 * fuel, fault codes — and no position at all). Each stored reading is one
 * device's frame, so "the vehicle's latest reading" taken as a single row is
 * simply whichever device posted last. The live panel built from it flipped
 * every few seconds between a frame with no engine and a frame with no
 * position, and the capability card described only one of the two devices.
 *
 * These are the pure halves of combining them; the queries stay in
 * `telemetry.service.ts`.
 */

/**
 * How often a parked phone reports: once a minute, with the same position
 * (`STATIONARY_REPORT_INTERVAL_MS` in the Saarthi Device app). The slowest
 * cadence of a device in normal use; the OBD unit posts every five seconds.
 */
const PARKED_PHONE_REPORT_INTERVAL_MS = 60_000;

/**
 * How far behind the newest frame another device's frame may be and still be
 * merged into the live picture.
 *
 * Short, because a merged figure is shown under the newest frame's timestamp,
 * as current. A device that falls silent has to drop out quickly: the OBD unit
 * stops posting when the engine is switched off, and a phone that dies at
 * speed stops posting its position, and either one's last figure would
 * otherwise read as live — "RPM 750" on a parked truck. Two and a half of a
 * parked phone's reports, so one late or lost report does not make its
 * position blink out beside a five-second OBD stream.
 *
 * Measured from the newest frame, not from now: a vehicle parked overnight
 * still shows the last picture its devices gave together, under its real (old)
 * timestamp.
 */
export const LIVE_MERGE_WINDOW_MS = 2.5 * PARKED_PHONE_REPORT_INTERVAL_MS;

/** Every summary field other than the reading's identity and its metric lists. */
type MetricField = Exclude<
  keyof TelemetryReadingSummary,
  | 'id'
  | 'deviceId'
  | 'vehicleId'
  | 'recordedAt'
  | 'receivedAt'
  | 'locationRecordedAt'
  | 'metrics'
  | 'simulatedMetrics'
  | 'simulated'
>;

/**
 * Which summary fields each metric fills.
 *
 * A `Record` over every metric, so a metric added to the enum fails to compile
 * here until somebody decides where its value lives — rather than being
 * silently listed as present with its value left behind on another frame.
 */
const METRIC_FIELDS: Record<TelemetryMetric, readonly MetricField[]> = {
  [TelemetryMetric.LOCATION]: ['latitude', 'longitude'],
  [TelemetryMetric.SPEED]: ['speedKph'],
  [TelemetryMetric.HEADING]: ['heading'],
  [TelemetryMetric.ALTITUDE]: ['altitude'],
  // Stored on the row, not carried by the summary.
  [TelemetryMetric.GPS_ACCURACY]: [],
  [TelemetryMetric.SATELLITES]: ['satellites'],
  [TelemetryMetric.RPM]: ['rpm'],
  [TelemetryMetric.ENGINE_LOAD]: ['engineLoad'],
  [TelemetryMetric.COOLANT_TEMPERATURE]: ['coolantTemperature'],
  [TelemetryMetric.INTAKE_TEMPERATURE]: ['intakeTemperature'],
  [TelemetryMetric.FUEL_LEVEL]: ['fuelLevel'],
  [TelemetryMetric.FUEL_RATE]: ['fuelRate'],
  [TelemetryMetric.THROTTLE_POSITION]: ['throttlePosition'],
  [TelemetryMetric.BATTERY_VOLTAGE]: ['batteryVoltage'],
  [TelemetryMetric.ODOMETER]: ['odometerKm'],
  // Stored on the row and on the vehicle, not carried by the summary.
  [TelemetryMetric.VIN]: [],
  // Fault codes travel with the frame that read them, never mixed across two.
  [TelemetryMetric.DTC]: ['diagnostics'],
  // The harsh-event flags belong to the same frame as the axes that raised them.
  [TelemetryMetric.ACCELEROMETER]: [
    'accelerationX',
    'accelerationY',
    'accelerationZ',
    'harshBraking',
    'harshAcceleration',
    'suddenMovement',
  ],
  [TelemetryMetric.DEVICE_TEMPERATURE]: ['deviceTemperature'],
  [TelemetryMetric.SIGNAL_STRENGTH]: ['signalStrength'],
};

/** A merged reading's figures before any frame fills them: what "not reported" looks like. */
const UNREPORTED: Pick<TelemetryReadingSummary, MetricField> = {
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
};

/**
 * The reporting device's own condition rather than the vehicle's. A phone's
 * cellular signal and an in-cab unit's Wi-Fi signal are different radios, so
 * these come from one device, never mixed (`MergeOptions.healthDeviceId`).
 */
const DEVICE_HEALTH_METRICS: ReadonlySet<TelemetryMetric> = new Set([
  TelemetryMetric.SIGNAL_STRENGTH,
  TelemetryMetric.DEVICE_TEMPERATURE,
]);

/**
 * Figures only a live connection to the engine's computer can measure — the
 * connection that also reads its fault codes. Not fuel level or odometer,
 * which a tracker's fuel sender or GPS can measure without one.
 */
const ECU_METRICS: readonly TelemetryMetric[] = [
  TelemetryMetric.RPM,
  TelemetryMetric.ENGINE_LOAD,
  TelemetryMetric.COOLANT_TEMPERATURE,
  TelemetryMetric.INTAKE_TEMPERATURE,
  TelemetryMetric.THROTTLE_POSITION,
  TelemetryMetric.FUEL_RATE,
];

/**
 * Whether this frame's figure for a metric was invented. A frame the simulator
 * produced as a whole (`simulated`) invented every figure in it.
 */
function isInvented(frame: TelemetryReadingSummary, metric: TelemetryMetric): boolean {
  return frame.simulated || frame.simulatedMetrics.includes(metric);
}

function copyField<K extends MetricField>(
  target: TelemetryReadingSummary,
  source: TelemetryReadingSummary,
  field: K,
): void {
  target[field] = source[field];
}

const recordedAtMs = (frame: TelemetryReadingSummary): number => Date.parse(frame.recordedAt);

export interface MergeOptions {
  /** How far behind the newest frame another frame may be. `LIVE_MERGE_WINDOW_MS` by default. */
  windowMs?: number;
  /**
   * The device whose own signal strength and temperature are shown: the
   * vehicle's designated telemetry device. The newest frame's when it is
   * absent or not among the merged frames.
   */
  healthDeviceId?: string | null;
}

/**
 * The vehicle's latest picture from every device still reporting on it.
 *
 * Takes each device's newest frame, keeps those within `windowMs` of the newest
 * one, and fills each metric from the frame that should speak for it:
 *
 *  - a measurement beats an invented figure, however much newer the invented
 *    one is — a phone's simulated RPM must never shadow the RPM an OBD unit
 *    actually read;
 *  - otherwise the newest frame wins;
 *  - device health (signal strength, device temperature) comes from one device
 *    only (`healthDeviceId`), so a gauge never jumps between two radios;
 *  - invented fault codes are dropped when a frame in the merge measured the
 *    engine: that device reads the codes too, and names none (the adapters
 *    report DTC only when there are codes), which is a measured "no faults".
 *
 * `id`, `deviceId`, `recordedAt` and `receivedAt` are the newest frame's, so the
 * timestamp shown is the latest the vehicle reported; `locationRecordedAt` says
 * when the position was taken, which can be older. `simulatedMetrics` names
 * every merged figure that was invented, and `simulated` is true only when
 * every frame that contributed was the simulator's — anything less is "partly
 * simulated", which the per-metric list already says.
 *
 * With a single live device the newest frame is returned untouched, so a
 * vehicle with one device reads exactly as it always did.
 */
export function mergeLatestReadings(
  readings: readonly TelemetryReadingSummary[],
  { windowMs = LIVE_MERGE_WINDOW_MS, healthDeviceId = null }: MergeOptions = {},
): TelemetryReadingSummary | null {
  // Newest first, one frame per device. The sort is stable, so on a tie the
  // caller's order decides.
  const newestPerDevice = new Map<string, TelemetryReadingSummary>();
  for (const frame of [...readings].sort((a, b) => recordedAtMs(b) - recordedAtMs(a))) {
    if (!newestPerDevice.has(frame.deviceId)) newestPerDevice.set(frame.deviceId, frame);
  }

  const frames = [...newestPerDevice.values()];
  const newest = frames[0];
  if (!newest) return null;

  const cutoff = recordedAtMs(newest) - windowMs;
  const live = frames.filter((frame) => recordedAtMs(frame) >= cutoff);
  if (live.length === 1) return newest;

  const healthFrame = live.find((frame) => frame.deviceId === healthDeviceId) ?? newest;
  const engineMeasured = live.some((frame) =>
    ECU_METRICS.some((metric) => frame.metrics.includes(metric) && !isInvented(frame, metric)),
  );

  const merged: TelemetryReadingSummary = {
    ...newest,
    ...UNREPORTED,
    diagnostics: [],
    metrics: [],
    simulatedMetrics: [],
  };
  const contributors = new Set<TelemetryReadingSummary>();

  for (const metric of TELEMETRY_METRICS) {
    const candidates = DEVICE_HEALTH_METRICS.has(metric) ? [healthFrame] : live;
    const carriers = candidates.filter((frame) => frame.metrics.includes(metric));
    const source = carriers.find((frame) => !isInvented(frame, metric)) ?? carriers[0];
    if (!source) continue;
    if (metric === TelemetryMetric.DTC && engineMeasured && isInvented(source, metric)) continue;

    for (const field of METRIC_FIELDS[metric]) copyField(merged, source, field);
    merged.metrics.push(metric);
    if (isInvented(source, metric)) merged.simulatedMetrics.push(metric);
    if (metric === TelemetryMetric.LOCATION) merged.locationRecordedAt = source.recordedAt;
    contributors.add(source);
  }

  merged.simulated =
    contributors.size === 0
      ? newest.simulated
      : [...contributors].every((frame) => frame.simulated);
  return merged;
}

/** What one assigned device says about itself, as `hardware_devices` holds it. */
export interface DeviceCapabilityRecord {
  status: string;
  observedMetrics: string[];
  supportedMetrics: string[];
  lastTelemetryAt: Date | null;
  readingCount: number;
}

export interface CombinedCapabilities {
  deviceStatus: string;
  observedMetrics: string[];
  supportedMetrics: string[];
  lastReadingAt: Date | null;
  readingCount: number;
}

/**
 * What every device fitted to a vehicle can tell us, together.
 *
 * Metrics are the union — a fuel-rate tile is offered when *any* device on the
 * vehicle reports fuel rate — reading counts are summed and the last reading is
 * the most recent of any device.
 *
 * The status is ACTIVE when any device is, because the question the card
 * answers is "is this vehicle reporting": a phone that went quiet at the end of
 * a shift must not label the vehicle offline while its OBD unit is streaming.
 * When none is active, the first device's status stands — callers pass the
 * vehicle's telemetry source first, as the single-device answer always did.
 *
 * Null for an empty list: no device is fitted.
 */
export function combineDeviceCapabilities(
  devices: readonly DeviceCapabilityRecord[],
): CombinedCapabilities | null {
  const [primary] = devices;
  if (!primary) return null;

  let lastReadingAt: Date | null = null;
  for (const device of devices) {
    if (device.lastTelemetryAt && (!lastReadingAt || device.lastTelemetryAt > lastReadingAt)) {
      lastReadingAt = device.lastTelemetryAt;
    }
  }

  return {
    deviceStatus: devices.some((device) => device.status === DeviceStatus.ACTIVE)
      ? DeviceStatus.ACTIVE
      : primary.status,
    observedMetrics: [...new Set(devices.flatMap((device) => device.observedMetrics))],
    supportedMetrics: [...new Set(devices.flatMap((device) => device.supportedMetrics))],
    lastReadingAt,
    readingCount: devices.reduce((total, device) => total + device.readingCount, 0),
  };
}
