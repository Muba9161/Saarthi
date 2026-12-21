import { DeviceRole, MOBILE_DEVICE_METRICS, TelemetryMetric } from '@saarthi/shared';
import type { Prisma } from '../../database/prisma';

/**
 * A telemetry reading as the API returns it, and the phone-only cut of it.
 *
 * Shaping only, no queries: the stored row becomes a summary here, and what a
 * plan without live telemetry may see is decided here, so every read in
 * `telemetry.service.ts` and the multi-device merge share one definition.
 */

/** A stored reading with its fault codes, as every telemetry read loads it. */
export type ReadingRecord = Prisma.TelemetryReadingGetPayload<{
  include: { diagnostics: true };
}>;

export interface TelemetryReadingSummary {
  id: string;
  deviceId: string;
  vehicleId: string;
  recordedAt: string;
  receivedAt: string;
  /**
   * When the position was taken, on a reading combined from several devices
   * (`mergeLatestReadings`): it can come from a frame older than `recordedAt`.
   * Absent means `recordedAt`.
   */
  locationRecordedAt?: string;
  /** Which values below are genuinely present. */
  metrics: TelemetryMetric[];
  /**
   * Which of those values were invented rather than measured.
   *
   * A phone sends a real position and a simulated RPM in the same reading, so
   * this is a subset of `metrics` rather than a flag on the whole row. A
   * consumer that renders a value without checking this will eventually show an
   * operator a coolant temperature a test app made up, and send a working truck
   * to a workshop.
   */
  simulatedMetrics: TelemetryMetric[];
  latitude: number | null;
  longitude: number | null;
  speedKph: number | null;
  heading: number | null;
  altitude: number | null;
  satellites: number | null;
  rpm: number | null;
  engineLoad: number | null;
  coolantTemperature: number | null;
  intakeTemperature: number | null;
  fuelLevel: number | null;
  fuelRate: number | null;
  throttlePosition: number | null;
  batteryVoltage: number | null;
  odometerKm: number | null;
  accelerationX: number | null;
  accelerationY: number | null;
  accelerationZ: number | null;
  harshBraking: boolean;
  harshAcceleration: boolean;
  suddenMovement: boolean;
  deviceTemperature: number | null;
  signalStrength: number | null;
  diagnostics: { code: string; description: string | null; confirmed: boolean }[];
  simulated: boolean;
}

export function toReadingSummary(reading: ReadingRecord): TelemetryReadingSummary {
  return {
    id: reading.id,
    deviceId: reading.deviceId,
    vehicleId: reading.vehicleId,
    recordedAt: reading.recordedAt.toISOString(),
    receivedAt: reading.receivedAt.toISOString(),
    metrics: reading.metrics as TelemetryMetric[],
    simulatedMetrics: reading.simulatedMetrics as TelemetryMetric[],
    latitude: reading.latitude,
    longitude: reading.longitude,
    speedKph: reading.speedKph,
    heading: reading.heading,
    altitude: reading.altitude,
    satellites: reading.satellites,
    rpm: reading.rpm,
    engineLoad: reading.engineLoad,
    coolantTemperature: reading.coolantTemperature,
    intakeTemperature: reading.intakeTemperature,
    fuelLevel: reading.fuelLevel,
    fuelRate: reading.fuelRate,
    throttlePosition: reading.throttlePosition,
    batteryVoltage: reading.batteryVoltage,
    odometerKm: reading.odometerKm,
    accelerationX: reading.accelerationX,
    accelerationY: reading.accelerationY,
    accelerationZ: reading.accelerationZ,
    harshBraking: reading.harshBraking,
    harshAcceleration: reading.harshAcceleration,
    suddenMovement: reading.suddenMovement,
    deviceTemperature: reading.deviceTemperature,
    signalStrength: reading.signalStrength,
    diagnostics: reading.diagnostics.map((code) => ({
      code: code.code,
      description: code.description,
      confirmed: code.confirmed,
    })),
    simulated: reading.simulated,
  };
}

/**
 * What an account without a tracker is shown: what the driver's phone measured.
 *
 * Position, speed and motion come from the phone itself, and they describe the
 * vehicle's movement whether or not a tracker is fitted. Engine, fuel and fault
 * codes are different — a phone cannot read them, so from a phone they are
 * simulated, and reading them off the vehicle is what a tracker is bought for.
 * They are removed here rather than hidden by the UI, so no client can show them.
 */
export const PHONE_METRICS = new Set<TelemetryMetric>(MOBILE_DEVICE_METRICS);

/**
 * Readings carrying at least one figure a phone can measure, from anything but
 * a camera unit.
 *
 * A camera unit contributes no position (`DeviceRole.CAMERA`), but an ESP32-CAM
 * reports its own Wi-Fi signal strength, which is on the phone list, so its
 * frames passed as signal-only "phone readings". Excluded by role rather than
 * by naming the phone, so a GPS tracker's position shows exactly as before.
 */
export const PHONE_READING_FILTER = {
  metrics: { hasSome: MOBILE_DEVICE_METRICS },
  device: { role: { not: DeviceRole.CAMERA } },
} satisfies Prisma.TelemetryReadingWhereInput;

export function toPhoneOnlySummary(summary: TelemetryReadingSummary): TelemetryReadingSummary {
  const keep = (metric: TelemetryMetric): boolean => PHONE_METRICS.has(metric);
  const motion = keep(TelemetryMetric.ACCELEROMETER);

  return {
    ...summary,
    metrics: summary.metrics.filter(keep),
    simulatedMetrics: summary.simulatedMetrics.filter(keep),
    latitude: keep(TelemetryMetric.LOCATION) ? summary.latitude : null,
    longitude: keep(TelemetryMetric.LOCATION) ? summary.longitude : null,
    speedKph: keep(TelemetryMetric.SPEED) ? summary.speedKph : null,
    heading: keep(TelemetryMetric.HEADING) ? summary.heading : null,
    altitude: keep(TelemetryMetric.ALTITUDE) ? summary.altitude : null,
    satellites: keep(TelemetryMetric.SATELLITES) ? summary.satellites : null,
    rpm: keep(TelemetryMetric.RPM) ? summary.rpm : null,
    engineLoad: keep(TelemetryMetric.ENGINE_LOAD) ? summary.engineLoad : null,
    coolantTemperature: keep(TelemetryMetric.COOLANT_TEMPERATURE)
      ? summary.coolantTemperature
      : null,
    intakeTemperature: keep(TelemetryMetric.INTAKE_TEMPERATURE) ? summary.intakeTemperature : null,
    fuelLevel: keep(TelemetryMetric.FUEL_LEVEL) ? summary.fuelLevel : null,
    fuelRate: keep(TelemetryMetric.FUEL_RATE) ? summary.fuelRate : null,
    throttlePosition: keep(TelemetryMetric.THROTTLE_POSITION) ? summary.throttlePosition : null,
    batteryVoltage: keep(TelemetryMetric.BATTERY_VOLTAGE) ? summary.batteryVoltage : null,
    odometerKm: keep(TelemetryMetric.ODOMETER) ? summary.odometerKm : null,
    accelerationX: motion ? summary.accelerationX : null,
    accelerationY: motion ? summary.accelerationY : null,
    accelerationZ: motion ? summary.accelerationZ : null,
    harshBraking: motion && summary.harshBraking,
    harshAcceleration: motion && summary.harshAcceleration,
    suddenMovement: motion && summary.suddenMovement,
    deviceTemperature: keep(TelemetryMetric.DEVICE_TEMPERATURE) ? summary.deviceTemperature : null,
    signalStrength: keep(TelemetryMetric.SIGNAL_STRENGTH) ? summary.signalStrength : null,
    diagnostics: keep(TelemetryMetric.DTC) ? summary.diagnostics : [],
  };
}
