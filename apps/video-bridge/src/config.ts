import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

/**
 * Bridge configuration.
 *
 * Read from the monorepo's shared `.env` (then `.env.local`), like the API, so
 * one file describes a local Saarthi. Validated once at boot: a bridge pointed
 * at the wrong gateway should refuse to start, not accept a camera and then
 * fail to publish it.
 */

const REPO_ROOT = path.resolve(__dirname, '../../..');
dotenv.config({ path: path.join(REPO_ROOT, '.env') });
dotenv.config({ path: path.join(REPO_ROOT, '.env.local'), override: true });

const schema = z.object({
  VIDEO_BRIDGE_HOST: z.string().default('0.0.0.0'),
  VIDEO_BRIDGE_PORT: z.coerce.number().int().min(1).max(65_535).default(8890),
  /**
   * Saarthi's gateway-authorisation endpoint — the same one MediaMTX calls. The
   * bridge asks it before starting an encoder, so a stolen or expired ticket
   * costs nothing but one HTTP request.
   */
  VIDEO_BRIDGE_AUTHORIZE_URL: z
    .string()
    .url()
    .default('http://127.0.0.1:4000/api/v1/video-gateway/authorize'),
  /**
   * Where the bridge publishes: MediaMTX's WHIP listener as seen from *this*
   * host. Not VIDEO_GATEWAY_URL, which is the address phones and browsers use.
   */
  VIDEO_BRIDGE_WHIP_URL: z.string().url().default('http://127.0.0.1:8889'),
  /** ffmpeg 8.0 or newer: the WHIP muxer arrived in 8.0. */
  VIDEO_BRIDGE_FFMPEG: z.string().min(1).default('ffmpeg'),
  /** Encoders this host will run at once. Each is one libx264 process. */
  VIDEO_BRIDGE_MAX_STREAMS: z.coerce.number().int().min(1).max(64).default(8),
  /** A camera that sends nothing for this long is disconnected. */
  VIDEO_BRIDGE_IDLE_TIMEOUT_MS: z.coerce.number().int().min(2_000).max(120_000).default(15_000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

const raw = schema.parse(process.env);

export const config = {
  host: raw.VIDEO_BRIDGE_HOST,
  port: raw.VIDEO_BRIDGE_PORT,
  authorizeUrl: raw.VIDEO_BRIDGE_AUTHORIZE_URL,
  whipBaseUrl: raw.VIDEO_BRIDGE_WHIP_URL.replace(/\/$/, ''),
  ffmpegPath: raw.VIDEO_BRIDGE_FFMPEG,
  maxStreams: raw.VIDEO_BRIDGE_MAX_STREAMS,
  idleTimeoutMs: raw.VIDEO_BRIDGE_IDLE_TIMEOUT_MS,
  logLevel: raw.LOG_LEVEL,
} as const;
