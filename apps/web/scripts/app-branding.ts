import type { Plugin } from 'vite';
import { DEFAULT_APP_NAME } from '../src/lib/core/constant/appName';
import { brandColor } from '../src/lib/core/constant/brandColor';

/** Keep the initial HTML title and description aligned with the app label. */
export function appBranding(): Plugin {
  let appName = DEFAULT_APP_NAME;
  let themeColor: string | undefined;
  const manifest = () =>
    JSON.stringify({
      short_name: appName,
      name: appName,
      icons: [
        { src: './branding/macro-favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        { src: './branding/logo192.png', sizes: '192x192', type: 'image/png' },
        { src: './branding/logo512.png', sizes: '512x512', type: 'image/png' },
      ],
      start_url: '.',
      display: 'standalone',
      theme_color: themeColor ?? '#000000',
      background_color: '#ffffff',
    });
  return {
    name: 'app-branding',
    configResolved(config) {
      appName = config.env.VITE_APP_NAME?.trim() || DEFAULT_APP_NAME;
      themeColor = brandColor(config.env.VITE_APP_THEME_COLOR);
    },
    configureServer(server) {
      server.middlewares.use(
        `${server.config.base}manifest.json`,
        (_request, response) => {
          response.setHeader('Content-Type', 'application/manifest+json');
          response.end(manifest());
        }
      );
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: manifest(),
      });
    },
    transformIndexHtml(html) {
      const escapedName = appName.replace(/[&<>"']/g, (character) => {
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
      return html
        .replaceAll('__APP_NAME__', () => escapedName)
        .replaceAll('__APP_THEME_COLOR__', themeColor ?? '#FFFFFF');
    },
  };
}
