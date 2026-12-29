import { EENDHAN } from '../../products/eendhan';
import { VAHAK } from '../../products/vahak';
import { VAHAK_PRICES } from '../../products/vahak-prices';
import { FAMILY, type SiteId } from '../../shared/family';
import { each, image } from '../../shared/markup';
import { audiences, closing, features, pricing } from '../../shared/product/product-blocks';
import type { Product } from '../../shared/product/product.types';
import { familyLink, visitButton } from '../../shared/shell/shell';

/** One chapter for each product that is ready, with the way to its own website. */

interface Chapter {
  id: Extract<SiteId, 'vahak' | 'eendhan'>;
  product: Product;
  position: string;
  picture: { name: string; width: number; height: number };
  /** Widths of the large name and of the title, in hundredths of the frame. */
  nameSize: number;
  titleSize: number;
  facts: ReadonlyArray<readonly [value: string, note: string]>;
  loginPath: string;
  joinPath: string;
}

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'vahak',
    product: VAHAK,
    position: 'First product',
    picture: { name: 'vehicles', width: 2000, height: 599 },
    nameSize: 12.2,
    titleSize: 5.8,
    facts: [
      [VAHAK_PRICES.free, 'to begin'],
      ['30 days', 'paper warning'],
      ['1 tap', 'SOS for help'],
    ],
    loginPath: '/login',
    joinPath: '/register',
  },
  {
    id: 'eendhan',
    product: EENDHAN,
    position: 'Second product',
    picture: { name: 'pump', width: 535, height: 774 },
    nameSize: 8.8,
    titleSize: 4.8,
    facts: [
      ['₹1,499', 'per outlet a month'],
      ['Reviewed', 'by a person'],
      ['1 hour', 'then unconfirmed'],
    ],
    loginPath: '/?auth=signin',
    joinPath: '/?auth=signup',
  },
];

function chapter({ id, product, position, picture, facts, ...rest }: Chapter): string {
  const { name } = product;
  const anchorPrefix = `${id}-`;
  const visit = visitButton(id, `Visit ${name} website`);
  const login = familyLink(id, '', 'Log in', rest.loginPath);
  const join = familyLink(id, '', 'Create an account', rest.joinPath);
  // Nobody can have an account on a website that is not open yet.
  const { live } = FAMILY[id];
  const accountLine = live ? `Have an account? ${login}` : 'This website is not open yet.';
  const accountLines = live
    ? `<span>New here? ${join}</span><span>Been here before? ${login}</span>`
    : `<span>${accountLine}</span>`;
  return `
  <div class="product-band band-${id}">${name} <span>${position}</span></div>
  <section class="chapter" id="${id}" aria-label="VorldX ${name}">
    <header class="opening frame">
      <div class="backdrop"></div><div class="sphere sphere-left"></div><div class="sphere sphere-right"></div>
      <div class="frame-word" style="--word-size:${rest.nameSize}" aria-hidden="true">${name.toUpperCase()}</div>
      <div class="frame-picture">${image(`saarthi/${picture.name}`, { ...picture, alt: product.imageAlt })}</div>
      <div class="frame-text">
        <p class="kicker">VorldX ${name}</p>
        <h2 style="--title-size:${rest.titleSize}">${product.tagline}</h2>
        <p>${product.lead}</p>
        <div class="actions">${visit}<p><b>${product.host}</b><span>${accountLine}</span></p></div>
      </div>
      <div class="frame-facts">${each(facts, ([value, note]) => `<div>${value}<small>${note}</small></div>`)}</div>
      <aside class="frame-rail" aria-hidden="true"><div><b>${name}</b></div><div><b>Product</b></div></aside>
    </header>
    ${features(product, { anchorPrefix })}
    ${audiences(product, { anchorPrefix })}
    ${pricing(product, { anchorPrefix })}
    ${closing(product, `${visit}<p>${accountLines}</p>`)}
  </section>`;
}

export const PRODUCT_CHAPTERS = each(CHAPTERS, chapter);
