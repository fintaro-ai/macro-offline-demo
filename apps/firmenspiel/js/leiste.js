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
  // Was wartet, einmal für alle Ansichten: { key, art, w: wie eilig, wer, von, haus, was, titel, text, heikel, uebung } und je nach Art e (Morgenrunde), o (Bitte), a (Rückfrage), ki (KI-Kollege), z (Meldung)
  // uebung: gehört zum Lernen und eilt nicht. Es steht im Blatt unter „Zum Üben“ und zählt nicht mit, sonst nennt die Glocke andere Zahlen als die Welten
  const kopf = id => G.house(id)?.head, posten = () => {
    const l = [], a = V.weg.an && V.weg.schritt, A = V.arbeit, p = x => l.push({ ...x, wer: x.wer || (V.people[x.von] ? vor(x.von) : 'KIRA') });
    if (a) p({ key: `s-${S.kap}-${S.weg}`, art: 'auftrag', uebung: true, w: 55, von: kopf(a.haus), haus: a.haus, was: `Dein Auftrag, ${S.weg + 1} von ${V.auftrag.length}`, titel: a.titel, text: a.sagt });
    for (const id in V.game.orders) if (id !== a?.haus) { const o = V.game.orders[id]; p({ key: 'b-' + id, art: 'bitte', uebung: true, w: 40, o, von: kopf(id), haus: id, was: G.house(id).app, titel: o.f?.name || 'Eine Bitte an dich', text: o.text }); }
    for (const e of V.runde.offen) p({ key: 'e-' + e.id, art: 'runde', w: [30, 30, 60, 100][e.risiko], e, von: e.von, haus: e.haus, was: e.risiko === 3 ? 'Bitte genau ansehen' : V.arten[e.art] || '', titel: e.titel, text: e.text, heikel: e.risiko === 3 });
    for (const k of S.agents) { const r = V.game.run(k); if (r.st === 'block' && r.ask) p({ key: 'a-' + k.id, art: 'frage', w: 80, a: k, ask: r.ask, haus: k.house, wer: k.name, was: 'KI-Kollege', titel: r.ask.t, text: r.ask.d }); }
    for (const f of A?.fragen() || []) p({ key: 'k-' + f.wer, art: 'ki', w: f.vonDir ? 120 : 45, ki: f.wer, wer: A.von(f.wer).name, farbe: A.von(f.wer).farbe, was: A.kurz(f.r), titel: f.r.frag.text });
    for (const z of V.alarm.offen()) p({ key: 't-' + z.nr, art: 'meldung', uebung: !z.live, w: 50, z, von: z.live ? null : kopf(z.haus), haus: z.haus, wer: z.live ? z.name : undefined, was: `Meldung ${z.nr}`, titel: V.alarm.satz(z) + '.', text: z.art === 'stumm' ? 'Ein kurzes Wort genügt, dann ist das Mikrofon wieder an.' : 'Ein kurzes Wort genügt, dann sehen wieder alle dasselbe.' });
    return l.sort((x, y) => y.w - x.w);
  };
  const wartet = () => posten().filter(x => !x.uebung);
  const ruf = {}, zahl = id => (V.game.orders[id] ? 1 : 0) + V.alarm.offen().filter(z => !z.live && z.haus === id).length, alle = () => wartet().length;

  // Das Zielschild bleibt im freien Feld: unter dem Kopf, über dem, was unten steht. Der Pfeil zeigt, wohin es weitergeht
  const rand = (b, q, W) => {
    const o = W.w < 760 ? 92 : 76, u = W.hh - W.inset.b - b.hoehe - (W.w < 760 ? 14 : 24); if (!q.on) { q.x = W.w + W.inset.l - W.inset.r - q.x; q.y = u + 1; } const lage = () => { const m = b.weite / 2 + 12, x = Math.min(W.w - W.inset.r - m, Math.max(W.inset.l + m, q.x)), y = Math.min(u, Math.max(o, q.y)); return [x, y, Math.hypot(q.x - x, q.y - y) > 12]; }; let [x, y, fort] = lage();
    if (b.pf.hidden === fort) { b.pf.hidden = !fort; b.weite = b.offsetWidth; const breit = lage(); x = breit[0]; y = breit[1]; } if (fort) b.pf.style.rotate = `${Math.atan2(q.y - y, q.x - x)}rad`; q.x = x; q.y = y;
  };

  const L = V.leiste = {
    init() {
      const z = (id, i, name, sub, f) => { const b = btn('', 'lz', f), n = el('i', 'nr'); n.hidden = true; b.id = 'l-' + id; b.append(ic(i), el('b', '', name)); if (sub) b.append(el('small', '', sub)); b.append(n); b.setAttribute('aria-label', name + (sub ? ', ' + sub : '')); b.title = name + (sub ? ' · ' + sub : ''); return { b, n, text: name + (sub ? ', ' + sub : '') }; };
      const w = $('l-liste'), such = z('suche', 'suche', 'Suche', '', () => { V.sfx.start(); U.view === 'katalog' ? U.close() : U.katalog(); }), home = z('uebersicht', 'home', 'Start', '', start), meld = z('meldungen', 'bell', 'Wartet auf dich', '', () => { V.sfx.start(); U.view === 'melden' ? U.close() : L.melden(); });
      knopf.suche = such; knopf.start = home; knopf.melden = meld; const auf = (v, f) => () => { V.sfx.start(); U.view === v ? U.close() : f(); }; knopf.alle = z('alle', 'hoch', 'Alle Bereiche', '', auf('mehr', () => L.mehr())); knopf.sicht = z('sicht', 'sicht', 'Welten', '', auf('sicht', () => V.sicht.blatt())); w.append(such.b, home.b, meld.b, knopf.alle.b, knopf.sicht.b, el('i', 'strich'));
      for (const id of V.reihe) { const h = G.house(id), k = knopf[id] = z(id, id, h.app, h.kurz, () => geh(id)); k.b.style.setProperty('--h', h.color); k.b.classList.add('ber'); w.append(k.b); } $('l-start').onclick = start;
      // Handy: vier Wege, jeder mit Zeichen und Wort, und in der Mitte KIRA. Reden ist der Hauptweg
      const u = $('unten'), pille = el('div', 'up'), r = (id, i, wort, name, f) => { const b = btn('', '', f), n = el('i', 'nr'), t = el('span', '', wort); n.hidden = true; b.id = 'u-' + id; b.append(ic(i), t, n); b.setAttribute('aria-label', name); unten[id] = { b, n, t, text: name }; return b; }, e = G.house(V.reihe[0]);
      pille.append(r('melden', 'bell', 'Wartet', 'Wartet auf dich', () => { V.sfx.start(); L.melden(); }), r(e.id, e.id, e.app, `${e.app}, ${e.name}`, () => geh(e.id)), r('mehr', 'hoch', 'Bereiche', 'Alle Bereiche', () => { V.sfx.start(); L.mehr(); }));
      const s = r('suche', 'suche', 'Suche', 'Suche', () => { V.sfx.start(); U.katalog(); }), kira = V.rede?.knopf?.({ text: 'Reden' }); s.className = 'us'; if (kira) kira.id = 'u-kira'; u.append(pille, ...(kira ? [kira] : []), s);
      for (const id of ['server', 'empfang', ...V.reihe]) { const h = G.house(id), b = schild[id] = btn('', 'schild', () => { V.sfx.start(); if (V.weg.film) V.weg.frei(); T.open(id); }), n = el('i', 'nr'), pf = el('i', 'pf'); n.hidden = pf.hidden = true; pf.append(ic('pfeil')); b.tabIndex = -1; b.style.setProperty('--h', h?.color || (id === 'server' ? '#ff9f0a' : '#3b7fd0')); b.wort = el('b', '', h ? h.app : id === 'server' ? 'KIRA' : 'Empfang'); b.append(ic(h ? id : id === 'server' ? 'kira' : 'home'), b.wort, pf, n); b.hidden = true; b.an = false; b.nr = n; b.pf = pf; $('pins').append(b); }
      let hoch = 0; new ResizeObserver(() => { const h = $('dock').offsetHeight; if (Math.abs(h - hoch) > 6) { hoch = h; if (!U.view) U.fit(); } }).observe($('dock'));
      L.neu();
    },
    // Namen der Bereiche nach einem Wechsel der Firma
    namen() {
      const w = $('l-liste'), p = $('unten').querySelector('.up'); if (!w || !p) return;
      for (const id of V.reihe) { const h = G.house(id), k = knopf[id], s = schild[id]; k.b.querySelector('small').textContent = h.kurz; k.text = `${h.app}, ${h.kurz}`; k.b.title = `${h.app} · ${h.kurz}`; k.b.style.setProperty('--h', h.color); w.append(k.b); s.style.setProperty('--h', h.color); s.wort.textContent = h.app; if (unten[id]) { unten[id].text = `${h.app}, ${h.name}`; unten[id].t.textContent = h.app; } } L.neu();
    },
    breit, neu() { // Zahlen, aktiver Bereich und Ziel des Auftrags
      body.classList.toggle('weg', !!V.weg.an); breit(); V.sicht?.neu(); if (!knopf.suche) return; const ziel = V.weg.an ? V.weg.schritt.haus : null, at = T.at, set = (k, n, an, z) => { if (!k) return; const t = n > 99 ? '99+' : n ? String(n) : ''; if (k.n.textContent !== t) k.n.textContent = t; k.n.hidden = !n; k.b.classList.toggle('an', !!an); k.b.classList.toggle('ziel', !!z); k.b.setAttribute('aria-label', k.text + (n ? `, ${n} offen` : '') + (z ? ', hier geht dein Auftrag weiter' : '')); an ? k.b.setAttribute('aria-current', 'true') : k.b.removeAttribute('aria-current'); };
      for (const id of V.reihe) { const n = id === ziel ? 1 : zahl(id); set(knopf[id], n, at === id, id === ziel); set(unten[id], n, at === id, id === ziel); } const m = alle(); set(knopf.melden, m, U.view === 'melden'); set(unten.melden, m, U.view === 'melden'); set(knopf.suche, 0, U.view === 'katalog'); set(knopf.start, 0, !U.view && !!V.w); set(knopf.alle, 0, U.view === 'mehr'); set(knopf.sicht, 0, U.view === 'sicht'); const rest = ziel && !unten[ziel]; set(unten.mehr, 0, U.view === 'mehr', rest);
      for (const id in schild) { const b = schild[id], n = id === ziel ? 0 : zahl(id), fertig = V.auftrag.findIndex(a => a.haus === id); b.classList.toggle('ziel', id === ziel); b.classList.toggle('fertig', V.weg.an && fertig >= 0 && fertig < S.weg); b.nr.textContent = n || ''; b.nr.hidden = !n; const o = V.game.orders[id], a = V.alarm.offen().find(z => !z.live && z.haus === id), h = G.house(id), t = `${b.wort.textContent}, ${id === ziel ? `hier geht dein Auftrag weiter: ${V.weg.schritt.titel}` : a ? (a.art === 'stumm' ? 'Mikrofon ist aus' : 'Bildschirm nicht geteilt') : o && h ? `${vor(h.head)} braucht dich` : h ? h.name : id === 'server' ? 'dein KI-Server' : 'hier geht es los'}`; b.classList.toggle('ruft', !!n); if (b.getAttribute('aria-label') !== t) { b.setAttribute('aria-label', t); b.weite = undefined; } ruf[id] = id === ziel ? 1 : n ? .55 : 0; } if (V.w) V.w.ruf = ruf; const ag = S.agents.length; $('n-team').textContent = ag || ''; $('b-team').classList.toggle('an', U.view === 'team'); $('b-report').classList.toggle('an', U.view === 'report'); $('b-menu').classList.toggle('an', U.view === 'menu');
    },

    // ---------- Was wartet: ein Blatt für alle Ansichten ----------
    // Eine Ansicht mit eigenem Platz für eine Sache nimmt sie sich selbst: waehle(p) in ihrer Anmeldung, Rückgabe true. Sonst geht das passende Blatt auf
    posten, wartet, nimm(p) { if (V.sicht.def?.waehle?.(p)) return; ({ auftrag: () => V.weg.hin(), bitte: () => T.open(p.haus), runde: () => L.entscheide(p.e), frage: () => U.desk(), ki: () => V.arbeit.blatt(p.ki), meldung: () => V.alarm.zettel(p.z) })[p.art](); },
    frage: id => V.arbeit.blatt(id), zeichen(p) { if (p.von) return U.face(p.von); const h = el('span', 'hi'); h.style.setProperty('--c', p.farbe || G.house(p.haus)?.color || '#4d4d52'); h.append(ic(p.art === 'meldung' ? 'alarm' : 'bot')); return h; },
    // Heute fertig geworden: Aufträge an KI-Kollegen, das Neueste zuerst. Sie zählen nicht mit, es ist nichts mehr zu tun
    fertig() { const h = new Date().setHours(0, 0, 0, 0); return V.arbeit.ergebnisse().filter(x => x.t >= h); },
    melden() {
      U.open('melden', '#3b7fd0', b => {
        // Höchstens drei auf einmal, das Wichtigste zuerst
        const drei = (l, mach) => { const w = el('div', 'list'); w.append(...l.slice(0, 3).map(mach)); b.append(w); if (l.length > 3) { const m = btn(`Alle ${l.length} zeigen`, 'btn alt', () => { w.append(...l.slice(3).map(mach)); m.remove(); w.children[3].focus({ preventScroll: true }); }); b.append(m); } };
        const p = wartet(), ueb = posten().filter(x => x.uebung), da = L.fertig(), los = V.runde.liste.filter(V.runde.los).length;
        const z1 = x => U.zeile(L.zeichen(x), x.art === 'bitte' ? x.text : x.titel, `${x.wer} · ${x.was}`, () => { U.close(); L.nimm(x); });
        if (p.length) drei(p, z1); else b.append(el('p', 'quote', 'Gerade wartet nichts auf dich.'), btn('Auftrag geben', 'btn', () => { V.sfx.tap(); U.team(); }));
        if (ueb.length) { b.append(el('h3', '', 'Zum Üben')); drei(ueb, z1); }
        if (da.length || los) { b.append(el('h3', '', 'Heute fertig')); if (da.length) drei(da, x => U.zeile('check', V.arbeit.kurz(x.r), `${V.arbeit.von(x.wer).name}, um ${new Date(x.t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })} Uhr`, () => V.arbeit.ergebnis(x), '#2c7d45')); if (los) { const w = el('div', 'list'); w.append(U.zeile('check', los === 1 ? 'Eine Entscheidung' : `${los} Entscheidungen`, 'Ansehen oder zurücknehmen', () => L.heute(), '#2c7d45')); b.append(w); } }
        b.append(btn('Dein Status und alle Meldungen', 'btn alt', () => V.alarm.oeffne()));
      }, { title: 'Wartet auf dich', sub: wartet().length ? 'Tipp an, was du zuerst klären willst' : 'Sobald jemand dich braucht, steht es hier' }); L.neu();
    },
    // Was du heute in der Morgenrunde entschieden hast. Alles lässt sich noch einmal ansehen und zurücknehmen
    heute() {
      const R = V.runde; U.open('heute', '#ff9f0a', b => { const l = el('div', 'list'); b.append(l); for (const e of R.liste.filter(R.los)) { const z = el('div', 'entz'), t = el('span'); t.append(el('b', '', e.titel), el('span', '', `${R.wort(e, R.los(e))}. ${e[R.los(e)] || ''}`)); z.append(U.face(e.von), t, btn(R.zurueckWort(e), 'btn alt', () => { V.sfx.tap(); U.close(); R.zurueck(e); const p = posten().find(p => p.e === e); if (p) L.nimm(p); })); l.append(z); } }, { title: 'Heute entschieden', sub: 'Morgenrunde' });
    },
    // Der Wortlaut vor dem Ja: was genau hinausgeht. Am Handy zuerst vier Zeilen, „Ganz lesen“ zeigt den Rest
    wortlaut(t) {
      const w = el('div', 'wl kurz'), p = el('p', 'wortlaut', t), m = btn('Ganz lesen', 'wl-m', e => { e.stopPropagation(); V.sfx.tap(); w.classList.remove('kurz'); m.hidden = true; p.focus({ preventScroll: true }); for (let a = w.parentElement; a; a = a.parentElement) if (a.scrollHeight > a.clientHeight + 8 && /auto|scroll/.test(getComputedStyle(a).overflowY)) { a.scrollTop += w.getBoundingClientRect().top - a.getBoundingClientRect().top - 12; break; } /* der Wortlaut rückt nach oben, die Beschreibung steht vollständig darüber */ w.dispatchEvent(new Event('ganz', { bubbles: true })); }); m.hidden = true; p.tabIndex = 0; w.append(p, m);
      new ResizeObserver(() => { m.hidden = !w.classList.contains('kurz') || p.scrollHeight < p.clientHeight + 4 && !w.closest('.tg-karte.voll'); /* auch wenn erst die Karte ihn abschneidet */ }).observe(p); return w;
    },
    // Kritisches wird gehalten statt getippt, damit nichts aus Versehen hinausgeht. Ohne Halten (Vorleseprogramm) fragt der Knopf einmal nach
    halten(b, f) {
      let u = 0; const an = e => { if (e.type === 'keydown' && (e.key !== ' ' && e.key !== 'Enter' || e.repeat) || e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); b.classList.add('haelt'); clearTimeout(u); u = setTimeout(() => { b.classList.remove('haelt'); f(); }, 1100); }, aus = () => { clearTimeout(u); b.classList.remove('haelt'); };
      b.classList.add('halten'); for (const n of ['pointerdown', 'keydown']) b.addEventListener(n, an); for (const n of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) b.addEventListener(n, aus); b.oncontextmenu = e => e.preventDefault();
      b.onclick = e => { if (e.detail) return U.toast('Halte den Knopf kurz gedrückt. So geht nichts aus Versehen hinaus.'); if (b.dataset.frag) return f(); b.dataset.frag = 1; const sp = b.querySelectorAll('span'); for (const s of sp.length ? sp : [b]) s.textContent = 'Wirklich? Noch einmal'; }; return b;
    },
    // Eine Entscheidung ansehen und treffen
    entscheide(e) {
      const R = V.runde, p = V.people[e.von], h = G.house(e.haus);
      U.open('entscheidung', h.color, b => {
        const kopf = el('div', 'ent'), t = el('div'), kn = el('div', 'entk fest'), jn = el('div', 'janein'), los = was => { const r = R.entscheide(e, was); if (!r) return; r.klug ? V.sfx.ok() : V.sfx.tap(); fertig(r, was); };
        t.append(el('b', '', e.titel), el('span', 'small', `${V.arten[e.art]} · ${h.app}`)); kopf.append(U.face(e.von), t); b.append(kopf, el('p', 'quote', e.text)); if (e.wortlaut) b.append(L.wortlaut(e.wortlaut));
        const nein = btn(R.wort(e, 'aendern'), 'btn alt nein', () => los('aendern')), ja = btn(R.wort(e, 'passt'), 'btn ja', () => los('passt')); nein.id = 'ent-nein'; ja.id = 'ent-ja'; nein.dataset.nein = ja.dataset.ja = e.id; if (e.risiko === 3) L.halten(ja, () => los('passt')); jn.append(nein, ja); kn.append(jn); if (e.risiko === 3) kn.append(el('p', 'small halt-h', 'Zum Bestätigen gedrückt halten.'));
        if (R.darfWeiter(e)) { const w = btn(R.wort(e, 'weiter'), 'btn alt', () => los('weiter')); w.id = 'ent-weiter'; kn.append(w); } b.append(kn);
        const fertig = (r, was) => {
          const f = V.byId[e.zeig], n = [...R.offen].sort((p, q) => q.risiko - p.risiko)[0], k = el('div', 'entk fest'), g = el('p'), jn = el('div', 'janein'); g.append(el('b', '', r.kopf + '. '), r.satz); b.replaceChildren(kopf, el('p', 'quote', r.folge), g, k); if (e.stand !== 'da') b.append(el('p', 'small', e.stand === 'bau' ? 'In Macro wird das gerade gebaut.' : 'In Macro ist das noch nicht ganz so weit, es ist geplant.'));
          jn.append(btn(R.zurueckWort(e, was), 'btn alt nein', () => { R.zurueck(e); L.entscheide(e); }), n ? btn('Nächste Frage', 'btn ja', () => L.entscheide(n)) : btn('Fertig für heute', 'btn ja', () => U.close())); k.append(jn); if (f && e.stand === 'da') k.append(btn('So geht das in Macro', 'btn alt', () => { U.close(); V.game.play(f); })); jn.lastChild.focus({ preventScroll: true }); L.neu();
        };
      }, { title: p.name, sub: p.role });
    },
    // Handy: alle Bereiche als Kacheln, darunter was das Spiel sonst noch kann
    mehr() {
      U.open('mehr', '#3b7fd0', b => {
        const g = el('div', 'kacheln'), k = (i, c, t, s, f, n, ziel) => { const x = btn('', 'kachel' + (ziel ? ' ziel' : ''), () => { V.sfx.tap(); f(); }), h = el('span', 'hi'), m = el('span'); h.style.setProperty('--c', c); h.append(ic(i)); m.append(el('b', '', t), el('small', '', s)); x.append(h, m); if (n) x.append(el('i', 'nr', String(n))); return x; }, ziel = V.weg.an ? V.weg.schritt.haus : null;
        g.append(...V.reihe.map(id => { const h = G.house(id); return k(id, h.color, h.app, h.kurz, () => T.open(id), id === ziel ? 1 : zahl(id), id === ziel); }), k('kira', '#ff9f0a', 'KIRA fragen', 'KI-Server', () => T.open('server')));
        const a = el('div', 'kacheln'), zu = f => () => { U.close(); f(); }; a.append(k('sicht', '#3b7fd0', 'Welten', V.sicht.def?.name || '', () => V.sicht.blatt()), k('firma', '#b3541e', 'Firma', V.firmen.jetzt.name, () => V.firmen.blatt()), k('home', '#4d4d52', V.w ? 'Übersicht' : 'Startseite', V.w ? 'Ganze Firma' : 'Dein Stand bleibt', start), k('suche', '#3b7fd0', 'Suche', 'Alle Funktionen', () => U.katalog()), k('bot', '#4757b8', 'KI-Kollegen', 'Was sie gerade tun', () => U.team()), k('duell', '#b3541e', 'Duell', 'Gegen andere', zu(() => $('b-duell').click())), ...(V.w ? [k('flug', '#2f72c4', 'Fliegen', 'Selbst steuern', zu(() => $('b-flug').click()))] : []), k('stand', '#1f7a35', 'Dein Stand', `${G.count()} von ${V.fns.length}`, () => U.report()), k('menu', '#4d4d52', 'Menü', 'Ton, Grafik, Hilfe', () => U.menu())); b.append(g, el('h3', '', 'Im Spiel'), a);
      }, { title: 'Alle Bereiche', sub: 'Jeder Bereich von Macro ist hier eine Abteilung' }); L.neu();
    },

    // Schilder: ein Name je Plattform, immer lesbar. Überschneiden sich zwei, bleibt das wichtigere stehen. Das Ziel ist immer zu sehen: Liegt es außerhalb, steht es am Rand und zeigt mit einem Pfeil hin
    tick(d) { if ((zeit -= d) > 0) return; zeit = .4; const z = alle() + '|' + V.reihe.map(zahl).join('') + S.weg + U.view + T.at; if (z !== zahlAlt) { zahlAlt = z; L.neu(); } },
    nah: W => !!W.focused && W.cur.dist < W.fit(24, 22) || W.cur.dist < W.fit(26, 24),
    zeige(W) {
      const zu = body.classList.contains('title'), nah = !!W.focused && W.cur.dist < W.fit(24, 22), handy = W.w < 760, weg = zu || nah || handy && !!U.view, a = W.cur.yaw, fx = Math.sin(a) * 6.6, fz = Math.cos(a) * 6.6, liste = [];
      for (const id in schild) { const b = schild[id], p = V.place[id]; if (weg) { b.hidden = true; continue; } const srv = id === 'server', ziel = b.classList.contains('ziel'), q = W.project(p.x + fx, p.y - .3, p.z + fz); b.hidden = false; if (b.weite === undefined || b.weit !== handy) { b.weit = handy; b.weite = b.offsetWidth; b.hoehe = b.offsetHeight; } const m = b.weite / 2 + 4; if (ziel) rand(b, q, W); const out = !ziel && (!q.on || q.x < W.inset.l - m + 30 || q.x > W.w - W.inset.r + m - 30 || q.y < 50 || q.y > W.hh - W.inset.b - 20); if (!out) { const lo = W.inset.l + m, hi = W.w - W.inset.r - m; q.x = Math.min(hi, Math.max(lo, q.x)); } if (!out) liste.push({ b, x: q.x, y: q.y, v: (ziel ? 1e6 : b.classList.contains('ruft') ? 5e5 : srv ? 1e5 : 0) + q.y }); else b.classList.remove('da'); if (!out) b.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; }
      if (weg) return; liste.sort((p, q) => q.v - p.v); const da = []; for (const s of liste) { const w = s.b.weite / 2 - (s.b.an ? 6 : 0), h = s.b.hoehe - (s.b.an ? 6 : 0), frei = !da.some(o => Math.abs(o.x - s.x) < o.w + w && s.y < o.y + o.h && o.y < s.y + h); if (frei) da.push({ x: s.x, y: s.y, w, h }); if (s.b.an !== frei) { s.b.an = frei; } s.b.classList.toggle('da', frei); }
    },
  };
}
