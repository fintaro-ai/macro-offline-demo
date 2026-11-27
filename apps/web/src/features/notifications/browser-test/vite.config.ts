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
  const worker = readFileSync(`${webDirectory}/public/web-push-sw.js`, 'utf8');
  const harness = readFileSync(
    `${directory}/web-push-worker-harness.js`,
    'utf8'
  );
  return {
    name: 'serve-web-push-worker',
    configureServer(server) {
      let puts = 0;
      let subscribed = false;
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0];
        if (path === '/web-push-fixture-state') {
          if (req.method === 'POST') {
            puts = 0;
            subscribed = false;
          }
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ puts, subscribed }));
          return;
        }
        if (path === '/notification/v1/web_push/vapid_public_key') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ publicKey: 'AAAA' }));
          return;
        }
        if (path === '/notification/v1/web_push/subscriptions') {
          if (req.method === 'PUT') {
            puts++;
            subscribed = true;
          } else if (req.method === 'DELETE') {
            res.statusCode = subscribed ? 200 : 404;
            subscribed = false;
          } else {
            res.statusCode = 405;
          }
          res.setHeader('Content-Type', 'application/json');
          res.end('{}');
          return;
        }
        if (path === '/app' || path === '/app/') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end('<!doctype html><title>inbox</title>');
          return;
        }
        if (path === '/app/web-push.html') {
          req.url = '/web-push.html';
          next();
          return;
        }
        if (path === '/web-push-observer') {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end('<!doctype html><title>Web Push observer</title>');
          return;
        }
        if (
          path !== '/app/web-push-test-sw.js' &&
          path !== '/app/web-push-sw.js'
        ) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(
          path === '/app/web-push-sw.js'
            ? worker
            : `${worker}
${harness}`
        );
      });
    },
  };
}
