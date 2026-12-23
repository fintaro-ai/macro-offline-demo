/* live-fenster.js: V.Live, EIN iframe für alle schwebenden Displays. Braucht three (global THREE) und in der Anwendung live-bruecke.js.
 *
 *   V.Live.einrichten({ url: 'macro/index.html?demo-locale=de&demo-fast#/home', beiMeldung: m => …, beiDecke: an => … });
 *   V.Live.oeffnen({ kamera, leinwand, ecken: () => V.Live.eckenVon(mesh), route: '#/mail', bild: 'tours/post-1.webp', fahren: true });
 *   // Spielschleife:  kameraSetzen(); V.Live.takt(dt); if (!V.Live.deckt) renderer.render(scene, camera);
 *   V.Live.schritt({ at: '[role=row]:has-text("Einladung")', do: 'click', wenn: [{ text: 'Antworten' }] }).then(…)
 *   V.Live.schliessen();
 *
 * Wie es gerechnet ist: Vier Weltecken des Displays -> Bildschirm -> Homographie als matrix3d auf dem Rahmen. Das ist für eine
 * ebene Fläche exakt dasselbe wie CSS3DRenderer, braucht aber keine zweite Szene, kein CSS-perspective und kein preserve-3d.
 * In der Bedienlage fällt der Transform ganz weg (left/top in ganzen Pixeln): gestochen scharf, Klicks sitzen, keine Safari-Fehler.
 */
window.V = window.V || {};
V.Live = (() => {
  'use strict';
  const T = THREE, v = new T.Vector3(), q0 = new T.Quaternion(), p0 = new T.Vector3(), m4 = new T.Matrix4();
  const weich = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10), misch = (a, b, t) => a + (b - a) * t, stufe = (a, b, x) => weich((x - a) / (b - a));
  const o = { url: '', sandbox: 'allow-scripts allow-forms allow-popups allow-modals allow-downloads', erlaube: 'clipboard-write', herkunft: null, titel: 'Arbeitsplattform', halter: null, ebene: 40, dauer: .85, ladezeit: 30, ruhe: 240, ecke: 14, escSchliesst: true, ziel: null, layout: null, beiMeldung: null, beiDecke: null };
  let rahmen, huelle, f = null, bild, port = null, bereit = false, da = null, hash = '', phase = 'zu', t = 0, L = null, R = null, B = null, letzter = null, nr = 0, offen = new Map(), schlaf = 0, vorher = null, frist = 0, lupeAn = null, z = { s: 1, x: 0, y: 0 };
  const melde = m => { try { o.beiMeldung && o.beiMeldung(m); } catch (e) { console.error(e); } };

  /* ------------------------------------------------------------------ Geometrie */
  // Ecken in der Reihenfolge oben links, oben rechts, unten rechts, unten links (vom Betrachter aus)
  function eckenVon(mesh) { const p = mesh.geometry.attributes.position, g = mesh.geometry.parameters || {}, w = g.widthSegments || 1, n = p.count - 1; mesh.updateWorldMatrix(true, false); return [0, w, n, n - w].map(i => new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)); }
  // größter Ausschnitt des Displays mit dem Seitenverhältnis des Fensters, damit am Handy nichts verzerrt
  function einpassen(e, verh) { const b = e[0].distanceTo(e[1]), h = e[0].distanceTo(e[3]), a = b / h; let u = 0, w = 0; if (verh < a) u = (1 - verh / a) / 2; else w = (1 - a / verh) / 2; const pt = (x, y) => new T.Vector3().copy(e[0]).lerp(e[1], x).lerp(v.copy(e[3]).lerp(e[2], x), y); return [pt(u, w), pt(1 - u, w), pt(1 - u, 1 - w), pt(u, 1 - w)]; }
  // Weltpunkte -> CSS-Pixel; null, sobald eine Ecke hinter der Kamera liegt (sonst klappt das Bild um)
  function aufSchirm(e, k, b) { const a = []; for (const p of e) { v.copy(p).applyMatrix4(k.matrixWorldInverse); if (k.isPerspectiveCamera && v.z > -k.near) return null; v.applyMatrix4(k.projectionMatrix); a.push([b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]); } return a; }
  // Rechteck (0,0,w,h) auf ein Viereck abbilden (Heckbert), Ergebnis als CSS matrix3d
  function matrix(w, h, [a, b, c, d]) {
    const x1 = b[0] - c[0], x2 = d[0] - c[0], y1 = b[1] - c[1], y2 = d[1] - c[1], sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1], n = x1 * y2 - x2 * y1; if (Math.abs(n) < 1e-6) return null;
    const g = (sx * y2 - x2 * sy) / n, k = (x1 * sy - sx * y1) / n, r = x => +x.toPrecision(12);
    return `matrix3d(${[(b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w, (d[0] - a[0] + k * d[0]) / h, (d[1] - a[1] + k * d[1]) / h, 0, k / h, 0, 0, 1, 0, a[0], a[1], 0, 1].map(r).join(',')})`;
  }
  // Kameralage, in der das Display genau auf dem Rechteck r (CSS-Pixel) liegt. Beachtet einen setViewOffset der Kamera.
  function kameraZiel(e, k, r, b) {
    const re = v.copy(e[1]).sub(e[0]).clone(), br = re.length(); re.normalize(); const ho = new T.Vector3().copy(e[0]).sub(e[3]), hh = ho.length(); ho.normalize(); const n = new T.Vector3().crossVectors(re, ho).normalize(), mi = new T.Vector3().add(e[0]).add(e[1]).add(e[2]).add(e[3]).multiplyScalar(.25);
    const tan = Math.tan(k.getEffectiveFOV() * Math.PI / 360), px = Math.min(r.width / br, r.height / hh), d = b.height / 2 / (tan * px), vo = k.view && k.view.enabled ? k.view : { offsetX: 0, offsetY: 0 };
    const dx = r.left + r.width / 2 - b.left - b.width / 2 + vo.offsetX, dy = r.top + r.height / 2 - b.top - b.height / 2 + vo.offsetY;
    return { abstand: d, position: mi.addScaledVector(n, d).addScaledVector(re, -dx / px).addScaledVector(ho, dy / px), quaternion: new T.Quaternion().setFromRotationMatrix(m4.makeBasis(re, ho, n)) };
  }

  /* ------------------------------------------------------------------ Rahmen und iframe */
  function baueRahmen() {
    if (rahmen) return; const s = document.createElement('style');
    s.textContent = `.live-r{position:fixed;left:0;top:0;transform-origin:0 0;overflow:hidden;visibility:hidden;contain:layout paint style;background:var(--live-grund,#0b1624);border-radius:var(--live-ecke);box-shadow:0 0 0 1px color-mix(in srgb,var(--live-c,#36e0ff) 55%,transparent),0 0 46px -6px color-mix(in srgb,var(--live-c,#36e0ff) 60%,transparent)}
      .live-r.fahrt{will-change:transform}.live-r.fahrt iframe{pointer-events:none}.live-r iframe{position:absolute;left:0;top:0;border:0;background:#fff;transform-origin:0 0;color-scheme:light dark}.live-r.zoom iframe{transition:transform .38s cubic-bezier(.3,.8,.3,1)}
      .live-r img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:0 0;opacity:0;transition:opacity .32s;pointer-events:none}.live-r.laedt img[src]{opacity:1;transition:none}
      .live-r::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .3s;background:linear-gradient(180deg,transparent 0 46%,color-mix(in srgb,var(--live-c,#36e0ff) 34%,transparent) 50%,transparent 54% 100%) 0 0/100% 300%;animation:live-s 1.7s linear infinite paused}.live-r.laedt::after{opacity:1;animation-play-state:running}@keyframes live-s{from{background-position:0 100%}to{background-position:0 0}}
      @media(prefers-reduced-motion:reduce){.live-r::after{animation:none}.live-r.zoom iframe{transition:none}}`;
    rahmen = document.createElement('div'); rahmen.className = 'live-r'; rahmen.style.zIndex = o.ebene; rahmen.style.setProperty('--live-ecke', o.ecke + 'px'); huelle = document.createElement('div'); huelle.style.cssText = 'position:absolute;inset:0'; bild = document.createElement('img'); bild.alt = ''; bild.decoding = 'async'; rahmen.append(huelle, bild); document.head.append(s); (o.halter || document.body).append(rahmen);
    addEventListener('message', empfang); let warte = 0; const neuR = () => { cancelAnimationFrame(warte); warte = requestAnimationFrame(neu); }; addEventListener('resize', neuR); visualViewport?.addEventListener('resize', neuR);
    document.addEventListener('visibilitychange', () => { if (document.hidden && phase === 'zu' && klein()) entladen(); }); // Handy: Speicher hergeben, bevor das System die Seite wegwirft
  }
  const klein = () => Math.min(innerWidth, innerHeight) < 600 || (navigator.deviceMemory || 8) <= 4;
  const zielR = () => { const r = o.ziel ? o.ziel() : (() => { const f = visualViewport, w = f?.width || innerWidth, h = f?.height || innerHeight, k = klein() ? 0 : 28; return { left: k + (f?.offsetLeft || 0), top: k + (f?.offsetTop || 0), width: w - 2 * k, height: h - 2 * k }; })(); return { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) }; };
  function neu() { if (phase === 'zu' && !f) return; R = zielR(); B = null; const l = (L && L.layout) || o.layout, lw = l && l.breite > R.width ? l.breite : R.width, lh = l && l.breite > R.width ? Math.round(l.hoehe || l.breite * R.height / R.width) : R.height; z.lw = lw; z.lh = lh; rahmen.style.width = R.width + 'px'; rahmen.style.height = R.height + 'px'; if (f) { f.style.width = lw + 'px'; f.style.height = lh + 'px'; } lupe(lupeAn, true); if (phase === 'offen') flach(); }
  function lade() { // erst beim ersten Bedarf; danach bleibt derselbe Rahmen stehen und wechselt nur die Adresse hinter dem #
    if (f) return da; baueRahmen(); clearTimeout(schlaf); f = document.createElement('iframe'); f.title = o.titel; f.setAttribute('sandbox', o.sandbox); if (o.erlaube) f.allow = o.erlaube; f.referrerPolicy = 'no-referrer'; bereit = false; hash = '';
    da = new Promise((ja, nein) => { f._ja = ja; f._nein = nein; }); da.catch(() => {}); frist = setTimeout(() => { if (!bereit) { f && f._nein(new Error('Die Anwendung meldet sich nicht')); melde({ art: 'aus', grund: 'zeit' }); } }, o.ladezeit * 1e3);
    // Eine fremde Anwendung ohne Brücke meldet sich nie: dann zeigt sie sich, sobald sie geladen ist, und das Spiel erfährt es (keine geführten Schritte)
    f.addEventListener('load', () => { if (port || bereit || !f || !f.isConnected) return; setTimeout(() => { if (port || bereit || !f) return; clearTimeout(frist); zeigeApp(0); f._ja({ art: 'ohne' }); melde({ art: 'ohne' }); }, 1500); });
    const [vorn] = o.url.split('#'), r = (L && L.route) || '#' + (o.url.split('#')[1] || ''); f.src = vorn + r; neu(); huelle.append(f); return da; // NIE umhängen: jedes append() eines iframes lädt es neu
  }
  function entladen() { if (!f || phase !== 'zu') return; port && port.close(); port = null; bereit = false; clearTimeout(frist); clearTimeout(schlaf); for (const [, x] of offen) x.ja({ art: 'abbruch', grund: 'entladen' }); offen.clear(); letzter = null; f.src = 'about:blank'; f.remove(); f = null; da = null; }

  /* ------------------------------------------------------------------ Brücke */
  // Steckt das Spiel selbst in einem Rahmen ohne Herkunft (Vorschau, Einbettung), erbt der innere Rahmen das, auch mit allow-same-origin
  const soll = () => o.herkunft || (/\ballow-same-origin\b/.test(o.sandbox) && self.origin !== 'null' ? new URL(o.url, document.baseURI).origin : 'null');
  function empfang(e) {
    if (!f || e.source !== f.contentWindow || !e.data || e.data.live !== 1 || e.data.art !== 'da') return; // Absender ist wirklich unser Rahmen
    if (e.origin !== soll()) { console.warn('V.Live: unerwartete Herkunft', e.origin); return; }
    const k = new MessageChannel(); if (port) port.close(); port = k.port1; port.onmessage = m => post(m.data); bereit = false; f.contentWindow.postMessage({ live: 1, art: 'port' }, soll() === 'null' ? '*' : soll(), [k.port2]);
  }
  function post(m) {
    if (!m || typeof m.art !== 'string') return;
    if (m.art === 'bereit') { bereit = true; if (phase === 'zu') parke(); clearTimeout(frist); hash = m.hash; if (L && L.route && hash !== L.route) sende({ art: 'geh', hash: L.route }); if (letzter) sende(letzter); f._ja(m); zeigeApp(letzter ? 4000 : L && L.route && hash !== L.route ? 700 : 0); } // wartet ein Schritt, bleibt das Vorschaubild, bis sein Ziel gefunden ist
    if (m.art === 'ort') { hash = m.hash; if (rahmen.classList.contains('laedt') && (!L || !L.route || hash.startsWith(L.route))) zeigeApp(250); }
    if (m.art === 'gefunden') { zeigeApp(0); if (lupeAn !== null && L && L.lupe !== undefined) lupe(m.lage); }
    if (m.art === 'lage' && offen.has('l' + m.frage)) { offen.get('l' + m.frage).ja(m); offen.delete('l' + m.frage); }
    if (m.art === 'fertig' && offen.has(m.nr)) { const x = offen.get(m.nr); offen.delete(m.nr); letzter = null; x.ja(m); } if (m.art === 'fehler' && offen.has(m.nr)) { offen.get(m.nr).ja(m); offen.delete(m.nr); }
    if (m.art === 'esc' && o.escSchliesst && phase === 'offen') schliessen(); melde(m);
  }
  const sende = m => { port && port.postMessage(m); };
  let zeigeUhr = 0; const zeigeApp = ms => { clearTimeout(zeigeUhr); zeigeUhr = setTimeout(() => rahmen.classList.remove('laedt'), ms); };
  // Verspricht {art:'fertig', wie} oder {art:'abbruch'|'fehler', …}; lehnt nie ab, damit im Spiel kein catch nötig ist
  function schritt(s) { for (const [n, x] of offen) if (typeof n === 'number') { x.ja({ art: 'abbruch', grund: 'ersetzt' }); offen.delete(n); } letzter = { ...s, art: 'schritt', nr: ++nr }; const p = new Promise(ja => offen.set(nr, { ja })); if (bereit) sende(letzter); return p; }
  const stopp = () => { letzter = null; for (const [n, x] of offen) if (typeof n === 'number') { x.ja({ art: 'abbruch', grund: 'gestoppt' }); offen.delete(n); } sende({ art: 'stopp' }); };
  const lage = (at, n) => new Promise(ja => { const frage = ++nr; offen.set('l' + frage, { ja }); sende({ art: 'lage', frage, at, nth: n }); });

  /* Vergrößerung: Desktop-Aufbau am Handy. null = aus, false = ganzer Bildschirm, [x,y,w,h] = so nah, dass man das Ziel trifft */
  function lupe(l, sofort) {
    lupeAn = l; if (!f || !R) return; const ganz = Math.min(R.width / z.lw, R.height / z.lh); let s = z.lw > R.width ? ganz : 1, x = 0, y = 0;
    if (Array.isArray(l)) { s = Math.max(ganz, Math.min(1, R.width * .92 / Math.max(l[2], 1))); if (l[3] * s < 44) s = Math.max(s, Math.min(1.5, 44 / l[3], R.width * .92 / Math.max(l[2], 1))); if (s > .9 && s < 1.1) s = 1; x = l[0] + l[2] / 2; y = l[1] + l[3] / 2; x = Math.max(0, Math.min(z.lw * s - R.width, x * s - R.width / 2)); y = Math.max(0, Math.min(z.lh * s - R.height, y * s - R.height / 2)); }
    else if (s < 1) y = Math.min(0, -(R.height - z.lh * s) / 2);
    Object.assign(z, { s, x: Math.round(x), y: Math.round(y) }); rahmen.classList.toggle('zoom', !sofort); f.style.transform = s === 1 && !z.x && !z.y ? 'none' : `translate(${-z.x}px,${-z.y}px) scale(${s})`;
  }

  /* ------------------------------------------------------------------ Fahrt */
  function flach() { rahmen.classList.remove('fahrt'); Object.assign(rahmen.style, { transform: 'none', left: R.left + 'px', top: R.top + 'px', opacity: 1 }); }
  function setze(p) { // p: 0 = liegt auf dem Display, 1 = Bedienlage
    const b = B || (B = L.leinwand.getBoundingClientRect()), e = L.ecken(), k = L.kamera;
    if (L.fahren) { const g = kameraZiel(e, k, R, b), w = weich(p); p0.copy(k.position); q0.copy(k.quaternion); k.position.lerp(g.position, w); k.quaternion.slerp(g.quaternion, w); k.updateMatrixWorld(); }
    const s = aufSchirm(einpassen(e, R.width / R.height), k, b); if (!s && p < 1) { rahmen.style.opacity = 0; return; }
    const w = stufe(.3, 1, p), r = [[R.left, R.top], [R.left + R.width, R.top], [R.left + R.width, R.top + R.height], [R.left, R.top + R.height]], q = s ? s.map((c, i) => [misch(c[0], r[i][0], w), misch(c[1], r[i][1], w)]) : r, m = matrix(R.width, R.height, q); if (!m) return;
    rahmen.style.left = rahmen.style.top = '0px'; rahmen.style.transform = m; rahmen.style.opacity = stufe(0, .16, p);
  }
  // Unbenutzt weit nach draußen schieben: Chromium hält dann alle Bilder im iframe an (gemessen 0 je Sekunde, bei visibility:hidden liefen sie weiter).
  // display:none wäre auch still, verwirft in Firefox aber die Anordnung samt Rollstand. Die innere Größe bleibt hier überall gleich.
  function parke() { Object.assign(rahmen.style, { visibility: 'hidden', transform: 'none', left: '-30000px', top: '0px' }); }
  function decke(an) { if (api.deckt === an) return; api.deckt = an; o.beiDecke && o.beiDecke(an); }
  function takt(dt) { // nach dem Setzen der Kamera, vor dem Zeichnen
    if (phase === 'zu' || phase === 'offen') return; const d = o.dauer || 1e-3; t += (phase === 'hin' ? 1 : -1.25) * Math.min(dt, .25) / d; // nach Uhrzeit, nicht nach Bildern: auf langsamen Geräten ruckelt die Fahrt, dauert aber nicht länger
    if (phase === 'hin' && t >= 1) { t = 1; setze(1); phase = 'offen'; flach(); decke(true); f && f.focus({ preventScroll: true }); L.ja(); return; }
    if (phase === 'her' && t <= 0) { t = 0; phase = 'zu'; rahmen.classList.remove('fahrt'); parke(); vorher && vorher.isConnected && vorher.focus({ preventScroll: true }); schlaf = setTimeout(entladen, (klein() ? Math.min(o.ruhe, 45) : o.ruhe) * 1e3); const n = L.fertig; n && n(); return; }
    setze(t);
  }
  function oeffnen(a) {
    clearTimeout(schlaf); baueRahmen(); vorher = document.activeElement; if (typeof a.ecken !== 'function') { const e = a.ecken; a.ecken = () => e; } L = a; B = null; lupeAn = a.lupe === undefined ? null : a.lupe; const p = new Promise(ja => { a.ja = ja; });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) t = 1; else if (phase === 'zu') t = 0; phase = 'hin';
    if (a.bild) bild.src = a.bild; else bild.removeAttribute('src'); const da0 = !!f; if (!da0) { rahmen.classList.add('laedt'); lade(); } else { neu(); if (a.route && hash !== a.route) { rahmen.classList.add('laedt'); sende({ art: 'geh', hash: a.route }); if (bereit) zeigeApp(1500); } }
    rahmen.classList.add('fahrt'); rahmen.style.opacity = 0; rahmen.style.visibility = 'visible'; return Promise.all([p, da]).then(() => api);
  }
  function schliessen() { if (phase === 'zu' || phase === 'her') return Promise.resolve(); stopp(); decke(false); B = null; rahmen.classList.add('fahrt'); phase = 'her'; if (matchMedia('(prefers-reduced-motion: reduce)').matches) t = 0; melde({ art: 'zu' }); return new Promise(r => { L.fertig = r; }); }

  const api = {
    deckt: false, einrichten(x) { Object.assign(o, x); return api; }, vorwaermen: () => klein() ? Promise.resolve(null) : lade(), oeffnen, schliessen, takt, neu, entladen, schritt, stopp, lage, lupe, senden: sende,
    ring: (an, x = {}) => sende({ art: 'ring', an, ...x }), geh: h => sende({ art: 'geh', hash: h }), eckenVon, kameraZiel, matrix, aufSchirm, einpassen,
    get phase() { return phase; }, get bereit() { return bereit; }, get geladen() { return !!f; }, get rahmen() { return rahmen; },
  };
  return api;
})();
