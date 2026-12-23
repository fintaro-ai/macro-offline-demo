// Service Worker von KIRA Firmenspiel. Vorlage: tools/web/sw.js, eingesetzt von tools/web/bauen.py.
// Ein Bestand für alles. Jeder Eintrag heißt „Datei?f=Prüfsumme“. Damit gehört er zu genau einem Stand der Datei:
// Unverändertes bleibt über Fassungen hinweg liegen, Verändertes wird neu geholt, Altes beim Wechsel gelöscht.
'use strict';
const FASSUNG = '@@FASSUNG@@', DATUM = '@@DATUM@@';
const LISTE = '@@LISTE@@';           // Datei → [Prüfsumme, Größe]
const GRUND = '@@GRUND@@';           // Grundgerüst: Datei → volle Prüfsumme, wird beim Einrichten geladen
const PAKETE = '@@PAKETE@@';         // Für unterwegs: Name → Ordner
const MACROSTART = '@@MACROSTART@@'; // ohne diese Dateien startet das laufende Macro nicht
const ORT = new URL('./', self.location), UA = self.navigator.userAgent, APFEL = /iPhone|iPad|iPod/.test(UA) || /Macintosh/.test(UA) && !/Chrome\/|Firefox\//.test(UA); // iPads melden sich wie ein Mac
const LAGER = 'kira-lager:' + ORT.pathname; // Unter einer Adresse können mehrere Projekte liegen (GitHub Pages). Jeder Unterordner hat seinen eigenen Bestand und lässt die anderen in Ruhe
const GRENZE = (APFEL ? 80 : 200) * 1e6; // so viel darf sich beim Benutzen ansammeln, Pakete und Grundgerüst zählen nicht mit
const marke = n => new URL(`.kira/${n}`, ORT).href, schluessel = d => { const x = LISTE[d]; return x && new URL(encodeURI(d) + '?f=' + x[0], ORT).href; };
const lager = () => caches.open(LAGER);
let voll = false;

const sagen = async m => { for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })) c.postMessage({ kira: 1, ...m }); };
// Antwort ohne fremde Adresse und ohne Umleitung ablegen, mit der richtigen Länge
const sauber = async r => { const b = await r.blob(), h = new Headers(); for (const n of ['content-type', 'last-modified']) if (r.headers.has(n)) h.set(n, r.headers.get(n)); h.set('content-length', b.size); return [new Response(b, { status: 200, headers: h }), b.size]; };

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await lager(), l = Object.entries(GRUND);
  const eine = async ([d, siegel]) => {
    const k = schluessel(d); if (await c.match(k)) return; const u = new URL(encodeURI(d), ORT).href, mitZahl = u + '?f=' + LISTE[d][0], schon = /^(js\/|css\/spiel)/.test(d);
    // Erst das nehmen, was der Browser gerade geladen hat (Skripte und Stil heißen auch auf der Seite „?f=“), sonst frisch aus dem Netz. Die Prüfsumme sorgt dafür, dass nie zwei Fassungen gemischt werden
    // Der dritte Versuch nach einer kurzen Pause ist für wackliges Netz unterwegs
    let r = null; for (const [adresse, art, warte] of [[schon ? mitZahl : u, 'force-cache'], [mitZahl, 'reload'], [mitZahl, 'reload', 1500]]) { if (warte) await new Promise(f => setTimeout(f, warte)); try { r = await fetch(adresse, { cache: art, integrity: siegel, credentials: 'same-origin' }); if (r.ok) break; } catch (x) { r = null; } }
    if (!r || !r.ok) throw new Error('Nicht geladen: ' + d); const [s] = await sauber(r), noch = s.clone();
    // Kein Platz: zuerst alles weg, was sich nur beim Benutzen angesammelt hat. Sonst käme auf ein volles Gerät nie wieder eine neue Fassung
    try { await c.put(k, s); } catch (x) { if (x?.name !== 'QuotaExceededError') throw x; await (geraeumt ||= platz(c, 0)); await c.put(k, noch); }
  };
  let geraeumt = null; try { for (let i = 0; i < l.length; i += 6) await Promise.all(l.slice(i, i + 6).map(eine)); } catch (x) { if (x?.name === 'QuotaExceededError') await sagen({ art: 'platzfehlt' }); throw x; }
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const c = await lager(); await umzug(c).catch(() => { });
  for (const r of await c.keys()) if (!r.url.startsWith(marke('')) && schluessel(datei(new URL(r.url))) !== r.url) await c.delete(r);
  await self.clients.claim(); await sagen({ art: 'da', fassung: FASSUNG });
})()));

// Die ersten Fassungen legten alles in einen gemeinsamen Bestand „kira-lager“. Eigenes, das noch passt, wandert Stück für Stück herüber, Fremdes bleibt liegen
async function umzug(c) {
  if (!await caches.has('kira-lager')) return; const x = await caches.open('kira-lager'); let rest = 0;
  for (const r of await x.keys()) { if (!r.url.startsWith(ORT.href)) { rest++; continue; } if ((r.url.startsWith(marke('')) || schluessel(datei(new URL(r.url))) === r.url) && !await c.match(r)) await c.put(r, await x.match(r)); await x.delete(r); }
  if (!rest) await caches.delete('kira-lager');
}

// Adresse → Name in der Liste. Alles hinter dem Fragezeichen gehört dem Spiel oder Macro und ändert die Datei nicht
function datei(u) { if (u.origin !== ORT.origin || !u.pathname.startsWith(ORT.pathname)) return ''; let d; try { d = decodeURIComponent(u.pathname.slice(ORT.pathname.length)); } catch (x) { return ''; } return d === '' || d.endsWith('/') ? d + 'index.html' : d; }

// Ein Stück aus einer ganzen Datei: Safari lädt Ton und Video nur so
async function stueck(r, bereich) {
  const b = await r.blob(), m = /^bytes=(\d*)-(\d*)$/.exec(bereich.trim()), g = b.size; if (!m || !m[1] && !m[2]) return new Response(b, { status: 200, headers: r.headers });
  const a = m[1] ? +m[1] : Math.max(0, g - +m[2]), z = m[1] && m[2] ? Math.min(+m[2], g - 1) : g - 1; if (a > z || a >= g) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${g}` } });
  return new Response(b.slice(a, z + 1), { status: 206, headers: { 'content-type': r.headers.get('content-type') || '', 'content-range': `bytes ${a}-${z}/${g}`, 'content-length': z + 1 - a, 'accept-ranges': 'bytes' } });
}

self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('x-kira-paket')) return; const u = new URL(r.url), d = datei(u); if (!d) return;
  if (!LISTE[d]) { if (r.mode === 'navigate') e.respondWith(fetch(r).catch(() => ohneNetz(d, r))); return; }
  e.respondWith(hole(e, r, d));
});

async function hole(e, r, d) {
  const c = await lager().catch(() => null), k = schluessel(d), da = c && await c.match(k).catch(() => null), bereich = r.headers.get('range');
  if (da) return bereich ? stueck(da, bereich) : da;
  let a; try { a = bereich ? await fetch(r) : await fetch(new URL(encodeURI(d), ORT).href, { cache: 'no-cache', credentials: 'same-origin', signal: r.signal }); } catch (x) { if (r.signal?.aborted) throw x; return ohneNetz(d, r); }
  if (c && !bereich && a.status === 200 && !voll) { const kopie = a.clone(); e.waitUntil(ablegen(c, k, d, kopie)); } return a;
}
async function ablegen(c, k, d, r) {
  try {
    const [s, g] = await sauber(r); if (g !== LISTE[d][1]) { sagen({ art: 'anders' }); return; } // auf dem Server liegt schon ein anderer Stand: nicht mischen
    await c.put(k, s); ordnen();
  } catch (x) { if (x?.name === 'QuotaExceededError') { voll = true; await platz(c, GRENZE / 4); sagen({ art: 'voll' }); setTimeout(() => { voll = false; }, 6e4); } }
}
// Nach dem Benutzen aufräumen: Das Älteste geht zuerst, Grundgerüst und bewusst geladene Pakete bleiben
let uhr = 0; const ordnen = () => { clearTimeout(uhr); uhr = setTimeout(async () => platz(await lager(), GRENZE), 4000); };
async function platz(c, grenze) {
  const fest = []; for (const [n, o] of Object.entries(PAKETE)) if (await c.match(marke(n))) fest.push(o);
  const l = []; let s = 0; for (const r of await c.keys()) { const d = datei(new URL(r.url)), x = LISTE[d]; if (!x || GRUND[d] || fest.some(o => d.startsWith(o))) continue; l.push([r, x[1]]); s += x[1]; }
  if (s <= grenze) return; for (const [r, g] of l) { await c.delete(r); if ((s -= g) <= grenze * .8) break; }
}
const ohneNetz = async (d, r) => {
  if (r.mode !== 'navigate') return Response.error(); if (d === 'index.html') { const s = await caches.match(schluessel(d)); if (s) return s; }
  // Adressen, die es nicht gibt: zum Spiel umleiten statt es unter der falschen Adresse zu zeigen. Dort würden Stil und Skripte im falschen Ordner gesucht
  const rahmen = r.destination === 'iframe'; if (!LISTE[d] && d !== 'index.html' && !rahmen) return Response.redirect(ORT.href);
  return new Response(`<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kein Netz</title><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:8px;text-align:center;font:17px/1.45 system-ui,sans-serif;padding:24px;box-sizing:border-box}h1{font-size:22px;margin:0}p{margin:0;max-width:34ch}a{display:flex;align-items:center;min-height:52px;padding:0 24px;margin-top:8px;border-radius:26px;background:light-dark(#0d0d0d,#fff);color:light-dark(#fff,#0d0d0d);text-decoration:none;font-weight:650}</style><h1>Kein Netz</h1><p>Dieser Teil ist noch nicht auf deinem Gerät. Mit Netz lädt er von selbst.</p>${rahmen ? '' : `<a href="${ORT.pathname}">Zum Spiel</a>`}</html>`, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
};

self.addEventListener('message', e => {
  const m = e.data || {}, p = e.ports[0]; if (m.art === 'wechsel') return self.skipWaiting();
  if (m.art === 'liste' && p) p.postMessage({ fassung: FASSUNG, datum: DATUM, lager: LAGER, liste: LISTE, grund: Object.keys(GRUND), pakete: PAKETE, macrostart: MACROSTART });
});
