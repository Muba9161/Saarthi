import { find } from '../dom';

/**
 * The splash plays by itself in the stylesheet, so it can never trap the page.
 * This lets a tap or a key end it early and keeps the page at the top until it
 * is over: a refresh must not bring back the last place on the page.
 */
export function startSplash(): void {
  const splash = find('#splash');
  if (!splash) return;

  const skip = (): void => {
    splash.classList.add('is-skipped');
    document.documentElement.style.setProperty('--splash-time', '0s');
  };
  splash.addEventListener('click', skip);
  window.addEventListener('keydown', skip, { once: true });

  for (const type of ['wheel', 'touchmove']) {
    splash.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }

  openAtTop(splash);
}

function openAtTop(splash: HTMLElement): void {
  let visitorMoved = false;
  const toTop = (): void => {
    if (!visitorMoved) window.scrollTo({ top: 0, behavior: 'instant' });
  };

  history.scrollRestoration = 'manual';
  if (location.hash.length > 1 && document.getElementById(location.hash.slice(1))) {
    history.replaceState(null, '', location.pathname + location.search);
  }

  toTop();
  window.addEventListener('DOMContentLoaded', toTop);
  window.addEventListener('load', () => {
    toTop();
    requestAnimationFrame(toTop);
  });

  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(
      type,
      ({ target }) => {
        if (!(target instanceof Node && splash.contains(target))) visitorMoved = true;
      },
      { passive: true },
    );
  }
}
