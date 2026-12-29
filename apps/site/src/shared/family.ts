/** The VorldX Saarthi websites, in the order every footer lists them. */
export type SiteId = 'saarthi' | 'vahak' | 'eendhan' | 'yatra';

export interface FamilySite {
  id: SiteId;
  name: string;
  tagline: string;
  host: string;
  /** What the footer says about this website. */
  about: string;
  /**
   * Whether the website is open. Until it is, its buttons say "Opening soon"
   * and show a short message instead of leading to an address that does not
   * answer. Setting this to true is all it takes to open it everywhere.
   */
  live: boolean;
}

export const FAMILY: Readonly<Record<SiteId, FamilySite>> = {
  saarthi: {
    id: 'saarthi',
    name: 'Saarthi',
    tagline: 'The department for vehicles and the roadside',
    host: 'vorldxsaarthi.com',
    about:
      'VorldX Saarthi is the department of VorldX for vehicle and roadside services. Every product has its own website and its own account.',
    live: true,
  },
  vahak: {
    id: 'vahak',
    name: 'Vahak',
    tagline: 'Runs your vehicles',
    host: 'vahak.vorldxsaarthi.com',
    about:
      'Vahak’s emergency network connects nearby drivers who may be able to help. It does not replace official emergency services. Always call 112 first in a life-threatening emergency.',
    live: true,
  },
  eendhan: {
    id: 'eendhan',
    name: 'Eendhan',
    tagline: 'Runs your petrol pump',
    host: 'eendhan.vorldxsaarthi.com',
    about:
      'Fuel status is reported by the outlet itself and always shows its time. After an hour without an update it is shown as unconfirmed.',
    live: false,
  },
  yatra: {
    id: 'yatra',
    name: 'Yatra',
    tagline: 'Software for tours and travels',
    host: 'yatra.vorldxsaarthi.com',
    about: 'VorldX Yatra is being built now. This page will change when it opens.',
    live: false,
  },
};

export const siteUrl = (id: SiteId, path = '/'): string => `https://${FAMILY[id].host}${path}`;

/** On every button and card of a website that is not open yet. */
export const OPENING_SOON = 'Opening soon';

export interface PageLink {
  label: string;
  href: string;
}

/** The legal documents live with the product that people hold an account in. */
export const LEGAL_LINKS: PageLink[] = [
  { label: 'Terms of Service', href: siteUrl('vahak', '/terms') },
  { label: 'Privacy Policy', href: siteUrl('vahak', '/privacy') },
  { label: 'Grievance redressal', href: siteUrl('vahak', '/privacy#grievance') },
];

export const SOCIAL_LINKS: PageLink[] = [
  { label: 'Instagram', href: 'https://www.instagram.com/vorldxsaarthi/' },
  { label: 'YouTube', href: 'https://www.youtube.com/@vorldxsaarthi' },
];
