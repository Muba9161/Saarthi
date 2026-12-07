import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  NewsAudience,
  OrganizationType,
  PlanTier,
  RoleName,
  type NewsFeedView,
} from '@saarthi/shared';
import { prisma } from '../src/database/prisma';
import { cleanTitle, parseFeed, safeUrl } from '../src/modules/news/news.parser';
import { runNewsRefresh, selectForSource } from '../src/modules/news/news.service';
import { AUDIENCE_SOURCES, NEWS_SOURCES, newsSource } from '../src/modules/news/news.sources';
import {
  closeApp,
  createOrganization,
  createUser,
  getApp,
  request,
  resetDatabase,
  type TestUser,
} from './helpers';

/**
 * Home-page headlines: read from publishers' feeds, kept as headline and link,
 * and shown to each kind of account from its own set of sources.
 */

function rss(items: Array<{ title: string; link: string; pubDate?: string }>): string {
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Feed</title>${items
    .map(
      (item) =>
        `<item><title><![CDATA[${item.title}]]></title><link>${item.link}</link>${
          item.pubDate ? `<pubDate>${item.pubDate}</pubDate>` : ''
        }</item>`,
    )
    .join('')}</channel></rss>`;
}

describe('News feed parsing', () => {
  it('reads RSS items, decoding entities a publisher escaped twice', () => {
    const items = parseFeed(
      rss([
        {
          title: 'India&amp;#039;s <b>truck</b> sales rise',
          link: 'https://example.com/a?x=1&amp;y=2',
          pubDate: 'Mon, 07 Dec 2026 09:53:37 +0530',
        },
      ]),
    );
    expect(items).toEqual([
      {
        title: "India's truck sales rise",
        url: 'https://example.com/a?x=1&y=2',
        publishedAt: new Date('2026-12-07T04:23:37.000Z'),
      },
    ]);
  });

  it('drops an item whose link is not http(s)', () => {
    expect(parseFeed(rss([{ title: 'Bad', link: 'javascript:alert(1)' }]))).toEqual([]);
    expect(safeUrl('data:text/html,hi')).toBeNull();
  });

  it('reads Atom entries and ignores a DOCTYPE', () => {
    const atom = `<?xml version="1.0"?><!DOCTYPE feed [<!ENTITY x "boom">]><feed xmlns="http://www.w3.org/2005/Atom">
      <entry><title>Highway opens</title><link rel="alternate" href="https://example.com/h"/><updated>2026-12-06T10:00:00Z</updated></entry></feed>`;
    expect(parseFeed(atom)).toEqual([
      {
        title: 'Highway opens',
        url: 'https://example.com/h',
        publishedAt: new Date('2026-12-06T10:00:00Z'),
      },
    ]);
  });

  it('caps an overlong headline', () => {
    expect(cleanTitle('x'.repeat(500))).toHaveLength(300);
  });

  it('keeps only the topic and the language a source is filed under', () => {
    const pib = newsSource('pib-en-transport')!;
    const kept = selectForSource(pib, [
      {
        title: 'NHAI opens a new toll plaza on NH-48',
        url: 'https://pib.gov.in/1',
        publishedAt: null,
      },
      {
        title: 'National Handicrafts Awards announced',
        url: 'https://pib.gov.in/2',
        publishedAt: null,
      },
      { title: 'सड़क सुरक्षा सप्ताह शुरू', url: 'https://pib.gov.in/3', publishedAt: null },
    ]);
    expect(kept.map((item) => item.url)).toEqual(['https://pib.gov.in/1']);

    const hindi = selectForSource(newsSource('pib-hi-transport')!, [
      { title: 'सड़क सुरक्षा सप्ताह शुरू', url: 'https://pib.gov.in/3', publishedAt: null },
      { title: 'बायोचार का उपयोग', url: 'https://pib.gov.in/4', publishedAt: null },
    ]);
    expect(hindi.map((item) => item.url)).toEqual(['https://pib.gov.in/3']);
  });

  it('maps every audience and language only to sources that exist', () => {
    for (const byLanguage of Object.values(AUDIENCE_SOURCES)) {
      for (const keys of Object.values(byLanguage)) {
        expect(keys.length).toBeGreaterThan(0);
        for (const key of keys) expect(newsSource(key), key).toBeDefined();
      }
    }
  });
});

describe('News headlines', () => {
  const now = new Date('2026-12-07T06:00:00Z');
  const recent = 'Mon, 07 Dec 2026 09:00:00 +0530';

  beforeAll(async () => {
    await getApp();
  });

  afterAll(async () => {
    await closeApp();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  /** A fetcher that answers every source with one headline of its own, and fails one publisher. */
  function fakeFetcher(calls: string[]) {
    return async (url: string): Promise<string> => {
      calls.push(url);
      if (url.includes('amarujala.com/rss/travel')) throw new Error('HTTP 503');
      const hindi = url.includes('amarujala') || url.includes('Lang=2');
      const title = hindi
        ? `सड़क परिवहन समाचार ${url.length}`
        : `Road transport news ${url.length}`;
      return rss([
        { title, link: `${url.replace(/\?.*/, '')}/story-${url.length}`, pubDate: recent },
        {
          title: hindi ? 'पुरानी खबर' : 'Old story',
          link: `${url.replace(/\?.*/, '')}/old`,
          pubDate: 'Mon, 02 Nov 2026 09:00:00 +0530',
        },
        {
          title: hindi ? 'कल की खबर' : 'Tomorrow story',
          link: `${url.replace(/\?.*/, '')}/future`,
          pubDate: 'Fri, 01 Jan 2027 09:00:00 +0530',
        },
      ]);
    };
  }

  it('stores what is new, skips what is old, survives one publisher failing, and fetches a shared feed once', async () => {
    const calls: string[] = [];
    const result = await runNewsRefresh(fakeFetcher(calls), now);

    expect(result.failed).toEqual(['amarujala-travel']);
    const uniqueUrls = new Set(NEWS_SOURCES.map((source) => source.url));
    expect(calls).toHaveLength(uniqueUrls.size);

    const rows = await prisma.newsHeadline.findMany();
    expect(rows.some((row) => row.url.endsWith('/old'))).toBe(false);
    // A future date is not trusted: stored undated, ordered by when it was seen.
    const future = rows.find((row) => row.url.endsWith('/future'));
    expect(future?.publishedAt).toBeNull();
    expect(future?.sortAt.toISOString()).toBe(now.toISOString());

    // Running again stores nothing new.
    expect((await runNewsRefresh(fakeFetcher([]), now)).stored).toBe(0);
  });

  async function headlinesFor(user: TestUser, lang = 'en') {
    return request<NewsFeedView>({
      method: 'GET',
      url: `/api/v1/news/headlines?lang=${lang}&limit=30`,
      user,
    });
  }

  it('gives each kind of account its own sources', async () => {
    await runNewsRefresh(fakeFetcher([]), now);
    const fleet = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS);
    const travel = await createOrganization(OrganizationType.MOBILITY_PROVIDER, PlanTier.BUSINESS);
    const personal = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.PERSONAL);
    await prisma.organization.update({
      where: { id: personal.id },
      data: { isPersonalSeat: true },
    });
    // The Personal plan alone is not a private owner: a business on it keeps the fleet set.
    const smallBusiness = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.PERSONAL);

    const cases: Array<[TestUser, NewsAudience]> = [
      [
        await createUser({ role: RoleName.DRIVER, organizationId: fleet.id, driver: true }),
        NewsAudience.DRIVER,
      ],
      [
        await createUser({ role: RoleName.FLEET_OWNER, organizationId: fleet.id }),
        NewsAudience.FLEET,
      ],
      [
        await createUser({ role: RoleName.MOBILITY_PROVIDER, organizationId: travel.id }),
        NewsAudience.TRAVEL,
      ],
      [
        await createUser({ role: RoleName.FLEET_OWNER, organizationId: personal.id }),
        NewsAudience.PERSONAL,
      ],
      [
        await createUser({ role: RoleName.FLEET_OWNER, organizationId: smallBusiness.id }),
        NewsAudience.FLEET,
      ],
    ];

    for (const [user, audience] of cases) {
      const response = await headlinesFor(user);
      expect(response.status).toBe(200);
      expect(response.body.data.audience).toBe(audience);
      const allowed = new Set(
        AUDIENCE_SOURCES[audience].en.map((key) => newsSource(key)!.url.replace(/\?.*/, '')),
      );
      expect(response.body.data.items.length).toBeGreaterThan(0);
      for (const item of response.body.data.items) {
        expect(
          [...allowed].some((prefix) => item.url.startsWith(prefix)),
          `${audience}: ${item.url}`,
        ).toBe(true);
      }
    }
  });

  it('answers in Hindi with Hindi headlines only, newest first, without repeats', async () => {
    await runNewsRefresh(fakeFetcher([]), now);
    const fleet = await createOrganization(OrganizationType.FLEET_OWNER, PlanTier.BUSINESS);
    const driver = await createUser({
      role: RoleName.DRIVER,
      organizationId: fleet.id,
      driver: true,
    });

    const response = await headlinesFor(driver, 'hi');
    expect(response.body.data.language).toBe('hi');
    const items = response.body.data.items;
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) expect(item.title).toMatch(/[ऀ-ॿ]/);
    expect(new Set(items.map((item) => item.url)).size).toBe(items.length);
    const dated = items
      .map((item) => item.publishedAt)
      .filter((value): value is string => value !== null);
    expect([...dated].sort().reverse()).toEqual(dated);
  });

  it('refuses an unknown language and an anonymous caller', async () => {
    const fleet = await createOrganization();
    const owner = await createUser({ role: RoleName.FLEET_OWNER, organizationId: fleet.id });
    expect((await headlinesFor(owner, 'fr')).status).toBe(400);
    expect((await request({ method: 'GET', url: '/api/v1/news/headlines' })).status).toBe(401);
  });
});
