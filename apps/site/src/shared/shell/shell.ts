import {
  FAMILY,
  LEGAL_LINKS,
  OPENING_SOON,
  SOCIAL_LINKS,
  siteUrl,
  type PageLink,
  type SiteId,
} from '../family';
import { ARROW, each, imagePath } from '../markup';

/** What every VorldX Saarthi website shares: the header, the logo place and the footer. */

const parentLine = (site: SiteId): string =>
  site === 'saarthi' ? 'A department of VorldX' : 'A VorldX Saarthi product';

const lockup = (site: SiteId): string => `
  <a class="brand" href="#top">
    <em><img src="${imagePath('shared/mark')}" alt="" width="38" height="23"></em>
    <span><b>VorldX ${FAMILY[site].name}</b><small>${parentLine(site)}</small></span>
  </a>`;

/** A link to another website of the family, or to its "opens soon" message. */
export function familyLink(site: SiteId, className: string, label: string, path = '/'): string {
  const soon = FAMILY[site].live ? '' : ` data-soon="${site}"`;
  const classes = className ? ` class="${className}"` : '';
  return `<a${classes} href="${siteUrl(site, path)}"${soon}>${label}</a>`;
}

/** The button that opens a product's website, or says that it is opening soon. */
export const visitButton = (site: SiteId, label: string): string =>
  familyLink(site, 'btn', FAMILY[site].live ? `${label} ${ARROW}` : OPENING_SOON);

export const header = (site: SiteId, links: PageLink[], actions: string): string => `
  <header class="site-header">
    ${lockup(site)}
    <nav id="site-menu" aria-label="Main">
      ${each(links, ({ href, label }) => `<a href="${href}">${label}</a>`)}
      <div class="menu-actions">${actions}</div>
    </nav>
    <div class="header-actions">${actions}</div>
    <button class="menu-button" aria-expanded="false" aria-controls="site-menu" aria-label="Menu"><i></i><i></i></button>
  </header>`;

function familyCard(current: SiteId, id: SiteId): string {
  const { name, tagline, host, live } = FAMILY[id];
  const words = `<small>VorldX</small><b>${name}</b><span>${tagline}</span>`;
  if (id === current) {
    return `<li data-product="${id}" class="is-current" aria-current="true"><a href="#top">${words}<em>You are here </em></a></li>`;
  }
  const address = live ? host : OPENING_SOON;
  return `<li data-product="${id}">${familyLink(id, '', `${words}<em>${address} ${ARROW}</em>`)}</li>`;
}

const externalLinks = (links: PageLink[]): string =>
  each(
    links,
    ({ href, label }) => `<li><a href="${href}" target="_blank" rel="noopener">${label}</a></li>`,
  );

export interface FooterOptions {
  site: SiteId;
  heading: string;
  links: PageLink[];
  /** The large word along the bottom edge. */
  word: string;
  decoration: string;
}

export function footer({ site, heading, links, word, decoration }: FooterOptions): string {
  const columns = links.length > 5 ? ' class="in-two-columns"' : '';
  return `
  <footer id="footer">
    ${decoration}
    <div class="footer-main">
      <h2>${heading}</h2>
      <ul class="family-cards">${each(Object.values(FAMILY), ({ id }) => familyCard(site, id))}</ul>
      <div class="footer-columns">
        <div>${lockup(site)}<p>${FAMILY[site].about}</p></div>
        <div>
          <h4>On this page</h4>
          <ul${columns}>${each(links, ({ href, label }) => `<li><a href="${href}">${label}</a></li>`)}</ul>
        </div>
        <div><h4>Legal</h4><ul>${externalLinks(LEGAL_LINKS)}</ul></div>
        <div><h4>Follow</h4><ul>${externalLinks(SOCIAL_LINKS)}</ul></div>
      </div>
    </div>
    <div class="footer-word" aria-hidden="true">${word}</div>
    <div class="footer-bar">
      <span>© ${new Date().getFullYear()} VorldX. Made in India for Indian roads.</span>
      <span>${parentLine(site)}</span>
      <a href="#top">Back to top</a>
    </div>
  </footer>`;
}

/** Shown when somebody opens a website of the family that is not live yet. */
export const opensSoon = (site: SiteId): string => `
  <div id="opens-soon" role="dialog" aria-modal="true" aria-labelledby="opens-soon-name" hidden>
    <div>
      <small>${OPENING_SOON}</small>
      <b id="opens-soon-name"></b>
      <i></i>
      <p>This website is not open yet. Follow VorldX Saarthi on Instagram or YouTube and you will hear it there first.</p>
      <div class="opens-soon-actions"><button class="btn" data-back>Back to ${FAMILY[site].name}</button></div>
    </div>
  </div>`;
