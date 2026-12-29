import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { SAARTHI_HEAD, saarthiPage } from '../src/saarthi/page';
import type { PageHead } from '../src/shared/head';
import { FAMILY, SOCIAL_LINKS, siteUrl, type SiteId } from '../src/shared/family';
import { compact } from '../src/shared/markup';
import { VAHAK_HEAD, vahakPage } from '../src/vahak/page';
import { OPEN_APP_WHEN_SIGNED_IN } from '../src/vahak/signed-in';

/** Writes each page into its HTML file, so a visitor and a search engine get it whole. */

interface BuiltPage {
  site: SiteId;
  head: PageHead;
  body: () => string;
  /** Runs in the head, before anything is drawn. */
  script?: string;
}

/** By the path of the HTML file that holds the page. */
export const PAGES: Readonly<Record<string, BuiltPage>> = {
  '/saarthi/index.html': { site: 'saarthi', head: SAARTHI_HEAD, body: saarthiPage },
  '/vahak/index.html': {
    site: 'vahak',
    head: VAHAK_HEAD,
    body: vahakPage,
    script: OPEN_APP_WHEN_SIGNED_IN,
  },
};

const HEAD_MARKER = '<!-- head -->';
const BODY_MARKER = '<!-- page -->';
const PREVIEW_SIZE = { width: 1200, height: 630 };

/** The picture a shared link shows, named by its content like every other asset. */
function previewPicture(site: SiteId): { fileName: string; source: Uint8Array } {
  const source = readFileSync(join(import.meta.dirname, `../src/images/previews/${site}.jpg`));
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 8);
  return { fileName: `site-assets/preview-${site}-${hash}.jpg`, source };
}

function structuredData(site: SiteId, { description, url }: PageHead): string {
  const organization = {
    '@type': 'Organization',
    '@id': `${siteUrl('saarthi')}#organization`,
    name: 'VorldX Saarthi',
    url: siteUrl('saarthi'),
    sameAs: SOCIAL_LINKS.map(({ href }) => href),
  };
  const website = {
    '@type': 'WebSite',
    '@id': `${url}#website`,
    name: `VorldX ${FAMILY[site].name}`,
    url,
    description,
    inLanguage: 'en-IN',
    publisher: { '@id': organization['@id'] },
  };
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': [organization, website] });
}

export function renderHead({ site, head, script }: Omit<BuiltPage, 'body'>): string {
  const { title, description, url } = head;
  const preview = `${url}${previewPicture(site).fileName}`;
  return `${script ? `\n    <script>${script}</script>` : ''}
    <title>${title}</title>
    <meta name="description" content="${description}">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="VorldX ${FAMILY[site].name}">
    <meta property="og:locale" content="en_IN">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${preview}">
    <meta property="og:image:width" content="${PREVIEW_SIZE.width}">
    <meta property="og:image:height" content="${PREVIEW_SIZE.height}">
    <meta name="twitter:card" content="summary_large_image">
    <script type="application/ld+json">${structuredData(site, head)}</script>`;
}

export function renderPages(): Plugin {
  return {
    name: 'saarthi-render-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { path }) {
        const page = PAGES[path];
        if (!page) return html;
        return html
          .replace(HEAD_MARKER, () => renderHead(page))
          .replace(BODY_MARKER, () => compact(page.body()));
      },
    },
    generateBundle() {
      for (const { site } of Object.values(PAGES)) {
        this.emitFile({ type: 'asset', ...previewPicture(site) });
      }
      const url = siteUrl('saarthi');
      this.emitFile({
        type: 'asset',
        fileName: 'saarthi/robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${url}sitemap.xml\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'saarthi/sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${url}</loc></url>\n</urlset>\n`,
      });
    },
  };
}
