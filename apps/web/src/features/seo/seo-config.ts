/**
 * The site's search and sharing metadata, in one place.
 *
 * Read from two sides, which is why this file is plain data with no imports:
 *
 *  * at build time by `vite/seo-plugin.ts`, which writes these values into the
 *    static HTML each public URL is served with — what a crawler or a link
 *    preview bot reads before any JavaScript runs;
 *  * at runtime by `route-seo.ts`, which keeps the same tags right as the
 *    visitor moves between pages without a reload.
 *
 * A route missing from `ROUTE_SEO` is treated as private: it keeps the app's
 * plain title and is marked `noindex`. So a new screen behind the sign-in wall
 * needs nothing here, and a new public page is invisible to search until it
 * is added — the safe way round.
 */

export const SITE = {
  name: 'VorldX Vahak',
  /** The canonical origin. nginx 301s http:// here. */
  url: 'https://vahak.vorldxsaarthi.com',
  locale: 'en_IN',
  language: 'en-IN',
  /** 1200×630, under WhatsApp's 300 KB preview limit. */
  ogImage: {
    path: '/og-image.jpg',
    width: 1200,
    height: 630,
    alt: 'VorldX Vahak: a scooter, a motorcycle, an auto, a car, a taxi, a van, a bus and a truck side by side.',
  },
  logoPath: '/web-app-manifest-512x512.png',
  /** Official profiles. Also rendered as the footer's social links. */
  social: {
    instagram: 'https://www.instagram.com/vorldxsaarthi/',
    youtube: 'https://www.youtube.com/@vorldxsaarthi',
  },
} as const;

/** The tab title every private screen keeps. */
export const APP_TITLE = 'VorldX Vahak | Runs your vehicles';

export interface RouteSeo {
  title: string;
  description: string;
  /** Whether search engines may index the page. Indexable routes enter the sitemap. */
  indexable: boolean;
  /**
   * Whether crawlers may follow the page's links. Defaults to true; only a
   * page reached through a private link turns it off.
   */
  followLinks?: boolean;
}

const HOME_DESCRIPTION =
  'VorldX Vahak keeps the vehicle, the driver, the trip and the papers in one record, for every kind of ' +
  'vehicle from a scooter to a truck. Live location, paper reminders and running costs, from ₹0.';

/** Pages reachable without an account. The key is the exact pathname. */
export const ROUTE_SEO: Readonly<Record<string, RouteSeo>> = {
  '/': {
    title: 'VorldX Vahak | Vehicle and Fleet Management App for India',
    description: HOME_DESCRIPTION,
    indexable: true,
  },
  '/terms': {
    title: 'Terms of Service | VorldX Vahak',
    description:
      'The agreement between you and VorldX Saarthi: what you may do with the platform, what we are responsible for, and what we are not.',
    indexable: true,
  },
  '/privacy': {
    title: 'Privacy Policy | VorldX Vahak',
    description:
      'What VorldX Saarthi collects about you and your vehicles, why, who sees it, how long it is kept, and how to get it changed or removed.',
    indexable: true,
  },
  '/apps': {
    title: 'Download the Vahak apps for Android | VorldX Vahak',
    description:
      'Get the Vahak owner app and Humsafar, the driver app, for your Android phone. Free to download, straight from VorldX.',
    indexable: true,
  },
  // Account screens: public, but a form is not a search result.
  '/login': {
    title: 'Sign in | VorldX Vahak',
    description: 'Sign in to VorldX Vahak to manage your vehicles, trips and drivers.',
    indexable: false,
  },
  '/register': {
    title: 'Create your free account | VorldX Vahak',
    description:
      'Create a free VorldX Vahak account to run your vehicles, follow them live and find work for them.',
    indexable: false,
  },
  '/forgot-password': {
    title: 'Reset your password | VorldX Vahak',
    description: 'Reset the password for your VorldX Vahak account.',
    indexable: false,
  },
  '/reset-password': {
    title: 'Choose a new password | VorldX Vahak',
    description: 'Choose a new password for your VorldX Vahak account.',
    indexable: false,
  },
  '/sales/join': {
    title: 'Join as a Saarthi Rahi | VorldX Vahak',
    description: 'Join VorldX as a Saarthi Rahi with your GODID.',
    indexable: false,
  },
};

/**
 * Public pages addressed by a private token, matched by path prefix.
 *
 * The token in the URL is the whole of the access — whoever holds the link
 * sees the page — so these are never indexed or followed, never enter the
 * sitemap, are disallowed in robots.txt, and share one generic title that
 * names nobody.
 */
export const TOKEN_PAGE_SEO: ReadonlyArray<{ prefix: string; seo: RouteSeo }> = [
  {
    // "Share my ride": a rider's live position, sent to family on WhatsApp.
    prefix: '/live/',
    seo: {
      title: 'Live ride · Vahak',
      description: 'A live ride location shared with you through VorldX Vahak.',
      indexable: false,
      followLinks: false,
    },
  },
];

export const NOT_FOUND_SEO: RouteSeo = {
  title: 'Page not found | VorldX Vahak',
  description: 'The page you are looking for does not exist.',
  indexable: false,
};

const PRIVATE_SEO: RouteSeo = {
  title: APP_TITLE,
  description: HOME_DESCRIPTION,
  indexable: false,
};

/** Drops a trailing slash so `/terms/` and `/terms` resolve alike. */
export function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export function resolveRouteSeo(pathname: string): RouteSeo {
  const path = normalizePath(pathname);
  return (
    ROUTE_SEO[path] ??
    TOKEN_PAGE_SEO.find(({ prefix }) => path.startsWith(prefix))?.seo ??
    PRIVATE_SEO
  );
}

/** The absolute canonical URL for a path — no query, no hash, no trailing slash. */
export function canonicalUrl(pathname: string): string {
  const path = normalizePath(pathname);
  return path === '/' ? `${SITE.url}/` : `${SITE.url}${path}`;
}

export function indexableRoutes(): string[] {
  return Object.entries(ROUTE_SEO)
    .filter(([, seo]) => seo.indexable)
    .map(([path]) => path);
}
