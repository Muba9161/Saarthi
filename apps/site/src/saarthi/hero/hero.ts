import { image, letters } from '../../shared/markup';
import { FIRST_SLIDE, HERO_SLIDES } from './slides';
import { slideDots, slideFacts, slideText } from './hero-slide';

/** The carousel about Saarthi itself. The first slide is in the page; `hero.client.ts` turns it. */

export const HERO = `
  <section class="frame hero" id="hero" aria-roledescription="carousel" aria-label="What VorldX Saarthi is">
    <div class="backdrop"></div><div class="sphere sphere-left"></div><div class="sphere sphere-right"></div>
    <div class="frame-word" style="--word-size:10.2;--delay:var(--splash-time)" aria-hidden="true">${letters('SAARTHI')}</div>
    <div class="frame-picture">${image('saarthi/phone', {
      alt: 'A phone showing VorldX Saarthi, vehicle and roadside services, a department of VorldX',
      width: 1063,
      height: 621,
      lazy: false,
    })}</div>
    <div class="frame-text" id="hero-text" aria-live="polite">${slideText(FIRST_SLIDE, { afterSplash: true })}</div>
    <div class="frame-facts" id="hero-facts">${slideFacts(FIRST_SLIDE)}</div>
    <button class="slide-button" id="slide-previous" aria-label="Previous"><svg viewBox="0 0 12 22" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M11 1 2 11l9 10"/></svg><span>PREV</span></button>
    <div class="slide-dots" id="slide-dots">${slideDots(HERO_SLIDES.length)}</div>
    <button class="slide-button" id="slide-next" aria-label="Next"><span>NEXT</span><svg viewBox="0 0 12 22" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="m1 1 9 10-9 10"/></svg></button>
    <aside class="frame-rail" aria-hidden="true"><div><b>VorldX</b></div><div><b>Saarthi</b></div></aside>
  </section>`;
