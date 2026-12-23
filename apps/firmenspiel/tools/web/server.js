// Kleiner Server wie GitHub Pages: Unterordner, gzip für Textdateien, zehn Minuten Zwischenspeicher, ETag, Bereichsanfragen.
//   node tools/web/server.js [Ordner] [Port ab 8140] [Unterordner]      danach http://localhost:<Port>/kira-firmenspiel/
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const ART = { html: 'text/html; charset=utf-8', js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', wasm: 'application/wasm', mp3: 'audio/mpeg', pdf: 'application/pdf' };
exports.starte = async (wurzel, port = 8140, unter = 'kira-firmenspiel') => {
  const s = { wurzel: path.resolve(wurzel), log: [], basis: `/${unter}/`, langsam: 0 }, gz = new Map();
  const h = http.createServer(async (q, a) => {
    const u = new URL(q.url, 'http://x'), e = { p: u.pathname, status: 200, b: 0 }; s.log.push(e); const ende = (st, k, b) => { e.status = st; e.b = b?.length || 0; a.writeHead(st, k); a.end(b); }; if (s.aus) return q.socket.destroy(); if (s.langsam) await new Promise(r => setTimeout(r, s.langsam));
    if (u.pathname + '/' === s.basis) return ende(301, { location: s.basis }); let r = decodeURIComponent(u.pathname); const fehlt = () => { let b = 'Nicht gefunden'; try { b = fs.readFileSync(s.wurzel + '/404.html'); } catch (x) { /* ohne eigene Seite */ } ende(404, { 'content-type': ART.html }, b); };
    if (!r.startsWith(s.basis)) return fehlt(); r = r.slice(s.basis.length); if (!r || r.endsWith('/')) r += 'index.html'; const f = path.join(s.wurzel, r); let st; try { st = fs.statSync(f); } catch (x) { /* fehlt */ } if (!f.startsWith(s.wurzel) || !st?.isFile()) return fehlt();
    const art = path.extname(f).slice(1), b = fs.readFileSync(f), etag = '"' + crypto.createHash('md5').update(b).digest('hex').slice(0, 16) + '"', k = { 'content-type': ART[art] || 'application/octet-stream', 'cache-control': 'max-age=600', etag, 'accept-ranges': 'bytes', 'access-control-allow-origin': '*' };
    if (q.headers['if-none-match'] === etag) return ende(304, k); const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); if (m) { const z = m[2] ? Math.min(+m[2], b.length - 1) : b.length - 1; return ende(206, { ...k, 'content-range': `bytes ${m[1]}-${z}/${b.length}` }, b.subarray(+m[1], z + 1)); }
    if (/^(html|js|css|json|svg|txt|webmanifest|wasm)$/.test(art) && /gzip/.test(q.headers['accept-encoding'] || '')) { if (!gz.has(etag)) gz.set(etag, zlib.gzipSync(b, { level: 6 })); return ende(200, { ...k, 'content-encoding': 'gzip', vary: 'Accept-Encoding' }, gz.get(etag)); } ende(200, k, b);
  });
  for (let p = port; ; p++) { const ok = await new Promise(r => { h.once('error', () => r(false)); h.listen(p, '127.0.0.1', () => r(true)); }); if (ok) { s.port = p; break; } if (p > port + 60) throw new Error('Kein freier Port'); }
  s.url = `http://localhost:${s.port}${s.basis}`; s.zu = () => new Promise(r => { h.closeAllConnections?.(); h.close(r); }); return s;
};
if (require.main === module) exports.starte(process.argv[2] || path.join(__dirname, '..', '..', '..', 'game-web'), +process.argv[3] || 8140, process.argv[4]).then(s => console.log(s.url));
