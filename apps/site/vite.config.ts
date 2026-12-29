import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { renderPages } from './site-build/render-pages';

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  appType: 'mpa',
  plugins: [renderPages()],
  server: { port: 5180 },
  preview: { port: 5180 },
  build: {
    // Both pages can be served next to the app, which keeps its own `/assets/`.
    assetsDir: 'site-assets',
    rollupOptions: {
      input: { saarthi: file('./saarthi/index.html'), vahak: file('./vahak/index.html') },
    },
  },
});
