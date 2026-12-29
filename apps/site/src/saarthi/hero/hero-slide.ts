import type { HeroSlide } from './slides';
import { each } from '../../shared/markup';

/** The parts of the Saarthi hero that change with every slide. Used at build time and in the browser. */

export const slideText = (
  { kicker, title, size, text }: HeroSlide,
  { afterSplash = false } = {},
): string =>
  `<div style="--delay:${afterSplash ? 'var(--splash-time)' : '0s'}"><p class="kicker">${kicker}</p><h1 style="--title-size:${size}">${title}</h1><p>${text}</p><a class="btn" href="#about">What is Saarthi</a></div>`;

export const slideFacts = ({ facts }: HeroSlide): string =>
  each(facts, ([value, note]) => `<div>${value}<small>${note}</small></div>`);

export const slideDots = (count: number): string =>
  Array.from(
    { length: count },
    (_, index) => `<button aria-label="Slide ${index + 1}" aria-current="${index === 0}"></button>`,
  ).join('');
