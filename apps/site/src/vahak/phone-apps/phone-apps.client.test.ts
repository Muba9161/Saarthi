import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PHONE_APPS } from './phone-apps';
import { startAppDownloads } from './phone-apps.client';

const answer = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

const download = (id: string): HTMLElement =>
  document.querySelector<HTMLElement>(`.app-${id} .app-download`)!;

describe('the app download', () => {
  beforeEach(() => {
    document.body.innerHTML = PHONE_APPS;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('says which build the button gives', async () => {
    vi.stubGlobal('fetch', async () =>
      answer({ success: true, data: { versionName: '2.0.0', sizeBytes: 47_400_000 } }),
    );
    await startAppDownloads();

    expect(download('vahak').textContent).toContain('Version 2.0.0, 47 MB. Android 8 and later.');
  });

  it('shows no button when nothing is published', async () => {
    vi.stubGlobal('fetch', async () => answer({ success: true, data: null }));
    await startAppDownloads();

    expect(document.querySelectorAll('.app-download a')).toHaveLength(0);
    expect(download('vahak').textContent).toBe('Not ready to download yet.');
  });

  it.each([
    ['is refused', async () => answer({ success: false }, 503)],
    ['never arrives', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('keeps the plain link when the answer %s', async (_case, fetchAnswer) => {
    vi.stubGlobal('fetch', fetchAnswer);
    await startAppDownloads();

    expect(document.querySelectorAll('.app-download a')).toHaveLength(1);
  });
});
