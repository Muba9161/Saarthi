import { queryOptions } from '@tanstack/react-query';
import { absoluteApiUrl, api } from '@/lib/api-client';

/**
 * The phone app offered as a direct download.
 *
 * One place says where the app's public endpoint is and what it is called, so
 * no two screens can point at different builds.
 */

/** What a public endpoint says about the newest published build of an app. */
export interface PublicAppRelease {
  versionName: string;
  versionCode: number;
  sizeBytes: number;
  publishedAt: string | null;
}

export interface PublicApp {
  id: 'vahak';
  /** The public lookup; the APK itself is at `${path}/download`. */
  path: string;
  name: string;
  /** What the phone's home screen calls it, where that is not `name`. */
  installedAs?: string;
  /** Who it is for. */
  role: string;
}

/**
 * VorldX Vahak: the one phone app.
 *
 * Owners and drivers install the same app, and the account they sign in with
 * decides which screens open. It ships under the identity the driver app was
 * released with — so it is served from the driver endpoint, and a phone that
 * already had the driver app is offered this one as an ordinary update.
 */
export const VAHAK_APP: PublicApp = {
  id: 'vahak',
  path: '/driver-app/public',
  name: 'VorldX Vahak',
  role: 'For owners and drivers alike',
};

export const PUBLIC_APPS: readonly PublicApp[] = [VAHAK_APP];

/**
 * The newest published build of one app, or `null` when there is none.
 *
 * Keyed by the path so every surface asking about the same app shares one
 * request and one cached answer.
 */
export function publicAppQuery(app: PublicApp) {
  return queryOptions({
    queryKey: [app.path],
    queryFn: () => api.get<PublicAppRelease | null>(app.path),
    // The answer changes when somebody publishes a build, which is rarely.
    staleTime: 5 * 60_000,
  });
}

/** A plain link to the APK, so the phone's own download manager shows progress. */
export function publicAppDownloadUrl(app: PublicApp): string {
  return absoluteApiUrl(`${app.path}/download`);
}

/** Whole megabytes, never zero: nobody reasons about an APK in bytes. */
export function apkMegabytes(sizeBytes: number): number {
  return Math.max(1, Math.round(sizeBytes / 1_000_000));
}
