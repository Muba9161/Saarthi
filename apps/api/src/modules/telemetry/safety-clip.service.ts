import {
  DeviceAssignmentStatus,
  DeviceCommandType,
  DeviceProvider,
  DeviceType,
  EVENT_CLIP,
  SafetyClipStatus,
  TelemetryAlertType,
  type CaptureEventClipPayload,
} from '@saarthi/shared';
import type { Readable } from 'node:stream';
import type { AuthContext } from '../../auth/context';
import { assertTenantAccess } from '../../server/guards';
import { config } from '../../config/env';
import { prisma } from '../../database/prisma';
import { errors } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { storageProvider } from '../../providers/storage';
import { issueSystemCommand } from '../devices/device-command.service';
import { isDriverOnly } from './telemetry-access';

const clipLogger = logger.child({ module: 'telemetry:safety-clip' });

/** The alerts worth a clip: a moment of harsh driving, rather than a state that lasts. */
const CLIP_ALERT_TYPES: ReadonlySet<string> = new Set([
  TelemetryAlertType.HARSH_BRAKING,
  TelemetryAlertType.HARSH_ACCELERATION,
]);

export interface SafetyClipView {
  id: string;
  status: SafetyClipStatus;
  sizeBytes: number | null;
  durationMs: number | null;
  reason: string | null;
  requestedAt: string;
  uploadedAt: string | null;
}

function toView(row: {
  id: string;
  status: string;
  sizeBytes: number | null;
  durationMs: number | null;
  reason: string | null;
  requestedAt: Date;
  uploadedAt: Date | null;
}): SafetyClipView {
  return {
    id: row.id,
    status: row.status as SafetyClipStatus,
    sizeBytes: row.sizeBytes,
    durationMs: row.durationMs,
    reason: row.reason,
    requestedAt: row.requestedAt.toISOString(),
    uploadedAt: row.uploadedAt?.toISOString() ?? null,
  };
}

/**
 * Ask the vehicle's road-facing camera for the seconds around a harsh-driving
 * alert.
 *
 * Only a camera running the Saarthi Device app is asked: it keeps the rolling
 * buffer this depends on. A fitted recorder keeps its own footage on its own
 * card and is reached through the video provider, not this. Never throws: a clip
 * that cannot be asked for must not cost the alert.
 */
export async function requestSafetyClips(alert: {
  id: string;
  organizationId: string;
  vehicleId: string;
  type: string;
  occurredAt: Date;
}): Promise<number> {
  if (!CLIP_ALERT_TYPES.has(alert.type)) return 0;
  try {
    const cameras = await prisma.deviceCamera.findMany({
      where: {
        channel: EVENT_CLIP.channel,
        enabled: true,
        device: {
          provider: DeviceProvider.MOBILE,
          // The Saarthi Device app. A Terminal or a driver's Humsafar phone is
          // MOBILE too, with cameras, but keeps no rolling recording to cut from.
          deviceType: DeviceType.MOBILE_TEST_DEVICE,
          archivedAt: null,
          assignments: {
            some: { vehicleId: alert.vehicleId, status: DeviceAssignmentStatus.ACTIVE },
          },
        },
      },
      select: {
        channel: true,
        device: { select: { id: true, organizationId: true, deviceIdentifier: true } },
      },
    });

    let requested = 0;
    for (const camera of cameras) {
      const clip = await prisma.safetyEventClip.create({
        data: {
          organizationId: alert.organizationId,
          vehicleId: alert.vehicleId,
          alertId: alert.id,
          deviceId: camera.device.id,
          channel: camera.channel,
          windowStart: new Date(alert.occurredAt.getTime() - EVENT_CLIP.beforeSeconds * 1000),
          windowEnd: new Date(alert.occurredAt.getTime() + EVENT_CLIP.afterSeconds * 1000),
        },
      });
      const payload: CaptureEventClipPayload = {
        clipId: clip.id,
        channel: camera.channel,
        occurredAt: alert.occurredAt.toISOString(),
        beforeSeconds: EVENT_CLIP.beforeSeconds,
        afterSeconds: EVENT_CLIP.afterSeconds,
      };
      const command = await issueSystemCommand({
        device: camera.device,
        type: DeviceCommandType.CAPTURE_EVENT_CLIP,
        payload,
        ttlSeconds: EVENT_CLIP.requestTtlSeconds,
      });
      await prisma.safetyEventClip.update({
        where: { id: clip.id },
        data: { commandId: command.id },
      });
      requested += 1;
    }
    return requested;
  } catch (error) {
    clipLogger.warn({ err: error, alertId: alert.id }, 'Could not ask for a safety clip');
    return 0;
  }
}

/** The clip a device is answering, which must be its own and still waiting. */
async function waitingClipFor(deviceId: string, clipId: string) {
  const clip = await prisma.safetyEventClip.findUnique({ where: { id: clipId } });
  // Someone else's clip is "not found", so a device cannot learn which ids exist.
  if (!clip || clip.deviceId !== deviceId) throw errors.notFound('Clip');
  if (clip.status !== SafetyClipStatus.REQUESTED) {
    throw errors.conflict('This clip has already been answered or is no longer wanted.');
  }
  return clip;
}

/** ISO base media (MP4): a `ftyp` box at byte 4. Checked on the bytes, not the declared type. */
function looksLikeMp4(buffer: Buffer): boolean {
  return buffer.length >= 12 && buffer.subarray(4, 8).toString('latin1') === 'ftyp';
}

/** Keep the video a device uploaded for a clip it was asked for. */
export async function receiveSafetyClip(
  deviceId: string,
  clipId: string,
  upload: { buffer: Buffer; durationMs: number | null },
): Promise<SafetyClipView> {
  const clip = await waitingClipFor(deviceId, clipId);
  if (upload.buffer.length === 0) throw errors.validation('The clip is empty.');
  if (upload.buffer.length > EVENT_CLIP.maxBytes) {
    throw errors.payloadTooLarge(
      `A clip may be at most ${Math.round(EVENT_CLIP.maxBytes / 1024 / 1024)} MB.`,
    );
  }
  if (!looksLikeMp4(upload.buffer)) throw errors.validation('The clip must be an MP4 video.');

  const stored = await storageProvider.upload({
    prefix: `safety-clips/${clip.organizationId}/${clip.vehicleId}`,
    fileName: `${clip.id}.mp4`,
    mimeType: EVENT_CLIP.contentType,
    content: upload.buffer,
  });

  // Conditional on the clip still waiting, so two uploads racing keep one video.
  const updated = await prisma.safetyEventClip.updateMany({
    where: { id: clip.id, status: SafetyClipStatus.REQUESTED },
    data: {
      status: SafetyClipStatus.UPLOADED,
      storageKey: stored.storageKey,
      contentType: stored.mimeType,
      sizeBytes: stored.size,
      durationMs: upload.durationMs,
      uploadedAt: new Date(),
    },
  });
  if (updated.count === 0) {
    await storageProvider.remove(stored.storageKey).catch(() => undefined);
    throw errors.conflict('This clip has already been answered.');
  }
  return toView(await prisma.safetyEventClip.findUniqueOrThrow({ where: { id: clip.id } }));
}

/** The camera had nothing for the window: off, in use for live view, or already overwritten. */
export async function markSafetyClipUnavailable(
  deviceId: string,
  clipId: string,
  reason: string,
): Promise<SafetyClipView> {
  const clip = await waitingClipFor(deviceId, clipId);
  const updated = await prisma.safetyEventClip.update({
    where: { id: clip.id },
    data: { status: SafetyClipStatus.UNAVAILABLE, reason },
  });
  return toView(updated);
}

/** Each alert's clip, if one was asked for. The most useful one when a vehicle has several cameras. */
export async function clipsForAlerts(alertIds: string[]): Promise<Map<string, SafetyClipView>> {
  if (alertIds.length === 0) return new Map();
  const rows = await prisma.safetyEventClip.findMany({
    where: { alertId: { in: alertIds } },
    orderBy: { requestedAt: 'asc' },
  });
  const rank = (status: string) =>
    status === SafetyClipStatus.UPLOADED ? 2 : status === SafetyClipStatus.REQUESTED ? 1 : 0;
  const best = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const current = best.get(row.alertId);
    if (!current || rank(row.status) > rank(current.status)) best.set(row.alertId, row);
  }
  return new Map([...best].map(([alertId, row]) => [alertId, toView(row)]));
}

/**
 * The video for an alert, for someone allowed to see the alert: the same rule as
 * the alert list, so a driver sees the clips of their own events and no others.
 */
export async function openSafetyClip(
  auth: AuthContext,
  alertId: string,
): Promise<{
  stream: Readable;
  size: number;
  contentType: string;
  clipId: string;
  organizationId: string;
}> {
  const alert = await prisma.telemetryAlert.findUnique({
    where: { id: alertId },
    select: { organizationId: true, driverId: true },
  });
  if (!alert) throw errors.notFound('Alert');
  assertTenantAccess(auth, alert.organizationId, 'Alert');
  if (isDriverOnly(auth) && (!auth.driverId || alert.driverId !== auth.driverId)) {
    throw errors.notFound('Alert');
  }

  const clip = await prisma.safetyEventClip.findFirst({
    where: { alertId, status: SafetyClipStatus.UPLOADED, storageKey: { not: null } },
    orderBy: { uploadedAt: 'asc' },
  });
  if (!clip?.storageKey) throw errors.notFound('Clip video');
  const download = await storageProvider.download(clip.storageKey);
  return {
    stream: download.stream,
    size: download.size,
    contentType: clip.contentType ?? EVENT_CLIP.contentType,
    clipId: clip.id,
    organizationId: clip.organizationId,
  };
}

/**
 * Lapse requests nobody answered, and delete videos past their retention.
 * The rows stay, so the alert still says a clip existed and when it went.
 */
export async function runSafetyClipSweep(
  now = new Date(),
): Promise<{ expired: number; purged: number }> {
  const expired = await prisma.safetyEventClip.updateMany({
    where: {
      status: SafetyClipStatus.REQUESTED,
      requestedAt: { lt: new Date(now.getTime() - EVENT_CLIP.requestTtlSeconds * 1000) },
    },
    data: { status: SafetyClipStatus.EXPIRED, reason: 'The camera did not answer in time.' },
  });

  const cutoff = new Date(now.getTime() - config.media.safetyClipRetentionDays * 86_400_000);
  const due = await prisma.safetyEventClip.findMany({
    where: { status: SafetyClipStatus.UPLOADED, uploadedAt: { lt: cutoff } },
    select: { id: true, storageKey: true },
    take: 200,
  });
  let purged = 0;
  for (const clip of due) {
    try {
      if (clip.storageKey) await storageProvider.remove(clip.storageKey);
      await prisma.safetyEventClip.update({
        where: { id: clip.id },
        data: { status: SafetyClipStatus.PURGED, storageKey: null, purgedAt: now },
      });
      purged += 1;
    } catch (error) {
      clipLogger.warn({ err: error, clipId: clip.id }, 'Could not delete an expired safety clip');
    }
  }
  return { expired: expired.count, purged };
}
