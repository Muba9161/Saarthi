/**
 * The account pages and the addresses that open them. Pure, so the routing
 * rules can be tested without a router.
 *
 * Sign-in, registration and password reset are pages of their own. A link to
 * one from any other public page (a QR scan, a referral link, a legal page)
 * carries that page as `?next=`, so signing in comes back to it.
 */

export const AUTH_VIEWS = [
  'sign-in',
  'create-account',
  'forgot-password',
  'reset-password',
] as const;
export type AuthView = (typeof AUTH_VIEWS)[number];

/**
 * The parameter older links used to open an account page over another page,
 * for example `/terms?auth=sign-in`. Still honoured: see `movedAuthHref`.
 */
export const AUTH_PARAM = 'auth';

/** Parameters an account page reads, which a page it was opened from may carry. */
const VIEW_PARAMS = ['plan', 'ref', 'token', 'setup', 'next'] as const;

export const AUTH_VIEW_PATH: Readonly<Record<AuthView, string>> = {
  'sign-in': '/login',
  'create-account': '/register',
  'forgot-password': '/forgot-password',
  'reset-password': '/reset-password',
};

interface PageLocation {
  pathname: string;
  search: string;
}

function isAuthView(value: unknown): value is AuthView {
  return typeof value === 'string' && (AUTH_VIEWS as readonly string[]).includes(value);
}

/** The account page at an address, or null. */
export function viewForPath(pathname: string): AuthView | null {
  const entry = Object.entries(AUTH_VIEW_PATH).find(([, path]) => path === pathname);
  return entry ? (entry[0] as AuthView) : null;
}

/**
 * Where to go after signing in, from `?next=`. Only a path on this site is
 * honoured (it must start with one `/`), so the parameter cannot be used to
 * bounce somebody to another origin.
 */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\'))
    return null;
  return value;
}

/** The page to come back to: carried between account pages, else the page itself. */
function returnPath({ pathname, search }: PageLocation): string | null {
  if (pathname === '/') return null;
  if (viewForPath(pathname)) return safeNextPath(new URLSearchParams(search).get('next'));
  return `${pathname}${search}`;
}

/**
 * Where a link to `view` goes from this page. `extra` adds parameters the view
 * reads (`plan`, `ref`, `token`).
 */
export function authHref(
  view: AuthView,
  location: PageLocation,
  extra: Readonly<Record<string, string>> = {},
): string {
  const params = new URLSearchParams(extra);
  const next = returnPath(location);
  if (next && !params.has('next')) params.set('next', next);
  const query = params.toString();
  return `${AUTH_VIEW_PATH[view]}${query ? `?${query}` : ''}`;
}

/** Where an older `?auth=<view>` address leads now, or null when it is not one. */
export function movedAuthHref({ pathname, search }: PageLocation): string | null {
  const params = new URLSearchParams(search);
  const view = params.get(AUTH_PARAM);
  if (!isAuthView(view) || viewForPath(pathname)) return null;

  params.delete(AUTH_PARAM);
  const extra: Record<string, string> = {};
  for (const key of VIEW_PARAMS) {
    const value = params.get(key);
    if (value === null) continue;
    extra[key] = value;
    params.delete(key);
  }
  const rest = params.toString();
  return authHref(view, { pathname, search: rest ? `?${rest}` : '' }, extra);
}
