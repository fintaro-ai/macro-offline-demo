// Bühne: das große schwebende Display. Entweder die echte Macro-Oberfläche, in der man selbst klickt (Klickweg),
// oder eine Übung für Funktionen, die es in der Oberfläche noch nicht gibt oder die man dort nicht sieht.
{
  V.schirm ||= {}; V.shot = id => V.schirm[id] || null;
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, el = V.el, ic = U.ic, box = $('stage'), wait = ms => new Promise(r => setTimeout(r, ms));
  const sent = { bau: 'Daran wird gerade gebaut.', plan: 'Das gibt es noch nicht, es ist geplant.', idee: 'Bisher ist das nur eine Idee.' };
  const deck = { ab: 0, bis: 0, an: false }, deckNeu = () => { deck.ab = performance.now() + 700; deck.bis = 0; }; addEventListener('resize', deckNeu);
  // Macro lädt im Hintergrund weiter und setzt sich dabei selbst den Tastaturfokus. Solange es zu ist, kommt der sofort zurück
  let vorher = null; addEventListener('focusin', e => { if (e.target.tagName !== 'IFRAME') vorher = e.target; }); addEventListener('blur', () => setTimeout(() => { const a = document.activeElement; if (a?.tagName !== 'IFRAME' || V.Live?.phase !== 'zu' || !V.Live.rahmen?.contains(a)) return; a.blur(); focus(); if (vorher?.isConnected) vorher.focus({ preventScroll: true }); }));
  let ticks = [], sizes = [], back = null, cur = null; const btn = (t, c, f) => { const b = el('button', c, t); b.onclick = f; return b; };
  V.tours ||= {}; V.tour = f => V.tours[f.id] || null;
  V.thumb = f => { const t = V.tour(f); return t ? t.end.img || t.steps[t.steps.length - 1].img : null; };

  const Z = V.stage = {
    get open() { return !box.hidden; },
    // Deckt das Macro-Fenster fast alles zu? Dann ruht die 3D-Welt dahinter. Kurz nach dem Öffnen und nach dem Drehen des Handys wird noch gemalt
    get covers() { if (box.hidden) return false; const j = performance.now(); if (j < deck.ab) return false; if (j > deck.bis) { const q = box.firstElementChild?.getBoundingClientRect(); deck.bis = j + 500; deck.an = !!q && q.width * q.height > innerWidth * innerHeight * .7; } return deck.an; }, tick(d) { for (const f of ticks) f(d); }, fit() { sizes.forEach(f => f()); },
    // bilder: ab diesem Schritt mit den aufgenommenen Bildern statt im laufenden Macro.
    // vor: true = ein KI-Kollege führt es vor. Oder { titel, wer, ab, vor }: Du übernimmst einen Auftrag von wer, bei Schritt ab.
    play(f, order, bilder, vor) {
      const o = vor && typeof vor === 'object' ? vor : { vor: !!vor }, h = G.house(f.house), t = V.tour(f), live = !bilder && t && t.steps[0].at && V.live && V.live.darf(), k = V.kollegen.find(x => x.id === o.wer); Z.auf(live ? 'live' : t ? 'tour' : 'mini', h.color);
      const scr = el('div', 'scr'), R = Z.rahmen(k ? k.id : h.head, live ? 'Das echte Macro' : t ? 'Bilder aus Macro' : f.status === 'da' ? 'Übung' : 'Vorschau', k && o.titel || f.name, k ? el('span', 'dran', `Du bist dran. ${k.name} wartet.`) : f.status === 'da' ? null : U.st(f.status), k), { bar, coach, say } = R;
      cur = { ...R, f, order, o, k, vor: !!o.vor, miss: 0, over: false }; const c = cur, win = () => { if (c.over) return; c.over = true; const stars = c.miss === 0 ? 3 : c.miss < 3 ? 2 : 1; wait(t ? 700 : 520).then(() => { const r = V.game.finished(f, stars, order); if (cur === c && !box.hidden) Z.result(f, stars, r, c); }); };
      box.replaceChildren(scr); scr.append(bar); if (V.w) V.w.show(f.house, V.thumb(f) || V.shot(f.house)); live ? Z.live(scr, coach, t, c, win) : t ? Z.tour(scr, coach, t, c, win, +bilder || (o.ab ? o.ab + 1 : 0)) : Z.mini(scr, coach, f, c, win); box.focus({ preventScroll: true });
    },
    // Derselbe Auftrag noch einmal, mit geänderten Angaben. Titel und Kollege bleiben
    neu(c, o = {}, bilder = 0) { Z.play(c.f, c.order, bilder, { ...c.o, vor: false, ab: 0, ...o }); },
    auf(cls, col) { if (box.hidden) back = document.activeElement; if (V.live) V.live.schliessen(); ticks = []; sizes = []; V.solver = null; box.hidden = false; deckNeu(); if (V.Live?.rahmen) V.Live.rahmen.inert = false; document.body.classList.add('staged'); box.style.setProperty('--h', col); box.className = cls; },
    // Auf jeder Bühne gleich: oben der Titel, unten wer spricht, die Schritte und die Fußzeile mit KIRA in der Mitte. k: von welchem KI-Kollegen man den Auftrag übernommen hat
    rahmen(id, art, name, st, k) {
      const bar = el('div', 'bar'), mark = el('div', 'nm'), titel = el('b', '', name), coach = el('div', 'coach'), sagt = el('div', 'sagt'), txt = el('div', 'ct'), wer = el('b'), said = el('p', 'said'), fuss = el('div', 'fuss-kira'), x = Z.taste(k ? `An ${k.name} zurückgeben` : 'Schließen', k ? 'pfeil' : 'close', 'links', () => Z.close()), kira = V.rede?.knopf?.({ text: 'Reden' }); let sp = id;
      titel.id = 'stage-t'; mark.append(titel); st && mark.append(st); bar.append(mark, el('span', 'src', art)); x.id = 'stage-x'; x.classList.toggle('zur', !!k); said.setAttribute('aria-live', 'polite'); txt.append(wer, said); sagt.append(txt); fuss.append(x); if (kira) { kira.id = 'stage-mic'; fuss.append(kira); } coach.append(sagt, fuss);
      // Wer gerade spricht. Führt jemand etwas vor, steht dort: „Schau zu, Echo macht es vor.“
      const kopf = (n, vor) => { const q = V.kollegen.find(y => y.id === n), alt = sagt.querySelector('.av,.face'), g = q ? V.avatar.bau(n, { vor: 'robo', tut: vor ? 'klickt' : undefined }) : U.face(n), na = q ? q.name : V.people[n].name; sp = n; alt?.remove(); sagt.prepend(g); wer.textContent = vor ? `Schau zu, ${na} macht es vor.` : na; coach.toggleAttribute('data-vor', !!vor); }; kopf(id);
      const say = (s, quiet, vorab) => { said.textContent = s; if (!quiet) V.voice.say([...vorab ? [[sp, vorab]] : [], [sp, s]]); }; return { id, bar, coach, said, fuss, say, kopf };
    },
    // Ein Knopf der Fußzeile: Zeichen und Wort
    taste(t, i, seite, f) { const b = btn('', 'fuss-b ' + seite, () => { V.sfx.tap(); f(); }); b.append(ic(i), el('span', '', t)); return b; },
    // Der Rahmen folgt dem Platz zwischen Kopfzeile und Person, auch wenn der Text zweizeilig wird
    folge(slot, c) { let k = ''; const f = () => { if (cur !== c || !slot.isConnected || (V.Live?.phase || 'zu') === 'zu') return; const r = slot.getBoundingClientRect(), n = [r.left, r.top, r.width, r.height].map(Math.round).join(); if (n !== k) { k = n; V.Live.neu(); } }; sizes.push(f); if (window.ResizeObserver) { const o = new ResizeObserver(() => { if (cur !== c) return o.disconnect(); f(); }); o.observe(slot); } },
    close() { if (box.hidden) return; V.voice.hush(); V.live && V.live.schliessen(); box.hidden = true; box.replaceChildren(); document.body.classList.remove('staged'); ticks = []; sizes = []; V.solver = null; const c = cur, a = document.activeElement; cur = null; if (a?.tagName === 'IFRAME') a.blur(); if (V.Live?.rahmen) V.Live.rahmen.inert = true; /* sonst tippt man in das unsichtbare Macro */ back && back.isConnected && back.tagName !== 'IFRAME' && back.focus({ preventScroll: true }); V.game && V.game.closed(c?.f); },

    // Wo Macro hinkommt, steht nie eine leere Fläche: das Standbild des Bereichs, darüber lesbar, wie weit es ist. Lädt es nicht, steht dort der nächste Schritt
    stand(slot, bild, haus, nochmal) {
      const w = el('div', 'anlauf'), z = ic(G.house(haus) ? haus : 'home'), k = el('div', 'an-k'), t = el('p'), b = btn('Noch einmal versuchen', 'btn', () => { V.sfx.tap(); nochmal(); }); b.id = 'nochmal'; k.append(el('i', 'spin'), t, b); w.append(z, k); w.hidden = !!V.w && !!V.live?.laeuft; /* dann fliegt Macro vom Bildschirm im Raum her */ slot.append(w);
      V.bild(bild).then(u => { if (!u || !w.isConnected) return; const i = el('img'); i.alt = ''; i.onload = () => z.replaceWith(i); i.src = u; });
      // Ohne Text ist der Stand weg, das Bild bleibt liegen, bis Macro darüberliegt
      // Dreht sich das Rad länger als 1200, steht dabei, dass es gleich so weit ist
      let uhr = 0; const sag = (s, lahm) => { clearTimeout(uhr); if (s && !lahm) uhr = setTimeout(() => { if (w.isConnected && !k.hidden) t.textContent = `${s.replace(/\s*[….]+$/, '')}. Gleich da.`; }, 1200); t.textContent = s; k.hidden = !s; b.hidden = !lahm; w.toggleAttribute('data-lahm', !!lahm); }; sag('Macro startet …'); return { knopf: b, sag, weg: () => w.remove() };
    },
    // Macro frei benutzen, auf dem Bildschirm der Abteilung
    frei(haus) {
      const h = G.house(haus), id = h?.head || (haus === 'server' ? 'kira' : 'clara'), route = V.live.ROUTE[haus] || '#/home'; Z.auf('live frei', h?.color || '#5fa3e6'); const scr = el('div', 'scr'), slot = el('div', 'slot'), { bar, coach, said, say } = Z.rahmen(id, 'Das echte Macro', h ? `${h.app}, ${h.name}` : 'Startseite'), f0 = V.live.fremd;
      cur = { frei: true, said, coach, miss: 0 }; const c = cur, bild = V.shot(haus) || V.shot('empfang'); let ab = 0, lahm = false, da = false; box.replaceChildren(scr); scr.append(bar, slot, coach); const st = Z.stand(slot, bild, haus, () => los()); Z.folge(slot, c); Z.wache(c); box.focus({ preventScroll: true });
      const an = () => /hin|offen/.test(V.Live?.phase), nein = () => { V.live.tot = true; }, los = () => { const hier = st.knopf === document.activeElement; ab = performance.now(); lahm = V.live.tot = false; st.sag('Macro startet …'); say(haus === 'synclogin' ? 'Einen Moment, ich öffne die Freigaben für dich.' : 'Einen Moment, ich öffne Macro für dich.', true); if (hier) box.focus({ preventScroll: true }); if (an() && V.live.nochmal()) return; V.live.oeffnen(h ? haus : null, route, slot, bild, false).then(ok => { if (ok === false && cur === c) nein(); }, nein); };
      // Nach 12 Sekunden ohne Macro gibt es einen Knopf. Kommt es danach doch noch, geht es einfach weiter
      ticks.push(() => { if (da) return; if (an() && V.live.laeuft) { da = true; st.sag(''); V.Live.geh(route); Z.heraus(c); say(haus === 'synclogin' ? 'Hier siehst du SyncLogin. Probier aus, was du willst, alles ist erfunden.' : f0 ? 'Das ist dein eigenes Macro. Hier arbeitest du mit deinen echten Daten.' : 'Das ist unser Macro. Probier aus, was du willst, die Daten sind erfunden.'); } else if (!lahm && (V.live.tot || performance.now() - ab > 12000)) { lahm = true; st.sag('Macro lädt nicht.', true); say(navigator.onLine ? 'Das liegt nicht an dir. Meist hilft ein zweiter Versuch.' : V.live.rat || 'Gerade ist kein Netz da. Sobald es zurück ist, geht es weiter.'); if (box.contains(document.activeElement)) st.knopf.focus({ preventScroll: true }); } }); los();
    },
    // Lädt Macro, zieht es die Tastatur an sich. Einmal nach dem Laden kommt sie zurück zum Knopf, der hier herausführt
    heraus(c) { if (c.geholt || cur !== c) return; c.geholt = true; if (document.activeElement?.tagName === 'IFRAME') document.getElementById('stage-x')?.focus({ preventScroll: true }); },
    // Escape führt auch dann heraus, wenn man gerade in Macro steht. Ein offenes Menü dort und ein Feld, in dem man schreibt, bekommen die Taste zuerst
    wache(c) {
      let t = 0; ticks.push(d => { if ((t += d) < .5) return; t = 0; const w = V.live.fenster; if (!w || w.kiraEsc) return; w.kiraEsc = true; let offen = false; const auf = () => !!w.document.querySelector('[role=dialog],[role=alertdialog],[role=menu],[role=listbox]');
        w.addEventListener('keydown', e => { if (e.key === 'Escape') offen = auf(); }, true); w.addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || offen || cur !== c) return; w.document.activeElement?.matches?.('input,textarea,[contenteditable=true]') ? document.getElementById('stage-x')?.focus({ preventScroll: true }) : Z.close(); }); });
    },

    zeigen(f, order) { Z.play(f, order, 0, true); },
    // So viele Sekunden, bis sich die Stelle von selbst markiert. In der Stufe „Zusammen“ eines Levels früh, sonst spät
    geduld() { const k = document.body.classList; return k.contains('lv-spielt') && !k.contains('lv-allein') ? 4 : 14; },
    // Rechts in der Fußzeile steht „Zeig es mir“. Führt jemand vor, steht dort „Jetzt du“, und darüber: zurück, anhalten, Tempo
    griffe(foot, hint, ui, c) {
      const kn = (t, i, f, k) => { const b = btn('', k, () => { V.sfx.tap(); f(); }); i && b.append(ic(i)); t && b.append(el('span', '', t)); return b; }, art = { .5: 'Langsam', 1: 'Normal', 2: 'Schnell' }, R = () => ui.regler, gr = el('div', 'vf-gr'), vor = Z.taste('Zeig es mir', 'weiter', 'rechts', () => ui.vorfuehren && ui.vorfuehren()), du = Z.taste('Jetzt du', 'hand', 'rechts', () => R()?.du());
      const zur = kn('Zurück', 'pfeil', () => R()?.zurueck(), 'vf-zur'), halt = kn('Anhalten', 'pause', () => R()?.halt(), 'vf-p'), tempo = kn('Normal', 0, () => { const v = { .5: 1, 1: 2, 2: .5 }[S.set.zeigTempo || 1] || 1; S.set.zeigTempo = ui.tempo = v; G.save(); R() ? R().setz(v) : ui.modus('zeigt', { tempo: v }); }, 'vf-t'); zur.setAttribute('aria-label', 'Einen Schritt zurück'); vor.id = 'zeig'; du.id = 'jetzt-du'; du.hidden = gr.hidden = true; gr.setAttribute('role', 'group'); gr.setAttribute('aria-label', 'Vorführung steuern'); gr.append(zur, halt, tempo);
      foot.classList.add('vf-f'); foot.append(gr); c.fuss.append(vor, du); if (document.body.classList.contains('duell-an') || !V.live) vor.hidden = true;
      ui.modus = (m, r) => { const z = m === 'zeigt'; ui.art = m; if (z) hint.hidden = true; if (gr.hidden === z) { vor.hidden = z; du.hidden = gr.hidden = !z; c.kopf(z && ui.wer !== 'kira' ? ui.wer : c.id, z); if (z) halt.focus({ preventScroll: true }); } if (z) { halt.querySelector('span').textContent = r.pause ? 'Weiter' : 'Anhalten'; halt.querySelector('use').setAttribute('href', r.pause ? '#i-weiter' : '#i-pause'); tempo.querySelector('span').textContent = art[r.tempo] || 'Normal'; tempo.setAttribute('aria-label', `Tempo: ${art[r.tempo] || 'Normal'}`); zur.disabled = !r.i; } };
      // Beim Vorführen spricht, wer es tut: „Ich öffne die Mail.“ statt „Öffne die Mail.“
      const ich = V.auftraege?.find(a => a.fn === c.f.id)?.ich; let zu = false; ui.sag = (s, n) => { const z = ui.art === 'zeigt', neu = c.o.frisch && !c.lief; c.lief = true; c.say((neu ? 'Macro beginnt hier von vorn. ' : '') + (z && ich?.[n] || s), false, z && !zu ? 'Schau zu, ich mache es vor.' : ''); if (z) zu = true; };
      ui.weg = () => { vor.remove(); du.remove(); gr.remove(); }; return ui;
    },
    // Nur zugeschaut: Gelernt ist das erst, wenn man es einmal selbst geklickt hat
    gesehen(f, c) {
      const w = el('div', 'done2 vf-ges'), tx = el('div'), row = el('div', 'row'), b = btn('Jetzt du', 'btn', () => Z.neu(c)); tx.append(el('p', 'got', 'So geht das'), el('p', '', 'Mach es einmal selbst, dann kannst du es.')); b.id = 'next'; row.append(b, btn('Noch einmal zeigen', 'btn alt', () => Z.neu(c, { vor: true }))); if (!c.k) row.append(Z.gespraech('Zurück zum Gespräch', c.f)); w.append(tx, row); Z.ende(w, c); V.sfx.ok(); b.focus({ preventScroll: true });
    },
    gespraech(t, f) { const k = btn(t, 'btn alt', () => { Z.close(); V.talk.open(f.house, { quiet: true }); }); k.id = 'to-talk'; return k; },
    // Das Ergebnis steht über der Fußzeile, damit KIRA unten in der Mitte bleibt
    ende(w, c) { for (const e of box.querySelectorAll('.foot,.fuss-b.rechts,.dran')) e.remove(); c.kopf(c.id); c.coach.after(w); Z.fit(); },
    // Wie viel hat man selbst gemacht? Mehr als die Hälfte zählt als gelernt, sonst nur als gesehen
    schluss(f, c, t, win) { const g = c.gezeigt || 0; if (g > t.steps.length / 2) return Z.gesehen(f, c); c.miss += g; win(); },

    // Geführt im laufenden Macro. Findet sich eine Stelle nicht, geht es mit den aufgenommenen Bildern weiter.
    live(scr, coach, t, c, win) {
      const ab = Math.min(c.o.ab || 0, t.steps.length - 1), slot = el('div', 'slot'), st = Z.stand(slot, t.steps[ab].img, c.f.house), bar = el('div', 'steps2'), foot = el('div', 'foot'), hint = btn('Wo genau?', 'btn alt', () => { ui.zeig?.(true); c.fuss.querySelector('#zeig')?.focus({ preventScroll: true }); }), weiter = btn('Weiter in Bildern', 'btn alt', () => Z.neu(c, {}, wo + 1)); let wo = 0, uhr = 0; hint.id = 'hint'; hint.hidden = true; bar.append(...t.steps.map(() => el('i'))); foot.append(bar, hint); c.fuss.before(foot); scr.append(slot, coach); Z.folge(slot, c); Z.wache(c);
      const ui = { say: s => ui.sag(s, wo), slot, fn: c.f.id, titel: c.o.titel || c.f.name, wer: V.live.wer(c.f), tempo: S.set.zeigTempo || 1, gezeigt: () => { c.gezeigt = (c.gezeigt || 0) + 1; }, haus: c.f.house, bild: t.steps[ab].img, frisch: !!S.learned[c.f.id], neuling: G.count() === 0, status: s => { if (!s && wo === ab) Z.heraus(c); st.sag(s); /* solange noch niemand spricht, steht der Stand auch dort, wo gleich der Satz kommt */ if (!c.said.textContent || c.said.textContent === c.lade) c.said.textContent = c.lade = s; }, stand: i => { wo = i; c.o.stand?.(i); [...bar.children].forEach((x, k) => x.classList.toggle('on', k < i)); },
        // „Wo genau?“ gibt es nur, solange die Stelle noch nicht markiert ist. Danach markiert Macro sie von selbst
        geduld: Z.geduld,
        knopf: s => { clearTimeout(uhr); hint.hidden = s !== 'Wo genau?' || !!S.set.help || ui.neuling && !wo; if (!hint.hidden) uhr = setTimeout(() => { hint.hidden = true; }, Z.geduld() * 1000); }, miss: () => { c.miss++; V.sfx.no(); }, daneben: (n, s) => c.say(n > 1 ? 'Ich habe dir die Stelle markiert.' : s.why || 'Knapp daneben. ' + s.say, n > 1) };
      V.solver = { live: true, bei: null, zeig: () => ui.zeig(), get wo() { return wo; }, ui }; Z.griffe(foot, hint, ui, c); const los = async () => { const r = await (c.vor ? V.live.zeigen(t, ui, ab) : V.live.weg(t, ui, ab)); clearTimeout(uhr); if (cur !== c || r === 'weg') return; ui.weg(); hint.remove(); if (r === 'fertig') { V.live.zweit = ''; return Z.schluss(c.f, c, t, win); } if (r.grund === 'start') return Z.neu(c, { vor: c.vor }, ab + 1);
        // Bis zum Schritt des KI-Kollegen kam Macro nicht vor: dann frisch von Anfang an, und der erste Satz sagt es
        if (r.grund === 'vor' && ab && r.fehlt < ab) { V.live.frisch = true; return Z.neu(c, { frisch: true, vor: c.vor }); }
        if (ui.art === 'zeigt') { console.info('Vorführung in Bildern', c.f.id, r.grund, r.fehlt); return Z.neu(c, { vor: true }, r.fehlt + 1); } if (V.live.zweit !== c.f.id) { V.live.zweit = c.f.id; V.live.frisch = true; console.info('Zweiter Anlauf', c.f.id, r.grund, r.fehlt); return Z.neu(c); } V.solver.fehlt = r; wo = r.fehlt; c.say('Die Stelle ist in deinem Macro gerade nicht zu sehen. Ich lege dir frische Beispieldaten hin, oder wir machen in Bildern weiter.'); foot.append(btn('Frische Beispieldaten', 'btn', () => { V.live.frisch = true; Z.neu(c); }), weiter); };
      los();
    },

    // Klickweg: Bild vor der Handlung, eine Stelle zum Anklicken, nächstes Bild
    tour(scr, coach, t, c, win, ab) {
      const view = el('div', 'view'), pane = el('div', 'pane'), im = el('img'), bar = el('div', 'steps2'), foot = el('div', 'foot'), hint = btn('Wo genau?', 'btn alt', () => { show(); c.fuss.querySelector('#zeig')?.focus({ preventScroll: true }); }), all = btn('Ganzer Bildschirm', 'btn alt', () => { whole = !whole; all.textContent = whole ? 'Näher ran' : 'Ganzer Bildschirm'; fit(true); }); hint.id = 'hint'; hint.hidden = true; all.id = 'whole'; im.alt = ''; im.draggable = false; bar.append(...t.steps.map(() => el('i'))); const st = Z.stand(view, null, c.f.house); st.sag('Einen Moment …'); /* bis das erste Bild da ist */ view.append(pane); pane.append(im); foot.append(bar, all, hint); c.fuss.before(foot); scr.append(view, coach);
      let i = 0, hit = null, goal = null, tries = 0, whole = false, held = null, lock = false, idle = 0, fuehrt = false, da = -1, tippt = 0; const at = (b, e) => { const [x, y, w, h] = b, W = pane.offsetWidth, H = pane.offsetHeight, m = 44, pw = Math.max(w * W, m), ph = Math.max(h * H, m), cx = Math.min(W - pw / 2, Math.max(pw / 2, (x + w / 2) * W)), cy = Math.min(H - ph / 2, Math.max(ph / 2, (y + h / 2) * H)); Object.assign(e.style, { left: cx - pw / 2 + 'px', top: cy - ph / 2 + 'px', width: pw + 'px', height: ph + 'px' }); };
      const fit = smooth => { // ganzer Bildschirm am Computer, am Handy so nah, dass man treffen kann
        const W = view.clientWidth, H = view.clientHeight; if (!W) return; const s = t.steps[i] || {}, full = Math.min(W, H * 1.6), gross = W > 700 && H > 320, near = Math.max(full, whole ? full : Math.min(1500, Math.max(H * 1.6, W, 900))); const w = gross ? full : near; pane.style.width = w + 'px'; pane.style.height = w / 1.6 + 'px'; pane.classList.toggle('mid', w <= W + 1); all.hidden = gross; if (hit) at(s.box || t.end.box, hit); if (goal) at(s.zu || s.to, goal); const b = (s.box || t.end.box); if (b && w > W + 1) view.scrollTo({ left: (b[0] + Math.min(b[2], .3) / 2) * w - W * .5, top: (b[1] + b[3] / 2) * w / 1.6 - H * .5, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); };
      sizes.push(() => fit()); const zeigt = () => !!hit?.classList.contains('show'), show = () => { hit && hit.classList.add('show'); goal && goal.classList.add('show'); hint.hidden = fuehrt || zeigt(); fit(true); };
      const ring = (e, ok) => { const r = pane.getBoundingClientRect(), d = el('i', ok ? 'rip ok' : 'rip'); d.style.left = e.clientX - r.left + 'px'; d.style.top = e.clientY - r.top + 'px'; pane.append(d); setTimeout(() => d.remove(), 600); };
      const step = async n => {
        i = n; c.o.stand?.(n); tries = 0; idle = 0; held = null; const s = t.steps[n]; [...bar.children].forEach((x, k) => x.classList.toggle('on', k < n)); hit && hit.remove(); goal && goal.remove(); hit = goal = null; const now = s || t.end; if (now.img) { const u = await V.bild(now.img); if (cur !== c) return; if (u) { im.src = u; try { await im.decode(); } catch (e) { } } im.naturalWidth ? st.weg() : st.sag(''); } if (cur !== c) return; const nx = t.steps[n + 1] || t.end; if (s && nx.img) V.bild(nx.img).then(u => { if (u) new Image().src = u; });
        if (!s) { sag(t.end.say, n); hint.hidden = true; if (t.end.box) { hit = el('i', 'mark'); pane.append(hit); at(t.end.box, hit); } fit(true); da = n; return fuehrt ? 0 : Z.schluss(c.f, c, t, win); }
        sag(s.say, n); hit = el('button', 'hit'); hit.setAttribute('aria-label', s.say); pane.append(hit); if (s.do === 'drag') { goal = el('button', 'hit goal'); goal.setAttribute('aria-label', 'Ziel zum Ablegen'); pane.append(goal); drag(s); } else { hit.onclick = e => { e.stopPropagation(); good(e, s); }; if (s.do === 'right') hit.oncontextmenu = e => { e.preventDefault(); good(e, s); }; }
        at(s.box, hit); goal && at(s.zu || s.to, goal); fit(true); lock = false; da = n; if (!fuehrt && (S.set.help || (n === 0 && G.count() === 0))) show(); hint.hidden = fuehrt || zeigt();
      }, sag = (s, n) => ui.sag(s, n);
      const good = async (e, s) => { if (lock) return; lock = true; V.sfx.ok(); e.clientX && ring(e, true); if (s.do === 'type' && s.text) { const w = el('span', 'typed'); w.style.cssText = hit.style.cssText; pane.append(w); hit.classList.remove('show'); const tx = s.text, n = tippt ? 1 : Math.max(1, Math.ceil(tx.length / 45)); for (let k = 0; k <= tx.length; k += n) { w.textContent = tx.slice(0, k); w.scrollTop = 9e3; if (cur !== c) return; await wait(tippt || 24); } w.textContent = tx; await wait(260); w.remove(); } if (cur === c) return step(i + 1); };
      const drag = s => { // ziehen oder erst antippen, dann das Ziel antippen
        const pick = on => { held = on; hit.classList.toggle('held', on); goal.classList.toggle('show', on); }; hit.onclick = e => { e.stopPropagation(); if (hit.moved) { hit.moved = false; return; } pick(!held); }; goal.onclick = e => { e.stopPropagation(); held ? good(e, s) : no(e); };
        hit.onpointerdown = e => { hit.setPointerCapture(e.pointerId); const x0 = e.clientX, y0 = e.clientY; hit.onpointermove = m => { const dx = m.clientX - x0, dy = m.clientY - y0; if (Math.hypot(dx, dy) > 6) { hit.moved = true; pick(true); hit.style.translate = `${dx}px ${dy}px`; } }; hit.onpointerup = hit.onpointercancel = u => { hit.onpointermove = hit.onpointerup = hit.onpointercancel = null; hit.style.translate = ''; if (!hit.moved) return; const r = goal.getBoundingClientRect(), k = 12; u.clientX > r.left - k && u.clientX < r.right + k && u.clientY > r.top - k && u.clientY < r.bottom + k ? good(u, s) : (pick(false), no(u)); }; };
      };
      const no = e => { if (lock || !t.steps[i]) return; e && ring(e); tries++; c.miss++; V.sfx.no(); const s = t.steps[i]; c.say(tries > 1 ? 'Ich habe dir die Stelle markiert.' : s.why || 'Knapp daneben. ' + s.say, tries > 1); if (tries > 1) show(); }; pane.onclick = no;
      ticks.push(d => { if (lock || !hit) return; idle += d; if (idle > Z.geduld() && !fuehrt) { idle = -1e9; hit.classList.add('show'); hint.hidden = true; } });
      // Vorführen: Der Zeiger fliegt über die Bilder, geklickt wird mit denselben Handgriffen wie von Hand
      const punkt = b => b && { x: b[0] + Math.min(b[2], pane.offsetWidth > view.clientWidth + 1 ? .3 : 1) / 2, /* am Handy dort, wohin auch der Ausschnitt fährt */ y: b[1] + b[3] / 2 }, ui = { fn: c.f.id, titel: c.o.titel || c.f.name, haus: c.f.house, wer: V.live?.wer(c.f), tempo: S.set.zeigTempo || 1, say() { }, status() { }, stand() { }, zeig: () => show(), gezeigt: () => { c.gezeigt = (c.gezeigt || 0) + 1; }, bilder: {
        flaeche: pane, fang: view, zeig: async n => { if (da !== n) await step(n); await wait(60); }, punkt: n => punkt((t.steps[n] || t.end).box), zu: n => { const b = t.steps[n].zu || t.steps[n].to; return punkt(b); }, tue: async (n, takt) => { tippt = takt; await good({}, t.steps[n]); tippt = 0; }, selbst: n => { fuehrt = false; idle = 0; ui.modus('selbst'); hint.hidden = zeigt(); if (da !== n) step(n); } } };
      ui.vorfuehren = async () => { if (lock || !t.steps[i]) return; fuehrt = true; if (da === i) { ui.modus('zeigt', { tempo: ui.tempo, i }); sag(t.steps[i].say, i); } const r = await V.live.zeigen(t, ui, i, true); if (cur !== c || r === 'weg') return; ui.weg(); Z.schluss(c.f, c, t, win); }; Z.griffe(foot, hint, ui, c); const von = ab ? Math.min(ab - 1, t.steps.length - 1) : 0;
      if (c.vor && V.live) { fuehrt = true; ui.modus('zeigt', { tempo: ui.tempo, i: 0 }); step(von).then(() => { if (cur === c) ui.vorfuehren(); }); } else step(von);
      V.solver = { tour: true, ui, async solve() { while (t.steps[i] && cur === c) { const n = i; if (!hit || lock) { await wait(30); continue; } if (t.steps[i].do === 'drag') { hit.click(); goal.click(); } else hit.click(); while (i === n && cur === c) await wait(20); } } };
    },

    // Übung im selben Rahmen
    mini(scr, coach, f, c, win) {
      const b = el('div', 'pad'), prog = el('div', 'prog'), play = el('div', 'play'), msg = el('p', 'msg'); msg.setAttribute('aria-live', 'polite'); b.append(el('p', 'line', f.line)); if (sent[f.status]) b.append(el('p', 'note', `${sent[f.status]} Hier kannst du es schon ausprobieren.`)); b.append(el('p', 'q', f.data.q), prog, play, msg); scr.append(b, coach); c.say(f.order); let clr;
      const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('bad', !!bad); clearTimeout(clr); clr = setTimeout(() => { msg.textContent = ''; }, 3800); };
      const g = { ok: () => { if (c.over) return; V.sfx.ok(); msg.textContent = ''; }, miss: t => { if (c.over) return; c.miss++; V.sfx.no(); say(t, true); }, say, step: (n, all) => { if (prog.children.length !== all) prog.replaceChildren(...Array.from({ length: all }, () => el('i'))); [...prog.children].forEach((x, i) => x.classList.toggle('on', i < n)); }, tick: fn => ticks.push(fn), onSize: fn => sizes.push(fn), win: () => { [...prog.children].forEach(x => x.classList.add('on')); win(); } };
      V.solver = V.games[f.type](play, f.data, g); if (!prog.children.length) prog.remove();
    },

    result(f, stars, r, c) {
      const h = G.house(f.house), w = el('div', 'done2'), s = el('div', 'stars'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', stars === 1 ? '1 Stern' : `${stars} Sterne`); for (let i = 0; i < 3; i++) { const k = ic('star'); if (i < stars) k.classList.add('on'); s.append(k); }
      const t = V.tour(f), tx = el('div'); if (r.weg) tx.append(el('p', 'got', V.weg.an ? `Schritt ${S.weg} von ${V.auftrag.length} geschafft` : 'Der ganze Auftrag ist geschafft'), V.weg.vergleich(h)); else tx.append(el('p', 'got', r.first ? 'Das kannst du jetzt' : 'Erledigt'), el('p', '', r.first ? `${r.gain} Punkte. Deine KI-Kollegen in ${h.app} können das jetzt auch.` : `${r.gain} Punkte für dich.`)); if (!t) c.say(f.done);
      const row = el('div', 'row'), n = !c.k && V.game.next(f), nochmal = btn('Noch einmal', 'btn alt', () => Z.neu(c)); if (c.k) { /* Übernommen: Der eine Weg führt zurück zum KI-Kollegen, darum trägt der große Knopf jetzt die Aufgabe von stage-x */ document.getElementById('stage-x')?.remove(); const b = btn(`Zurück zu ${c.k.name}`, 'btn', () => Z.close()); b.id = 'stage-x'; row.append(b); } else if (n) { const b = btn(n.label, 'btn', n.go); b.id = 'next'; row.append(b); } if (!c.k) row.append(Z.gespraech(r.weg ? 'Hier bleiben' : 'Zurück zum Gespräch', f)); if (stars < 3) row.append(nochmal);
      w.append(s, tx, row); Z.ende(w, c); V.sfx.win(stars); (w.querySelector('#next') || w.querySelector('button')).focus({ preventScroll: true });
    },
  };
}
