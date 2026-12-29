/** The few browser helpers every script on these pages uses. */

export const find = <T extends Element = HTMLElement>(
  selector: string,
  parent: ParentNode = document,
): T | null => parent.querySelector<T>(selector);

export const findAll = <T extends Element = HTMLElement>(
  selector: string,
  parent: ParentNode = document,
): T[] => [...parent.querySelectorAll<T>(selector)];

/** The nearest element around the click that matches, if there is one. */
export const closest = <T extends Element = HTMLElement>(
  event: Event,
  selector: string,
): T | null => (event.target instanceof Element ? event.target.closest<T>(selector) : null);

/** The visitor asked their device for less movement. */
export const prefersCalm = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Gives a drawing its picture shortly before it comes on the screen. A browser
 * does this by itself for `<img loading="lazy">`, but not inside an SVG.
 */
export function loadPictureWhenNear(drawing: SVGSVGElement, url: string): void {
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
      observer.disconnect();
      drawing.querySelector('image')?.setAttribute('href', url);
    },
    { rootMargin: '900px' },
  );
  observer.observe(drawing);
}

/** Reports every change of whether the element is on the screen. */
export function watchVisibility(element: Element, onChange: (visible: boolean) => void): void {
  new IntersectionObserver((entries) => {
    const latest = entries.at(-1);
    if (latest) onChange(latest.isIntersecting);
  }).observe(element);
}
