/**
 * Industry headlines on each account's home page.
 *
 * Read from publishers' own RSS feeds and shown as a headline, the publisher's
 * name and a link to the article on the publisher's site. Saarthi keeps no
 * article text.
 */

/** Who a set of headlines is chosen for. Decided by the server from the session, never by the caller. */
export const NewsAudience = Object.freeze({
  DRIVER: 'DRIVER',
  FLEET: 'FLEET',
  TRAVEL: 'TRAVEL',
  SHIPPER: 'SHIPPER',
  SUPPLIER: 'SUPPLIER',
  ASSOCIATION: 'ASSOCIATION',
  PERSONAL: 'PERSONAL',
} as const);
export type NewsAudience = (typeof NewsAudience)[keyof typeof NewsAudience];

export const NEWS_LANGUAGES = ['en', 'hi'] as const;
export type NewsLanguage = (typeof NEWS_LANGUAGES)[number];

export interface NewsHeadlineView {
  id: string;
  title: string;
  /** The article on the publisher's site. Always http(s). */
  url: string;
  sourceName: string;
  /** As the publisher dated it, or null when the feed carries no date. */
  publishedAt: string | null;
}

export interface NewsFeedView {
  audience: NewsAudience;
  language: NewsLanguage;
  items: NewsHeadlineView[];
}
