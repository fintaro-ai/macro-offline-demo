// Navigation wie in Macro: links die Seitenleiste, am Handy die schwebende Leiste unten. Jeder Bereich von Macro ist hier eine Abteilung.
// Dazu die Schilder über der Stadt und die Benachrichtigungen, in denen alles zusammenläuft, was gerade auf dich wartet.
{
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, T = V.talk, el = V.el, ic = U.ic, btn = U.btn, body = document.body, vor = id => V.people[id].name.split(' ')[0];
  const knopf = {}, unten = {}, schild = {}; let zeit = 0, zahlAlt = '';

  const geh = id => { V.sfx.start(); V.sfx.tap(); if (V.weg.film) V.weg.frei(); T.open(id); };
  // „Start“: in der Firma der Blick auf alles, ohne 3D die Startseite. Der Stand bleibt
  const start = () => { V.sfx.start(); V.sfx.tap(); if (V.weg.film) V.weg.frei(); U.close(); V.w ? V.w.overview() : V.start(); L.neu(); };
  // Ansichten ohne Firma dahinter und schmale Fenster zeigen links nur wenige Wege, dafür immer mit Wort. Die Bereiche stehen dort hinter „Alle Bereiche“
  const ohne = () => { const d = V.sicht?.def; return !!d?.gruppe && d.gruppe !== 'welt' || V.sicht?.an === 'bruecke'; }, breit = () => { const o = ohne(); body.classList.toggle('welt', !o); body.classList.toggle('kurz', o || body.classList.contains('rail')); };
  // Was wartet: Bitten der Leute, Tickets und Rückfragen der KI-Kollegen
  const bitten = () => Object.keys(V.game.orders).filter(id => !(V.weg.an && V.weg.schritt.haus === id)), fragen = () => S.agents.filter(a => V.game.run(a).st === 'block'), tickets = () => V.alarm.offen(), ja = () => V.arbeit?.fragen() || []; // ja: Luma, Kiwi und die anderen warten auf ein Ja
  const ruf = {}; const zahl = id => (V.game.orders[id] ? 1 : 0) + tickets().filter(z => !z.live && z.haus === id).length, alle = () => bitten().length + tickets().length + fragen().length + V.runde.offen.length + ja().length + (V.weg.an ? 1 : 0);

  const L = V.leiste = {
    init() {
      const z = (id, i, name, sub, f) => { const b = btn('', 'lz', f), n = el('i', 'nr'); n.hidden = true; b.id = 'l-' + id; b.append(ic(i), el('b', '', name)); if (sub) b.append(el('small', '', sub)); b.append(n); b.setAttribute('aria-label', name + (sub ? ', ' + sub : '')); b.title = name + (sub ? ' · ' + sub : ''); return { b, n, text: name + (sub ? ', ' + sub : '') }; };
      const w = $('l-liste'), such = z('suche', 'suche', 'Suche', '', () => { V.sfx.start(); U.view === 'katalog' ? U.close() : U.katalog(); }), home = z('uebersicht', 'home', 'Start', '', start), meld = z('meldungen', 'bell', 'Wartet auf dich', '', () => { V.sfx.start(); U.view === 'melden' ? U.close() : L.melden(); });
      knopf.suche = such; knopf.start = home; knopf.melden = meld; const auf = (v, f) => () => { V.sfx.start(); U.view === v ? U.close() : f(); }; knopf.alle = z('alle', 'hoch', 'Alle Bereiche', '', auf('mehr', () => L.mehr())); knopf.sicht = z('sicht', 'sicht', 'Ansicht wechseln', '', auf('sicht', () => V.sicht.blatt())); w.append(such.b, home.b, meld.b, knopf.alle.b, knopf.sicht.b, el('i', 'strich'));
      for (const id of V.reihe) { const h = G.house(id), k = knopf[id] = z(id, id, h.app, h.kurz, () => geh(id)); k.b.style.setProperty('--h', h.color); k.b.classList.add('ber'); w.append(k.b); } $('l-start').onclick = start;
      // Handy: vier Wege, jeder mit Zeichen und Wort, und in der Mitte KIRA. Reden ist der Hauptweg
      const u = $('unten'), pille = el('div', 'up'), r = (id, i, wort, name, f) => { const b = btn('', '', f), n = el('i', 'nr'), t = el('span', '', wort); n.hidden = true; b.id = 'u-' + id; b.append(ic(i), t, n); b.setAttribute('aria-label', name); unten[id] = { b, n, t, text: name }; return b; }, e = G.house(V.reihe[0]);
      pille.append(r('melden', 'bell', 'Wartet', 'Wartet auf dich', () => { V.sfx.start(); L.melden(); }), r(e.id, e.id, e.app, `${e.app}, ${e.name}`, () => geh(e.id)), r('mehr', 'hoch', 'Bereiche', 'Alle Bereiche', () => { V.sfx.start(); L.mehr(); }));
      const s = r('suche', 'suche', 'Suche', 'Suche', () => { V.sfx.start(); U.katalog(); }), kira = V.rede?.knopf?.({ text: 'Reden' }); s.className = 'us'; if (kira) kira.id = 'u-kira'; u.append(pille, ...(kira ? [kira] : []), s);
      for (const id of ['server', 'empfang', ...V.reihe]) { const h = G.house(id), b = schild[id] = btn('', 'schild', () => { V.sfx.start(); if (V.weg.film) V.weg.frei(); T.open(id); }), t = el('span'), n = el('i', 'nr'); n.hidden = true; b.tabIndex = -1; b.style.setProperty('--h', h?.color || (id === 'server' ? '#ff9f0a' : '#3b7fd0')); t.append(el('b', '', h ? h.app : id === 'server' ? 'KIRA' : 'Empfang'), el('small', '', h ? h.name : id === 'server' ? 'Dein KI-Server' : 'Hier geht es los')); b.append(ic(h ? id : id === 'server' ? 'kira' : 'home'), t, n); b.unter = t.lastChild; b.setAttribute('aria-label', h ? `${h.app}, ${h.name}` : id === 'server' ? 'KIRA, dein KI-Server' : 'Empfang'); b.hidden = true; b.an = false; b.nr = n; $('pins').append(b); }
      let hoch = 0; new ResizeObserver(() => { const h = $('dock').offsetHeight; if (Math.abs(h - hoch) > 6) { hoch = h; if (!U.view) U.fit(); } }).observe($('dock'));
      L.neu();
    },
    // Namen der Bereiche nach einem Wechsel der Firma
    namen() {
      const w = $('l-liste'), p = $('unten').querySelector('.up'); if (!w || !p) return;
      for (const id of V.reihe) { const h = G.house(id), k = knopf[id], s = schild[id]; k.b.querySelector('small').textContent = h.kurz; k.text = `${h.app}, ${h.kurz}`; k.b.title = `${h.app} · ${h.kurz}`; k.b.style.setProperty('--h', h.color); w.append(k.b); s.style.setProperty('--h', h.color); s.unter.textContent = h.name; if (unten[id]) { unten[id].text = `${h.app}, ${h.name}`; unten[id].t.textContent = h.app; } } L.neu();
    },
    breit, neu() { // Zahlen, aktiver Bereich und Ziel des Auftrags
      body.classList.toggle('weg', !!V.weg.an); breit(); V.sicht?.neu(); if (!knopf.suche) return; const ziel = V.weg.an ? V.weg.schritt.haus : null, at = T.at, set = (k, n, an, z) => { if (!k) return; const t = n > 99 ? '99+' : n ? String(n) : ''; if (k.n.textContent !== t) k.n.textContent = t; k.n.hidden = !n; k.b.classList.toggle('an', !!an); k.b.classList.toggle('ziel', !!z); k.b.setAttribute('aria-label', k.text + (n ? `, ${n} offen` : '') + (z ? ', hier geht dein Auftrag weiter' : '')); an ? k.b.setAttribute('aria-current', 'true') : k.b.removeAttribute('aria-current'); };
      for (const id of V.reihe) { const n = id === ziel ? 1 : zahl(id); set(knopf[id], n, at === id, id === ziel); set(unten[id], n, at === id, id === ziel); } const m = alle(); set(knopf.melden, m, U.view === 'melden'); set(unten.melden, m, U.view === 'melden'); set(knopf.suche, 0, U.view === 'katalog'); set(knopf.start, 0, !U.view && !!V.w); set(knopf.alle, 0, U.view === 'mehr'); set(knopf.sicht, 0, U.view === 'sicht'); const rest = ziel && !unten[ziel]; set(unten.mehr, 0, U.view === 'mehr', rest);
      for (const id in schild) { const b = schild[id], n = id === ziel ? 0 : zahl(id), fertig = V.auftrag.findIndex(a => a.haus === id); b.classList.toggle('ziel', id === ziel); b.classList.toggle('fertig', V.weg.an && fertig >= 0 && fertig < S.weg); b.nr.textContent = n || ''; b.nr.hidden = !n; const o = V.game.orders[id], a = tickets().find(z => !z.live && z.haus === id), h = G.house(id), t = id === ziel ? V.weg.schritt.titel : a ? (a.art === 'stumm' ? 'Mikrofon ist aus' : 'Bildschirm nicht geteilt') : o && h ? `${vor(h.head)} braucht dich` : h ? h.name : id === 'server' ? 'Dein KI-Server' : 'Hier geht es los'; b.classList.toggle('ruft', !!n); if (b.unter.textContent !== t) { b.unter.textContent = t; b.weite = undefined; } ruf[id] = id === ziel ? 1 : n ? .55 : 0; } if (V.w) V.w.ruf = ruf; const ag = S.agents.length; $('n-team').textContent = ag || ''; $('b-team').classList.toggle('an', U.view === 'team'); $('b-report').classList.toggle('an', U.view === 'report'); $('b-menu').classList.toggle('an', U.view === 'menu');
    },

    // Die Frage eines KI-Kollegen als Blatt, dieselbe Karte wie in jeder Ansicht
    frage(id) { const k = V.arbeit.von(id), l = V.arbeit.lauf(id); if (!l) return; let f, uhr; U.open('frage', k.farbe, b => { f = V.arbeit.frage(id); b.append(f.el); uhr = setInterval(() => { if (!f.art) U.close(); }, 700); }, { title: `${k.name} fragt dich`, sub: l.r.titel, leave: () => clearInterval(uhr) }); }, // beantwortet und die Frist zum Zurücknehmen vorbei: Blatt zu

    // Alles, was gerade wartet, an einer Stelle
    melden() {
      U.open('melden', '#3b7fd0', b => {
        const l = el('div', 'list'), z = (i, c, t, s, f, id) => { const r = btn('', 'ag', () => { V.sfx.tap(); f(); }), h = el('span', 'hi'), x = el('span'); h.style.setProperty('--c', c); h.append(ic(i)); x.append(el('b', '', t), el('span', 's', s)); r.append(h, x, el('span')); if (id) r.id = id; return r; };
        for (const f of ja()) { const k = V.arbeit.von(f.wer); l.append(z('bot', k.farbe, f.r.frag.text, `${k.name}, ${f.r.titel}`, () => L.frage(f.wer))); }
        if (V.weg.an) { const a = V.weg.schritt, h = G.house(a.haus); l.append(z(a.haus, h.color, `Dein Auftrag: ${a.titel}`, `${h.app}, Schritt ${S.weg + 1} von ${V.auftrag.length}`, () => V.weg.hin(), 'm-auftrag')); }
        for (const id of bitten()) { const h = G.house(id); l.append(z(id, h.color, `${vor(h.head)}: ${V.game.orders[id].text}`, `${h.app}, ${h.name}`, () => T.open(id))); }
        for (const t of tickets()) l.append(z('alarm', '#c0392b', V.alarm.satz(t), `Ticket ${t.nr}`, () => V.alarm.zettel(t))); for (const a of fragen()) l.append(z('bot', '#a64a00', `${a.name} hat eine Rückfrage`, 'KI-Kollege wartet auf deine Entscheidung', () => U.desk()));
        // Entscheidungen der Morgenrunde: höchstens drei auf einmal, Wichtiges zuerst
        const offen = [...V.runde.offen].sort((p, q) => q.risiko - p.risiko); for (const e of offen.slice(0, 3)) { const h = G.house(e.haus), r = z(e.haus, h.color, e.titel, `${vor(e.von)} fragt${e.risiko === 3 ? ', bitte genau ansehen' : ''}`, () => L.entscheide(e)); l.append(r); } if (offen.length > 3) l.append(el('p', 'small', `Danach ${offen.length === 4 ? 'wartet noch eine Entscheidung' : `warten noch ${offen.length - 3} Entscheidungen`}.`));
        if (!l.children.length) l.append(el('p', 'quote', 'Alles erledigt. Sobald jemand etwas von dir braucht, steht es hier.')); b.append(l, btn('Dein Status und alle Tickets', 'btn alt', () => V.alarm.oeffne()));
      }, { title: 'Wartet auf dich', sub: 'Das braucht heute dein Ja oder deinen Rat' }); L.neu();
    },
    // Eine Entscheidung ansehen und treffen. Kritisches nur durch Halten, damit nichts aus Versehen hinausgeht
    entscheide(e) {
      const R = V.runde, p = V.people[e.von], h = G.house(e.haus);
      U.open('entscheidung', h.color, b => {
        const kopf = el('div', 'ent'), t = el('div'), kn = el('div', 'entk'), los = was => { const r = R.entscheide(e, was); if (!r) return; r.klug ? V.sfx.ok() : V.sfx.tap(); fertig(r); };
        t.append(el('b', '', e.titel), el('span', 'small', `${V.arten[e.art]} · ${h.app}`)); kopf.append(U.face(e.von), t); b.append(kopf, el('p', 'quote', e.text));
        const ja = btn(e.risiko === 3 ? 'Halten für „Passt“' : 'Passt', 'btn', ev => { if (e.risiko < 3 || ja.dataset.frag && !ev.detail) return los('passt'); if (ev.detail) U.toast('Halte den Knopf kurz gedrückt. So geht nichts aus Versehen hinaus.'); else { ja.dataset.frag = 1; ja.textContent = 'Wirklich? Noch einmal drücken'; } }); ja.id = 'ent-ja';
        if (e.risiko === 3) { let u = 0; const an = ev => { if (ev.type === 'keydown' && (ev.key !== ' ' && ev.key !== 'Enter' || ev.repeat)) return; ev.preventDefault(); ja.classList.add('haelt'); clearTimeout(u); u = setTimeout(() => los('passt'), 1100); }, aus = () => { clearTimeout(u); ja.classList.remove('haelt'); }; for (const n of ['pointerdown', 'keydown']) ja.addEventListener(n, an); for (const n of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) ja.addEventListener(n, aus); }
        const nein = btn('So nicht', 'btn alt', () => los('aendern')); nein.id = 'ent-nein'; const jn = el('div', 'janein'); nein.classList.add('nein'); ja.classList.add('ja'); jn.append(nein, ja); kn.append(jn); if (R.darfWeiter(e)) { const w = btn(`An ${vor(e.an)} weitergeben`, 'btn alt', () => los('weiter')); w.id = 'ent-weiter'; kn.append(w); } b.append(kn);
        const fertig = r => {
          const f = V.byId[e.zeig], n = [...R.offen].sort((p, q) => q.risiko - p.risiko)[0]; b.replaceChildren(kopf, el('p', 'quote', r.folge), el('p', '', `${r.klug ? 'Gut entschieden.' : 'Geht auch anders.'} ${e.grund}`)); const k = el('div', 'entk'); b.append(k); if (e.stand !== 'da') b.append(el('p', 'small', e.stand === 'bau' ? 'In Macro wird das gerade gebaut.' : 'In Macro ist das noch nicht ganz so weit, es ist geplant.'));
          k.append(n ? btn('Nächste Entscheidung', 'btn', () => L.entscheide(n)) : btn('Fertig für heute', 'btn', () => U.close())); if (f && e.stand === 'da') k.append(btn('So geht das in Macro', 'btn alt', () => { U.close(); V.game.play(f); })); k.append(btn('Rückgängig', 'btn alt', () => { R.zurueck(e); L.entscheide(e); })); k.firstChild.focus({ preventScroll: true }); L.neu();
        };
      }, { title: p.name, sub: p.role });
    },
    // Handy: alle Bereiche als Kacheln, darunter was das Spiel sonst noch kann
    mehr() {
      U.open('mehr', '#3b7fd0', b => {
        const g = el('div', 'kacheln'), k = (i, c, t, s, f, n, ziel) => { const x = btn('', 'kachel' + (ziel ? ' ziel' : ''), () => { V.sfx.tap(); f(); }), h = el('span', 'hi'), m = el('span'); h.style.setProperty('--c', c); h.append(ic(i)); m.append(el('b', '', t), el('small', '', s)); x.append(h, m); if (n) x.append(el('i', 'nr', String(n))); return x; }, ziel = V.weg.an ? V.weg.schritt.haus : null;
        g.append(...V.reihe.map(id => { const h = G.house(id); return k(id, h.color, h.app, h.kurz, () => T.open(id), id === ziel ? 1 : zahl(id), id === ziel); }), k('kira', '#ff9f0a', 'KIRA fragen', 'KI-Server', () => T.open('server')));
        const a = el('div', 'kacheln'), zu = f => () => { U.close(); f(); }; a.append(k('sicht', '#3b7fd0', 'Ansicht', V.sicht.def?.name || '', () => V.sicht.blatt()), k('firma', '#b3541e', 'Firma', V.firmen.jetzt.name, () => V.firmen.blatt()), k('home', '#4d4d52', V.w ? 'Übersicht' : 'Startseite', V.w ? 'Ganze Firma' : 'Dein Stand bleibt', start), k('suche', '#3b7fd0', 'Suche', 'Alle Funktionen', () => U.katalog()), k('bot', '#4757b8', 'KI-Kollegen', S.agents.length ? `${S.agents.length} im Team` : 'Einstellen', () => U.team()), k('duell', '#b3541e', 'Duell', 'Gegen andere', zu(() => $('b-duell').click())), ...(V.w ? [k('flug', '#2f72c4', 'Fliegen', 'Selbst steuern', zu(() => $('b-flug').click()))] : []), k('stand', '#1f7a35', 'Dein Stand', `${G.count()} von ${V.fns.length}`, () => U.report()), k('menu', '#4d4d52', 'Menü', 'Ton, Grafik, Hilfe', () => U.menu())); b.append(g, el('h3', '', 'Im Spiel'), a);
      }, { title: 'Alle Bereiche', sub: 'Jeder Bereich von Macro ist hier eine Abteilung' }); L.neu();
    },

    // Schilder: ein Name je Plattform, immer lesbar. Überschneiden sich zwei, bleibt das wichtigere stehen.
    tick(d) { if ((zeit -= d) > 0) return; zeit = .4; const z = alle() + '|' + V.reihe.map(zahl).join('') + S.weg + U.view + T.at; if (z !== zahlAlt) { zahlAlt = z; L.neu(); } },
    nah: W => !!W.focused && W.cur.dist < W.fit(24, 22) || W.cur.dist < W.fit(26, 24),
    zeige(W) {
      const zu = body.classList.contains('title'), nah = !!W.focused && W.cur.dist < W.fit(24, 22), handy = W.w < 760, weg = zu || nah || handy && !!U.view, a = W.cur.yaw, fx = Math.sin(a) * 6.6, fz = Math.cos(a) * 6.6, liste = [];
      for (const id in schild) { const b = schild[id], p = V.place[id]; if (weg) { b.hidden = true; continue; } const srv = id === 'server', q = W.project(p.x + fx, p.y - .3, p.z + fz); b.hidden = false; if (b.weite === undefined || b.weit !== handy) { b.weit = handy; b.weite = b.offsetWidth; b.hoehe = b.offsetHeight; } const m = b.weite / 2 + 4, out = !q.on || q.x < W.inset.l - m + 30 || q.x > W.w - W.inset.r + m - 30 || q.y < 50 || q.y > W.hh - W.inset.b - 20; if (!out) { const lo = W.inset.l + m, hi = W.w - W.inset.r - m; q.x = Math.min(hi, Math.max(lo, q.x)); } if (!out) liste.push({ b, x: q.x, y: q.y, v: (b.classList.contains('ziel') ? 1e6 : b.classList.contains('ruft') ? 5e5 : srv ? 1e5 : 0) + q.y }); else b.classList.remove('da'); if (!out) b.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; }
      if (weg) return; liste.sort((p, q) => q.v - p.v); const da = []; for (const s of liste) { const w = s.b.weite / 2 - (s.b.an ? 6 : 0), h = s.b.hoehe - (s.b.an ? 6 : 0), frei = !da.some(o => Math.abs(o.x - s.x) < o.w + w && s.y < o.y + o.h && o.y < s.y + h); if (frei) da.push({ x: s.x, y: s.y, w, h }); if (s.b.an !== frei) { s.b.an = frei; } s.b.classList.toggle('da', frei); }
    },
  };
}
