import {
  DeviceAssignmentStatus,
  DeviceType,
  type DriverWarningKind,
  type DriverWarningPayload,
} from '@saarthi/shared';
import { prisma } from '../../database/prisma';
import { logger } from '../../lib/logger';
import { broadcastDriverWarning } from '../../realtime/realtime.service';

const cabWarningLogger = logger.child({ module: 'devices:cab-warning' });

export interface CabWarning {
  kind: DriverWarningKind;
  vehicleId: string;
  /** The driver signed on to the vehicle, whose own phone hears it first. */
  driverId: string | null;
  occurredAt: Date;
  observedValue?: number | null;
  threshold?: number | null;
  unit?: string | null;
  place?: string | null;
}

/**
 * The devices in the cab that should say a warning aloud.
 *
 * The signed-on driver's own phone when it is paired to the vehicle, and only
 * that: a fitted terminal saying the same sentence a beat later would be two
 * voices for one event. Without one, the vehicle's fitted terminals speak. A
 * phone paired across shifts for a different driver is never told, because its
 * owner is not the one driving.
 */
export async function cabDevicesFor(vehicleId: string, driverId: string | null): Promise<string[]> {
  const assignments = await prisma.deviceAssignment.findMany({
    where: {
      vehicleId,
      status: DeviceAssignmentStatus.ACTIVE,
      device: { deviceType: DeviceType.VEHICLE_TERMINAL },
    },
    select: { deviceId: true, driverId: true },
  });
  const ownPhone = driverId ? assignments.filter((row) => row.driverId === driverId) : [];
  if (ownPhone.length > 0) return ownPhone.map((row) => row.deviceId);
  return assignments.filter((row) => row.driverId === null).map((row) => row.deviceId);
}

/**
 * Tell the cab. Never throws: a warning that cannot be delivered must not cost
 * the reading, the alert or the score event that caused it.
 */
export async function warnCab(warning: CabWarning): Promise<void> {
  try {
    const devices = await cabDevicesFor(warning.vehicleId, warning.driverId);
    if (devices.length === 0) return;
    const payload: DriverWarningPayload = {
      kind: warning.kind,
      vehicleId: warning.vehicleId,
      occurredAt: warning.occurredAt.toISOString(),
      observedValue: warning.observedValue ?? null,
      threshold: warning.threshold ?? null,
      unit: warning.unit ?? null,
      place: warning.place ?? null,
    };
    await broadcastDriverWarning(devices, payload);
  } catch (error) {
    cabWarningLogger.warn(
      { err: error, vehicleId: warning.vehicleId, kind: warning.kind },
      'Cab warning not delivered',
    );
  }
}
