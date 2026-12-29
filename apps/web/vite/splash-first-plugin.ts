import type { Plugin } from 'vite';

const STYLESHEET = /[ \t]*<link rel="stylesheet"[^>]*>\n?/g;
const ROOT = '<div id="root"';

/**
 * Lets the splash in index.html appear with the first bytes of the page.
 *
 *  * Its font is asked for by the page itself. Found through the stylesheet it
 *    would arrive after the name is written, and the name would change face in
 *    front of the visitor.
 *  * The app's stylesheet moves below the splash. In the head it would hold
 *    back the first paint, and the splash carries its own rules. The app still
 *    waits for it: a script never runs before a stylesheet above it.
 *
 * Both names carry a hash, so this can only be written once the build knows them.
 */
export function splashFirst(fontFile: string): Plugin {
  return {
    name: 'saarthi-splash-first',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const font = Object.keys(bundle ?? {}).find(
          (name) => name.endsWith('.woff2') && name.includes(`/${fontFile}`),
        );
        if (!font) throw new Error(`The build has no ${fontFile} font for the splash.`);

        const stylesheets = html.match(STYLESHEET);
        if (!stylesheets || !html.includes(ROOT)) {
          throw new Error('The built page has no stylesheet or no root to put it before.');
        }

        return {
          html: html
            .replace(STYLESHEET, '')
            .replace(
              ROOT,
              () => `${stylesheets.map((tag) => tag.trim()).join('\n    ')}\n    ${ROOT}`,
            ),
          tags: [
            {
              tag: 'link',
              attrs: {
                rel: 'preload',
                as: 'font',
                type: 'font/woff2',
                href: `/${font}`,
                crossorigin: true,
              },
              injectTo: 'head-prepend',
            },
          ],
        };
      },
    },
  };
}
