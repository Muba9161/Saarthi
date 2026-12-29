/**
 * Google Analytics for the public pages, counted together with the public
 * pages of the app (`apps/web/src/features/analytics`). It runs only on the
 * live address of the page, so previews and local work are never counted.
 */

const MEASUREMENT_ID = 'G-HE89MX49P2';

/** Query parameters that describe a campaign, not a visitor. Everything else is dropped. */
const KEPT_PARAMS = /^(utm_[a-z]+|gclid)$/;

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

/** gtag.js only recognises the `arguments` object itself, so rest parameters will not do. */
function gtag(..._args: unknown[]): void {
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer?.push(arguments);
}

function campaignOnly(canonical: URL): string {
  const page = new URL(canonical);
  for (const [name, value] of new URLSearchParams(location.search)) {
    if (KEPT_PARAMS.test(name)) page.searchParams.append(name, value);
  }
  return page.href;
}

function loadLibrary(): void {
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.append(script);
}

export function startAnalytics(): void {
  const canonical = document.querySelector<HTMLLinkElement>('link[rel=canonical]');
  if (!canonical || new URL(canonical.href).hostname !== location.hostname) return;

  window.dataLayer = [];
  gtag('js', new Date());
  gtag('config', MEASUREMENT_ID, { send_page_view: false });
  gtag('event', 'page_view', {
    page_location: campaignOnly(new URL(canonical.href)),
    page_title: document.title,
  });

  // The page itself gets the network and the processor first.
  window.addEventListener('load', () => {
    if ('requestIdleCallback' in window) requestIdleCallback(loadLibrary, { timeout: 4000 });
    else setTimeout(loadLibrary, 2000);
  });
}
