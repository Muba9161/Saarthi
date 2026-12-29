import { VAHAK } from '../../products/vahak';
import { VAHAK_PRICES } from '../../products/vahak-prices';
import { ARROW, HEXAGON, each, image } from '../../shared/markup';
import { PAGE_LINKS } from '../links';

/** The line-up of vehicles a visitor sees first. */

const FACTS: ReadonlyArray<readonly [value: string, note: string]> = [
  [`From ${VAHAK_PRICES.free}`, 'a month'],
  ['Every kind', 'bike to bus to truck'],
  ['30 days', 'paper warning'],
  ['Humsafar', 'driver app'],
];

/** The numbered shortcuts at the edge of the hero. */
const HERO_INDEX = `
  <nav class="hero-index" aria-label="On this page">${each(
    [{ href: '#top', label: VAHAK.name }, ...PAGE_LINKS.slice(0, 4)],
    ({ href, label }, index) =>
      `<a href="${href}" aria-label="${label}" title="${label}"${index === 0 ? ' aria-current="true"' : ''}>00${index + 1}</a>`,
  )}</nav>`;

export const HERO = `
  <section class="hero">
    <div class="hero-panel">
      <div class="smoke"></div>
      <div class="hero-glow"></div>
      <h1 class="hero-word">${VAHAK.name}</h1>
      ${HERO_INDEX}
      <div class="hero-picture">${image('vahak/vehicles', { alt: VAHAK.imageAlt, width: 2000, height: 599, lazy: false, small: { width: 1000, shown: { phone: 100, wide: 75 } } })}</div>
      <div class="hero-facts">${each(FACTS, ([value, note]) => `<div>${HEXAGON}<b>${value}</b><small>${note}</small></div>`)}</div>
      <p class="hero-title"><b>${VAHAK.tagline}</b>The vehicle, the driver, the trip and the papers in one record.</p>
      <a class="hero-signup" href="/register">Sign up ${ARROW}</a>
    </div>
  </section>`;
