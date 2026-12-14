// Private two-person relay for synthetic demo events. Start a new process for a new pair.
import { randomBytes } from 'node:crypto';
import { createReadStream, readFileSync, realpathSync, statSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import { extname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const mime = {
  html:'text/html; charset=utf-8', js:'text/javascript', mjs:'text/javascript', css:'text/css',
  json:'application/json', wasm:'application/wasm', woff:'font/woff', woff2:'font/woff2',
  ttf:'font/ttf', svg:'image/svg+xml', png:'image/png', ico:'image/x-icon', webp:'image/webp',
  avif:'image/avif', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif', mp3:'audio/mpeg',
  mp4:'video/mp4', webm:'video/webm', ogg:'audio/ogg', webmanifest:'application/manifest+json',
  pdf:'application/pdf',otf:'font/otf',webvtt:'text/vtt',vtt:'text/vtt',bin:'application/octet-stream',
};
export function networkOf(ip) {
  if (!ip || !isIPv4(ip)) throw Error('Explicit private IPv4 required');
  const [a,b] = ip.split('.').map(Number);
  if (a === 100 && b >= 64 && b <= 127) return 'tailscale';
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return 'wlan';
  throw Error('Expected RFC1918 or Tailscale IPv4');
}
function valid(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const count = Object.keys(event).length;
  switch (event.type) {
    case 'point': return count === 3 && [event.x,event.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
    case 'note': return count === 2 && typeof event.text === 'string' && event.text.length <= 600;
    case 'clear': case 'bye': return count === 1;
    default: return false;
  }
}
// A side that stops polling this long has gone; the room ends. The client retries a dropped
// request only this long too (LEASE_MS in client.js), so both devices end together.
const LEASE_MS = 10_000;
function room(network, now) {
  const sides = [0,1].map(() => ({ token: randomBytes(16).toString('hex'), until: 0, events: [] }));
  let cursor = 0, closed = false, reason = 'lease';
  function end(why) {
    if (!closed) reason = why;
    closed=true;
    for (const role of sides) {role.id=null; role.until=0; role.events=[];}
  }
  async function relay(req, reply, query) {
    const side = sides.find(s => req.headers.authorization === 'Bearer ' + s.token);
    const id = req.headers['x-demo-client'];
    if (!side || !/^[a-f0-9]{24}$/.test(id)) return reply(401);
    const peer = sides.find(s => s !== side);
    let event, after;
    if (req.method === 'POST' && !query) {
      let body = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096) return reply(413);
      }
      try { event = JSON.parse(body); } catch { return reply(400); }
      if (!valid(event)) return reply(400);
    } else if (req.method === 'GET' && /^after=\d+$/.test(query)) {
      after = Number(query.slice(6));
      if (!Number.isSafeInteger(after)) return reply(400);
    } else return reply(400);
    const time = now();
    if (closed || sides.some(role => role.id && role.until <= time)) {
      end('lease');
      return reply(410, { reason });
    }
    if (side.until > time && side.id !== id) return reply(409);
    if (event && side.id !== id) return reply(409);
    if (side.id !== id || side.until <= time) side.events=[];
    if (side.id !== id) side.seq = 0;
    side.id = id;
    side.until = time + LEASE_MS;
    if (event) {
      // A client resends an event whose answer it missed; the number says it already arrived.
      const seq = Number(req.headers['x-demo-seq']);
      const numbered = Number.isSafeInteger(seq) && seq > 0;
      if (numbered && seq <= side.seq) return reply(200, { ok: true });
      if (event.type === 'bye') {
        end('bye');
        return reply(200,{ok:true});
      } else if(peer.until<=time) return reply(409);
      if (event.type === 'point' && peer.events.at(-1)?.event.type==='point') peer.events.pop();
      if (peer.events.length>=128) return reply(429);
      peer.events.push({ cursor: ++cursor, event });
      if (numbered) side.seq = seq;
      return reply(200, { ok: true });
    }
    side.events=side.events.filter(e=>e.cursor>after);
    return reply(200, { cursor, peer: peer.until > time, events:side.events.map(e=>e.event), network });
  }
  return { relay, sides };
}
export async function start({ root, bind, port = 8787, cert, key, trustedLan, testLoopback = false, now = Date.now }) {
  const local = testLoopback && bind === '127.0.0.1';
  const network = local ? 'local' : networkOf(bind);
  if (!Object.values(networkInterfaces()).flat().some(n => n.address === bind)) throw Error(bind + ' is not assigned to this machine; this machine has ' + (privateAddresses().join(', ') || 'no private IPv4'));
  if (!Number.isInteger(port) || port < (local ? 0 : 1) || port > 65535) throw Error('Invalid port');
  if (Boolean(cert) !== Boolean(key)) throw Error('Supply both --cert and --key');
  if (!local && network === 'wlan' && !cert && !trustedLan) throw Error('Provide TLS or explicitly use --trusted-lan on trusted Wi-Fi only');
  const dir = realpathSync(root);
  function staticPath(name) {
    if (name.includes('\\') || name.split('/').some(part => !part || part.startsWith('.'))) throw Error('Invalid path');
    const file = join(dir, name);
    if (realpathSync(file) !== file || !statSync(file).isFile()) throw Error('Not a static file');
    return file;
  }
  if (!/data-demo-live src="\.\/demo-live\/client\.js"/.test(readFileSync(staticPath('index.html'), 'utf8'))) throw Error('expected a compiled live demo (index.html must load demo-live/client.js)');
  function credential(file) {
    const path = realpathSync(file);
    if (!relative(dir,path).startsWith('..' + sep)) throw Error('TLS files must be outside the demo directory');
    return readFileSync(path);
  }
  const server = cert ? https.createServer({ cert: credential(cert), key: credential(key) }) : http.createServer();
  const { relay, sides } = room(network, now);
  let origin;
  server.requestTimeout = 10000;
  server.on('request', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    function reply(status, value) {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value ?? { status }));
    }
    try {
      if (req.headers.host !== origin.host || (req.headers.origin !== undefined && req.headers.origin !== origin.origin)) return reply(403);
      if (req.method === 'POST' && req.headers.origin !== origin.origin) return reply(403);
      if (!req.url.startsWith('/')) return reply(400);
      const [path,...params] = req.url.split('?');
      if (path === '/__macro_live') return await relay(req, reply, params.join('?'));
      if (!['GET','HEAD'].includes(req.method)) return reply(405);
      const name = path === '/' ? 'index.html' : decodeURIComponent(path.slice(1));
      const ext = extname(name).slice(1);
      if (!Object.hasOwn(mime,ext)) return reply(404);
      const file = staticPath(name);
      res.setHeader('Content-Type', mime[ext]);
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(file);
      stream.on('error', () => res.destroy());
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    } catch { if (!res.headersSent) reply(404); else res.destroy(); }
  });
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, bind, () => {
      origin = new URL((cert ? 'https://' : 'http://') + bind + ':' + server.address().port);
      ok();
    });
  });
  // The host link carries the guest token too, so the host page can show the guest link as a QR code.
  const links = [
    origin.href + '?demo-connect=host#pair=' + sides[0].token + '.' + sides[1].token,
    origin.href + '?demo-connect=join#pair=' + sides[1].token,
  ];
  return { server, links };
}
/** This machine's private IPv4 addresses, for the hint after a bad --bind. */
export function privateAddresses() {
  return Object.values(networkInterfaces()).flat()
    .filter(n => n && n.family === 'IPv4' && !n.internal)
    .map(n => n.address)
    .filter(ip => { try { networkOf(ip); return true; } catch { return false; } });
}
const HELP = `Usage: node scripts/demo-pages/live-host.mjs --root=SITE --bind=PRIVATE_IP [options]

Serves a built demo site and a private relay for one live pair ("Zusammen live").
One process is one room; start it again for new links.

  --root=DIR         Built demo site (its index.html must load demo-live/client.js).
  --bind=IP          This machine's private IPv4: 10/8, 172.16/12, 192.168/16 or Tailscale 100.64/10.
  --port=N           Port (default 8787).
  --cert=FILE --key=FILE
                     TLS for Wi-Fi; both files must lie outside the site.
  --trusted-lan      Plain HTTP on a trusted Wi-Fi only. Tailscale may use HTTP.
  --loopback-test    Allow --bind=127.0.0.1 to try both roles on this computer.
  --help             Show this text.

Use sample data only. Share only the guest link. Ctrl+C ends the room.`;
async function cli(argv) {
  const str = { type: 'string' };
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    root:str, bind:str, port:str, cert:str, key:str, 'trusted-lan':{ type:'boolean' },
    'loopback-test':{ type:'boolean' }, help:{ type:'boolean' },
  }});
  if (values.help) return console.log(HELP);
  if (positionals.length + Number(values.root !== undefined) !== 1) throw Error('supply one built demo site with --root=DIR');
  const loopback = values['loopback-test'] === true;
  if (!(loopback && values.bind === '127.0.0.1')) {
    try { networkOf(values.bind); } catch {
      const own = privateAddresses();
      throw Error((values.bind ? values.bind + ' is not a private IPv4' : '--bind is missing') +
        (own.length ? '; this machine has ' + own.join(', ') : '; this machine has no private IPv4 (use --loopback-test --bind=127.0.0.1 to try it locally)'));
    }
  }
  const { links } = await start({ ...values, root: values.root ?? positionals[0], port: Number(values.port ?? 8787),
    trustedLan: values['trusted-lan'], testLoopback: loopback });
  console.log('Open on this computer: ' + links[0] + '\nGuest link (also shown as a QR code on the host page): ' + links[1]);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { await cli(process.argv.slice(2)); } catch (error) {
    console.error('live-host: ' + (error?.code === 'ENOENT' ? 'no such site folder' : error?.code === 'EADDRINUSE' ? 'the port is in use' : error?.message ?? String(error)));
    process.exit(2);
  }
}
export { LEASE_MS };
