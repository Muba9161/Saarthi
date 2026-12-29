import { VAHAK, VAHAK_QUESTIONS } from '../products/vahak';
import { siteUrl, type PageLink } from '../shared/family';
import type { PageHead } from '../shared/head';
import { ARROW, image, imagePath, letters } from '../shared/markup';
import {
  audiences,
  closing,
  equipment,
  features,
  pricing,
  questions,
  steps,
} from '../shared/product/product-blocks';
import { footer, header, opensSoon } from '../shared/shell/shell';
import { BIRD_VIEW } from './bird-view/bird-view';
import { EXAMPLE_TRIP } from './example-trip/example-trip';
import { HERO } from './hero/hero';
import { PAGE_LINKS } from './links';
import { PHONE_APPS } from './phone-apps/phone-apps';
import { RIDE_ALONG } from './ride-along/ride-along';
import { TELEMETRY } from './telemetry/telemetry';
import { VEHICLES } from './vehicles/vehicles';

/** vahak.vorldxsaarthi.com: the public home of VorldX Vahak. Signing in opens the app. */

const APP_LINKS: PageLink[] = [
  { href: '/login', label: 'Log in' },
  { href: '/register', label: 'Sign up' },
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/apps', label: 'Get the apps' },
];

const SPLASH = `
  <div id="splash" aria-hidden="true">
    <i></i><em><img src="${imagePath('shared/mark')}" alt=""></em><div>${letters(VAHAK.name)}</div>
  </div>`;

const INTRODUCTION = `
  <div class="introduction introduction-layout">
    <figure>${image('vahak/owner', { alt: 'A vehicle owner in his yard looking at his phone, a car, a van and a small truck behind him', width: 1000, height: 1241, small: { width: 800, shown: { phone: 100, wide: 45 } } })}</figure>
    <div class="wrap">
      <p class="lead reveal">${VAHAK.lead}</p>
      <div class="actions">
        <a class="btn" href="/register">Create an account ${ARROW}</a>
        <p><span>Have an account? <a href="/login">Log in</a></span></p>
      </div>
    </div>
  </div>`;

const kitPicture = (name: string, alt: string): string =>
  image(`vahak/${name}`, { alt, width: 1000, height: 833 });

const KIT_PICTURES = {
  phone: kitPicture('kit-phone', 'A phone with the Vahak driver app, lying in soft light'),
  obd: kitPicture('kit-obd', 'A small black OBD plug with an orange ring'),
  tracker: kitPicture('kit-tracker', 'A small black 4G tracker with an orange light'),
};

export const VAHAK_HEAD: PageHead = {
  title: 'VorldX Vahak | Vehicle and Fleet Management App for India',
  description:
    'VorldX Vahak keeps the vehicle, the driver, the trip and the papers in one record, for every kind of vehicle from a scooter to a truck. Live location, paper reminders and running costs, from ₹0.',
  url: siteUrl('vahak'),
};

export const vahakPage = (): string => `
  ${SPLASH}
  <div id="site">
    ${header('vahak', PAGE_LINKS, '<a class="action-outline" href="/login">Log in</a><a class="action-solid" href="/register">Sign up</a>')}
    <main id="top">
      ${HERO}
      ${INTRODUCTION}
      ${VEHICLES}
      ${features(VAHAK, { hexagons: true })}
      ${PHONE_APPS}
      ${TELEMETRY}
      ${BIRD_VIEW}
      ${RIDE_ALONG}
      ${audiences(VAHAK)}
      ${steps(VAHAK, EXAMPLE_TRIP)}
      ${equipment(VAHAK, KIT_PICTURES)}
      ${pricing(VAHAK)}
      ${questions(VAHAK_QUESTIONS)}
      ${closing(VAHAK, `<a class="btn" href="/register">Create an account ${ARROW}</a><a class="btn btn-light" href="/login">Log in</a>`)}
    </main>
    ${footer({
      site: 'vahak',
      heading: 'Every vehicle, one record',
      links: [...PAGE_LINKS, ...APP_LINKS],
      word: VAHAK.name,
      decoration: '<div class="smoke"></div>',
    })}
  </div>
  ${opensSoon('vahak')}`;
