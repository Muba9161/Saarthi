import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorCode } from '@saarthi/shared';
import type { FastifyInstance } from 'fastify';
import { config } from '../src/config/env';
import { closeApp, getApp } from './helpers';

describe('which websites may call the API', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await getApp();
  });

  afterAll(closeApp);

  const ask = (origin?: string) =>
    app.inject({ method: 'GET', url: '/health/live', headers: origin ? { origin } : {} });

  it('answers a website on the list, and an app that sends no address', async () => {
    const [website = ''] = config.server.corsOrigins;
    const listed = await ask(website);
    expect(listed.statusCode).toBe(200);
    expect(listed.headers['access-control-allow-origin']).toBe(website);
    expect((await ask()).statusCode).toBe(200);
  });

  it('refuses any other website as not allowed, not as a server error', async () => {
    const refused = await ask('https://example.com');
    expect(refused.statusCode).toBe(403);
    expect(refused.json().error.code).toBe(ErrorCode.FORBIDDEN);
    expect(refused.headers['access-control-allow-origin']).toBeUndefined();
  });
});
