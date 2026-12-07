import { XMLParser } from 'fast-xml-parser';
import type { NewsLanguage } from '@saarthi/shared';

/**
 * Read headlines out of an RSS 2.0 or Atom document.
 *
 * Everything in a feed is the publisher's text and is treated as untrusted: a
 * title is reduced to plain text, a link is kept only if it is http(s), and a
 * DOCTYPE (the vehicle for entity-expansion attacks) is removed before parsing.
 */

export interface ParsedHeadline {
  title: string;
  url: string;
  publishedAt: Date | null;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  // Only XML's own five entities here; HTML ones are decoded below, after tags are stripped.
  processEntities: true,
  htmlEntities: false,
  parseTagValue: false,
  trimValues: true,
  isArray: (name) => name === 'item' || name === 'entry' || name === 'link',
});

const MAX_TITLE_LENGTH = 300;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rupee: '₹',
};

/** Numeric and common named entities. Applied twice, because some feeds escape twice ("&amp;#039;"). */
export function decodeEntities(value: string): string {
  const once = (text: string) =>
    text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
      if (body[0] === '#') {
        const code =
          body[1] === 'x' || body[1] === 'X'
            ? parseInt(body.slice(2), 16)
            : parseInt(body.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : whole;
      }
      return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
    });
  return once(once(value));
}

/** A feed field as text, whether it arrived as a string, a CDATA object or a node with text. */
function text(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object' && '#text' in value)
    return text((value as { '#text': unknown })['#text']);
  return '';
}

export function cleanTitle(raw: string): string {
  const plain = decodeEntities(raw.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > MAX_TITLE_LENGTH
    ? `${plain.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`
    : plain;
}

/** The link if it is a well-formed http(s) URL, otherwise null. Never a `javascript:` or data URL. */
export function safeUrl(raw: string): string | null {
  try {
    const url = new URL(decodeEntities(raw.trim()));
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function date(raw: string): Date | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** An Atom entry's link: the `alternate` one, or the first with an href. */
function atomLink(links: unknown): string {
  if (!Array.isArray(links)) return text(links);
  const withHref = links.filter(
    (link) => link && typeof link === 'object' && '@href' in link,
  ) as Array<Record<string, string>>;
  const alternate =
    withHref.find((link) => !link['@rel'] || link['@rel'] === 'alternate') ?? withHref[0];
  return alternate?.['@href'] ?? text(links[0]);
}

export function parseFeed(xml: string): ParsedHeadline[] {
  const document = parser.parse(xml.replace(/<!DOCTYPE[\s\S]*?>/gi, '')) as Record<string, unknown>;
  const rss = (document.rss as { channel?: { item?: unknown[] } } | undefined)?.channel?.item;
  const atom = (document.feed as { entry?: unknown[] } | undefined)?.entry;
  const rdf = (document['rdf:RDF'] as { item?: unknown[] } | undefined)?.item;
  const entries = (rss ?? atom ?? rdf ?? []) as Array<Record<string, unknown>>;

  const headlines: ParsedHeadline[] = [];
  for (const entry of entries) {
    const title = cleanTitle(text(entry.title));
    const link =
      Array.isArray(entry.link) && entry.link.some((l) => l && typeof l === 'object')
        ? atomLink(entry.link)
        : text(Array.isArray(entry.link) ? entry.link[0] : entry.link) || text(entry.guid);
    const url = safeUrl(link);
    if (!title || !url) continue;
    headlines.push({
      title,
      url,
      publishedAt: date(
        text(entry.pubDate ?? entry.published ?? entry.updated ?? entry['dc:date']),
      ),
    });
  }
  return headlines;
}

const DEVANAGARI = /[ऀ-ॿ]/;

/**
 * Whether a headline is in the language its feed is filed under. PIB's English
 * feed has been seen answering in Hindi, so this is checked, not assumed.
 */
export function inLanguage(title: string, language: NewsLanguage): boolean {
  return language === 'hi' ? DEVANAGARI.test(title) : !DEVANAGARI.test(title);
}
