import {
  NewsAudience,
  OrganizationType,
  type NewsFeedView,
  type NewsHeadlinesQuery,
} from '@saarthi/shared';
import type { AuthContext } from '../../auth/context';
import { prisma } from '../../database/prisma';
import { logger } from '../../lib/logger';
import { isDriverOnly } from '../telemetry/telemetry-access';
import { inLanguage, parseFeed, type ParsedHeadline } from './news.parser';
import { AUDIENCE_SOURCES, NEWS_SOURCES, newsSource, type NewsSource } from './news.sources';

const newsLogger = logger.child({ module: 'news' });

/** Headlines older than this are dropped: a home page is for what is happening now. */
const RETAIN_MS = 14 * 86_400_000;
const FETCH_TIMEOUT_MS = 15_000;
/** Far above any real feed; a response this large is not a headline list. */
const MAX_FEED_BYTES = 2 * 1024 * 1024;
/** Per source per refresh: feeds list newest first, and a card shows a handful. */
const MAX_PER_SOURCE = 30;

/**
 * Which headlines an account sees.
 *
 * A driver is a driver first, whichever organization employs them; then a
 * personal seat is a private vehicle owner, the same test the web and the owner
 * app use to open the personal home (a business on the Personal plan is still a
 * business); then the organization's type decides. An account with no organization type of its own (platform staff)
 * reads the fleet set, Saarthi's core.
 */
export function audienceFor(auth: AuthContext): NewsAudience {
  if (isDriverOnly(auth)) return NewsAudience.DRIVER;
  if (auth.organization?.isPersonalSeat) return NewsAudience.PERSONAL;
  switch (auth.organization?.type) {
    case OrganizationType.MOBILITY_PROVIDER:
      return NewsAudience.TRAVEL;
    case OrganizationType.CUSTOMER:
    case OrganizationType.ENTERPRISE:
      return NewsAudience.SHIPPER;
    case OrganizationType.SUPPLIER:
      return NewsAudience.SUPPLIER;
    case OrganizationType.TRUCK_ASSOCIATION:
      return NewsAudience.ASSOCIATION;
    default:
      return NewsAudience.FLEET;
  }
}

export async function listHeadlines(
  auth: AuthContext,
  query: NewsHeadlinesQuery,
): Promise<NewsFeedView> {
  const audience = audienceFor(auth);
  const sourceKeys = AUDIENCE_SOURCES[audience][query.lang];

  // Over-fetched, because the same story can sit in two of the audience's feeds.
  const rows = await prisma.newsHeadline.findMany({
    where: { sourceKey: { in: [...sourceKeys] }, language: query.lang },
    orderBy: { sortAt: 'desc' },
    take: query.limit * 3,
    select: { id: true, sourceKey: true, title: true, url: true, publishedAt: true },
  });

  const seen = new Set<string>();
  const items: NewsFeedView['items'] = [];
  for (const row of rows) {
    const key = row.url.replace(/[?#].*$/, '');
    if (seen.has(key) || seen.has(row.title)) continue;
    seen.add(key);
    seen.add(row.title);
    items.push({
      id: row.id,
      title: row.title,
      url: row.url,
      sourceName: newsSource(row.sourceKey)?.name ?? row.sourceKey,
      publishedAt: row.publishedAt?.toISOString() ?? null,
    });
    if (items.length === query.limit) break;
  }
  return { audience, language: query.lang, items };
}

/** Fetch one feed's text, or throw. Bounded in time and in size. */
export async function fetchFeed(url: string): Promise<string> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    redirect: 'follow',
    headers: {
      'user-agent': 'SaarthiNewsReader/1.0',
      accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9',
    },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > MAX_FEED_BYTES) throw new Error('Feed is too large');
  const body = await response.text();
  if (body.length > MAX_FEED_BYTES) throw new Error('Feed is too large');
  return body;
}

/** What a source keeps from its feed: its language only, its topic only, newest first. */
export function selectForSource(source: NewsSource, parsed: ParsedHeadline[]): ParsedHeadline[] {
  return parsed
    .filter((item) => inLanguage(item.title, source.language))
    .filter((item) => !source.match || source.match.test(item.title))
    .slice(0, MAX_PER_SOURCE);
}

/**
 * Read every feed and store what is new. One failing publisher costs only its
 * own headlines: the others are still read, and what it gave before stays.
 */
export async function runNewsRefresh(
  fetcher: (url: string) => Promise<string> = fetchFeed,
  now = new Date(),
): Promise<{ stored: number; failed: string[]; removed: number }> {
  const documents = new Map<string, Promise<ParsedHeadline[]>>();
  const read = (url: string) => {
    let pending = documents.get(url);
    if (!pending) {
      pending = fetcher(url).then(parseFeed);
      documents.set(url, pending);
    }
    return pending;
  };

  const cutoff = new Date(now.getTime() - RETAIN_MS);
  const before = await prisma.newsHeadline.count();
  const failed: string[] = [];
  for (const source of NEWS_SOURCES) {
    try {
      const items = selectForSource(source, await read(source.url));
      for (const item of items) {
        // A date in the future is the publisher's clock, not news from tomorrow.
        const dated = item.publishedAt && item.publishedAt <= now ? item.publishedAt : null;
        if (dated && dated < cutoff) continue;
        await prisma.newsHeadline.upsert({
          where: { sourceKey_url: { sourceKey: source.key, url: item.url } },
          create: {
            sourceKey: source.key,
            language: source.language,
            title: item.title,
            url: item.url,
            publishedAt: dated,
            firstSeenAt: now,
            sortAt: dated ?? now,
          },
          // A corrected headline replaces the old wording; its place in the list stays.
          update: { title: item.title },
          select: { id: true },
        });
      }
    } catch (error) {
      failed.push(source.key);
      newsLogger.warn(
        { source: source.key, err: (error as Error).message },
        'News feed could not be read',
      );
    }
  }

  const stored = (await prisma.newsHeadline.count()) - before;
  const { count: removed } = await prisma.newsHeadline.deleteMany({
    where: { sortAt: { lt: cutoff } },
  });
  return { stored, failed, removed };
}
