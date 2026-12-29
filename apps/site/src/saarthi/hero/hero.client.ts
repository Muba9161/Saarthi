import { closest, find, prefersCalm } from '../../shared/dom';
import { slideFacts, slideText } from './hero-slide';
import { HERO_SLIDES } from './slides';

const SLIDE_TIME = 6500;
const SWIPE_DISTANCE = 50;

/** Turns the hero carousel: by itself, with the buttons, with the dots or with a swipe. */
export function startHero(): void {
  const hero = find('#hero');
  const text = find('#hero-text');
  const facts = find('#hero-facts');
  const dots = find('#slide-dots');
  const backdrop = find('#hero .backdrop');
  if (!hero || !text || !facts || !dots || !backdrop) return;

  let current = 0;
  let timer: number | undefined;

  const show = (index: number): void => {
    current = (index + HERO_SLIDES.length) % HERO_SLIDES.length;
    const slide = HERO_SLIDES[current];
    if (!slide) return;
    text.innerHTML = slideText(slide);
    facts.innerHTML = slideFacts(slide);
    [...dots.children].forEach((dot, position) =>
      dot.setAttribute('aria-current', String(position === current)),
    );
    backdrop.style.transform = `translateX(${current * -5}vw) scale(${1 + current * 0.06})`;
  };

  const restartTimer = (): void => {
    window.clearInterval(timer);
    if (prefersCalm()) return;
    timer = window.setInterval(() => {
      if (window.scrollY < 200 && !document.hidden) show(current + 1);
    }, SLIDE_TIME);
  };

  const turnTo = (index: number): void => {
    show(index);
    restartTimer();
  };

  find('#slide-previous')?.addEventListener('click', () => turnTo(current - 1));
  find('#slide-next')?.addEventListener('click', () => turnTo(current + 1));
  dots.addEventListener('click', (event) => {
    const dot = closest(event, 'button');
    if (dot) turnTo([...dots.children].indexOf(dot));
  });

  let touchStart = 0;
  hero.addEventListener(
    'touchstart',
    ({ touches }) => {
      touchStart = touches[0]?.clientX ?? 0;
    },
    { passive: true },
  );
  hero.addEventListener('touchend', ({ changedTouches }) => {
    const distance = (changedTouches[0]?.clientX ?? touchStart) - touchStart;
    if (Math.abs(distance) > SWIPE_DISTANCE) turnTo(current + (distance < 0 ? 1 : -1));
  });

  restartTimer();
}
