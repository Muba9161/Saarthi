import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PHONE_APPS } from './phone-apps';
import { startAppDownloads } from './phone-apps.client';

const answer = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

const download = (id: string): HTMLElement =>
  document.querySelector<HTMLElement>(`.app-${id} .app-download`)!;

describe('the app downloads', () => {
  beforeEach(() => {
    document.body.innerHTML = PHONE_APPS;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('says which build each button gives', async () => {
    vi.stubGlobal('fetch', async (address: string) =>
      answer({
        success: true,
        data: address.includes('owner-app')
          ? { versionName: '0.10.3', sizeBytes: 42_420_856 }
          : { versionName: '1.14.0', sizeBytes: 35_325_982 },
      }),
    );
    await startAppDownloads();

    expect(download('owner').textContent).toContain('Version 0.10.3, 42 MB. Android 8 and later.');
    expect(download('humsafar').textContent).toContain('Version 1.14.0, 35 MB.');
  });

  it('shows no button when nothing is published', async () => {
    vi.stubGlobal('fetch', async () => answer({ success: true, data: null }));
    await startAppDownloads();

    expect(document.querySelectorAll('.app-download a')).toHaveLength(0);
    expect(download('owner').textContent).toBe('Not ready to download yet.');
  });

  it.each([
    ['is refused', async () => answer({ success: false }, 503)],
    ['never arrives', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('keeps the plain links when the answer %s', async (_case, fetchAnswer) => {
    vi.stubGlobal('fetch', fetchAnswer);
    await startAppDownloads();

    expect(document.querySelectorAll('.app-download a')).toHaveLength(2);
  });
});
