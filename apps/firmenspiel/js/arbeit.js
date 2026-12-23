// Arbeit der KI-Kollegen: ein Kern für alle Ansichten. Wer woran sitzt, was er gerade klickt, wann er fragt, was herauskam.
// Die Bildschirme sind Aufnahmen aus dem echten Macro mit Beispieldaten. Eigene Daten kommen nur über V.echt und nur nach einem Tipp.
{
  const S = V.S, G = V.G, el = V.el, on = new Set(), schirme = new Set(), laeufe = new Map(), schlange = [], ruhig = matchMedia('(prefers-reduced-motion:reduce)'); let zaehler = 0, ruhe = 0;
  const K = id => V.kollegen.find(k => k.id === id), R = id => V.auftraege.find(r => r.id === id), weg = r => V.tours?.[r.fn], melde = (was, l) => { for (const f of [...on]) try { f(was, l); } catch (e) { console.error(e); } };
  const DAUER = { schaut: 1.5, geht: 1, tut: .7 }, HOECHSTENS = 3;
  const bild = l => { const t = weg(l.r), s = l.schritt < t.steps.length ? t.steps[l.schritt] : t.end; return { img: s.img, box: l.phase === 'fertig' ? null : s.box, tut: s.do, text: s.text || '' }; };
  const schreib = (l, t) => { l.log.push({ t, wann: Date.now() }); if (l.log.length > 12) l.log.shift(); };
  const phase = (l, p, t) => { l.phase = p; l.t = t ?? DAUER[p] ?? 0; };

  const A = V.arbeit = {
    leute: V.kollegen, auftraege: V.auftraege, von: K, rezept: R,
    // Zuhören: f(was, lauf) mit was = neu | schritt | tipp | frage | antwort | fertig | pause | schlange. Rückgabe: Abmelden
    auf(f) { on.add(f); return () => on.delete(f); }, get wach() { return on.size > 0; },
    // Der laufende Auftrag eines KI-Kollegen: { nr, wer, r, schritt, von, phase: schaut|geht|tut|fragt|fertig, pause, satz, log, vonDir } oder null
    lauf: id => laeufe.get(id) || null, alle: () => [...laeufe.values()], fragen: () => [...laeufe.values()].filter(l => l.phase === 'fragt'), schlange: id => schlange.filter(x => !id || x.wer === id),
    // idle | arbeitet | fragt | fertig | pause: damit zeichnen Avatare ihre Haltung
    stand(id) { const l = laeufe.get(id); return !l ? 'idle' : l.pause ? 'pause' : l.phase === 'fragt' ? 'fragt' : l.phase === 'fertig' ? 'fertig' : 'arbeitet'; },
    satz(id) { const l = laeufe.get(id); return l ? l.satz : K(id).satz; }, bild, prozent: l => l.phase === 'fertig' ? 100 : Math.round(l.schritt / l.von * 100),
    ergebnisse: () => S.ki.fertig.map(x => ({ ...x, r: R(x.id) })).filter(x => x.r).reverse(),

    // Text verstehen: Wörter vergleichen. Rückgabe: passende Aufträge, der beste zuerst
    verstehe(text) {
      const w = text.toLowerCase().match(/[a-zäöüß]{3,}/g) || [], treffer = V.auftraege.filter(r => weg(r)).map(r => { const l = r.worte.split(' '), t = `${r.titel} ${r.bitte}`.toLowerCase(); return [r, w.reduce((s, x) => s + (l.includes(x) ? 3 : l.some(y => y.length > 4 && x.length > 4 && (y.startsWith(x.slice(0, 5)) || x.startsWith(y.slice(0, 5)))) ? 2 : t.includes(x) && x.length > 4 ? 1 : 0), 0)]; });
      return treffer.filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    },
    vorschlaege(id, n = 3) { const l = V.auftraege.filter(r => weg(r) && (!id || r.wer === id)), z = r => S.ki.fertig.filter(x => x.id === r.id).length + ([...laeufe.values()].some(x => x.r === r && x.phase !== 'fertig') ? 9 : 0) + (schlange.some(x => x.r === r) ? 9 : 0); return l.map((r, i) => [r, z(r), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).slice(0, n).map(x => x[0]); },
    // Einen Auftrag geben. r: Kennung oder Auftrag, an: anderer KI-Kollege. Ist er beschäftigt, wartet der Auftrag. Rückgabe: { wer, sofort, davor }
    gib(r, an, vonDir = true) {
      r = typeof r === 'string' ? R(r) : r; if (!r || !weg(r)) return null; const wer = an && K(an) ? an : r.wer, l = laeufe.get(wer), nr = ++zaehler; if (vonDir) { S.ki.gesagt++; G.save(); }
      if (l && l.phase !== 'fertig' && (l.vonDir || !vonDir)) { schlange.push({ nr, wer, r, vonDir }); melde('schlange', l); return { nr, wer, sofort: false, davor: schlange.filter(x => x.wer === wer).length }; }
      if (l && l.phase !== 'fertig') schlange.push({ nr: l.nr, wer, r: l.r, vonDir: false }); start(nr, wer, r, vonDir); return { nr, wer, sofort: true, davor: 0 };
    },
    antworte(id, ja) {
      const l = laeufe.get(id); if (!l || l.phase !== 'fragt') return false; l.gefragt = true; l.ja = ja; S.stat[ja ? 'yes' : 'wrong'] += ja ? 1 : 0; schreib(l, ja ? 'Du hast Ja gesagt.' : 'Du hast Nein gesagt.');
      if (ja) { phase(l, 'geht'); l.satz = l.r.ich[l.schritt]; melde('antwort', l); } else { melde('antwort', l); ende(l, l.r.nein || 'Ich habe an dieser Stelle aufgehört.', true); } return true;
    },
    pause(id, an) { const l = laeufe.get(id); if (!l || l.phase === 'fertig') return; l.pause = an ?? !l.pause; schreib(l, l.pause ? 'Angehalten.' : 'Weiter geht es.'); melde('pause', l); return l.pause; },
    stopp(id) { const l = laeufe.get(id); if (!l || l.phase === 'fertig') return; l.pause = false; ende(l, 'Abgebrochen. Ich lasse alles, wie es ist.', true); },
    // Selbst weitermachen: derselbe Weg im laufenden Macro. Der KI-Kollege wartet so lange
    uebernimm(id) { const l = laeufe.get(id); if (!l) return; if (l.phase !== 'fertig') { l.pause = true; l.du = true; schreib(l, 'Du hast übernommen.'); melde('pause', l); } V.game.play(V.byId[l.r.fn]); },
    raeum(id) { const l = laeufe.get(id); if (l?.phase === 'fertig') { laeufe.delete(id); melde('fertig', null); } },

    // Mit einem KI-Kollegen reden. Versteht er einen Auftrag, macht er sich gleich an die Arbeit. Rückgabe: { text, lauf, vorschlaege }
    async sag(id, text, beiText) {
      const k = K(id), l = laeufe.get(id), t = text.toLowerCase(); S.stat.talks++; const treffer = A.verstehe(text);
      if (/\b(stopp|stop|halt|aufhören|abbrechen)\b/.test(t) && l) { A.stopp(id); return { text: 'Gut, ich höre auf.' }; } if (/\b(warte|pause|anhalten|moment)\b/.test(t) && l && !l.pause) { A.pause(id, true); return { text: 'Ich warte. Sag mir, wenn es weitergehen soll.' }; } if (/\b(weiter|mach weiter)\b/.test(t) && l?.pause) { A.pause(id, false); return { text: 'Danke, ich mache weiter.' }; }
      if (l?.phase === 'fragt' && /^(ja|passt|ok|okay|gerne|mach|freigeben|schick)/.test(t)) { A.antworte(id, true); return { text: 'Danke. Ich erledige das.' }; } if (l?.phase === 'fragt' && /^(nein|nicht|lieber nicht|stopp)/.test(t)) { A.antworte(id, false); return { text: 'Gut, dann nicht.' }; }
      if (/(was|woran|wie weit|stand|status).*(machst|arbeitest|bist|gerade|stand|status|weit)|\bwie weit\b/.test(t) && !/woche|gestern/.test(t)) return { text: l ? l.phase === 'fertig' ? `Fertig mit „${l.r.titel}“. ${l.satz}` : l.phase === 'fragt' ? `Ich warte auf dich. ${l.r.frag.text}` : `Ich sitze an „${l.r.titel}“, Schritt ${l.schritt + 1} von ${l.von}. ${l.satz}` : 'Gerade ist nichts zu tun. Gib mir gern etwas.' };
      if (treffer.length) { if (S.set.echt) V.echt?.frag(text); const r = treffer[0], g = A.gib(r, V.kollegen.some(x => x.id === r.wer) && r.wer !== id && id !== 'nova' ? r.wer : undefined), w = K(g.wer); return { text: g.wer !== id ? `Das kann ${w.name} am besten. Ich habe es weitergegeben.` : g.sofort ? `Mache ich. ${r.ich[0]}` : `Mache ich gleich danach. Vorher bin ich noch an „${l.r.titel}“.`, auftrag: r, wer: g.wer }; }
      // Unbekanntes geht nicht verloren: mit verbundenem Macro kann daraus eine echte Aufgabe werden
      if (text.trim().split(/\s+/).length > 2 && !/\?\s*$/.test(text)) V.echt?.frag(text);
      const sonst = () => ({ text: 'Das habe ich noch nicht gelernt. Diese Dinge kann ich dir sofort abnehmen:', vorschlaege: A.vorschlaege(id === 'nova' ? null : id) });
      if (!V.talk?.sample) return sonst();
      try {
        const sys = `Du bist ${k.name}, ein KI-Kollege (${k.macht}) in einer erfundenen Firma im Lernspiel von KIRA. Du arbeitest im Programm Macro. Antworte auf Deutsch, per Du, in höchstens zwei kurzen Sätzen, ohne Fachwörter, ohne Emojis. Erfinde keine echten Daten und behaupte nie, etwas getan zu haben, das nicht hier steht.\nGerade: ${l ? `„${l.r.titel}“, Schritt ${l.schritt + 1} von ${l.von}, ${l.phase === 'fragt' ? 'wartet auf Freigabe' : l.phase === 'fertig' ? 'fertig: ' + l.satz : l.satz}` : 'nichts'}.\nDas kannst du: ${V.auftraege.filter(r => r.wer === id || id === 'nova').map(r => r.titel).join('; ')}.\nWenn die Bitte zu keinem davon passt, sag ehrlich, dass du das noch nicht kannst.`;
        const r = await V.talk.sample([{ role: 'user', content: sys }, { role: 'assistant', content: 'Verstanden.' }, { role: 'user', content: text.slice(0, 600) }], { cache: false, modelTier: 'default', onText: ({ text: x }) => beiText?.(x) }); return r.text?.trim() ? { text: r.text.trim() } : sonst();
      } catch (e) { return sonst(); }
    },

    // Der Bildschirm eines KI-Kollegen zum Zuschauen: Macro-Bild, sein Mauszeiger, was er tippt. o: { lupe: folgt dem Zeiger, name: Namensschild }
    schirm(id, o = {}) {
      const k = K(id), box = el('div', 'ks'), pane = el('div', 'ks-b'), im = el('img'), z = el('div', 'ks-z'), tipp = el('div', 'ks-t'), ring = el('i', 'ks-r'), leer = el('p', 'ks-l'); box.style.setProperty('--k', k.farbe); im.alt = ''; im.draggable = false; im.decoding = 'async'; z.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.5 20 11l-7 2.2L9.4 20z"/></svg>'; if (o.name !== false) z.append(el('span', '', k.name)); tipp.hidden = ring.hidden = true;
      pane.append(im, ring, tipp, z); box.append(pane, leer); let jetzt = '', nr = 0;
      const s = { el: box, get da() { return box.isConnected; }, async neu() {
        const l = o.quelle ? o.quelle() : laeufe.get(id); box.dataset.st = o.quelle ? l ? l.phase : 'idle' : A.stand(id); box.classList.toggle('alt', !!l?.alt); leer.hidden = !!l; pane.hidden = !l; if (!l) { leer.textContent = `${k.name} hat gerade nichts zu tun.`; jetzt = ''; return; } const b = bild(l), [x, y, w, h] = b.box || [.5, .5, 0, 0], tippt = b.tut === 'type', mitte = tippt ? [Math.min(.97, x + w * .96), Math.min(.97, y + h * .9)] : [Math.min(.985, x + w * .5), Math.min(.97, y + h * .55)];
        if (b.img !== jetzt) { const mein = ++nr, alt = jetzt; jetzt = b.img; const u = await V.bild(b.img); if (mein !== nr) return; if (u) { im.src = u; pane.classList.remove('wechsel'); void pane.offsetWidth; if (alt && !ruhig.matches) pane.classList.add('wechsel'); } }
        const da = l.phase !== 'schaut' && l.phase !== 'fertig' && b.box; if (da) { z.style.left = mitte[0] * 100 + '%'; z.style.top = mitte[1] * 100 + '%'; } z.classList.toggle('still', !b.box);
        ring.hidden = l.phase !== 'tut' || b.tut === 'type'; if (!ring.hidden) { ring.style.left = mitte[0] * 100 + '%'; ring.style.top = mitte[1] * 100 + '%'; }
        tipp.hidden = !(l.phase === 'tut' && b.tut === 'type'); if (!tipp.hidden) { Object.assign(tipp.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', minHeight: h * 100 + '%' }); tipp.textContent = b.text.trim().slice(0, l.getippt); }
        if (o.lupe) { const f = l.phase === 'fertig' || !b.box ? 1 : o.lupe === true ? 1.7 : o.lupe; pane.style.transform = f === 1 ? '' : `scale(${f}) translate(${(Math.min(1 - .5 / f, Math.max(.5 / f, mitte[0])) - .5) * -100}%, ${(Math.min(1 - .5 / f, Math.max(.5 / f, mitte[1])) - .5) * -100}%)`; }
      }, weg() { schirme.delete(s); } }; schirme.add(s); s.neu(); return s;
    },

    tick(d) {
      if (!(on.size > (A.grund || 0)) && !schirme.size) return; for (const s of schirme) if (!s.da && s.war) schirme.delete(s); else if (s.da) s.war = true;
      for (const l of laeufe.values()) {
        if (l.pause || l.phase === 'fragt') continue; l.t -= d; const t = weg(l.r);
        if (l.phase === 'tut' && t.steps[l.schritt]?.do === 'type') { const n = Math.min(t.steps[l.schritt].text?.trim().length || 0, l.getippt + d * 34); if ((n | 0) !== (l.getippt | 0)) { l.getippt = n; melde('tipp', l); zeige(l); } else l.getippt = n; }
        if (l.t > 0) continue;
        if (l.phase === 'schaut') { if (l.r.frag?.bei === l.schritt && !l.gefragt) { if (A.fragen().length >= HOECHSTENS) { l.t = 1; continue; } phase(l, 'fragt'); l.satz = l.r.frag.text; schreib(l, 'Frage an dich: ' + l.satz); melde('frage', l); } else { phase(l, 'geht'); melde('schritt', l); } zeige(l); }
        else if (l.phase === 'geht') { l.getippt = 0; const s = t.steps[l.schritt]; phase(l, 'tut', s.do === 'type' ? .6 + (s.text?.trim().length || 0) / 34 : undefined); melde('schritt', l); zeige(l); }
        else if (l.phase === 'tut') { if (++l.schritt >= l.von) ende(l, l.r.ergebnis); else { phase(l, 'schaut'); l.satz = l.r.ich[l.schritt]; schreib(l, l.satz); melde('schritt', l); zeige(l); } }
        else if (l.phase === 'fertig') { laeufe.delete(l.wer); naechster(l.wer); melde('fertig', null); zeige(l); }
      }
      // Wer nichts zu tun hat, sucht sich nach einer Weile selbst Arbeit, damit es immer etwas zu sehen gibt
      if ((ruhe -= d) < 0) { ruhe = 4 + Math.random() * 5; const frei = V.kollegen.filter(k => !laeufe.has(k.id)); if (frei.length && laeufe.size < 4) { const k = frei[Math.random() * frei.length | 0], r = A.vorschlaege(k.id, 1)[0]; if (r) A.gib(r, k.id, false); } }
    },
  };
  const zeige = l => { for (const s of schirme) if (s.da) s.neu(); void l; };
  const start = (nr, wer, r, vonDir) => { const l = { nr, wer, r, schritt: 0, von: weg(r).steps.length, phase: 'schaut', t: DAUER.schaut, pause: false, satz: r.ich[0], log: [], vonDir, getippt: 0, seit: Date.now() }; laeufe.set(wer, l); schreib(l, l.satz); melde('neu', l); zeige(l); return l; };
  const naechster = wer => { const i = schlange.findIndex(x => x.wer === wer); if (i < 0) return; const [x] = schlange.splice(i, 1); start(x.nr, x.wer, x.r, x.vonDir); };
  const ende = (l, text, ohne) => { phase(l, 'fertig', l.vonDir ? 20 : 9); l.pause = false; l.ohne = !!ohne; l.satz = text; if (!ohne) l.schritt = l.von; schreib(l, text); if (l.vonDir && !ohne) { S.ki.fertig.push({ id: l.r.id, wer: l.wer, t: Date.now() }); S.ki.fertig = S.ki.fertig.slice(-20); G.earn(4); G.log(`${K(l.wer).name}: ${l.r.titel}`); G.save(); G.emit('punkte', 4); } melde('fertig', l); zeige(l); };
  // Hat die Person den Weg selbst zu Ende geklickt, ist der Auftrag erledigt. Schließt sie vorher, geht es beim KI-Kollegen weiter
  G.on('learned', f => { for (const l of laeufe.values()) if (l.du && l.r.fn === f.id) { l.du = false; ende(l, 'Danke, das hast du selbst erledigt.'); } });
  A.zurueck = () => { for (const l of laeufe.values()) if (l.du) { l.du = false; A.pause(l.wer, false); } };
}
