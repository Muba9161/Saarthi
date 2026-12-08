import { NewsAudience, type NewsLanguage } from '@saarthi/shared';

/**
 * Where headlines come from, and who sees which.
 *
 * Publishers' own RSS feeds only: they are published for exactly this, need no
 * key, and Saarthi shows the headline and links to the article rather than
 * copying it. Every URL here answered with a working feed when it was added
 * (2026-12-07). Feeds that refuse automated readers (ET Auto) or offer only
 * personal, non-commercial use (Google News) are deliberately absent.
 *
 * A broad feed can be narrowed with `match`: PIB publishes every ministry's
 * releases in one feed, so its road and tourism notices are picked out by
 * keyword. Two sources may share a URL; it is fetched once per refresh.
 */

export interface NewsSource {
  key: string;
  url: string;
  language: NewsLanguage;
  /** Shown beside each headline, in the feed's own language. */
  name: string;
  /** Keep only headlines that match. */
  match?: RegExp;
}

const PIB_EN = 'https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3&reg=3';
const PIB_HI = 'https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=2&Regid=3';

const PIB_EN_NAME = 'Press Information Bureau';
const PIB_HI_NAME = 'पत्र सूचना कार्यालय';

/** Road, transport and fuel notices: what changes a day on the road. */
const TRANSPORT_EN =
  /\b(roads?|highways?|expressways?|NHAI|tolls?|FASTag|transport\w*|vehicles?|motor|trucks?|drivers?|logistic\w*|freight|petrol|diesel|fuel|traffic|e-challan)\b/i;
const TRANSPORT_HI =
  /(सड़क|राजमार्ग|एक्सप्रेसवे|परिवहन|टोल|फास्टैग|वाहन|ट्रक|चालक|ड्राइवर|लॉजिस्टिक|माल ढुलाई|पेट्रोल|डीजल|ईंधन|यातायात|NHAI)/;
const TOURISM_EN = /\b(touris\w*|travel\w*|hotels?|hospitality)\b/i;
// "यात्रा" is left out: it is also the word for a minister's visit.
const TOURISM_HI = /(पर्यटन|पर्यटक|होटल)/;

/**
 * Fetched in this order. Narrow category feeds come before broad ones, so a
 * story in both is first seen, and dated, by the feed that describes it best.
 */
export const NEWS_SOURCES: readonly NewsSource[] = [
  // English
  {
    key: 'autocarpro-cv',
    url: 'https://www.autocarpro.in/rssfeeds/category-commercial-vehicles',
    language: 'en',
    name: 'Autocar Professional',
  },
  {
    key: 'autocarpro-pv',
    url: 'https://www.autocarpro.in/rssfeeds/category-passenger-vehicles',
    language: 'en',
    name: 'Autocar Professional',
  },
  {
    key: 'etinfra-roads',
    url: 'https://infra.economictimes.indiatimes.com/rss/roads-highways',
    language: 'en',
    name: 'ETInfra',
  },
  {
    key: 'etinfra-logistics',
    url: 'https://infra.economictimes.indiatimes.com/rss/logistics',
    language: 'en',
    name: 'ETInfra',
  },
  {
    key: 'ettravel-agents',
    url: 'https://travel.economictimes.indiatimes.com/rss/travel-agents',
    language: 'en',
    name: 'ETTravelWorld',
  },
  {
    key: 'ettravel-tourism',
    url: 'https://travel.economictimes.indiatimes.com/rss/tourism',
    language: 'en',
    name: 'ETTravelWorld',
  },
  { key: 'pib-en-transport', url: PIB_EN, language: 'en', name: PIB_EN_NAME, match: TRANSPORT_EN },
  { key: 'pib-en-tourism', url: PIB_EN, language: 'en', name: PIB_EN_NAME, match: TOURISM_EN },
  {
    key: 'autocarpro-news',
    url: 'https://www.autocarpro.in/rssfeeds/news',
    language: 'en',
    name: 'Autocar Professional',
  },
  // Hindi
  {
    key: 'amarujala-auto',
    url: 'https://www.amarujala.com/rss/automobiles.xml',
    language: 'hi',
    name: 'अमर उजाला',
  },
  {
    key: 'amarujala-travel',
    url: 'https://www.amarujala.com/rss/travel.xml',
    language: 'hi',
    name: 'अमर उजाला',
  },
  { key: 'pib-hi-transport', url: PIB_HI, language: 'hi', name: PIB_HI_NAME, match: TRANSPORT_HI },
  { key: 'pib-hi-tourism', url: PIB_HI, language: 'hi', name: PIB_HI_NAME, match: TOURISM_HI },
];

/**
 * Which sources each kind of account reads.
 *
 * Hindi is thinner than English for some audiences: no Hindi logistics or
 * auto-parts trade feed was found that answers reliably, so those accounts get
 * government notices and general motoring news in Hindi.
 */
export const AUDIENCE_SOURCES: Record<NewsAudience, Record<NewsLanguage, readonly string[]>> = {
  [NewsAudience.DRIVER]: {
    en: ['etinfra-roads', 'pib-en-transport', 'autocarpro-cv'],
    hi: ['amarujala-auto', 'pib-hi-transport'],
  },
  [NewsAudience.FLEET]: {
    en: ['autocarpro-cv', 'etinfra-logistics', 'etinfra-roads', 'pib-en-transport'],
    hi: ['amarujala-auto', 'pib-hi-transport'],
  },
  [NewsAudience.ASSOCIATION]: {
    en: ['autocarpro-cv', 'etinfra-roads', 'pib-en-transport', 'etinfra-logistics'],
    hi: ['pib-hi-transport', 'amarujala-auto'],
  },
  [NewsAudience.TRAVEL]: {
    en: ['ettravel-agents', 'ettravel-tourism', 'pib-en-tourism', 'etinfra-roads'],
    hi: ['amarujala-travel', 'pib-hi-tourism', 'pib-hi-transport'],
  },
  [NewsAudience.SHIPPER]: {
    en: ['etinfra-logistics', 'etinfra-roads', 'pib-en-transport'],
    hi: ['pib-hi-transport', 'amarujala-auto'],
  },
  [NewsAudience.SUPPLIER]: {
    en: ['autocarpro-news', 'autocarpro-cv', 'autocarpro-pv'],
    hi: ['amarujala-auto'],
  },
  [NewsAudience.PERSONAL]: {
    en: ['autocarpro-pv', 'etinfra-roads', 'pib-en-transport'],
    hi: ['amarujala-auto', 'pib-hi-transport'],
  },
};

const BY_KEY = new Map(NEWS_SOURCES.map((source) => [source.key, source]));

export function newsSource(key: string): NewsSource | undefined {
  return BY_KEY.get(key);
}
