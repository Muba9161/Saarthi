import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHONE_NOT_STARTED_MESSAGE, gatewayRefusalMessage, sendOffer } from './whep-player';

describe('gatewayRefusalMessage', () => {
  it('reads a refused ticket as an expired session, not a broken gateway', () => {
    expect(gatewayRefusalMessage(401)).toMatch(/refused this viewing session/);
    expect(gatewayRefusalMessage(403)).toMatch(/refused this viewing session/);
  });

  it('reads a path nobody publishes to as a camera that is not streaming', () => {
    expect(gatewayRefusalMessage(404)).toMatch(/not sending video right now/);
  });

  it('names the status for anything else', () => {
    expect(gatewayRefusalMessage(500)).toBe('The video gateway returned 500.');
    expect(gatewayRefusalMessage(400)).toBe('The video gateway returned 400.');
  });
});

describe('sendOffer', () => {
  /** A clock the fake wait moves forward, so 45 seconds pass instantly. */
  let now = 0;
  const wait = async (ms: number) => {
    now += ms;
  };

  /** The gateway answers with these statuses in turn, repeating the last. */
  function gatewayAnswers(...statuses: number[]) {
    const fetchMock = vi.fn(async () => {
      const status = (statuses.length > 1 ? statuses.shift() : statuses[0]) ?? 500;
      return new Response(status === 201 ? 'v=0' : null, { status });
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    return fetchMock;
  }

  const ticket = (starting: boolean) => ({
    gatewayUrl: 'https://video.test/cam/whep',
    token: 't',
    starting,
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    now = 0;
  });

  it('reports a 404 at once when no phone was asked to start', async () => {
    const fetchMock = gatewayAnswers(404);

    const response = await sendOffer(ticket(false), 'offer', () => false, wait);

    expect(response?.status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps asking while a starting phone has no stream yet', async () => {
    const fetchMock = gatewayAnswers(404, 404, 201);

    const response = await sendOffer(ticket(true), 'offer', () => false, wait);

    expect(response?.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('gives up once the phone has had its chance', async () => {
    gatewayAnswers(404);

    await expect(sendOffer(ticket(true), 'offer', () => false, wait)).rejects.toThrow(
      PHONE_NOT_STARTED_MESSAGE,
    );
    expect(now).toBeGreaterThanOrEqual(45_000);
  });

  it('stops asking when the viewer closes the player', async () => {
    const fetchMock = gatewayAnswers(404);

    const response = await sendOffer(ticket(true), 'offer', () => true, wait);

    expect(response).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
