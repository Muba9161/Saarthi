/** Small pieces of markup that every page is made of. */

export const ARROW =
  '<svg class="arrow" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 15 15 5M7 5h8v8"/></svg>';

export const HEXAGON =
  '<svg class="hexagon" viewBox="0 0 22 24" aria-hidden="true"><path d="M11 2.6 19.3 7.3v9.4L11 21.4 2.7 16.7V7.3z" fill="none" stroke="#ff6200" stroke-width="4.2" stroke-linejoin="round"/></svg>';

export const each = <T>(items: readonly T[], render: (item: T, index: number) => string): string =>
  items.map(render).join('');

/** Drops the line breaks and indentation between tags, which would otherwise show as gaps. */
export const compact = (markup: string): string => markup.replace(/>\s*\n\s*</g, '><').trim();

/** One span per letter, numbered so the stylesheet can bring them in one after another. */
export const letters = (word: string): string =>
  each([...word], (letter, index) => `<span style="--index:${index}">${letter}</span>`);

export const list = (items: readonly string[]): string => each(items, (item) => `<li>${item}</li>`);

export interface SmallCopy {
  width: number;
  /** How wide the picture is shown, in hundredths of the screen. */
  shown: { phone: number; wide: number };
}

export interface Picture {
  alt: string;
  width: number;
  height: number;
  /** Off for the picture a visitor sees first. */
  lazy?: boolean;
  /** A smaller copy, `name-<width>.webp`, for screens that do not need the full one. */
  small?: SmallCopy;
}

/**
 * Tells the browser which copy is enough. A phone screen with three dots to a
 * pixel is counted as two: nobody sees the difference, and the page gets lighter.
 */
function pictureSizes({ phone, wide }: SmallCopy['shown']): string {
  const phoneScreen = '(max-width: 960px)';
  return `${phoneScreen} and (min-resolution: 2.5dppx) ${Math.round((phone * 2) / 3)}vw, ${phoneScreen} ${phone}vw, ${wide}vw`;
}

/** `name` is a picture in `src/images`, written as `folder/file` without the extension. */
export const imagePath = (name: string): string => `/src/images/${name}.webp`;

export function image(name: string, { alt, width, height, lazy = true, small }: Picture): string {
  const loading = lazy ? ' loading="lazy"' : ' fetchpriority="high"';
  const sources = small
    ? ` srcset="${imagePath(`${name}-${small.width}`)} ${small.width}w, ${imagePath(name)} ${width}w" sizes="${pictureSizes(small.shown)}"`
    : '';
  return `<img src="${imagePath(name)}"${sources} alt="${alt}" width="${width}" height="${height}"${loading}>`;
}
