import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import pino from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import type { Authorizer } from './authorize';
import { createBridge, type Bridge } from './bridge-server';
import type { Encoder, PublishTarget } from './ffmpeg';
import { matroskaFrame, matroskaHeader } from './matroska';
import { testJpeg } from './test-jpeg';

const CAMERA = '0f8fad5b-d9cb-469f-a165-70867728950e';
const OTHER_CAMERA = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const TICKET = 'payload.signature';

interface FakeEncoder extends Encoder {
  target: PublishTarget;
  received(): Buffer;
  stopped: boolean;
  exit(code: number): void;
}

function fakeEncoderFactory() {
  const started: FakeEncoder[] = [];
  const start = (target: PublishTarget): Encoder => {
    const input = new PassThrough();
    const chunks: Buffer[] = [];
    input.on('data', (chunk: Buffer) => chunks.push(chunk));
    let resolveExit: (code: number | null) => void = () => undefined;
    const exited = new Promise<number | null>((resolve) => {
      resolveExit = resolve;
    });
    const encoder: FakeEncoder = {
      target,
      input,
      exited,
      stopped: false,
      received: () => Buffer.concat(chunks),
      stop() {
        encoder.stopped = true;
        resolveExit(0);
      },
      exit: (code) => resolveExit(code),
    };
    started.push(encoder);
    return encoder;
  };
  return { start, started };
}

interface Response {
  status: number;
  body: string;
}

/** Open a chunked upload, the way the camera does, and keep it open. */
function openIngest(port: number, path: string, headers: Record<string, string> = {}) {
  const req = http.request({ port, path, method: 'POST', headers });
  const response = new Promise<Response>((resolve) => {
    req.on('response', (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      res.on('error', () => resolve({ status: res.statusCode ?? 0, body }));
    });
  });
  // The bridge drops the connection after answering; that is expected.
  req.on('error', () => undefined);
  req.flushHeaders();
  return { req, response };
}

const until = async (condition: () => boolean, timeoutMs = 2_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('Condition not met in time');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

describe('video bridge', () => {
  let bridge: Bridge | undefined;

  afterEach(async () => {
    if (!bridge) return;
    bridge.closeAll('test finished');
    await new Promise((resolve) => bridge?.server.close(resolve));
    bridge = undefined;
  });

  async function startBridge(
    overrides: { authorize?: Authorizer; maxStreams?: number; idleTimeoutMs?: number } = {},
  ) {
    const encoders = fakeEncoderFactory();
    const authorized: { cameraId: string; token: string }[] = [];
    bridge = createBridge({
      authorize:
        overrides.authorize ??
        (async (cameraId, token) => {
          authorized.push({ cameraId, token });
          return token === TICKET;
        }),
      startEncoder: encoders.start,
      whipBaseUrl: 'http://gateway.test:8889',
      maxStreams: overrides.maxStreams ?? 4,
      idleTimeoutMs: overrides.idleTimeoutMs ?? 5_000,
      logger: pino({ level: 'silent' }),
    });
    await new Promise<void>((resolve) => bridge?.server.listen(0, '127.0.0.1', resolve));
    const { port } = bridge.server.address() as AddressInfo;
    return { port, encoders, authorized };
  }

  const auth = { authorization: `Bearer ${TICKET}` };

  it('relays the camera’s frames to an encoder publishing that camera', async () => {
    const { port, encoders, authorized } = await startBridge();
    const { req, response } = openIngest(port, `/cameras/${CAMERA}/ingest`, auth);

    await until(() => encoders.started.length === 1);
    const frame = testJpeg({ capturedAtMs: 40 });
    req.write(frame.subarray(0, 20));
    req.write(frame.subarray(20));
    // Ending the upload tears the stream down; the frame must be through first.
    await until(() => (encoders.started[0]?.received().length ?? 0) > 0);
    req.end();

    const result = await response;
    expect(result.status).toBe(200);
    expect(authorized).toEqual([{ cameraId: CAMERA, token: TICKET }]);
    const [encoder] = encoders.started;
    expect(encoder?.target).toEqual({
      whipUrl: `http://gateway.test:8889/${CAMERA}/whip`,
      token: TICKET,
    });
    // As ffmpeg's Matroska input: the header, then the frame stamped 0 ms.
    expect(encoder?.received()).toEqual(
      Buffer.concat([matroskaHeader(320, 240), matroskaFrame(0, frame)]),
    );
    expect(encoder?.stopped).toBe(true);
    expect(bridge?.activeStreams()).toBe(0);
  });

  it('refuses a camera with no ticket, without starting an encoder', async () => {
    const { port, encoders } = await startBridge();
    const { req, response } = openIngest(port, `/cameras/${CAMERA}/ingest`);
    req.end();

    expect((await response).status).toBe(401);
    expect(encoders.started).toHaveLength(0);
  });

  it('refuses a ticket Saarthi does not accept, without starting an encoder', async () => {
    const { port, encoders } = await startBridge();
    const { req, response } = openIngest(port, `/cameras/${CAMERA}/ingest`, {
      authorization: 'Bearer forged.ticket',
    });
    req.end();

    expect((await response).status).toBe(401);
    expect(encoders.started).toHaveLength(0);
  });

  it('fails closed if the authorisation check itself throws', async () => {
    const { port, encoders } = await startBridge({
      authorize: async () => {
        throw new Error('ECONNREFUSED');
      },
    });
    const { req, response } = openIngest(port, `/cameras/${CAMERA}/ingest`, auth);
    req.end();

    expect((await response).status).toBe(500);
    expect(encoders.started).toHaveLength(0);
  });

  it('answers 404 for anything but a camera ingest', async () => {
    const { port } = await startBridge();
    const notACamera = openIngest(port, '/cameras/not-a-uuid/ingest', auth);
    notACamera.req.end();
    expect((await notACamera.response).status).toBe(404);
  });

  it('replaces a camera’s old connection when it reconnects', async () => {
    const { port, encoders } = await startBridge();
    const first = openIngest(port, `/cameras/${CAMERA}/ingest`, auth);
    await until(() => encoders.started.length === 1);

    const second = openIngest(port, `/cameras/${CAMERA}/ingest`, auth);
    await until(() => encoders.started.length === 2);

    expect((await first.response).status).toBe(409);
    expect(encoders.started[0]?.stopped).toBe(true);
    expect(bridge?.activeStreams()).toBe(1);

    second.req.end();
    expect((await second.response).status).toBe(200);
  });

  it('turns new cameras away when it is at capacity', async () => {
    const { port, encoders } = await startBridge({ maxStreams: 1 });
    const first = openIngest(port, `/cameras/${CAMERA}/ingest`, auth);
    await until(() => encoders.started.length === 1);

    const second = openIngest(port, `/cameras/${OTHER_CAMERA}/ingest`, auth);
    second.req.end();
    expect((await second.response).status).toBe(503);
    expect(encoders.started).toHaveLength(1);

    first.req.end();
    await first.response;
  });

  it('disconnects a camera that stops sending frames', async () => {
    const { port, encoders } = await startBridge({ idleTimeoutMs: 2_000 });
    const { response } = openIngest(port, `/cameras/${CAMERA}/ingest`, auth);

    expect((await response).status).toBe(408);
    expect(encoders.started[0]?.stopped).toBe(true);
    expect(bridge?.activeStreams()).toBe(0);
  });

  it('tells the camera when the encoder fails, so it can reconnect', async () => {
    const { port, encoders } = await startBridge();
    const { response } = openIngest(port, `/cameras/${CAMERA}/ingest`, auth);
    await until(() => encoders.started.length === 1);

    encoders.started[0]?.exit(1);

    expect((await response).status).toBe(502);
    expect(bridge?.activeStreams()).toBe(0);
  });
});
