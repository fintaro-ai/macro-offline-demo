// Static file server for the offline cash-flow dashboard.
// No dependencies: node:http + node:fs only. Binds 127.0.0.1 so nothing is
// reachable from the network, sends `Cache-Control: no-store` so a reload
// always shows the current files, and serves only files inside this folder.
//
//   node server.mjs            -> http://127.0.0.1:4173/
//   PORT=8080 node server.mjs  -> http://127.0.0.1:8080/
//
// As a module: `const { port, close } = await startServer({ port: 0 })`.

import http from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOST = '127.0.0.1';
const DEFAULT_PORT = 4173;

export const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
});

const BASE_HEADERS = Object.freeze({
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
});

function send(res, status, body, extra = {}) {
  const text = `${body}\n`;
  res.writeHead(status, {
    ...BASE_HEADERS,
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    ...extra,
  });
  res.end(res.req.method === 'HEAD' ? undefined : text);
}

function isInside(root, file) {
  return file === root || file.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
}

// Maps a request URL to an absolute file path inside root, or returns an HTTP
// status for requests that must not be served.
function resolveRequest(root, rawUrl) {
  let pathname;
  try {
    pathname = new URL(rawUrl, 'http://localhost').pathname;
  } catch {
    return { status: 400 };
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return { status: 400 };
  if (decoded === '/' || decoded === '') return { file: path.join(root, 'index.html') };
  const segments = decoded.split('/').filter(Boolean);
  // No traversal ('..'), no hidden files or folders (.git, .gitignore, …).
  if (segments.some((s) => s === '..' || s.startsWith('.'))) return { status: 404 };
  const file = path.resolve(root, ...segments);
  if (!isInside(root, file)) return { status: 404 };
  return { file };
}

async function handle(root, req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    return;
  }
  const target = resolveRequest(root, req.url || '/');
  if (target.status) {
    send(res, target.status, target.status === 400 ? 'Bad Request' : 'Not Found');
    return;
  }
  let real;
  let info;
  try {
    real = await realpath(target.file);
    info = await stat(real);
  } catch {
    send(res, 404, 'Not Found');
    return;
  }
  // Symlinks must not lead out of the served folder; directories are not listed.
  if (!isInside(root, real) || !info.isFile()) {
    send(res, 404, 'Not Found');
    return;
  }
  const type = MIME_TYPES[path.extname(real).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, {
    ...BASE_HEADERS,
    'Content-Type': type,
    'Content-Length': info.size,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = createReadStream(real);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

export async function startServer({ port = process.env.PORT || DEFAULT_PORT, host = HOST, root = HERE } = {}) {
  const base = await realpath(path.resolve(root));
  const sockets = new Set();
  const server = http.createServer((req, res) => {
    handle(base, req, res).catch(() => {
      if (!res.headersSent) send(res, 500, 'Internal Server Error');
      else res.destroy();
    });
  });
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });

  const wanted = Number(port);
  if (!Number.isInteger(wanted) || wanted < 0 || wanted > 65535) {
    throw new RangeError(`Ungültiger Port: ${port}`);
  }
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(wanted, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  const actual = server.address().port;

  let closing = null;
  function close() {
    if (!closing) {
      closing = new Promise((resolve) => {
        server.close(() => resolve());
        // Keep-alive connections (e.g. from a browser) would hold close() open.
        for (const socket of sockets) socket.destroy();
      });
    }
    return closing;
  }

  return { server, port: actual, url: `http://${host}:${actual}/`, close };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  try {
    const { url, close } = await startServer();
    console.log(`Cashflow-Dashboard läuft auf ${url}  (Strg+C zum Beenden)`);
    const shutdown = () => {
      close().then(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      console.error(`Port ${process.env.PORT || DEFAULT_PORT} ist belegt. Anderen Port wählen, z. B.: PORT=4174 npm start`);
    } else {
      console.error('Server konnte nicht starten:', err && err.message ? err.message : err);
    }
    process.exit(1);
  }
}
