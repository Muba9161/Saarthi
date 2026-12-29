import { createReadStream, existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/**
 * Shows Vahak's public website on `/` while developing, as nginx does on the
 * live address (deploy/nginx/snippets/vahak-pages.conf). Without it the app
 * would answer there and send every visitor to the log in page.
 *
 * It serves the last build of apps/site, which `npm run dev` makes first.
 * Until there is one, the app answers as before.
 */
export function publicSite(siteDist: string): Plugin {
  const serve = (request: IncomingMessage, response: ServerResponse, next: () => void): void => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const asked = pathname === '/' ? '/vahak/index.html' : pathname;
    const isPage = pathname === '/';
    if (request.method !== 'GET' || !(isPage || pathname.startsWith('/site-assets/')))
      return next();

    const file = path.join(siteDist, asked);
    if (!file.startsWith(siteDist + path.sep) || !existsSync(file)) return next();

    response.setHeader(
      'Content-Type',
      CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream',
    );
    response.setHeader('Cache-Control', 'no-cache');
    createReadStream(file).pipe(response);
  };

  return {
    name: 'saarthi-public-site',
    configureServer: ({ middlewares }) => void middlewares.use(serve),
    configurePreviewServer: ({ middlewares }) => void middlewares.use(serve),
  };
}
