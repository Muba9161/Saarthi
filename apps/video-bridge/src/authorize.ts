/**
 * Ask Saarthi whether a publish ticket may be used on a camera.
 *
 * The question MediaMTX asks for every WHIP connection, asked one step earlier:
 * before an encoder is started rather than after. Saarthi stays the only
 * authority — this holds no secret and verifies nothing itself.
 *
 * Every failure, including an unreachable API, is a refusal. A bridge that
 * admitted cameras whenever Saarthi was down would be an open relay exactly when
 * nobody was watching it.
 */
export type Authorizer = (cameraId: string, token: string, ip: string | null) => Promise<boolean>;

export function createAuthorizer(authorizeUrl: string, timeoutMs = 5_000): Authorizer {
  return async (cameraId, token, ip) => {
    try {
      const response = await fetch(authorizeUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'publish',
          path: cameraId,
          token,
          protocol: 'whip',
          ...(ip ? { ip } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      return response.ok;
    } catch {
      return false;
    }
  };
}
