import {
  DeviceCommandStatus,
  DeviceCommandType,
  Permission,
  hasAnyPermission,
} from '@saarthi/shared';
import { prisma } from '../../database/prisma';
import { logger } from '../../lib/logger';
import { issueSystemCommand } from './device-command.service';
import { driverPhoneAssignment } from './driver-phone.rules';

/**
 * A driver's phone as a camera the owner starts on demand.
 *
 * Humsafar registers two cameras when a driver's phone pairs to a vehicle, but
 * the phone does not stream on its own. It starts when somebody allowed to
 * control the vehicle's devices opens one of those cameras, and stops when the
 * last person watching closes it. The shift rule (no stream outside an approved
 * shift) is checked by the callers, in `camera.service.ts`, where the session
 * is recorded either way.
 *
 * Two safety nets sit behind the stop command, because a phone on a mobile
 * network can miss it: Humsafar stops by itself once its keep-alive reports no
 * viewers, and a START that was never collected is withdrawn rather than left
 * to start a camera nobody is waiting for.
 */

const phoneCameraLogger = logger.child({ module: 'devices:phone-camera' });

/**
 * How long a START stays worth delivering.
 *
 * About as long as a viewer waits for the picture. A phone that collects it
 * later would open its camera for nobody.
 */
const START_COMMAND_TTL_SECONDS = 60;
const STOP_COMMAND_TTL_SECONDS = 300;

export const PHONE_OFF_SHIFT_MESSAGE =
  'The driver is not on an approved shift. Their phone’s camera can only be opened during one.';

interface CameraRef {
  id: string;
  channel: number;
  deviceId: string;
  organizationId: string;
  device: { deviceIdentifier: string };
}

/** Starting a camera pointed at a driver is an action, not a read: the same rule as `POST /devices/:id/commands`. */
export function canStartPhoneCamera(permissions: readonly string[]): boolean {
  return hasAnyPermission(permissions, [Permission.DEVICES_MANAGE, Permission.DEVICES_PAIR]);
}

/**
 * Whether the device is publishing this camera now.
 *
 * Read from the open publish session rather than the camera's status, which a
 * phone that lost signal mid-stream leaves at ONLINE until the sweep runs.
 * A publish session is the one the device itself requested.
 */
export async function isPublishing(camera: { id: string; deviceId: string }): Promise<boolean> {
  const open = await prisma.videoStreamSession.count({
    where: {
      cameraId: camera.id,
      requestedById: camera.deviceId,
      status: 'ACTIVE',
      expiresAt: { gt: new Date() },
    },
  });
  return open > 0;
}

/** People with this camera open: every open session except the device's own. */
export async function viewerCount(camera: { id: string; deviceId: string }): Promise<number> {
  return prisma.videoStreamSession.count({
    where: {
      cameraId: camera.id,
      requestedById: { not: camera.deviceId },
      status: { in: ['REQUESTED', 'ACTIVE'] },
      expiresAt: { gt: new Date() },
    },
  });
}

/** START or STOP commands for this camera's channel still waiting on the phone. */
async function openCommands(
  camera: CameraRef,
  type: DeviceCommandType,
  statuses: DeviceCommandStatus[],
  since: Date,
) {
  const commands = await prisma.deviceCommand.findMany({
    where: { deviceId: camera.deviceId, type, status: { in: statuses }, issuedAt: { gte: since } },
    select: { id: true, payload: true, issuedAt: true, expiresAt: true },
  });
  return commands.filter(
    (command) => (command.payload as { channel?: unknown } | null)?.channel === camera.channel,
  );
}

/**
 * Ask the driver's phone to start publishing this camera.
 *
 * Not repeated while one is still on its way: a second viewer, or the first
 * pressing Try again, would otherwise queue a start per click.
 *
 * Unless a STOP has been issued since. The phone does what it heard last, so
 * a start a stop overtook is not on its way any more: a view that gave up is
 * ended, which stops the phone, and the Try again straight after it used to
 * find that start, ask nothing, and wait on a camera being switched off.
 */
export async function requestPhoneCameraStart(camera: CameraRef, userId: string): Promise<void> {
  const now = new Date();
  const waiting = (
    await openCommands(
      camera,
      DeviceCommandType.START_CAMERA,
      [DeviceCommandStatus.PENDING, DeviceCommandStatus.DELIVERED],
      new Date(now.getTime() - START_COMMAND_TTL_SECONDS * 1000),
    )
  ).filter((command) => command.expiresAt > now);
  if (waiting.length > 0) {
    const latest = Math.max(...waiting.map((command) => command.issuedAt.getTime()));
    const overtaken = await openCommands(
      camera,
      DeviceCommandType.STOP_CAMERA,
      [DeviceCommandStatus.PENDING, DeviceCommandStatus.DELIVERED, DeviceCommandStatus.ACKNOWLEDGED],
      new Date(latest),
    );
    if (overtaken.length === 0) return;
  }

  await issueSystemCommand({
    device: {
      id: camera.deviceId,
      organizationId: camera.organizationId,
      deviceIdentifier: camera.device.deviceIdentifier,
    },
    type: DeviceCommandType.START_CAMERA,
    payload: { cameraId: camera.id, channel: camera.channel },
    ttlSeconds: START_COMMAND_TTL_SECONDS,
    issuedById: userId,
  });
}

/**
 * Stop a driver's phone camera once nobody is watching it.
 *
 * Called whenever a viewing session ends. Does nothing for any other kind of
 * camera, while somebody still has it open, or when the phone was never asked
 * to start.
 */
export async function releasePhoneCameraIfUnwatched(cameraId: string): Promise<void> {
  const camera = await prisma.deviceCamera.findUnique({
    where: { id: cameraId },
    select: {
      id: true,
      channel: true,
      deviceId: true,
      organizationId: true,
      device: { select: { deviceIdentifier: true } },
    },
  });
  if (!camera) return;
  if (!(await driverPhoneAssignment(camera.deviceId))) return;
  if ((await viewerCount(camera)) > 0) return;

  const now = new Date();
  const recent = new Date(now.getTime() - START_COMMAND_TTL_SECONDS * 1000);

  // A start the phone has not collected is withdrawn rather than countermanded:
  // past its deadline, the expiry sweep retires it and the phone never sees it.
  const uncollected = await openCommands(
    camera,
    DeviceCommandType.START_CAMERA,
    [DeviceCommandStatus.PENDING],
    recent,
  );
  if (uncollected.length > 0) {
    await prisma.deviceCommand.updateMany({
      where: { id: { in: uncollected.map((command) => command.id) } },
      data: { expiresAt: now },
    });
  }

  const collected = await openCommands(
    camera,
    DeviceCommandType.START_CAMERA,
    [DeviceCommandStatus.DELIVERED, DeviceCommandStatus.ACKNOWLEDGED],
    recent,
  );
  if (collected.length === 0 && !(await isPublishing(camera))) return;

  const stopping = await openCommands(
    camera,
    DeviceCommandType.STOP_CAMERA,
    [DeviceCommandStatus.PENDING],
    new Date(now.getTime() - STOP_COMMAND_TTL_SECONDS * 1000),
  );
  if (stopping.some((command) => command.expiresAt > now)) return;

  await issueSystemCommand({
    device: {
      id: camera.deviceId,
      organizationId: camera.organizationId,
      deviceIdentifier: camera.device.deviceIdentifier,
    },
    type: DeviceCommandType.STOP_CAMERA,
    payload: { cameraId: camera.id, channel: camera.channel },
    ttlSeconds: STOP_COMMAND_TTL_SECONDS,
  });
  phoneCameraLogger.info({ cameraId }, 'Driver phone camera stopped: nobody watching');
}
