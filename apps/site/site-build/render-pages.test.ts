import { describe, expect, it } from 'vitest';
import {
  PLAN_CATALOGUE,
  PlanTier,
  SIGNED_IN_HINT_KEY,
  TrackerProduct,
  trackerProduct,
} from '@saarthi/shared';
import { FAMILY } from '../src/shared/family';
import { PAGES, renderHead } from './render-pages';

const pages = Object.values(PAGES).map((page) => {
  const html = `<!doctype html><html><head>${renderHead(page)}</head><body>${page.body()}</body></html>`;
  return { ...page, html, document: new DOMParser().parseFromString(html, 'text/html') };
});

const text = (document: Document): string => document.body.textContent ?? '';

describe.each(pages)('the $site page', ({ site, head, html, document }) => {
  it('has one main heading and a complete head', () => {
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    expect(document.title).toBe(head.title);
    expect(document.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(head.url);
    expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toMatch(
      new RegExp(`^${head.url}site-assets/preview-${site}-[0-9a-f]{8}\\.jpg$`),
    );
    const data = document.querySelector('script[type="application/ld+json"]')?.textContent ?? '';
    expect(JSON.parse(data)).toMatchObject({ '@context': 'https://schema.org' });
  });

  it('leads every link on the page to a part that exists', () => {
    const anchors = [...document.querySelectorAll('a[href^="#"]')].map((a) =>
      a.getAttribute('href')!.slice(1),
    );
    expect(anchors.length).toBeGreaterThan(0);
    expect(anchors.filter((id) => !document.getElementById(id))).toEqual([]);
  });

  it('describes every picture that is not decoration, and reserves its room', () => {
    const pictures = [...document.querySelectorAll('img')];
    expect(pictures.filter((img) => !img.hasAttribute('alt'))).toEqual([]);
    const shown = pictures.filter((img) => !img.closest('#splash'));
    expect(shown.filter((img) => !img.hasAttribute('width'))).toEqual([]);
  });

  it('marks a website that is not open yet instead of sending people to it', () => {
    const closed = Object.values(FAMILY).filter(({ live }) => !live);
    for (const { host } of closed) {
      const links = [...document.querySelectorAll(`a[href*="//${host}"]`)];
      expect(links.filter((link) => !link.hasAttribute('data-soon'))).toEqual([]);
      expect(links.filter((link) => /visit|log in|account/i.test(link.textContent ?? ''))).toEqual(
        [],
      );
    }
  });

  it('is written without long dashes', () => {
    expect(html).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('the Vahak page', () => {
  const vahak = pages.find(({ site }) => site === 'vahak')!;

  it('shows the prices the app charges', () => {
    const paid = [PlanTier.PERSONAL, PlanTier.BUSINESS, PlanTier.SUPPLIER].map(
      (tier) => PLAN_CATALOGUE.find((plan) => plan.tier === tier)!.priceMonthly!,
    );
    const trackers = [TrackerProduct.OBD_BLUETOOTH, TrackerProduct.CONNECTED_4G].map(
      (product) => trackerProduct(product).price,
    );
    for (const price of [...paid, ...trackers]) {
      expect(text(vahak.document)).toContain(`₹${price.toLocaleString('en-IN')}`);
    }
  });

  it('offers both phone apps to download', () => {
    const links = [...vahak.document.querySelectorAll('#apps a[download]')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/api/v1/owner-app/public/download',
      '/api/v1/driver-app/public/download',
    ]);
  });

  it('reads the same note the app writes when somebody signs in', () => {
    expect(vahak.script).toContain(`'${SIGNED_IN_HINT_KEY}'`);
  });
});

it('keeps the signed-in shortcut off the Saarthi page, which has no accounts', () => {
  expect(pages.find(({ site }) => site === 'saarthi')?.script).toBeUndefined();
});
