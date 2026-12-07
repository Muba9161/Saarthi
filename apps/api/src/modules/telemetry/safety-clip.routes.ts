import type { FastifyInstance, FastifyRequest } from 'fastify';
import { EVENT_CLIP, eventClipUnavailableSchema, idParamSchema } from '@saarthi/shared';
import { errors } from '../../lib/errors';
import { ok, parseBody, parseParams } from '../../lib/http';
import {
  authenticateDeviceRequest,
  deviceRateLimitKey,
  requireDeviceContext,
} from '../devices/device-auth';
import { markSafetyClipUnavailable, receiveSafetyClip } from './safety-clip.service';

/**
 * Where a camera answers a CAPTURE_EVENT_CLIP command.
 *
 * Mounted under `/device-gateway` with the rest of the device surface: the caller
 * is a device, never a person. Not `requireAssignedDevice`: a camera unpaired in
 * the minute after the event still holds footage that was asked of it, and the
 * service only accepts a clip from the device it was asked of.
 */

const clipLimit = {
  rateLimit: {
    max: 20,
    timeWindow: '1 minute',
    keyGenerator: (request: FastifyRequest) => deviceRateLimitKey(request),
  },
};

/** Milliseconds of video, as the device measured it. Anything unreadable is left out. */
function readDuration(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 5 * 60_000 ? parsed : null;
}

export async function safetyClipGatewayRoutes(app: FastifyInstance): Promise<void> {
  app.post('/clips/:id', { config: clipLimit }, async (request, reply) => {
    const device = requireDeviceContext(await authenticateDeviceRequest(request));
    const { id } = parseParams(idParamSchema, request.params);
    if (!request.isMultipart()) {
      throw errors.validation('The clip must be uploaded as multipart/form-data.');
    }

    let video: Buffer | null = null;
    let durationField: string | undefined;
    // The app-wide multipart ceiling is the document limit; a clip is larger, so
    // it is raised here only, and a truncated upload is refused rather than kept.
    for await (const part of request.parts({
      limits: { fileSize: EVENT_CLIP.maxBytes, files: 1 },
    })) {
      if (part.type === 'file') {
        const buffer = await part.toBuffer();
        if (part.file.truncated) {
          throw errors.payloadTooLarge(
            `A clip may be at most ${Math.round(EVENT_CLIP.maxBytes / 1024 / 1024)} MB.`,
          );
        }
        video = buffer;
      } else if (part.fieldname === 'durationMs' && typeof part.value === 'string') {
        durationField = part.value;
      }
    }
    if (!video) throw errors.validation('No clip was attached.');

    const clip = await receiveSafetyClip(device.id, id, {
      buffer: video,
      durationMs: readDuration(durationField),
    });
    return ok(reply, clip);
  });

  app.post('/clips/:id/unavailable', { config: clipLimit }, async (request, reply) => {
    const device = requireDeviceContext(await authenticateDeviceRequest(request));
    const { id } = parseParams(idParamSchema, request.params);
    const { reason } = parseBody(eventClipUnavailableSchema, request.body);
    return ok(reply, await markSafetyClipUnavailable(device.id, id, reason));
  });
}
