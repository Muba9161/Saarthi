/**
 * The boot splash inlined in `index.html`, and when it is allowed to leave.
 *
 * It goes once the app has painted — unless something in the app is itself a
 * loading screen, in which case it stays until that is done. Handing over to a
 * React-rendered splash instead would put two splash screens back to back.
 */

const ID = 'boot-splash';

let holds = 0;
let appMounted = false;

function bootSplash(): HTMLElement | null {
  const splash = document.getElementById(ID);
  return splash && splash.dataset.leaving !== 'true' ? splash : null;
}

/** How long the lift takes in `index.html`, with room for a slow frame. */
export const LIFT_MS = 1100;

/** The splash's opening, without the line that moves for as long as it waits. */
function openingAnimations(splash: HTMLElement): Animation[] {
  // Older browsers and the test environment have no Web Animations API.
  if (typeof splash.getAnimations !== 'function') return [];
  return splash.getAnimations({ subtree: true }).filter(({ effect }) => {
    const target = effect instanceof KeyframeEffect ? effect.target : null;
    return !target?.classList.contains('splash__wait');
  });
}

/** Resolves once the name has come up, or at once if a tap or a key asks for that. */
async function opened(splash: HTMLElement): Promise<void> {
  const opening = openingAnimations(splash);
  const skip = (): void => opening.forEach((animation) => animation.finish());
  splash.addEventListener('click', skip, { once: true });
  window.addEventListener('keydown', skip, { once: true });
  await Promise.allSettled(opening.map((animation) => animation.finished));
  window.removeEventListener('keydown', skip);
}

/**
 * Lift the splash away and remove it. The node goes when the lift ends rather
 * than staying in the tree, where a fixed full-screen element would keep
 * swallowing clicks.
 */
function dismiss(): void {
  const splash = bootSplash();
  if (!splash) return;
  splash.dataset.leaving = 'true';
  const remove = () => splash.remove();
  splash.addEventListener('animationend', ({ target }) => {
    if (target === splash) remove();
  });
  // A dropped animationend must not strand the overlay over the app.
  window.setTimeout(remove, LIFT_MS);
}

/**
 * Dismiss once nothing holds the splash and it has finished opening. It waits
 * two frames first, so the splash does not lift on an empty root and flash
 * white before React's first paint, and so a hold released and retaken in the
 * same commit (StrictMode remounts every effect) does not let it slip away.
 */
function settle(): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const splash = bootSplash();
      if (holds > 0 || !splash) return;
      void opened(splash).then(() => {
        // Something may have taken a hold while the name was coming up. Its
        // release settles this again.
        if (holds === 0) dismiss();
      });
    });
  });
}

/** Called once, after the app's first render. */
export function releaseBootSplash(): void {
  appMounted = true;
  settle();
}

/** Whether the boot splash is still on screen to be held. */
export function isBootSplashShowing(): boolean {
  return typeof document !== 'undefined' && bootSplash() !== null;
}

/**
 * Keep the boot splash up while the caller is mounted. Returns the release, for
 * use as an effect cleanup.
 */
export function holdBootSplash(): () => void {
  holds += 1;
  return () => {
    holds -= 1;
    if (appMounted && holds === 0) settle();
  };
}
