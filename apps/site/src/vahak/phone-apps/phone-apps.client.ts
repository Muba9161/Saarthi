import { find, findAll } from '../../shared/dom';

/** What the API says about the newest published build; `null` when there is none. */
interface Release {
  versionName: string;
  sizeBytes: number;
}

/**
 * Adds the version and size to each download, and takes away a button that has
 * nothing behind it. If the API does not answer, the plain link stays: it asks
 * the server again when it is tapped.
 */
export async function startAppDownloads(): Promise<void> {
  await Promise.all(findAll('[data-release]').map(describeBuild));
}

async function describeBuild(download: HTMLElement): Promise<void> {
  const release = await newestRelease(download.dataset.release ?? '');
  if (release === undefined) return;
  if (release === null) {
    download.textContent = 'Not ready to download yet.';
    return;
  }
  const megabytes = Math.max(1, Math.round(release.sizeBytes / 1_000_000));
  const build = find('[data-build]', download);
  if (build) build.textContent = `Version ${release.versionName}, ${megabytes} MB. `;
}

/** `undefined` when the answer did not arrive. */
async function newestRelease(address: string): Promise<Release | null | undefined> {
  try {
    const response = await fetch(address);
    if (!response.ok) return undefined;
    const { data } = (await response.json()) as { data?: Release | null };
    return data;
  } catch {
    return undefined;
  }
}
