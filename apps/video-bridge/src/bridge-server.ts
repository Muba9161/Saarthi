import http from 'node:http';
import type { Logger } from 'pino';
import type { Authorizer } from './authorize';
import type { Encoder, StartEncoder } from './ffmpeg';
import { createFrameFeed } from './frame-feed';

/**
 * The bridge's HTTP surface.
 *
 *   ESP32-CAM ──POST /cameras/{cameraId}/ingest (JPEG frames, chunked)──▶ bridge
 *                                                     │  frame feed: JPEG → timestamped Matroska
 *                                                     │  ffmpeg: → H.264
 *                                                     ▼
 *                                   video gateway ({cameraId}/whip) ──WHEP──▶ viewers
 *
 * A camera too small to speak WebRTC still arrives at the gateway as an ordinary
 * WHIP publisher, holding an ordinary Saarthi publish ticket. Nothing downstream
 * — the authorisation callback, the access log, the players — knows a bridge was
 * involved, and the gateway keeps WHIP/WHEP as its only protocols.
 *
 * The camera obtains its ticket from Saarthi first
 * (`POST /device-gateway/camera/publish-ticket`) and presents it here as a
 * bearer token. The bridge has no credentials of its own.
 */

const INGEST_PATH =
  /^\/cameras\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/ingest$/i;

export interface BridgeOptions {
  authorize: Authorizer;
  startEncoder: StartEncoder;
  /** MediaMTX's WHIP listener as this host reaches it, without a trailing slash. */
  whipBaseUrl: string;
  maxStreams: number;
  idleTimeoutMs: number;
  logger: Logger;
}

export interface Bridge {
  server: http.Server;
  activeStreams(): number;
  closeAll(reason: string): void;
}

interface ActiveStream {
  readonly encoder: Encoder;
  close(reason: string): void;
}

function bearerToken(header: string | undefined): string | null {
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * Answer and drop the connection.
 *
 * A camera streaming a chunked upload never stops sending on its own, so an
 * answer alone would leave it talking into a socket nobody reads.
 */
function respond(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  status: number,
  body: Record<string, unknown>,
): void {
  if (res.headersSent) {
    res.end();
  } else {
    res.writeHead(status, { 'content-type': 'application/json', connection: 'close' });
    res.end(JSON.stringify(body));
  }
  res.once('finish', () => req.destroy());
}

export function createBridge(options: BridgeOptions): Bridge {
  const { logger } = options;
  const streams = new Map<string, ActiveStream>();

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      logger.error({ err: error }, 'Ingest request failed');
      respond(req, res, 500, { error: 'Internal error.' });
    });
  });
  // An ingest is one upload that lasts as long as the camera is on. Node's
  // defaults would cut it at five minutes; idleness is detected per stream.
  server.requestTimeout = 0;
  server.timeout = 0;
  server.headersTimeout = 10_000;

  async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const { pathname } = new URL(req.url ?? '/', 'http://bridge.local');

    if (req.method === 'GET' && pathname === '/health') {
      respond(req, res, 200, { ok: true, streams: streams.size });
      return;
    }

    const match = INGEST_PATH.exec(pathname);
    if (req.method !== 'POST' || !match?.[1]) {
      respond(req, res, 404, { error: 'Not found.' });
      return;
    }
    const cameraId = match[1].toLowerCase();

    const token = bearerToken(req.headers.authorization);
    if (!token) {
      respond(req, res, 401, { error: 'A publish ticket is required.' });
      return;
    }

    const ip = req.socket.remoteAddress ?? null;
    if (!(await options.authorize(cameraId, token, ip))) {
      logger.warn({ cameraId, ip }, 'Camera ingest refused: ticket not accepted');
      respond(req, res, 401, { error: 'Not authorised.' });
      return;
    }

    // A camera that reconnects after a dropped link arrives while its old
    // connection may not have timed out yet. The new one is the camera.
    streams.get(cameraId)?.close('Replaced by a newer connection from the same camera.');

    if (streams.size >= options.maxStreams) {
      logger.warn({ cameraId, limit: options.maxStreams }, 'Camera ingest refused: bridge full');
      respond(req, res, 503, { error: 'The video bridge is at capacity.' });
      return;
    }

    startStream(cameraId, token, req, res);
  }

  function startStream(
    cameraId: string,
    token: string,
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): void {
    const log = logger.child({ cameraId });
    const encoder = options.startEncoder({
      whipUrl: `${options.whipBaseUrl}/${cameraId}/whip`,
      token,
    });
    const feed = createFrameFeed(log);

    let closed = false;
    let idleTimer: NodeJS.Timeout | undefined;

    const finish = (status: number, reason: string): void => {
      if (closed) return;
      closed = true;
      clearTimeout(idleTimer);
      if (streams.get(cameraId) === stream) streams.delete(cameraId);
      req.unpipe(feed);
      feed.unpipe(encoder.input);
      encoder.stop();
      respond(req, res, status, { ended: true, reason });
      log.info({ reason }, 'Camera stream closed');
    };

    const stream: ActiveStream = { encoder, close: (reason) => finish(409, reason) };
    streams.set(cameraId, stream);

    const armIdleTimer = (): void => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(
        () => finish(408, 'No frames arrived in time.'),
        options.idleTimeoutMs,
      );
    };
    armIdleTimer();

    req.on('data', armIdleTimer);
    feed.once('error', (error) => {
      log.error({ err: error }, 'Camera frames could not be read');
      finish(500, 'The bridge could not read the camera frames.');
    });
    req.pipe(feed).pipe(encoder.input, { end: false });
    req.once('end', () => finish(200, 'The camera ended the stream.'));
    req.once('close', () => finish(200, 'The camera disconnected.'));
    void encoder.exited.then((code) => finish(502, `The encoder stopped (exit ${String(code)}).`));

    log.info('Camera stream started');
  }

  return {
    server,
    activeStreams: () => streams.size,
    closeAll(reason) {
      for (const stream of [...streams.values()]) stream.close(reason);
    },
  };
}
