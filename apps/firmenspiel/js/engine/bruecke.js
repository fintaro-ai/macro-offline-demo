/* live-bruecke.js: läuft IN der Anwendung (im iframe), als erstes klassisches Skript im <head>:
 *   <script src="live-bruecke.js" data-eltern="https://spiel.example" data-hilft></script>
 * Attribute: data-eltern  erlaubte Herkunft des Spiels, durch Leerzeichen getrennt ("null" für ein Spiel ohne Herkunft).
 *                         Ohne Angabe nur dieselbe Adresse, von der die Anwendung selbst kommt.
 *            data-hilft   erlaubt „tue“ und „tippe“ (die Brücke klickt und tippt selbst). Ohne das schaut sie nur zu.
 *            data-eigen   eigener Speicher: Die Anwendung bekommt Speicher und Datenbank nur im Arbeitsspeicher. Nötig, wenn unter derselben Adresse
 *                         noch andere Seiten liegen, denn das Zurücksetzen der Übungsfirma leert sonst deren Speicher mit.
 *            data-bereit  CSS-Regel, die erfüllt sein muss, bevor „bereit“ gemeldet wird.
 *
 * Verbindung: Brücke sagt „da“ -> Spiel prüft e.source und schickt einen MessagePort -> ab da läuft alles nur über den Port.
 * Aufträge vom Spiel:  schritt {nr, at, nth, pos, do, to, text, key, wenn, ring, sperre, tippen, leeren, geduld}   ring {an, dunkel, farbe}
 *                      (takt: Millisekunden je Buchstabe, wenn die Brücke selbst tippt)
 *                      geh {hash}   tue {}   lage {at, nth, frage}   ueber {at, nth}   still {frage, ms, ruhig}   ruhe {an}   geraet {maus}   stopp {}
 * Meldungen ans Spiel: bereit {hash, sicht}  ort {hash, fertig}  gefunden {nr, lage, sicht}  gerueckt {wie gefunden, Ziel liegt jetzt woanders}  fehlt {nr}  daneben {nr, wo}
 *                      eingabe {nr, laenge, stimmt}  getan {nr}  fertig {nr, wie}  lage {frage, da, lage}  esc {}
 * Regeln für at (dieselben wie in den Klickwegen): CSS, dazu :has-text("…") :text("…") :text-is("…") :visible,
 *   text=…  text="genau"  text=/regex/i  role=button[name="Senden"i]  xpath=…  Kette mit >>  und nth=2.
 * Es wird nie ein eingetippter Text gemeldet, nur Länge und ob er stimmt. Kein eval, kein fremdes HTML.
 */
(() => {
  'use strict';
  if (window.LiveBruecke) return;
  const ich = document.currentScript, dicht = self.origin === 'null';
  const opt = n => ich && ich.hasAttribute('data-' + n) ? ich.getAttribute('data-' + n) : null;

  // Auf Handy und Tablet baut die Anwendung eine andere Oberfläche. Die Klickwege sind am Computer aufgenommen, deshalb gibt sich das Gerät
  // im Spiel als Computer mit Maus aus. Zum freien Benutzen schaltet das Spiel mit „geraet {maus: false}“ zurück auf die echte Bedienung.
  let maus = true; const frag = window.matchMedia?.bind(window), grob = !!frag && window.parent !== window && frag('(pointer: coarse)').matches;
  if (grob) {
    const nie = '(max-width: 0px)', immer = '(min-width: 0px)', als = q => q.replace(/\(\s*(?:any-)?pointer\s*:\s*coarse\s*\)/g, nie).replace(/\(\s*(?:any-)?pointer\s*:\s*fine\s*\)/g, immer).replace(/\(\s*(?:any-)?hover\s*:\s*none\s*\)/g, nie).replace(/\(\s*(?:any-)?hover\s*:\s*hover\s*\)/g, immer);
    window.matchMedia = q => { const m = frag(q); if (!/pointer|hover/.test(q)) return m; return { media: m.media, onchange: null, get matches() { return maus ? frag(als(q)).matches : m.matches; }, addEventListener: (...a) => m.addEventListener(...a), removeEventListener: (...a) => m.removeEventListener(...a), addListener: f => m.addListener(f), removeListener: f => m.removeListener(f), dispatchEvent: e => m.dispatchEvent(e) }; };
    document.documentElement.style.fontSize = '16px'; // sonst wächst auf iPhone und iPad die Grundschrift und nichts liegt mehr wie aufgenommen
  }

  /* ------------------------------------------------------------------ 1. Ersatzspeicher ohne allow-same-origin
   * In einem iframe ohne Herkunft werfen localStorage, sessionStorage, document.cookie, indexedDB, caches,
   * navigator.locks und navigator.serviceWorker einen SecurityError, und new Worker(http…) scheitert. Die Anwendung stürzt beim Start ab.
   * Deshalb: alles im Arbeitsspeicher, Worker über ein blob-Startstück. Der Stand ist nach dem Neuladen weg. */
  if (dicht || (opt('eigen') !== null && window.parent !== window)) {
    const setze = (o, n, value) => { try { Object.defineProperty(o, n, { value, configurable: true, writable: true }); } catch (e) { /* bleibt, wie es ist */ } };
    const speicher = () => {
      const m = new Map(), f = { getItem: k => m.has(k = String(k)) ? m.get(k) : null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: k => { m.delete(String(k)); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null };
      return new Proxy(f, {
        get: (o, k) => k === 'length' ? m.size : k in o ? o[k] : m.get(k), set: (o, k, v) => (m.set(String(k), String(v)), true),
        has: (o, k) => m.has(k) || k in o, deleteProperty: (o, k) => (m.delete(k), true), ownKeys: () => [...m.keys()],
        getOwnPropertyDescriptor: (o, k) => m.has(k) ? { value: m.get(k), configurable: true, enumerable: true, writable: true } : undefined,
      });
    };
    setze(window, 'localStorage', speicher()); setze(window, 'sessionStorage', speicher());
    const kekse = new Map(); try { Object.defineProperty(document, 'cookie', { configurable: true, get: () => [...kekse].map(p => p.join('=')).join('; '), set: s => { const [p, ...r] = String(s).split(';'), i = p.indexOf('='), k = p.slice(0, i).trim(); r.some(x => /max-age=(0|-)|expires=thu, 01 jan 1970/i.test(x)) ? kekse.delete(k) : kekse.set(k, p.slice(i + 1).trim()); } }); } catch (e) { /* egal */ }
    const nein = () => new DOMException('Kein Speicher in diesem Rahmen', 'SecurityError');
    const wunsch = () => { const r = new EventTarget(); r.error = nein(); r.result = undefined; r.readyState = 'done'; setTimeout(() => { const e = new Event('error', { cancelable: true }); r.onerror && r.onerror(e); r.dispatchEvent(e); }); return r; };
    if (!window.__idbErsatz) setze(window, 'indexedDB', { open: wunsch, deleteDatabase: wunsch, databases: () => Promise.resolve([]), cmp: (a, b) => a < b ? -1 : +(a > b) });
    setze(window, 'caches', { open: () => Promise.reject(nein()), has: async () => false, keys: async () => [], match: async () => undefined, delete: async () => false });
    setze(navigator, 'serviceWorker', Object.assign(new EventTarget(), { controller: null, ready: new Promise(() => {}), register: () => Promise.reject(nein()), getRegistration: async () => undefined, getRegistrations: async () => [] }));
    try { Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'denied' }); } catch (e) { /* iOS kennt es nicht */ } // sonst fragt die Anwendung in Firefox nach Mitteilungen
    const reihe = new Map(); setze(navigator, 'locks', { // Sperren gelten hier nur für dieses eine Dokument, das genügt ohne geteilten Speicher
      async request(n, o, f) { if (typeof o === 'function') { f = o; o = {}; } const vor = reihe.get(n); if (vor && o.ifAvailable) return f(null); let frei; const ich = new Promise(r => { frei = r; }), ab = o.signal; reihe.set(n, ich); if (vor && !o.steal) await Promise.race([vor, new Promise((_, x) => ab && (ab.aborted ? x(ab.reason) : ab.addEventListener('abort', () => x(ab.reason), { once: true })))]).catch(e => { vor.then(frei); throw e; }); try { return await f({ name: n, mode: o.mode || 'exclusive' }); } finally { frei(); if (reihe.get(n) === ich) reihe.delete(n); } },
      query: async () => ({ held: [...reihe.keys()].map(name => ({ name, mode: 'exclusive', clientId: '1' })), pending: [] }),
    });
    const W = dicht && window.Worker; if (W) {
      const start = (u, o) => { const s = String(new URL(u, document.baseURI)); if (!/^https?:/.test(s)) return u; const js = o && o.type === 'module' ? `import ${JSON.stringify(s)};` : `importScripts(${JSON.stringify(s)});`; return URL.createObjectURL(new Blob([js], { type: 'text/javascript' })); };
      setze(window, 'Worker', class Worker extends W { constructor(u, o) { super(start(u, o), o); } });
    }
  }

  /* ------------------------------------------------------------------ 1b. Die Uhr der Übungsfirma
   * In den Klickwegen stehen Wochentage und Daten („Mittwoch, den 30. Dezember“). Damit sie an jedem Tag stimmen und das laufende Macro aussieht
   * wie in den aufgenommenen Bildern, beginnt die Übung immer am Dienstag, 22. Dezember 2026, um 18:40 Uhr. Danach läuft die Zeit normal weiter. */
  if (parent !== window && window.Date) {
    const D = Date, jetzt = D.now.bind(D), los = +new D(2026, 11, 22, 18, 40), alt = /^kira-uhr:(-?\d+)$/.exec(window.name), vor = alt && !/[?&]demo-reset/.test(location.search) ? +alt[1] : los - jetzt(); window.name = 'kira-uhr:' + vor;
    D.now = () => jetzt() + vor; const P = new Proxy(D, { construct: (t, a, n) => Reflect.construct(t, a.length ? a : [D.now()], n === P ? t : n), apply: () => new D(D.now()).toString() }); D.prototype.constructor = P; window.Date = P;
  }

  /* ------------------------------------------------------------------ 2. Elemente finden */
  const glatt = s => (s || '').replace(/[\u200b\u00ad\ufeff]/g, '').replace(/\s+/g, ' ').trim(), klein = s => glatt(s).toLowerCase();
  const roh = s => { s = s.trim(); return /^(["']).*\1$/s.test(s) ? s.slice(1, -1).replace(/\\(["'\\])/g, '$1') : s; };
  const inhalt = e => e.matches('input,textarea') ? (e.type === 'button' || e.type === 'submit' ? e.value : '') : e.textContent;
  // Eigene Textstücke eines Elements, Kindelemente trennen sie: <span>Sophie Wagner <span>sophie@…</span></span> hat das Stück „Sophie Wagner“
  const stueck = (e, x) => { if (e.matches('input,textarea')) return glatt(inhalt(e)) === x; let t = ''; for (const k of e.childNodes) if (k.nodeType === 3) t += k.data; else if (k.nodeType === 1) { if (glatt(t) === x) return true; t = ''; } return glatt(t) === x; };
  // Zeichenweise lesen und dabei Anführungszeichen und Klammern überspringen; fn darf an der Stelle eingreifen
  const lauf = (s, fn) => { let q = '', t = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '\\') { i++; continue; } if (q) { if (c === q) q = ''; continue; } if (c === '"' || c === "'") { q = c; continue; } const r = fn(c, i, t); if (r === false) return; if (typeof r === 'number') { i = r; continue; } if (c === '(' || c === '[') t++; else if (c === ')' || c === ']') t--; } };
  const teile = (s, z) => { const a = []; let v = 0; lauf(s, (c, i, t) => { if (!t && s.startsWith(z, i)) { a.push(s.slice(v, i)); v = i + z.length; return v - 1; } }); a.push(s.slice(v)); return a.map(x => x.trim()); };
  const zu = (s, i) => { let e = s.length, t0 = 0; lauf(s.slice(i), (c, j, t) => { if (c === ')' && t === 1) { e = i + j; return false; } }); return e; };
  const EIGEN = /:(has-text|text-is|text|visible)\b/;
  const prob = (n, a) => {
    const x = roh(a);
    if (n === 'has-text') return e => klein(e.textContent).includes(klein(x));
    if (n === 'text') return e => klein(e.textContent).includes(klein(x)) && ![...e.children].some(k => klein(k.textContent).includes(klein(x)));
    if (n === 'text-is') return e => stueck(e, glatt(x)) || glatt(e.textContent) === glatt(x) && ![...e.children].some(k => glatt(k.textContent) === glatt(x));
    if (n === 'visible') return sichtbar;
    if (n === 'has') return e => alle(a.replace(/^\s*>/, ':scope >'), e).length > 0;
    const m = teile(a, ',').map(kette); return n === 'not' ? e => !m.some(k => passt(e, k)) : e => m.some(k => passt(e, k)); // is, where, not
  };
  // „a > b:has-text("x") c“ -> [{css, pruef, art}], art = Verbindung zum linken Nachbarn
  const kette = s => {
    const k = []; let css = '', pruef = [], art = null; s = s.trim();
    const fertig = n => { if (css || pruef.length) { k.push({ css: css || '*', pruef, art }); css = ''; pruef = []; } art = n; };
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '"' || c === "'" || c === '[') { let e = i + 1; if (c === '[') { let q = ''; for (; e < s.length; e++) { if (q) { if (s[e] === q) q = ''; } else if (s[e] === '"' || s[e] === "'") q = s[e]; else if (s[e] === ']') break; } } else while (e < s.length && s[e] !== c) e++; css += s.slice(i, e + 1); i = e; continue; }
      if (c === '\\') { css += s.slice(i, i + 2); i++; continue; }
      if (/[\s>+~]/.test(c)) { let v = c; while (/[\s>+~]/.test(s[i + 1] || '')) v += s[++i]; fertig(v.trim() || ' '); continue; }
      if (c === ':') {
        const m = /^:([\w-]+)(\()?/.exec(s.slice(i)), n = m[1]; if (!m[2]) { if (n === 'visible') pruef.push(sichtbar); else css += m[0]; i += m[0].length - 1; continue; }
        if (/^(right-of|left-of|above|below|near|nth-match)$/.test(n)) throw new Error('Lageregel :' + n + '() geht hier nicht, bitte anders beschreiben');
        const a = i + m[0].length, e = zu(s, i + m[0].length - 1), in_ = s.slice(a, e); if (/^(has-text|text|text-is)$/.test(n) || EIGEN.test(in_)) pruef.push(prob(n, in_)); else css += s.slice(i, e + 1); i = e; continue;
      }
      css += c;
    }
    fertig(null); return k;
  };
  const passt = (e, k, i = k.length - 1) => {
    const g = k[i]; if (!e.matches(g.css) || !g.pruef.every(f => f(e))) return false; if (!i) return true;
    let p = e; const auf = n => { while ((p = p[n])) if (passt(p, k, i - 1)) return true; return false; };
    if (g.art === '>') return !!(p = e.parentElement) && passt(p, k, i - 1); if (g.art === '+') return !!(p = e.previousElementSibling) && passt(p, k, i - 1);
    return auf(g.art === '~' ? 'previousElementSibling' : 'parentElement');
  };
  const css = (s, w) => { if (!EIGEN.test(s)) return [...w.querySelectorAll(s)]; const m = teile(s, ',').map(kette), a = new Set(); for (const k of m) for (const e of w.querySelectorAll(k[k.length - 1].css)) if (passt(e, k)) a.add(e); return m.length < 2 ? [...a] : [...a].sort((x, y) => x.compareDocumentPosition(y) & 4 ? -1 : 1); };
  const re = s => { const m = /^\/(.+)\/([a-z]*)$/s.exec(s.trim()); return m && new RegExp(m[1], m[2].replace(/[gy]/g, '')); };
  const text = (s, w) => { // kleinstes Element, das den Text enthält
    const r = re(s), genau = /^\s*(["']).*\1\s*$/s.test(s), x = roh(s), t = r ? v => r.test(glatt(v)) : genau ? v => glatt(v) === glatt(x) : v => klein(v).includes(klein(x)), a = [];
    const geh = e => { if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(e.tagName)) return false; const h = inhalt(e); if (r ? !h : genau ? !glatt(h).includes(glatt(x)) : !t(h)) return false; /* ein Muster mit ^ und $ passt nie auf die Vorfahren, dort also nicht abbrechen */ const selbst = genau && stueck(e, glatt(x)); if (selbst) a.push(e); let tief = false; for (const k of e.children) if (geh(k)) tief = true; if (tief || selbst) return true; if ((!r || h.length < 600) && t(h)) { a.push(e); return true; } return false; };
    for (const e of w.nodeType === 9 ? [w.body] : w.children) e && geh(e); return a;
  };
  const xpath = (s, w) => { const r = document.evaluate(s, w, null, 7, null), a = []; for (let i = 0; i < r.snapshotLength; i++) r.snapshotItem(i).nodeType === 1 && a.push(r.snapshotItem(i)); return a; };
  const ROLLEN = { button: 'button,input[type=button],input[type=submit],summary', link: 'a[href]', textbox: 'input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=url],input[type=password],textarea', searchbox: 'input[type=search]', checkbox: 'input[type=checkbox]', radio: 'input[type=radio]', combobox: 'select', option: 'option', heading: 'h1,h2,h3,h4,h5,h6', listitem: 'li', list: 'ul,ol', row: 'tr', cell: 'td', columnheader: 'th', table: 'table', dialog: 'dialog', img: 'img[alt]', navigation: 'nav', main: 'main', form: 'form', article: 'article' };
  const name = e => { const g = e.getAttribute('aria-labelledby'); if (g) { const t = g.split(/\s+/).map(i => document.getElementById(i)?.textContent || '').join(' '); if (glatt(t)) return glatt(t); } return glatt(e.getAttribute('aria-label') || e.labels?.[0]?.textContent || inhalt(e) || e.getAttribute('alt') || e.getAttribute('title') || e.getAttribute('placeholder') || ''); };
  const rolle = (s, w) => {
    const m = /^([\w-]+)\s*(?:\[\s*name\s*([*^$]?=)\s*(".*?"|'.*?'|\/.*\/[a-z]*)\s*([is])?\s*\])?$/s.exec(s.trim()); if (!m) throw new Error('Rolle nicht lesbar: ' + s);
    const e = [...w.querySelectorAll(`[role="${m[1]}"]` + (ROLLEN[m[1]] ? ',' + ROLLEN[m[1]] : ''))].filter(x => !x.hasAttribute('role') || x.getAttribute('role').split(' ')[0] === m[1]); if (!m[3]) return e;
    const r = re(m[3]), f = m[4] === 'i' ? klein : glatt, x = f(roh(m[3])), o = m[2]; return e.filter(k => { const n = f(name(k)); return r ? r.test(name(k)) : o === '*=' ? n.includes(x) : o === '^=' ? n.startsWith(x) : o === '$=' ? n.endsWith(x) : n === x; });
  };
  function alle(at, w = document) {
    let m = [w]; for (const t of teile(at, '>>')) {
      const i = /^(nth|visible|text|role|css|xpath)=/.exec(t), a = i ? t.slice(i[0].length) : t;
      if (i && i[1] === 'nth') { const n = +a; m = m.slice(n < 0 ? n : n, n === -1 ? undefined : n + 1); continue; } if (i && i[1] === 'visible') { m = m.filter(e => sichtbar(e) === (a === 'true')); continue; }
      const f = /^(xpath=|\.?\.?\/)/.test(t) ? xpath : i && i[1] === 'text' ? text : i && i[1] === 'role' ? rolle : css; m = [...new Set(m.flatMap(e => f(a, e)))];
    } return m.filter(e => e !== HAUS);
  }
  function sichtbar(e) { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (e.checkVisibility ? e.checkVisibility({ visibilityProperty: true }) : getComputedStyle(e).visibility !== 'hidden'); }
  const finde = (at, nth) => { const a = alle(at); if (nth == null) return a.find(sichtbar) || null; const e = a.at(nth); return e && sichtbar(e) ? e : null; };

  /* ------------------------------------------------------------------ 3. Hinweisring (eigener Schattenbaum, nimmt keine Klicks) */
  const HAUS = document.createElement('live-ring'); let kasten, ziel2;
  const baue = () => {
    if (kasten) return; const s = HAUS.attachShadow({ mode: 'closed' }), st = document.createElement('style');
    st.textContent = `:host{all:initial!important;position:fixed!important;inset:0!important;width:100%!important;height:100%!important;margin:0!important;border:0!important;padding:0!important;background:none!important;overflow:hidden!important;pointer-events:none!important;z-index:2147483647!important;contain:strict}
      i{position:absolute;left:0;top:0;box-sizing:border-box;border-radius:12px;opacity:0;transition:opacity .25s;--c:#36e0ff;box-shadow:0 0 0 2px var(--c),0 0 0 5px color-mix(in srgb,var(--c) 28%,transparent),0 0 26px 4px color-mix(in srgb,var(--c) 55%,transparent)}
      i.an{opacity:1}i.dunkel{box-shadow:0 0 0 2px var(--c),0 0 26px 4px var(--c),0 0 0 9999px #050b1680}
      i::after{content:"";position:absolute;inset:-3px;border-radius:15px;border:2px solid var(--c);animation:p 1.6s cubic-bezier(.2,.7,.3,1) infinite}
      i.ziel{border:2px dashed var(--c);box-shadow:none}i.ziel::after{animation-delay:.5s}
      @keyframes p{from{transform:scale(1);opacity:.9}to{transform:scale(1.12);opacity:0}}@media(prefers-reduced-motion:reduce){i::after{animation:none;opacity:0}}`;
    kasten = document.createElement('i'); ziel2 = document.createElement('i'); ziel2.className = 'ziel'; s.append(st, ziel2, kasten); HAUS.setAttribute('aria-hidden', 'true'); if (HAUS.showPopover) HAUS.popover = 'manual';
  };
  const oben = () => { if (!HAUS.isConnected) document.documentElement.append(HAUS); if (HAUS.showPopover) { try { if (HAUS.matches(':popover-open')) HAUS.hidePopover(); HAUS.showPopover(); } catch (e) { /* ohne oberste Ebene gilt der z-index */ } } };
  // Der sichtbare Teil: Ist ein Text abgeschnitten („Bug: Log…“), reicht sein Rechteck sonst unter die Nachbarspalte. Rollflächen zählen nicht, dorthin wird geblättert.
  const huellen = new WeakMap(), huelle = e => { const h = huellen.get(e), n = performance.now(); if (h && n - h.t < 400) return h.l; const l = []; let a = getComputedStyle(e).position; for (let p = e.parentElement; p && p !== document.body && a !== 'fixed'; p = p.parentElement) { const c = getComputedStyle(p); if (a === 'absolute' && c.position === 'static') continue; const o = c.overflowX + c.overflowY; if (/auto|scroll/.test(o)) break; if (/hidden|clip/.test(o)) l.push(p); a = c.position; } huellen.set(e, { t: n, l }); return l; };
  const kante = e => { const r = e.getBoundingClientRect(); let l = r.left, t = r.top, R = r.right, b = r.bottom; for (const p of huelle(e)) { const q = p.getBoundingClientRect(), x = Math.max(l, q.left), y = Math.max(t, q.top), X = Math.min(R, q.right), Y = Math.min(b, q.bottom); if (X - x < 6 || Y - y < 6) break; l = x; t = y; R = X; b = Y; } return { left: l, top: t, right: R, bottom: b, width: R - l, height: b - t }; };
  let alt = ''; const lege = (k, e, an) => { if (!e || !an) { k.classList.remove('an'); return; } const r = kante(e), p = 4, v = `translate(${Math.round(r.left - p)}px,${Math.round(r.top - p)}px)|${Math.round(r.width + 2 * p)}px|${Math.round(r.height + 2 * p)}px`; if (k.v !== v) { k.v = v; [k.style.transform, k.style.width, k.style.height] = v.split('|'); } k.classList.add('an'); };

  /* ------------------------------------------------------------------ 4. Verbindung */
  const erlaubt = (opt('eltern') || location.origin).split(/\s+/).filter(Boolean); let port = null;
  const sag = (art, d = {}) => { port && port.postMessage({ art, ...d }); };
  addEventListener('message', e => {
    if (e.source !== parent || e.source === window || !e.data || e.data.live !== 1 || e.data.art !== 'port' || !e.ports[0]) return; // nur das Fenster, das uns einbettet
    if (!erlaubt.includes(e.origin)) { console.warn('live-bruecke: Herkunft nicht erlaubt', e.origin); return; }
    e.stopImmediatePropagation(); if (port) port.close(); port = e.ports[0]; port.onmessage = m => { const f = BEFEHL[m.data?.art]; const weg = x => sag('fehler', { nr: m.data.nr, text: String(x.message || x).slice(0, 200) }); if (f) try { Promise.resolve(f(m.data)).catch(weg); } catch (x) { weg(x); } }; warteBereit();
  }, true);
  // Beim Spiel anklopfen. Die Nachricht enthält nichts Geheimes; wer nicht erlaubt ist, bekommt sie nicht (außer „null“, das kein Ziel sein kann).
  if (parent !== window) for (const o of erlaubt) try { parent.postMessage({ live: 1, art: 'da', v: 1 }, o === 'null' ? '*' : o); } catch (e) { /* ungültige Angabe */ }
  const sicht = () => [innerWidth, innerHeight];
  // Bereit heißt: Bedienelemente sind da UND die Seite baut sich seit 400 ms nicht mehr um (sonst gehen erste Adresswechsel im Start der Anwendung unter)
  const warteBereit = () => {
    const b = opt('bereit'), los = performance.now(); let da = 0, um = los; const mo = new MutationObserver(() => { um = performance.now(); }); mo.observe(document, { subtree: true, childList: true });
    (function pr() { const n = performance.now(); if (!da && (b ? document.querySelector(b) : document.body && [...document.querySelectorAll('button,a[href],[role=button],input')].filter(sichtbar).length >= 5)) da = n; if (da && (n - um > 400 || n - da > 6000) || n - los > 60000) { mo.disconnect(); ort = location.hash; sag('bereit', { hash: ort, sicht: sicht(), ms: Math.round(n), ok: !!da }); } else setTimeout(pr, 120); })();
  };
  let wunsch = null, ort = location.hash; const ortPruefen = () => { if (!wunsch && location.hash !== ort) { ort = location.hash; sag('ort', { hash: ort }); spaeter(); } }; addEventListener('hashchange', ortPruefen); addEventListener('popstate', ortPruefen);

  /* Knöpfe, die erst beim Überfahren aufgehen (Tailwind: hidden/opacity-0 plus group-hover:…), für die Dauer des Schritts zeigen.
   * So sieht man sie auch, wenn die Maus woanders ist, und am Handy, wo es kein Überfahren gibt. */
  const offenGehalten = [], halte = (e, n, v) => { offenGehalten.push([e, n, e.style.getPropertyValue(n), e.style.getPropertyPriority(n)]); e.style.setProperty(n, v, 'important'); };
  const klapp = e => {
    for (let p = e; p && p !== document.body; p = p.parentElement) {
      const c = p.getAttribute('class') || ''; if (!/hover|focus-within/.test(c) || p.matches(':disabled')) continue; const g = getComputedStyle(p), d = /(?:hover|focus-within)\S*:(block|inline-flex|flex|grid|inline-block)(?:\s|$)/.exec(c), zu = g.display === 'none' && d, matt = +g.opacity < .1;
      if (zu) halte(p, 'display', d[1]); if (matt) halte(p, 'opacity', '1'); if ((zu || matt) && getComputedStyle(p).pointerEvents === 'none') halte(p, 'pointer-events', 'auto'); if (zu || matt) for (const k of p.parentElement?.children || []) if (k !== p && /hover\S*:(hidden|opacity-0|invisible)(?:\s|$)/.test(k.getAttribute('class') || '')) halte(k, 'visibility', 'hidden');
    }
  };
  const klappZu = () => { while (offenGehalten.length) { const [e, n, v, w] = offenGehalten.pop(); v ? e.style.setProperty(n, v, w) : e.style.removeProperty(n); } };

  /* ------------------------------------------------------------------ 5. Ein Schritt: suchen, umranden, zuschauen, Bedingung prüfen */
  let S = null, ringAn = false, uhr = 0, bild = 0, ruht = false;
  const punkt = (e, r) => { const p = S && S.el === e && S.pos; return !p ? [r.width / 2, r.height / 2] : Array.isArray(p) ? [r.width * p[0], r.height * p[1]] : [Math.min(p.x, r.width - 2), Math.min(p.y, r.height - 2)]; };
  const flaeche = e => S && S.el === e && S.pos ? e.getBoundingClientRect() : kante(e); /* feste Stellen zählen ab der ganzen Fläche */ const lage = e => { const r = flaeche(e); return [r.left, r.top, r.width, r.height].map(v => Math.round(v)); };
  const erfuellt = w => { // {text, in}  {da}  {weg}  {hash}  {wert, ist}
    if (w.text) { const h = w.in ? alle(w.in).filter(sichtbar) : [document.body]; return h.some(e => klein(e.innerText).includes(klein(w.text))); }
    if (w.da) return !!finde(w.da, w.nth); if (w.weg) return !finde(w.weg, w.nth); if (w.hash) return location.hash.startsWith(w.hash);
    if (w.wert) { const e = finde(w.wert, w.nth); return !!e && klein(e.value ?? e.innerText).includes(klein(w.ist)); } return false;
  };
  const beob = new MutationObserver(() => spaeter());
  const spaeter = () => { if (S && !uhr) uhr = setTimeout(() => { uhr = 0; pruefe(); }, 120); };
  const pruefe = () => {
    if (!S || ruht) return; ortPruefen(); if (!S) return;
    if (S.at && (!S.el || !S.el.isConnected || !sichtbar(S.el))) {
      let e = finde(S.at, S.nth); if (!e) { const v = alle(S.at).at(S.nth ?? 0); if (v) { klapp(v); e = finde(S.at, S.nth); } } if (e !== S.el) { const vor = S.el; S.el = e; if (e) { klapp(e); S.gemeldet = 0; /* neu gezeichnet zwischen Drücken und Loslassen: nur Listen haben da schon gewählt */ if (!vor?.closest?.('[role=option],[role^=menuitem]')) S.ab = 0; zeige(e); } }
      if (!e && !S.getan && !S.fehlt && performance.now() - S.los > (S.geduld || 4000)) { S.fehlt = true; sag('fehlt', { nr: S.nr }); }
    }
    if (S.to && (!S.zu || !S.zu.isConnected)) S.zu = finde(S.to, S.toNth);
    if (S.do === 'type' && S.el && S.text && !S.getan) wert();
    if (S && (S.getan || S.do === 'sieh') && (S.wenn || []).every(erfuellt)) { const n = S.nr, wie = S.wie || 'bedingung'; ende(); sag('fertig', { nr: n, wie }); }
  };
  const mitte = e => { const r = flaeche(e), [px, py] = punkt(e, r); return [r.left + px, r.top + py]; };
  // Wer liegt über der Mitte des Ziels? null = niemand (ein Vorfahr zählt nicht: Knöpfe, die erst beim Überfahren aufgehen)
  const decke = e => { const [x, y] = mitte(e); if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return document.body; /* außer Sicht */ const m = document.elementFromPoint(x, y); return m && !e.contains(m) && !m.contains(e) ? m : null; };
  const zeige = e => { const r = e.getBoundingClientRect(); if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth || decke(e)) e.scrollIntoView({ block: 'center', inline: 'nearest' }); };
  // Eine Meldung, die über dem Ziel liegt, macht für diesen Schritt Platz (die Anwendung blendet sie ohnehin gleich selbst aus)
  const MELDUNG = '[class*="macro-toast"],[data-sonner-toast],[data-toast],li[role=status],li[role=alert]';
  const raeume = e => { let m = null; for (let p = decke(e); p && p !== document.body; p = p.parentElement) if (p.matches(MELDUNG)) m = p; if (m && !m.contains(e)) halte(m, 'visibility', 'hidden'); return !!m; };
  // Fenster, die höher sind als der Bildschirm und nicht blättern: für diesen Schritt so weit hochschieben, dass man das Ziel trifft
  const schiebe = e => { const r = e.getBoundingClientRect(), dy = r.bottom > innerHeight - 10 ? r.bottom - innerHeight + 24 : r.top < 0 ? r.top - 24 : 0; if (!dy) return; let p = null; for (let k = e; k && k !== document.body; k = k.parentElement) if (k.matches('[role=dialog],[role=alertdialog],[data-popper-positioner]') || getComputedStyle(k).position === 'fixed') p = k; if (!p) return; const t = getComputedStyle(p).translate, [x, y] = !t || t === 'none' ? ['0px', '0px'] : t.split(/\s+(?![^(]*\))/); halte(p, 'translate', `${x} calc(${y || '0px'} - ${Math.round(dy)}px)`); };
  const schleife = () => { // folgt dem Ziel beim Rollen und Verschieben, schreibt nur bei Änderung
    bild = S ? requestAnimationFrame(schleife) : 0; if (!S || !S.el || !S.el.isConnected) { kasten?.classList.remove('an'); ziel2?.classList.remove('an'); return; }
    const l = lage(S.el), k = l.join(); if (k !== alt) { if (S.gemeldet && S.gemeldet !== k) S.frueher = { l: S.gemeldet.split(',').map(Number), bis: performance.now() + 700 }; /* der Finger ist schon unterwegs zur alten Stelle */ alt = k; S.ruhig = 0; S.seit = performance.now(); } else if (++S.ruhig >= 4 && S.gemeldet !== k && performance.now() - S.seit > 160) { if (decke(S.el) && !raeume(S.el) && (S.frei = (S.frei || 0) + 1) < 4) { S.ruhig = 0; S.seit = performance.now(); S.el.scrollIntoView({ block: 'center', inline: 'nearest' }); if (S.frei > 1 && decke(S.el) === document.body) schiebe(S.el); } else { S.gemeldet = k; sag(S.schon ? 'gerueckt' : 'gefunden', { nr: S.nr, lage: l, zu: S.zu ? lage(S.zu) : null, sicht: sicht(), punkt: S.pos ? punkt(S.el, S.el.getBoundingClientRect()) : undefined, verdeckt: !!decke(S.el) }); S.schon = true; } }
    if (S.gemeldet && ++S.blick % 15 === 0) raeume(S.el); lege(kasten, S.el, ringAn); lege(ziel2, S.zu, ringAn);
  };
  const ende = () => { S = null; klappZu(); alt = ''; beob.disconnect(); clearInterval(takt); clearTimeout(uhr); uhr = 0; kasten?.classList.remove('an'); ziel2?.classList.remove('an'); }; let takt = 0;
  const getan = wie => { if (!S || S.getan) return; S.getan = true; S.wie = wie; kasten?.classList.remove('an'); sag('getan', { nr: S.nr, wie }); setTimeout(pruefe, 60); };
  const ABSATZ = /\n$/; // Text mit Zeilenende: danach noch die Eingabetaste drücken
  const norm = s => klein(s).replace(/[„“”"'‚‘’.,;:!?–-]/g, '').replace(/\s+/g, ' ').trim();
  const wert = () => { const f = feld(S.el); if (!f) return; const v = f.value ?? f.innerText, ok = norm(v).includes(norm(S.text)); if (S.laenge !== v.length || ok) { S.laenge = v.length; sag('eingabe', { nr: S.nr, laenge: glatt(v).length, soll: glatt(S.text).length, stimmt: ok }); } if (ok && !(S.tippen && ABSATZ.test(S.text) && !S.enter)) getan('eingabe'); };
  const feld = e => { const q = 'input,textarea,[contenteditable=""],[contenteditable=true],[contenteditable=plaintext-only]'; const a = document.activeElement; return e.matches(q) ? e : e.querySelector(q) || (a && a.matches(q) && (a.contains(e) || S?.gedrueckt) ? a : null) || e.closest(q); };
  const pause = ms => new Promise(r => setTimeout(r, ms));
  // Wo geschrieben wird: im Absatz des Ziels, sonst dort, wohin der Klick die Schreibmarke gesetzt hat, sonst im letzten sichtbaren (hinter Mails hängt oft ein verstecktes Zitat)
  const absatz = (f, e, g) => { const in_ = n => { while (n && n.parentNode !== f) n = n.parentNode; return n && n.nodeType === 1 ? n : null; }, ok = k => k && k.isContentEditable && sichtbar(k), z = e !== f && f.contains(e) ? in_(e) : null, m = f.contains(g.anchorNode) ? in_(g.anchorNode) : null; return ok(z) ? z : ok(m) ? m : [...f.children].filter(ok).at(-1) || f; };
  const tippe = async (e, t) => { // über insertText: löst in Feldern und in Editoren (Lexical, ProseMirror) dieselben Ereignisse aus wie echtes Tippen
    const s = S, enter = ABSATZ.test(t); let f = feld(e); if (enter) t = t.slice(0, -1);
    if (!f) { // Tabellenzelle: Das erste Zeichen öffnet das Feld, danach geht es darin weiter
      druck(document.activeElement || document.body, t[0]); await pause(180); if (S !== s) return; f = feld(e); if (!f) return; if (glatt(f.value ?? f.innerText) === t[0]) t = t.slice(1); }
    if (document.activeElement !== f) f.focus(); await pause(40);
    if (f.select) { try { s.leeren ? f.select() : f.setSelectionRange(f.value.length, f.value.length); } catch (x) { /* E-Mail- und Zahlenfelder */ } } else { const g = getSelection(); if (s.leeren) g.selectAllChildren(f); else { g.selectAllChildren(absatz(f, e, g)); g.collapseToEnd(); } }
    await pause(60); if (s.leeren) { document.execCommand('delete'); await pause(60); } // Editoren lesen die Auswahl erst bei selectionchange
    const n = s.takt ? 1 : Math.max(1, Math.ceil(t.length / 45)), at = t.lastIndexOf('@'); /* ab dem @ einzeln, sonst geht die Vorschlagsliste nicht auf */ for (let i = 0; i < t.length && S === s && !s.getan;) { const k = at < 0 || i + n <= at ? n : i < at ? at - i : 1; setzEin(t.slice(i, i + k)); i += k; await pause(s.takt || 22); }
    if (enter && S === s && !s.getan && norm(f.value ?? f.innerText).includes(norm(s.text))) { await pause(120); const a = document.activeElement || f; if (druck(a, 'Enter')) a.form?.requestSubmit?.(); if (S === s) { s.enter = true; getan('eingabe'); } }
  };
  // @ und / öffnen in Editoren eine Liste. Darauf hört die Anwendung bei beforeinput, das execCommand auslässt.
  const setzEin = t => { const a = document.activeElement; if (/^[@/]$/.test(t) && a?.isContentEditable && !a.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: t, bubbles: true, cancelable: true, composed: true }))) return; document.execCommand('insertText', false, t); };
  const druck = (z, key) => { const o = { key, code: key.length > 1 ? key : '', bubbles: true, cancelable: true, composed: true }, ok = z.dispatchEvent(new KeyboardEvent('keydown', o)); z.dispatchEvent(new KeyboardEvent('keyup', o)); return ok; };

  // Tauscht die Anwendung das Feld beim ersten Klick aus oder nimmt ihm den Fokus, kommt nichts an: dann noch einmal, höchstens dreimal
  const schreibe = async s => { for (let i = 0; i < 3 && S === s && !s.getan; i++) { const e = s.el, v = f => f ? f.value ?? f.innerText : null, vor = v(feld(e)); await tippe(e, s.text); for (let k = 0; k < 10 && S === s && !s.getan; k++) await pause(80); if (S !== s || s.getan) return; wert(); const f = s.el && s.el.isConnected && feld(s.el); if (f && glatt(v(f)) !== glatt(vor)) { if (!f.select) return; s.leeren = true; /* Suchfeld hat Buchstaben verschluckt: noch einmal ganz */ } await pause(250); } };
  const treffer = e => { if (!S || !S.el) return false; const p = e.composedPath(); if (p.includes(S.el)) return true; if (e.clientX == null || (!e.clientX && !e.clientY)) return false; const z = p[0]; if (z && z.nodeType === 1 && !z.contains(S.el) && !(S.el.parentElement?.parentElement || S.el).contains(z)) return false; /* ein Hinweis liegt darüber */ if (drin(e, S.el)) return true; /* knapp daneben zählt nur, wenn dort kein anderer Knopf ist, sonst drückt man den Nachbarn */ const n = z?.closest?.('button,a[href],input,select,textarea,[role=button],[role=tab],[role=option],[role^=menuitem]'); if (n && !n.contains(S.el)) return false; const r = flaeche(S.el), k = e.pointerType === 'touch' ? 10 : 3; return e.clientX > r.left - k && e.clientX < r.right + k && e.clientY > r.top - k && e.clientY < r.bottom + k; };
  const drin = (e, z) => { if (!z) return false; const r = flaeche(z); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
  const ART = { click: 'click', type: 'click', dbl: 'dblclick', right: 'contextmenu' };
  const beiZeiger = e => {
    if (!S || !S.el || S.getan || !e.isTrusted) return; const t = e.type; let ok = treffer(e); if (!ok && t === 'pointerdown' && S.at) { const f = finde(S.at, S.nth); if (f && f !== S.el) { S.el = f; ok = treffer(e); } }
    // Manche Listen wählen schon beim Drücken und rücken dann weiter: Loslassen und Klick gehören trotzdem noch dazu
    const weiter = S.unten && t !== 'pointerdown'; if (S.sperre && !ok && !weiter && !drin(e, S.zu)) { if (t === 'pointerdown') { S.unten = false; S.ab = 0; const v = S.frueher; S.umweg = S.do === 'click' && opt('hilft') != null && !!v && performance.now() < v.bis && e.clientX >= v.l[0] && e.clientX <= v.l[0] + v.l[2] && e.clientY >= v.l[1] && e.clientY <= v.l[1] + v.l[3]; } e.preventDefault(); e.stopImmediatePropagation(); if (t === 'click' && S.umweg) { S.umweg = false; S.selbst = true; BEFEHL.tue(); /* der Knopf ist eben erst weggerutscht: Die Brücke drückt ihn dort, wo er jetzt liegt */ return; } if (t === 'click') sag('daneben', { nr: S.nr, wo: [e.clientX, e.clientY] }); return; }
    if (S.do === 'drag') { if (t === 'pointerdown') S.gezogen = ok; if ((t === 'pointerup' || t === 'drop') && S.gezogen && drin(e, S.zu)) setTimeout(() => getan('abgelegt')); return; }
    if (t === 'pointerdown') { S.ab = ok ? 1 : 0; S.unten = ok; return; } if (t === 'pointercancel') { S.ab = 0; S.unten = false; return; }
    // Manche Menüs reagieren schon auf pointerdown und nehmen das Ziel weg, dann kommt nie ein click: nach dem Loslassen kurz warten
    if (t === 'pointerup') { if (S.ab && (S.do === 'click' || S.do === 'type')) { const s = S; setTimeout(() => { if (S === s && s.ab) klick(); }, 260); } return; }
    // Öffnet schon der erste Klick, gibt es keinen zweiten mehr: Doppelklick gilt dann als geschafft
    if (t === 'click' && S.do === 'dbl' && (ok || S.unten)) { const s = S, el = S.el, h = location.hash; setTimeout(() => { if (S === s && !s.getan && (!el.isConnected || location.hash !== h)) klick(); }, 500); return; }
    const soll = ART[S.do] || 'click'; if (t === soll && (ok || S.unten)) { klick(); return; } if (t === 'click' && !ok && !S.unten && soll !== 'none') sag('daneben', { nr: S.nr, wo: [e.clientX, e.clientY] });
  };
  const klick = () => { S.ab = 0; S.gedrueckt = true; if (S.do !== 'type') return getan('klick'); if (!S.text) return getan('klick'); if (S.tippen && opt('hilft') != null && !S.tippt) { S.tippt = true; const s = S; setTimeout(() => S === s && schreibe(s), 80); } };
  for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'drop']) addEventListener(t, e => { if (/^mouse/.test(t)) { if (S?.sperre && S.el && !S.getan && e.isTrusted && !S.unten && !treffer(e) && !drin(e, S.zu)) { e.preventDefault(); e.stopImmediatePropagation(); } } else beiZeiger(e); }, { capture: true, passive: false });
  addEventListener('input', () => { if (S && S.do === 'type' && !S.getan && S.el) setTimeout(() => S && S.do === 'type' && !S.getan && wert()); }, true);
  addEventListener('scroll', () => { alt = ''; }, { capture: true, passive: true });
  addEventListener('keydown', e => { if (S && S.do === 'key' && !S.getan && e.isTrusted) { const p = S.key.split('+'), k = p.pop(), m = n => p.includes(n); if (e.key.toLowerCase() === k.toLowerCase() && (e.ctrlKey || e.metaKey) === (m('Control') || m('Meta')) && e.shiftKey === m('Shift') && e.altKey === m('Alt')) getan('taste'); } }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && e.isTrusted) sag('esc'); }); // nur, wenn die Anwendung Escape nicht selbst gebraucht hat

  let rest = 0, gesetzt = 0, schrieb = 0, vorher = '', anfang = location.hash, gehUhr = 0, angefasst = false; for (const t of ['pointerdown', 'keydown']) addEventListener(t, e => { if (e.isTrusted) { angefasst = true; anfang = ''; } }, true);
  for (const n of ['pushState', 'replaceState']) { const f = history[n]; history[n] = function (...a) { if (a[2] != null) schrieb = performance.now(); return f.apply(this, a); }; }
  const verweis = h => { const a = document.createElement('a'); a.href = h; a.setAttribute('link', ''); a.hidden = true; document.body.append(a); a.click(); a.remove(); };
  const gehen = () => {
    gehUhr = 0; if (!wunsch) return; const n = performance.now(), h = location.hash;
    // Angekommen ist man auch dort, wohin die Anwendung selbst weiterleitet (#/documents -> #/drive, #/md/… -> #/drive/md/…)
    // oder wo sie beim Start mit genau dieser Adresse gelandet ist (anfang)
    const unter = h.startsWith(wunsch + '/') || h.startsWith(wunsch + '?'), nah = h === wunsch || anfang === wunsch && !angefasst || !!gesetzt && (unter || schrieb > gesetzt && h !== vorher);
    // Schreibt die Anwendung ihre Adresse selbst (schrieb > 0), auf genau diesen Schreibvorgang warten, sonst 1,2 s
    if (gesetzt && !angefasst && (schrieb ? (schrieb < gesetzt || n - schrieb < 300) && n - gesetzt < (unter ? 900 : 5000) : n - gesetzt < 1200)) { gehUhr = setTimeout(gehen, 120); return; }
    if (angefasst || (nah && (gesetzt || n - schrieb > 300)) || rest-- <= 0) { wunsch = null; anfang = ''; ort = location.hash; sag('ort', { hash: ort, fertig: true }); spaeter(); return; }
    if (!nah) { vorher = h; anfang = ''; verweis(wunsch); } gesetzt = n; gehUhr = setTimeout(gehen, 120);
  };
  // Ziehen: Zeiger und Maus, dazu dragstart/drop für Teile, die der Browser selbst zieht (draggable)
  const ziehe = async (e, x, y, zu) => {
    const r = zu.getBoundingClientRect(), u = r.left + r.width / 2, v = r.top + r.height / 2, o = (a, b, k) => ({ bubbles: true, cancelable: true, composed: true, view: window, clientX: a, clientY: b, screenX: a, screenY: b, button: 0, buttons: k }), nativ = e.closest('[draggable=true]'), dt = nativ && new DataTransfer();
    const PM = (z, n, a, b, k) => { z.dispatchEvent(new PointerEvent('pointer' + n, { ...o(a, b, k), pointerId: 1, isPrimary: true, pointerType: 'mouse' })); z.dispatchEvent(new MouseEvent('mouse' + n, o(a, b, k))); }, D = (z, n, a, b) => z.dispatchEvent(new DragEvent(n, { ...o(a, b, 1), dataTransfer: dt })), bei = (a, b) => document.elementFromPoint(a, b) || document.body;
    PM(e, 'down', x, y, 1); await pause(300); if (nativ) D(nativ, 'dragstart', x, y); let alt = null;
    for (let i = 1; i <= 14; i++) { const w = i / 14, a = x + (u - x) * w, b = y + (v - y) * w, z = bei(a, b); if (nativ) { if (z !== alt) { alt && D(alt, 'dragleave', a, b); D(z, 'dragenter', a, b); alt = z; } D(z, 'dragover', a, b); } else PM(z, 'move', a, b, 1); await pause(28); }
    await pause(160); const z = bei(u, v); if (nativ) { D(z, 'drop', u, v); D(nativ, 'dragend', u, v); } PM(z, 'up', u, v, 0);
  };
  // Schreibmarke an die Stelle des Klicks setzen, bei Doppelklick das Wort auswählen (nachgestellte Klicks tun das nicht von selbst)
  const marke = (f, x, y, wort) => { let n, o; const p = document.caretPositionFromPoint?.(x, y), r = !p && document.caretRangeFromPoint?.(x, y); if (p) { n = p.offsetNode; o = p.offset; } else if (r) { n = r.startContainer; o = r.startOffset; } if (!n || !f.contains(n)) return; const g = getSelection(); g.collapse(n, o); if (wort) { g.modify('move', 'backward', 'word'); g.modify('extend', 'forward', 'word'); } };
  let naechste = '', wartet = false;
  const BEFEHL = {
    schritt(d) { ende(); baue(); oben(); S = { ...d, do: d.do || 'click', los: performance.now(), ruhig: 0, blick: 0 }; ringAn = d.ring !== false; beob.observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-label', 'aria-expanded', 'data-state', 'disabled'] }); takt = setInterval(spaeter, 500); pruefe(); if (!bild) schleife(); },
    ring(d) { ringAn = d.an !== false; if (!kasten) baue(); kasten.classList.toggle('dunkel', !!d.dunkel); if (/^#[0-9a-f]{3,8}$/i.test(d.farbe || '')) for (const k of [kasten, ziel2]) k.style.setProperty('--c', d.farbe); if (ringAn && S) { oben(); S.el && zeige(S.el); } },
    // Nicht location.hash setzen: der Router dieser Anwendung hält fremde Adresswechsel an (history.go(-1)) und schreibt dann selbst. Unter Last
    // überholen sich beide, danach zeigt die Ansicht A und die Adresse B (gemessen). Ein Klick auf einen echten Verweis geht den normalen Weg.
    geh(d) { if (typeof d.hash !== 'string' || d.hash[0] !== '#') throw new Error('nur Adressen mit #'); if (wunsch === d.hash) return; /* schon unterwegs */ if (wunsch && wunsch !== d.hash) { const h = d.hash; naechste = h; if (!wartet) { wartet = true; (function w() { if (wunsch) return setTimeout(w, 80); wartet = false; BEFEHL.geh({ hash: naechste }); })(); } return; } wunsch = d.hash; rest = 4; gesetzt = 0; angefasst = false; if (!gehUhr) gehen(); },
    lage(d) { const e = finde(d.at, d.nth); sag('lage', { frage: d.frage, da: !!e, gibt: !!e || !!alle(d.at).at(d.nth ?? 0), lage: e ? lage(e) : null, sicht: sicht() }); },
    // Zeiger über ein Element halten: manche Knöpfe gibt es erst, wenn man über der Zeile ist
    ueber(d) { const g = finde(d.at, d.nth) || alle(d.at).at(d.nth ?? 0); if (!g) return; zeige(g); const [x, y] = mitte(g), i = document.elementFromPoint(x, y), e = i && (g.contains(i) || i.contains(g)) ? i : g, o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y }; for (const n of ['pointerover', 'pointerenter', 'pointermove']) e.dispatchEvent(new PointerEvent(n, { ...o, pointerType: 'mouse', isPrimary: true })); for (const n of ['mouseover', 'mouseenter', 'mousemove']) e.dispatchEvent(new MouseEvent(n, o)); },
    // Warten, bis sich die Seite eine Weile nicht mehr umbaut, höchstens d.ms
    still(d) { const los = performance.now(); let um = los; const mo = new MutationObserver(() => { um = performance.now(); }); mo.observe(document, { subtree: true, childList: true, characterData: true }); (function pr() { const n = performance.now(); if (n - um > (d.ruhig || 350) || n - los > (d.ms || 2500)) { mo.disconnect(); sag('still', { frage: d.frage }); } else setTimeout(pr, 60); })(); },
    // Beim Umschalten fragt die Anwendung erst nach einer Größenänderung neu nach
    geraet(d) { if (!grob || maus === (d.maus !== false)) return; maus = d.maus !== false; document.documentElement.style.fontSize = maus ? '16px' : ''; dispatchEvent(new Event('resize')); },
    ruhe(d) { ruht = !!d.an; if (!ruht) spaeter(); },
    stopp() { ende(); },
    async tue() { // die Brücke macht den Schritt selbst (Prüfläufe, „Zeig es mir“)
      if (opt('hilft') == null) throw new Error('data-hilft fehlt'); const s = S; if (!s || !s.el) throw new Error('kein Ziel'); if (s.laeuft || s.getan) return; s.laeuft = true; const g = s.el, [x, y] = mitte(g), innen = document.elementFromPoint(x, y), e = innen && (g.contains(innen) || s.pos && innen.contains(g)) ? innen : g, o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: s.do === 'right' ? 2 : 0 }, P = n => e.dispatchEvent(new PointerEvent(n, { ...o, pointerId: 1, isPrimary: true, pointerType: 'mouse' })), M = n => e.dispatchEvent(new MouseEvent(n, o));
      if (s.do === 'key') { const p = s.key.split('+'), k = p.pop(); (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: p.includes('Control'), shiftKey: p.includes('Shift'), altKey: p.includes('Alt'), metaKey: p.includes('Meta'), bubbles: true, cancelable: true, composed: true })); return getan('hilfe'); }
      if (s.do === 'drag' && s.zu) { await ziehe(e, x, y, s.zu); if (S === s) getan('hilfe'); return; }
      P('pointerover'); P('pointermove'); P('pointerdown'); M('mousedown'); const f = feld(e); (f && f.contains(e) ? f : e.closest('button,a,[tabindex]'))?.focus?.(); if (f?.isContentEditable && f.contains(e)) marke(f, x, y, s.do === 'dbl'); P('pointerup'); M('mouseup'); if (s.do === 'right') M('contextmenu'); else M('click'); if (s.do === 'dbl') { M('click'); M('dblclick'); }
      if (s.do === 'type' && s.text) { s.gedrueckt = true; await schreibe(s); if (S === s) wert(); } else if (S === s) getan(s.selbst ? 'klick' : 'hilfe');
    },
  };
  window.LiveBruecke = Object.freeze({ alle, finde, setzEin, verbunden: () => !!port, dicht }); // nur zum Nachsehen, steuert nichts
})();
