import { FAMILY, siteUrl, type PageLink } from '../shared/family';
import type { PageHead } from '../shared/head';
import { ARROW, each, image, letters } from '../shared/markup';
import { questions } from '../shared/product/product-blocks';
import type { TitledText } from '../shared/product/product.types';
import { familyLink, footer, header, opensSoon, visitButton } from '../shared/shell/shell';
import { CHAPTERS, PRODUCT_CHAPTERS } from './chapters/chapters';
import { PRINCIPLES, SAARTHI_QUESTIONS, STARTING_STEPS } from './content';
import { HERO } from './hero/hero';

/** vorldxsaarthi.com: what VorldX Saarthi is, then one chapter for each product. */

const LINKS: PageLink[] = [
  { href: '#about', label: 'What is Saarthi' },
  { href: '#vahak', label: 'Vahak' },
  { href: '#eendhan', label: 'Eendhan' },
  { href: '#yatra', label: 'Yatra' },
  { href: '#faq', label: 'Questions' },
];

const cards = (items: TitledText[]): string =>
  each(items, ({ title, text }) => `<li class="reveal"><h4>${title}</h4><p>${text}</p></li>`);

const SPLASH = `
  <div id="splash" aria-hidden="true">
    <i class="sphere-mint"></i><i class="sphere-blue"></i>
    <em>${image('shared/logo', { alt: '', width: 418, height: 420, lazy: false, small: { width: 240, shown: { phone: 23, wide: 23 } } })}</em>
  </div>`;

const PRODUCTS_NOW = FAMILY.eendhan.live
  ? 'Two are here now: Vahak for vehicles and Eendhan for petrol pumps.'
  : 'Vahak, for vehicles, is here now. Eendhan, for petrol pumps, is opening soon.';

const ABOUT = `
  <section class="page-part about" id="about">
    <div class="section">
      <div class="wrap">
        <div class="section-head">
          <h3 class="reveal">Everything for vehicles and the roadside</h3>
          <p class="reveal">VorldX Saarthi is a department of VorldX. Every VorldX product for vehicles and roadside services comes under it. ${PRODUCTS_NOW} Yatra, for tours and travels, is next.</p>
        </div>
        <ul class="principles">${cards(PRINCIPLES)}</ul>
      </div>
    </div>
    <div class="section" id="start">
      <div class="wrap"><h3 class="reveal">How to start</h3><ol class="start-steps">${cards(STARTING_STEPS)}</ol></div>
    </div>
  </section>`;

const YATRA = `
  <section class="page-part" id="yatra">
    <p class="kicker">Coming soon</p>
    <h2>Yatra</h2>
    ${image('saarthi/tour', { alt: 'A laptop showing a travel website, with a travel case and a map pin beside it', width: 947, height: 499 })}
    <p class="lead">VorldX Yatra is our software for tours and travels. It is being built now. Like every product here, it will open on its own website with its own account.</p>
    ${familyLink('yatra', 'btn', `See the Yatra website ${ARROW}`)}
  </section>`;

/** Opened by "Open a product" in the header. */
const PRODUCT_CHOOSER = `
  <dialog id="product-chooser" aria-labelledby="product-chooser-title">
    <button class="close" data-close aria-label="Close">×</button>
    <h3 id="product-chooser-title">Which website do you want to open?</h3>
    <ul>${each(
      CHAPTERS,
      ({ id, product }) =>
        `<li data-product="${id}"><h4>${product.name}</h4><p>${product.tagline}</p>${visitButton(id, 'Visit website')}<small>${product.host}</small></li>`,
    )}</ul>
    <p class="chooser-note">VorldX Yatra, for tours and travels, is coming soon.</p>
  </dialog>`;

export const SAARTHI_HEAD: PageHead = {
  title: 'VorldX Saarthi | Vehicle and Roadside Services in India',
  description:
    'VorldX Saarthi is the VorldX department for vehicle and roadside services. Vahak runs your vehicles, Eendhan runs your petrol pump, and Yatra for tours and travels is coming soon.',
  url: siteUrl('saarthi'),
};

export const saarthiPage = (): string => `
  ${SPLASH}
  ${header('saarthi', LINKS, '<button class="action-solid" data-choose-product>Open a product</button>')}
  <main id="top">
    ${HERO}
    ${ABOUT}
    ${PRODUCT_CHAPTERS}
    ${YATRA}
    ${questions(SAARTHI_QUESTIONS)}
  </main>
  ${footer({
    site: 'saarthi',
    heading: 'Which way today?',
    links: LINKS,
    word: letters('Saarthi'),
    decoration:
      '<div class="footer-spheres" aria-hidden="true"><u class="sphere-top"></u><u class="sphere-bottom"></u></div>',
  })}
  ${PRODUCT_CHOOSER}
  ${opensSoon('saarthi')}`;
