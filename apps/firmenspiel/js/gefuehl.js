// Übergang und Rückmeldung an einer Stelle: V.gefuehl(art) für Ton und Beben, V.tor für den Weg in eine Welt und zurück. Die Töne selbst stehen in js/engine/ton.js.
// Zwei Regeln: Die Tür hält nie etwas auf, sie liegt nur über dem Umbau. Und wer wenig Bewegung möchte, bekommt eine kurze Blende statt einer Fahrt.
{
  const S = V.S, U = V.ui, el = V.el, A = V.arbeit, body = document.body, ruhig = matchMedia('(prefers-reduced-motion:reduce)');
  const GANG = 'cubic-bezier(.32,.72,0,1)', FAHRT = 420, HEIM = 340, titel = () => body.classList.contains('title'), klemm = (x, a, b) => Math.max(a, Math.min(b, x));
  const warte = ms => new Promise(r => setTimeout(r, ms)), bilder = n => new Promise(ja => { let k = n; const f = () => --k < 1 ? ja() : requestAnimationFrame(f); requestAnimationFrame(f); setTimeout(ja, 120); }); // in einem verborgenen Fenster kommt kein neues Bild, dann zählt die Uhr

  // ---------- Rückmeldung ----------
  V.gefuehl = art => V.Sound?.gefuehl?.(art);
  // Hat man es selbst gerade angestoßen, etwa mit „Rückgängig“, klopft niemand an
  const selbst = () => /^(click|submit|key)/.test(window.event?.type || '');
  // Nur Bild und Bewegung an der Fragekarte, die schon dasteht (js/arbeit.js). Die Klasse geht von selbst wieder
  const karte = (l, art, k, ms) => setTimeout(() => { for (const f of document.querySelectorAll(`.fk[data-art=${art}]`)) if (f.checkVisibility() && (art !== 'fragt' || f.querySelector('.fk-f')?.textContent === l.r.frag?.text)) { f.classList.remove(k); void f.offsetWidth; f.classList.add(k); if (ms) setTimeout(() => f.classList.remove(k), ms); } }, 0);
  A.auf((was, l) => {
    if (was === 'tipp' || !l?.vonDir) return;
    if (was === 'neu') V.gefuehl('auftrag');
    else if (was === 'frage') { if (!selbst()) V.gefuehl('frage'); karte(l, 'fragt', 'gf-hebt', 400); }
    else if (was === 'antwort') { V.gefuehl(l.ja ? 'ja' : 'nein'); if (l.ja) karte(l, 'ja', 'gf-ja'); }
    else if (was === 'fertig' && !l.ohne) V.gefuehl('fertig');
  });
  A.grund = (A.grund || 0) + 1; // zählt nicht als Zuschauer

  // ---------- Die Tür ----------
  // Welches Bild wurde angetippt, und wo lag es? Das Blatt schließt oft, bevor die Tür aufgeht. Dann gilt die gemerkte Stelle
  let tipp = null, offen = null, heimUhr = 0;
  const stelle = e => { const r = e?.isConnected && e.getBoundingClientRect(); return r && r.width > 20 && r.height > 20 ? { x: r.left, y: r.top, b: r.width, h: r.height } : null; };
  document.addEventListener('click', e => { const l = e.target.closest?.('label[for^="sichtwahl-"]'), m = l?.querySelector('img'), r = stelle(m); if (r) tipp = { id: l.htmlFor.slice(10), t: performance.now(), r, src: m.currentSrc || m.src }; }, true);
  const def = id => V.sicht.alle().find(d => d.id === id), adresse = x => !x ? '' : typeof x === 'string' ? x : x.currentSrc || x.src || '', bild = (id, form) => { const f = V.sicht.bild; return adresse(f ? f(id, form) : form ? '' : def(id)?.bild); };
  const foto = (src, cls) => { const m = el('img', cls); m.alt = ''; m.decoding = 'async'; m.draggable = false; m.onerror = () => m.remove(); m.src = src; return m; };

  // Vom Bild zum ganzen Schirm, nur mit Verschieben und Vergrößern. So läuft die Fahrt weiter, auch wenn der Umbau darunter gerade alles braucht.
  // Außen ein Rahmen, der wächst, innen das Bild, das dagegenhält. Der Rahmen ragt am Ende etwas über den Schirm, dort liegen die runden Ecken
  const fahrt = (rahmen, m, r) => {
    const W = innerWidth, H = innerHeight, rund = 20 * W / r.b, hoch = 20 * H / r.h, mx = Math.ceil(rund * .32), my = Math.ceil(hoch * .32), OW = W + 2 * mx, OH = H + 2 * my, S = Math.max(OW, OH), N = 24, a = [], b = [];
    rahmen.style.cssText = `left:${-mx}px;top:${-my}px;width:${OW}px;height:${OH}px;border-radius:${(20 * OW / r.b).toFixed(1)}px/${(20 * OH / r.h).toFixed(1)}px`; m.style.cssText = `left:0;top:0;width:${S}px;height:${S}px`;
    // Das Bild der Kachel ist quadratisch zugeschnitten (object-fit), ihr kurzes Maß füllt sie
    const q = Math.max(r.b, r.h), qx = r.x + (r.b - q) / 2, qy = r.y + (r.h - q) / 2, zx = (W - S) / 2, zy = (H - S) / 2, z = (u, v, p) => u + (v - u) * p;
    for (let i = 0; i <= N; i++) { const p = i / N, x = z(r.x, -mx, p), y = z(r.y, -my, p), sx = z(r.b, OW, p) / OW, sy = z(r.h, OH, p) / OH, d = z(q, S, p); a.push({ transform: `translate(${(x + mx).toFixed(2)}px,${(y + my).toFixed(2)}px) scale(${sx.toFixed(5)},${sy.toFixed(5)})` }); b.push({ transform: `translate(${((z(qx, zx, p) - x) / sx).toFixed(2)}px,${((z(qy, zy, p) - y) / sy).toFixed(2)}px) scale(${(d / S / sx).toFixed(5)},${(d / S / sy).toFixed(5)})` }); }
    return (ms, zurueck) => { for (const [e, k] of [[rahmen, a], [m, b]]) e.animate(k, { duration: ms, easing: GANG, fill: 'both', direction: zurueck ? 'reverse' : 'normal' }); };
  };
  const weg = t => { if (offen === t) offen = null; for (const u of t.uhren) clearTimeout(u); t.e.remove(); };
  const huelle = cls => { const e = el('div', 'tor ' + cls), t = { e, uhren: [], t0: performance.now() }; e.setAttribute('aria-hidden', 'true'); offen && weg(offen); offen = t; return t; }; // es gibt immer nur eine

  V.tor = {
    get offen() { return !!offen; },
    // Hinein. von: das angetippte Bild. still: über die Stimme, dann ohne Fahrt. Rückgabe { vorsprung, wenn(zusage) } oder null, wenn hier keine Tür hingehört
    auf(id, von, still) {
      if (titel() || !V.sicht.an || document.hidden || still && id === V.sicht.an) return null; const d = def(id); if (!d) return null;
      const alt = tipp && tipp.id === id && performance.now() - tipp.t < 1500 ? tipp : null, r = still ? null : stelle(von) || alt?.r, src = adresse(von) || alt?.src || bild(id, ''), quer = innerWidth > innerHeight; tipp = null;
      const t = huelle(still ? 'tor-still' : ''), e = t.e, rahmen = el('div', 'tor-rahmen'), m = src && foto(src, 'tor-bild'), ganz = still ? '' : bild(id, quer ? 'quer' : 'hoch'), ruhe = ruhig.matches; if (m) rahmen.append(m); e.append(rahmen);
      let gross = null; if (ganz && ganz !== src) { gross = foto(ganz, 'tor-ganz'); e.append(gross); }
      if (!still) { const w = el('div', 'tor-wort'), s = el('span', '', V.sicht.satz?.(id) || d.satz || ''), g = el('span', 'tor-gleich', 'Gleich da.'); g.hidden = true; w.append(el('b', '', d.name), s, g); e.append(w); t.uhren.push(setTimeout(() => { g.hidden = false; }, 1200)); }
      body.append(e); const f = r && m && !ruhe ? fahrt(rahmen, m, { x: r.x + r.b * .02, y: r.y + r.h * .02, b: r.b * .96, h: r.h * .96 }) : null; // .96: die Kachel gibt nach
      if (f) f(FAHRT); else e.classList.add('tor-blende');
      if (gross) { const ein = () => { if (gross.isConnected) gross.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: f ? Math.max(0, 260 - (performance.now() - t.t0)) : 0, fill: 'both' }); }; gross.complete && gross.naturalWidth ? ein() : gross.addEventListener('load', ein, { once: true }); }
      if (!still) V.gefuehl('hinein');
      let auf = false; const oeffne = () => { if (auf) return; auf = true; e.classList.add('geht'); t.uhren.push(setTimeout(() => weg(t), ruhe ? 120 : 160)); }; t.uhren.push(setTimeout(oeffne, 6000));
      return { vorsprung: bilder(2), async wenn(p) { try { await p; if (offen !== t) return; await V.drei?.offen?.fertig; await bilder(2); await warte((f ? FAHRT : 120) - (performance.now() - t.t0)); } catch (x) { console.error(x); } finally { oeffne(); } } };
    },
    // Zurück zu den Welten: Das Bild der Welt schrumpft in seine Kachel. nach: das Bildelement dort. Tippen kann man sofort, das Bild fängt nichts ab
    zu(id, nach) {
      if (titel() || document.hidden || performance.now() - heimUhr < 500) return; heimUhr = performance.now(); V.gefuehl('heraus');
      const r = stelle(nach), src = adresse(nach) || bild(id, ''); if (!src || ruhig.matches) return; const t = huelle('tor-heim'), rahmen = el('div', 'tor-rahmen'), m = foto(src, 'tor-bild'); rahmen.append(m); t.e.append(rahmen); body.append(t.e);
      const da = r && r.x + r.b > 0 && r.x < innerWidth && r.y + r.h > 0 && r.y < innerHeight, ende = da ? 80 + HEIM : 80; if (da) { const f = fahrt(rahmen, m, r); f(1, false); t.uhren.push(setTimeout(() => f(HEIM, true), 80)); }
      t.uhren.push(setTimeout(() => t.e.classList.add('geht'), ende), setTimeout(() => weg(t), ende + 130));
    },
  };
  // „Welten“ öffnet sich an vielen Stellen. Der Weg zurück hängt deshalb am Blatt selbst, sobald alle Skripte da sind
  addEventListener('DOMContentLoaded', () => {
    const R = V.sicht, blatt = R?.blatt; if (!blatt) return;
    R.blatt = (...x) => { const vor = U.view, r = blatt(...x); if (vor !== 'sicht' && U.view === 'sicht' && !titel()) requestAnimationFrame(() => { if (U.view === 'sicht') V.tor.zu(R.an, R.kachel?.(R.an) || document.querySelector(`label[for="sichtwahl-${R.an}"] img`)); }); return r; };
  });
}
