import type { Plugin } from 'vite';
import { APP_NAME } from '../src/lib/core/constant/appName';

/** Keep the initial HTML title and description aligned with the app label. */
export function appBranding(): Plugin {
  const manifest = JSON.stringify({
    short_name: APP_NAME,
    name: APP_NAME,
    icons: [
      { src: './branding/macro-favicon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: './branding/logo192.png', sizes: '192x192', type: 'image/png' },
      { src: './branding/logo512.png', sizes: '512x512', type: 'image/png' },
    ],
    start_url: '.',
    display: 'standalone',
    theme_color: '#192a6e',
    background_color: '#ffffff',
  });
  return {
    name: 'app-branding',
    configureServer(server) {
      server.middlewares.use(
        `${server.config.base}manifest.json`,
        (_request, response) => {
          response.setHeader('Content-Type', 'application/manifest+json');
          response.end(manifest);
        }
      );
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.json', source: manifest });
    },
    transformIndexHtml(html) {
      const escapedName = APP_NAME.replace(/[&<>"']/g, (character) => {
        switch (character) {
          case '&':
            return '&amp;';
          case '<':
            return '&lt;';
          case '>':
            return '&gt;';
          case '"':
            return '&quot;';
          default:
            return '&#39;';
        }
      });
      return html.replaceAll('__APP_NAME__', () => escapedName);
    },
  };
}
