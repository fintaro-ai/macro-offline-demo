import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import solid from 'vite-plugin-solid';
import tsconfigPaths from 'vite-tsconfig-paths';

const directory = fileURLToPath(new URL('.', import.meta.url));
const webDirectory = fileURLToPath(new URL('../../../../', import.meta.url));
export default defineConfig({
  root: directory,
  plugins: [
    solid(),
    tsconfigPaths({ projects: [`${webDirectory}/tsconfig.json`] }),
    serveWebPushWorker(),
  ],
  resolve: {
    dedupe: ['solid-js'],
    alias: {
      '@components/app/GlobalAppState': `${directory}/source.ts`,
      '@notifications/notification-helpers': `${directory}/source.ts`,
      '@core/component/CustomScrollbar': `${directory}/scrollbar.tsx`,
    },
  },
  server: { host: '127.0.0.1', strictPort: true },
});

function serveWebPushWorker(): Plugin {
  const worker = readFileSync(`${webDirectory}/public/web-push-sw.js`);
  return {
    name: 'serve-web-push-worker',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0];
        if (path === '/app' || path === '/app/') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end('<!doctype html><title>inbox</title>');
          return;
        }
        if (path !== '/web-push-sw.js' && path !== '/app/web-push-sw.js') {
          next();
          return;
        }
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(worker);
      });
    },
  };
}
