// Bühne: das große schwebende Display. Entweder die echte Macro-Oberfläche, in der man selbst klickt (Klickweg),
// oder eine Übung für Funktionen, die es in der Oberfläche noch nicht gibt oder die man dort nicht sieht.
{
  V.schirm ||= {}; V.shot = id => V.schirm[id] || null;
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, el = V.el, ic = U.ic, box = $('stage'), wait = ms => new Promise(r => setTimeout(r, ms));
  const sent = { bau: 'Daran wird gerade gebaut.', plan: 'Das gibt es noch nicht, es ist geplant.', idee: 'Bisher ist das nur eine Idee.' };
  let ticks = [], sizes = [], back = null, cur = null; const btn = (t, c, f) => { const b = el('button', c, t); b.onclick = f; return b; };
  V.tours ||= {}; V.tour = f => V.tours[f.id] || null;
  V.thumb = f => { const t = V.tour(f); return t ? t.end.img || t.steps[t.steps.length - 1].img : null; };

  const Z = V.stage = {
    get open() { return !box.hidden; }, tick(d) { for (const f of ticks) f(d); }, fit() { sizes.forEach(f => f()); },
    // bilder: ab diesem Schritt mit den aufgenommenen Bildern statt im laufenden Macro. vor: Ein KI-Kollege führt es vor, statt dass man selbst klickt.
    play(f, order, bilder, vor) {
      const h = G.house(f.house), p = G.head(f.house), t = V.tour(f), id = h.head, live = !bilder && t && t.steps[0].at && V.live && V.live.darf(); Z.auf(live ? 'live' : t ? 'tour' : 'mini', h.color);
      const scr = el('div', 'scr'), { bar, coach, said, say } = Z.rahmen(id, live ? 'Das echte Macro' : t ? 'Bilder aus Macro' : f.status === 'da' ? 'Übung' : 'Vorschau', t, f.name, U.st(f.status), live && t.start);
      cur = { f, order, say, said, coach, vor: !!vor, miss: 0, over: false }; const c = cur, win = () => { if (c.over) return; c.over = true; const stars = c.miss === 0 ? 3 : c.miss < 3 ? 2 : 1; wait(t ? 700 : 520).then(() => { const r = V.game.finished(f, stars, order); if (cur === c && !box.hidden) Z.result(f, stars, r, c); }); };
      box.replaceChildren(scr); scr.append(bar); if (V.w) V.w.show(f.house, V.thumb(f) || V.shot(f.house)); live ? Z.live(scr, coach, t, c, win) : t ? Z.tour(scr, coach, t, c, win, +bilder || 0) : Z.mini(scr, coach, f, c, win); box.focus({ preventScroll: true });
    },
    auf(cls, col) { if (box.hidden) back = document.activeElement; if (V.live) V.live.schliessen(); ticks = []; sizes = []; V.solver = null; box.hidden = false; document.body.classList.add('staged'); box.style.setProperty('--h', col); box.className = cls; },
    // Kopfzeile, Person und Fragezeile sind auf jeder Bühne gleich
    rahmen(id, art, echt, name, st, route) {
      const bar = el('div', 'bar'), x = el('button', 'x'), mark = el('div', 'nm'), p = V.people[id]; x.append(ic('close')); x.setAttribute('aria-label', 'Bildschirm schließen'); x.id = 'stage-x'; x.onclick = () => Z.close(); mark.append(el('b', '', name)); st && mark.append(st); mark.firstChild.id = 'stage-t'; bar.append(el('span', 'src ' + (echt ? 'real' : ''), art), mark);
      bar.append(x);
      const coach = el('div', 'coach'), said = el('p', 'said'), av = U.face(id), txt = el('div', 'ct'), mic = el('button', 'mic'); said.setAttribute('aria-live', 'polite'); txt.append(el('b', '', p.name), said); mic.type = 'button'; mic.id = 'stage-mic'; mic.append(ic('mic'), el('i', 'wv')); mic.setAttribute('aria-label', `${p.name.split(' ')[0]} etwas fragen`); mic.hidden = !V.voice.canHear; mic.onclick = () => Z.frag(id, mic); coach.append(av, txt, mic); const say = (s, quiet) => { said.textContent = s; if (!quiet) V.voice.say([[id, s]]); }; return { bar, coach, said, say };
    },
    // Der Rahmen folgt dem Platz zwischen Kopfzeile und Person, auch wenn der Text zweizeilig wird
    folge(slot, c) { let k = ''; const f = () => { if (cur !== c || !slot.isConnected || V.Live.phase === 'zu') return; const r = slot.getBoundingClientRect(), n = [r.left, r.top, r.width, r.height].map(Math.round).join(); if (n !== k) { k = n; V.Live.neu(); } }; sizes.push(f); if (window.ResizeObserver) { const o = new ResizeObserver(() => { if (cur !== c) return o.disconnect(); f(); }); o.observe(slot); } },
    // Zwischenfrage per Stimme, ohne den Bildschirm zu verlassen
    frag(id, mic) {
      const X = V.voice, T = V.talk, haus = V.houses.find(h => h.head === id)?.id || (id === 'clara' ? 'empfang' : 'server'), c = cur; if (!c) return; V.sfx.start(); if (X.state === 'listen') return X.sent(); if (T.at !== haus) T.open(haus, { quiet: true }); const alt = c.said.textContent; mic.classList.add('listen'); c.said.textContent = 'Ich höre zu.';
      X.hear(t => { if (t && cur === c) c.said.textContent = `„${t}“`; }, (t, err) => { mic.classList.remove('listen'); if (cur !== c) return; if (!t) { c.said.textContent = alt; if (err && err !== 'dismissed') U.toast('Das Mikrofon ist hier nicht freigegeben.'); return; } T.spiegel = s => { if (cur === c) c.said.textContent = s; }; T.ask(t); });
    },
    close() { if (box.hidden) return; V.voice.hush(); if (V.talk) V.talk.spiegel = null; V.live && V.live.schliessen(); box.hidden = true; box.replaceChildren(); document.body.classList.remove('staged'); ticks = []; sizes = []; V.solver = null; const c = cur; cur = null; back && back.isConnected && back.focus({ preventScroll: true }); V.game && V.game.closed(c?.f); },

    // Macro frei benutzen, auf dem Bildschirm der Abteilung
    frei(haus) {
      const h = G.house(haus), id = h?.head || (haus === 'server' ? 'kira' : 'clara'), route = V.live.ROUTE[haus] || '#/home'; Z.auf('live frei', h?.color || '#5fa3e6'); const scr = el('div', 'scr'), slot = el('div', 'slot'), { bar, coach, said, say } = Z.rahmen(id, 'Das echte Macro', true, h ? `${h.app}, ${h.name}` : 'Startseite', null, route), f0 = V.live.fremd;
      cur = { frei: true, said, coach, miss: 0 }; const c = cur, st = el('p', 'load2', 'Macro startet …'); slot.append(st); box.replaceChildren(scr); scr.append(bar, slot, coach); Z.folge(slot, c); say(f0 ? 'Das ist dein eigenes Macro. Hier arbeitest du mit deinen echten Daten.' : 'Das ist unser Macro. Probier aus, was du willst, die Daten sind erfunden.'); box.focus({ preventScroll: true });
      V.live.oeffnen(h ? haus : null, route, slot, V.shot(haus), false).then(ok => { if (cur !== c) return; st.remove(); if (ok) V.Live.geh(route); else say('Macro meldet sich nicht. Schau später noch einmal vorbei, die Übungen gehen trotzdem.'); });
    },

    zeigen(f, order) { Z.play(f, order, 0, true); },
    // „Klick selbst“ und „Zeig es mir“ stehen gleichwertig nebeneinander. Führt jemand vor, stehen dort: zurück, anhalten, Tempo und „Jetzt du“.
    griffe(foot, hint, ui) {
      const kn = (t, i, f, c = '') => { const b = btn('', c, () => { V.sfx.tap(); f(); }); b.type = 'button'; i && b.append(ic(i)); t && b.append(el('span', '', t)); return b; }, wahl = el('div', 'vf-wahl'), gr = el('div', 'vf-gr'), selbst = kn('Klick selbst', 0, () => ui.zeig && ui.zeig(true)), vor = kn('Zeig es mir', 0, () => ui.vorfuehren && ui.vorfuehren()), art = { .5: 'Langsam', 1: 'Normal', 2: 'Schnell' }; vor.id = 'zeig'; selbst.setAttribute('aria-pressed', 'true'); wahl.setAttribute('role', 'group'); wahl.setAttribute('aria-label', 'Selbst klicken oder zuschauen'); wahl.append(selbst, vor);
      const R = () => ui.regler, zur = kn('', 'pfeil', () => R()?.zurueck(), 'vf-zur'), halt = kn('Anhalten', 'pause', () => R()?.halt(), 'vf-p'), tempo = kn('Normal', 0, () => { const v = { .5: 1, 1: 2, 2: .5 }[S.set.zeigTempo || 1] || 1; S.set.zeigTempo = ui.tempo = v; G.save(); R() ? R().setz(v) : ui.modus('zeigt', { tempo: v }); }, 'vf-t'), du = kn('Jetzt du', 0, () => R()?.du(), 'vf-du'); zur.setAttribute('aria-label', 'Einen Schritt zurück'); zur.title = 'Einen Schritt zurück'; du.id = 'jetzt-du'; gr.setAttribute('role', 'group'); gr.setAttribute('aria-label', 'Vorführung steuern'); gr.append(zur, halt, tempo, du); gr.hidden = true;
      foot.classList.add('vf-f'); foot.append(wahl, gr); if (document.body.classList.contains('duell-an') || !V.live) wahl.hidden = true;
      ui.modus = (m, r) => { const z = m === 'zeigt'; ui.art = m; if (hint) hint.hidden = z; if (gr.hidden === z) { wahl.hidden = z; gr.hidden = !z; if (z) halt.focus({ preventScroll: true }); } if (z) { halt.querySelector('span').textContent = r.pause ? 'Weiter' : 'Anhalten'; halt.querySelector('use').setAttribute('href', r.pause ? '#i-weiter' : '#i-pause'); tempo.querySelector('span').textContent = art[r.tempo] || 'Normal'; tempo.setAttribute('aria-label', `Tempo: ${art[r.tempo] || 'Normal'}`); zur.disabled = !r.i; } };
      ui.weg = () => { wahl.remove(); gr.remove(); }; return ui;
    },
    // Nur zugeschaut: Gelernt ist das erst, wenn man es einmal selbst geklickt hat
    gesehen(f, c) {
      const w = el('div', 'done2 vf-ges'), tx = el('div'), row = el('div', 'row'), b = btn('Jetzt du', 'btn', () => Z.play(f, c.order)), k = btn('Zurück zum Gespräch', 'btn alt', () => { Z.close(); V.talk.open(f.house, { quiet: true }); }); tx.append(el('p', 'got', 'So geht das'), el('p', '', 'Jetzt hast du es gesehen. Klick es einmal selbst, dann kannst du es.')); b.id = 'next'; k.id = 'to-talk'; row.append(b, btn('Noch einmal zeigen', 'btn alt', () => Z.play(f, c.order, 0, true)), k); w.append(tx, row); box.querySelector('.foot')?.remove(); c.coach.after(w); V.sfx.ok(); Z.fit(); b.focus({ preventScroll: true });
    },
    // Wie viel hat man selbst gemacht? Mehr als die Hälfte zählt als gelernt, sonst nur als gesehen
    schluss(f, c, t, win) { const g = c.gezeigt || 0; if (g > t.steps.length / 2) return Z.gesehen(f, c); c.miss += g; win(); },

    // Geführt im laufenden Macro. Findet sich eine Stelle nicht, geht es mit den aufgenommenen Bildern weiter.
    live(scr, coach, t, c, win) {
      const slot = el('div', 'slot'), st = el('p', 'load2'), bar = el('div', 'steps2'), foot = el('div', 'foot'), hint = btn('Wo genau?', 'btn alt', () => ui.zeig && ui.zeig()), weiter = btn('Weiter in Bildern', 'btn alt', () => Z.play(c.f, c.order, wo + 1)); let wo = 0; hint.id = 'hint'; hint.disabled = true; bar.append(...t.steps.map(() => el('i'))); slot.append(st); foot.append(bar, hint); coach.querySelector('.ct').after(foot); scr.append(slot, coach); Z.folge(slot, c);
      const ui = { say: c.say, slot, fn: c.f.id, titel: c.f.name, wer: V.live.wer(c.f), tempo: S.set.zeigTempo || 1, gezeigt: () => { c.gezeigt = (c.gezeigt || 0) + 1; }, haus: c.f.house, bild: t.steps[0].img, frisch: !!S.learned[c.f.id], neuling: G.count() === 0, status: s => { st.textContent = s; /* solange noch niemand spricht, steht der Stand auch dort, wo gleich der Satz kommt */ if (!c.said.textContent || c.said.textContent === c.lade) c.said.textContent = c.lade = s; }, stand: i => { wo = i; hint.disabled = false; [...bar.children].forEach((x, k) => x.classList.toggle('on', k < i)); }, knopf: s => { hint.textContent = s; }, miss: () => { c.miss++; V.sfx.no(); }, daneben: (n, s) => c.say(n > 1 ? 'Ich habe dir die Stelle markiert.' : s.why || 'Knapp daneben. ' + s.say, n > 1) };
      V.solver = { live: true, bei: null, zeig: () => ui.zeig(), get wo() { return wo; }, ui }; Z.griffe(foot, hint, ui); const los = async () => { const r = await (c.vor ? V.live.zeigen(t, ui) : V.live.weg(t, ui)); if (cur !== c || r === 'weg') return; ui.weg(); if (r === 'fertig') { V.live.zweit = ''; hint.remove(); return Z.schluss(c.f, c, t, win); } hint.remove(); if (r.grund === 'start') return Z.play(c.f, c.order, 1, c.vor); if (ui.art === 'zeigt') { console.info('Vorführung in Bildern', c.f.id, r.grund, r.fehlt); return Z.play(c.f, c.order, r.fehlt + 1, true); } if (V.live.zweit !== c.f.id) { V.live.zweit = c.f.id; V.live.frisch = true; console.info('Zweiter Anlauf', c.f.id, r.grund, r.fehlt); return Z.play(c.f, c.order); } V.solver.fehlt = r; wo = r.fehlt; c.say('Die Stelle ist in deinem Macro gerade nicht zu sehen. Ich lege dir frische Beispieldaten hin, oder wir machen in Bildern weiter.'); foot.append(btn('Frische Beispieldaten', 'btn', () => { V.live.frisch = true; Z.play(c.f, c.order); }), weiter); };
      los();
    },

    // Klickweg: Bild vor der Handlung, eine Stelle zum Anklicken, nächstes Bild
    tour(scr, coach, t, c, win, ab) {
      const view = el('div', 'view'), pane = el('div', 'pane'), im = el('img'), bar = el('div', 'steps2'), foot = el('div', 'foot'), hint = btn('Wo genau?', 'btn alt', () => { c.miss++; show(); }), all = btn('Ganzer Bildschirm', 'btn alt', () => { whole = !whole; all.textContent = whole ? 'Näher ran' : 'Ganzer Bildschirm'; fit(true); }); hint.id = 'hint'; all.id = 'whole'; im.alt = ''; im.draggable = false; bar.append(...t.steps.map(() => el('i'))); view.append(pane); pane.append(im); foot.append(bar, all, hint); scr.append(view, foot, coach);
      let i = 0, hit = null, goal = null, tries = 0, whole = false, held = null, lock = false, idle = 0, fuehrt = false, da = -1, tippt = 0; const at = (b, e) => { const [x, y, w, h] = b, W = pane.offsetWidth, H = pane.offsetHeight, m = 44, pw = Math.max(w * W, m), ph = Math.max(h * H, m), cx = Math.min(W - pw / 2, Math.max(pw / 2, (x + w / 2) * W)), cy = Math.min(H - ph / 2, Math.max(ph / 2, (y + h / 2) * H)); Object.assign(e.style, { left: cx - pw / 2 + 'px', top: cy - ph / 2 + 'px', width: pw + 'px', height: ph + 'px' }); };
      const fit = smooth => { // ganzer Bildschirm am Computer, am Handy so nah, dass man treffen kann
        const W = view.clientWidth, H = view.clientHeight; if (!W) return; const s = t.steps[i] || {}, full = Math.min(W, H * 1.6), near = Math.max(full, whole ? full : Math.min(1500, Math.max(H * 1.6, W, 900))); const w = W > 700 ? full : near; pane.style.width = w + 'px'; pane.style.height = w / 1.6 + 'px'; pane.classList.toggle('mid', w <= W + 1); all.hidden = W > 700; if (hit) at(s.box || t.end.box, hit); if (goal) at(s.zu || s.to, goal); const b = (s.box || t.end.box); if (b && w > W + 1) view.scrollTo({ left: (b[0] + Math.min(b[2], .3) / 2) * w - W * .5, top: (b[1] + b[3] / 2) * w / 1.6 - H * .5, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); };
      sizes.push(() => fit()); const show = () => { hit && hit.classList.add('show'); goal && goal.classList.add('show'); fit(true); };
      const ring = (e, ok) => { const r = pane.getBoundingClientRect(), d = el('i', ok ? 'rip ok' : 'rip'); d.style.left = e.clientX - r.left + 'px'; d.style.top = e.clientY - r.top + 'px'; pane.append(d); setTimeout(() => d.remove(), 600); };
      const step = async n => {
        i = n; tries = 0; idle = 0; held = null; const s = t.steps[n]; [...bar.children].forEach((x, k) => x.classList.toggle('on', k < n)); hit && hit.remove(); goal && goal.remove(); hit = goal = null; const now = s || t.end; if (now.img) { const u = await V.bild(now.img); if (cur !== c) return; if (u) { im.src = u; try { await im.decode(); } catch (e) { } } } if (cur !== c) return; const nx = t.steps[n + 1] || t.end; if (s && nx.img) V.bild(nx.img).then(u => { if (u) new Image().src = u; });
        if (!s) { c.say(t.end.say); hint.hidden = true; if (t.end.box) { hit = el('i', 'mark'); pane.append(hit); at(t.end.box, hit); } fit(true); da = n; return fuehrt ? 0 : Z.schluss(c.f, c, t, win); }
        c.say(s.say); hit = el('button', 'hit'); hit.setAttribute('aria-label', s.say); pane.append(hit); if (s.do === 'drag') { goal = el('button', 'hit goal'); goal.setAttribute('aria-label', 'Ziel zum Ablegen'); pane.append(goal); drag(s); } else { hit.onclick = e => { e.stopPropagation(); good(e, s); }; if (s.do === 'right') hit.oncontextmenu = e => { e.preventDefault(); good(e, s); }; }
        at(s.box, hit); goal && at(s.zu || s.to, goal); fit(true); lock = false; da = n; if (!fuehrt && (S.set.help || (n === 0 && G.count() === 0))) show();
      };
      const good = async (e, s) => { if (lock) return; lock = true; V.sfx.ok(); e.clientX && ring(e, true); if (s.do === 'type' && s.text) { const w = el('span', 'typed'); w.style.cssText = hit.style.cssText; pane.append(w); hit.classList.remove('show'); const tx = s.text, n = tippt ? 1 : Math.max(1, Math.ceil(tx.length / 45)); for (let k = 0; k <= tx.length; k += n) { w.textContent = tx.slice(0, k); w.scrollTop = 9e3; if (cur !== c) return; await wait(tippt || 24); } w.textContent = tx; await wait(260); w.remove(); } if (cur === c) return step(i + 1); };
      const drag = s => { // ziehen oder erst antippen, dann das Ziel antippen
        const pick = on => { held = on; hit.classList.toggle('held', on); goal.classList.toggle('show', on); }; hit.onclick = e => { e.stopPropagation(); if (hit.moved) { hit.moved = false; return; } pick(!held); }; goal.onclick = e => { e.stopPropagation(); held ? good(e, s) : no(e); };
        hit.onpointerdown = e => { hit.setPointerCapture(e.pointerId); const x0 = e.clientX, y0 = e.clientY; hit.onpointermove = m => { const dx = m.clientX - x0, dy = m.clientY - y0; if (Math.hypot(dx, dy) > 6) { hit.moved = true; pick(true); hit.style.translate = `${dx}px ${dy}px`; } }; hit.onpointerup = hit.onpointercancel = u => { hit.onpointermove = hit.onpointerup = hit.onpointercancel = null; hit.style.translate = ''; if (!hit.moved) return; const r = goal.getBoundingClientRect(), k = 12; u.clientX > r.left - k && u.clientX < r.right + k && u.clientY > r.top - k && u.clientY < r.bottom + k ? good(u, s) : (pick(false), no(u)); }; };
      };
      const no = e => { if (lock || !t.steps[i]) return; e && ring(e); tries++; c.miss++; V.sfx.no(); const s = t.steps[i]; c.say(tries > 1 ? 'Ich habe dir die Stelle markiert.' : s.why || 'Knapp daneben. ' + s.say, tries > 1); if (tries > 1) show(); }; pane.onclick = no;
      ticks.push(d => { if (lock || !hit) return; idle += d; if (idle > 14 && !fuehrt) { idle = -1e9; hit.classList.add('show'); } });
      // Vorführen: Der Zeiger fliegt über die Bilder, geklickt wird mit denselben Handgriffen wie von Hand
      const punkt = b => b && { x: b[0] + Math.min(b[2], pane.offsetWidth > view.clientWidth + 1 ? .3 : 1) / 2, /* am Handy dort, wohin auch der Ausschnitt fährt */ y: b[1] + b[3] / 2 }, ui = { fn: c.f.id, titel: c.f.name, haus: c.f.house, wer: V.live?.wer(c.f), tempo: S.set.zeigTempo || 1, say() { }, status() { }, stand() { }, zeig: () => show(), gezeigt: () => { c.gezeigt = (c.gezeigt || 0) + 1; }, bilder: {
        flaeche: pane, fang: view, zeig: async n => { if (da !== n) await step(n); await wait(60); }, punkt: n => punkt((t.steps[n] || t.end).box), zu: n => { const b = t.steps[n].zu || t.steps[n].to; return punkt(b); }, tue: async (n, takt) => { tippt = takt; await good({}, t.steps[n]); tippt = 0; }, selbst: n => { fuehrt = false; idle = 0; ui.modus('selbst'); if (da !== n) step(n); } } };
      ui.vorfuehren = async () => { if (lock || !t.steps[i]) return; fuehrt = true; const r = await V.live.zeigen(t, ui, i, true); if (cur !== c || r === 'weg') return; ui.weg(); Z.schluss(c.f, c, t, win); }; Z.griffe(foot, hint, ui); const von = ab ? Math.min(ab - 1, t.steps.length - 1) : 0;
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
      const t = V.tour(f), tx = el('div'); if (r.weg) tx.append(el('p', 'got', V.weg.an ? `Schritt ${S.weg} von ${V.auftrag.length} geschafft` : 'Der ganze Auftrag ist geschafft'), V.weg.vergleich(h)); else tx.append(el('p', 'got', r.first ? 'Das kannst du jetzt' : 'Erledigt'), el('p', '', r.first ? `${r.gain} Punkte. Bei KIRA leuchtet ein neues Licht, und deine KI-Kollegen im Bereich ${h.app} können das jetzt auch.` : `${r.gain} Punkte für dich.`)); if (!t) c.say(f.done);
      const n = V.game.next(f), row = el('div', 'row'); if (n) { const b = btn(n.label, 'btn', n.go); b.id = 'next'; row.append(b); } const k = btn(r.weg ? 'Hier bleiben' : 'Zurück zum Gespräch', 'btn alt', () => { Z.close(); V.talk.open(f.house, { quiet: true }); }); k.id = 'to-talk'; row.append(k); if (stars < 3) row.append(btn('Noch einmal', 'btn alt', () => Z.play(f)));
      w.append(s, tx, row); box.querySelector('.foot')?.remove(); c.coach.after(w); V.sfx.win(stars); Z.fit(); (w.querySelector('#next') || w.querySelector('button')).focus({ preventScroll: true });
    },
  };
}
