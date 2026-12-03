#!/usr/bin/env node
// Serves a packed demo site the way GitHub Pages does, for a local check:
// static files only, `index.html` for folders, `404.html` (status 404) for
// everything else, no COOP/COEP headers, `Range` requests answered.
//
//   node scripts/demo-pages/serve.mjs SITE [--base=/macro-offline-demo/] [--port=4173]
//
// With --base the site is a project site under that folder and the rest of
// the origin answers a plain 404, like another repository's pages would.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ??
  fallback;
const site = resolve(args.find((arg) => !arg.startsWith('--')) ?? '');
if (!existsSync(join(site, 'index.html'))) {
  console.error('Usage: node serve.mjs SITE [--base=/folder/] [--port=4173]');
  process.exit(1);
}
const base = `/${option('base', '/').replace(/^\/+|\/+$/g, '')}/`.replace(
  '//',
  '/'
);
const port = Number(option('port', '4173'));

// The types GitHub Pages sends for the files a demo site holds.
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

function fileFor(pathname) {
  if (!pathname.startsWith(base)) return undefined;
  const relative = normalize(decodeURIComponent(pathname.slice(base.length)));
  if (relative.startsWith('..')) return undefined;
  const target = join(site, relative);
  if (target !== site && !target.startsWith(site + sep)) return undefined;
  if (!existsSync(target)) return undefined;
  if (statSync(target).isDirectory()) {
    const index = join(target, 'index.html');
    return existsSync(index) ? index : undefined;
  }
  return target;
}

function send(request, response, file, status) {
  const { size } = statSync(file);
  const headers = {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'accept-ranges': 'bytes',
    'cache-control': 'max-age=600',
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
  if (status === 200 && range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    response.writeHead(206, {
      ...headers,
      'content-length': end - start + 1,
      'content-range': `bytes ${start}-${end}/${size}`,
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file, { start, end }).pipe(response);
    return;
  }
  response.writeHead(status, { ...headers, 'content-length': size });
  if (request.method === 'HEAD') response.end();
  else createReadStream(file).pipe(response);
}

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405).end();
    return;
  }
  // GitHub Pages redirects a folder without its trailing slash.
  if (`${pathname}/` === base) {
    response.writeHead(301, { location: base }).end();
    return;
  }
  const file = fileFor(pathname);
  if (file) return send(request, response, file, 200);
  const notFound = join(site, '404.html');
  if (pathname.startsWith(base) && existsSync(notFound))
    return send(request, response, notFound, 404);
  response.writeHead(404, { 'content-type': 'text/plain' }).end('404');
}).listen(port, () => {
  console.log(`http://localhost:${port}${base}`);
});
