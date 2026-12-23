// Ablauf: Bitten der Leute, Besuche, digitale Mitarbeiter, Einstieg, Abgleich des Spielstands und die Spielschleife.
{
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, T = V.talk, Z = V.stage, el = V.el, body = document.body, pins = $('pins'), rnd = a => a[Math.random() * a.length | 0], wait = ms => new Promise(r => setTimeout(r, ms));
  const orders = {}, cool = {}, runs = new Map(), pin = {}, sit = new Map(), suit = { worker: '#7aa2f0', pruefer: '#e8ebf2', manager: '#ffb54a', dolm: '#f08fb8' }, LEBEN = () => V.firmen.schluessel('chefsache-leben');
  let W = null, B = null, you = null, lastType = '', spawnT = 1, started = false, helpPin, hold = [], talked = null, Q = V.Quality, warm = false, lifeT = 0, gone = false;
  const first = p => (V.people[p]?.name || '').split(' ')[0], headId = id => G.house(id)?.head || { empfang: 'clara' }[id], title = () => body.classList.contains('title');

  // Bitten: jede kommt von der Leitung der Abteilung. Neues zuerst, echte Oberfläche vor Übung, nie zweimal dieselbe Spielart hintereinander.
  const pickFn = id => { if (V.weg.an && V.weg.schritt.haus === id && V.weg.fn()) return V.weg.fn(); const open = G.fnsOf(id).filter(f => !S.learned[f.id]); if (open.length) { const l = [...open.filter(V.isReal), ...open.filter(f => !V.isReal(f))].slice(0, 3); return l.find(f => V.isReal(f)) || l.find(f => f.type !== lastType) || l[0]; } const l = G.fnsOf(id).slice().sort((a, b) => S.learned[a.id].s - S.learned[b.id].s || S.learned[a.id].n - S.learned[b.id].n).slice(0, 5); return rnd(l); };
  const spawn = (id, f = pickFn(id), text) => { if (!f || orders[id]) return; orders[id] = { f, text: text || f.order }; const b = pin[id], p = headId(id); b.className = 'pin new'; b.lastChild.textContent = orders[id].text; b.setAttribute('aria-label', `${V.people[p].name} bittet dich: ${orders[id].text}`); b.hidden = false; setTimeout(() => b.classList.remove('new'), 520); V.sfx.pop && V.sfx.pop(); };
  const drop = (id, happy) => { if (!orders[id]) return; delete orders[id]; cool[id] = 7; pin[id].hidden = true; const f = B?.fig[headId(id)]; if (happy && f) f.hop = 1.2; };

  // Digitale Mitarbeiter: sitzen an ihrem Platz, arbeiten, stellen sich mit Rückfragen am Chef-Tisch an
  const seatFree = (h, me) => { const u = [...runs.entries()].filter(([id, r]) => id !== me && r.house === h).map(([, r]) => r.seat); return u.includes(0) ? 1 : 0; };
  const join = a => { const r = { st: 'idle', t: 2 + Math.random() * 4, house: a.house, seat: seatFree(a.house, a.id) }; runs.set(a.id, r); if (W) { const p = W.seat(a.house, r.seat), g = V.place.garten; r.fig = W.person({ look: { top: suit[a.role] }, robot: 1, scale: 1.1, x: g.x, z: g.z + 5 }); r.fig.tap = { agent: a.id }; if (started && !W.calm) { W.put(r.fig, W.gate(a.house)); W.go(r.fig, p.x, p.z, p.r); r.fig.hop = 1; } else W.put(r.fig, p); r.tag = el('div', 'pin work'); r.tag.hidden = true; pins.append(r.tag); } return r; };
  const leave = a => { const r = runs.get(a.id); if (!r) return; runs.delete(a.id); if (W && r.fig) { r.tag.remove(); r.fig.tap = null; const g = W.gate(r.house); W.go(r.fig, g.x, g.z, 0, () => W.remove(r.fig)); } };
  const back = (a, r) => { r.st = 'idle'; r.t = 3 + Math.random() * 3; r.f = r.ask = null; if (W) { const p = W.seat(a.house, r.seat); W.go(r.fig, p.x, p.z, p.r); } };
  const agents = d => {
    const regen = .3 + G.fnsOf('kraft').filter(f => S.learned[f.id]).length * .03; S.quota = Math.min(100, S.quota + regen * d); let waiting = 0;
    for (const a of S.agents) {
      const r = runs.get(a.id) || join(a); if (r.fig && r.fig.path.length && r.st !== 'block') { r.tag.hidden = true; continue; }
      if (r.st === 'block') { waiting++; if (S.agents.some(p => p.role === 'pruefer') && (r.t -= d) < 0) { U.toast(`Die Prüfung hat die Rückfrage von ${a.name} geklärt.`); back(a, r); } continue; }
      if (a.role !== 'worker') { if (r.fig) r.fig.act = Math.sin(r.fig.ph * .4 + a.seed) > -.2 ? 'work' : 'idle'; continue; }
      r.t -= d; if (r.st === 'idle') { if (r.fig) r.fig.act = 'idle'; if (r.t < 0) { const f = S.quota >= 4 ? G.jobFor(a) : null; if (!f) { r.t = 3; continue; } S.quota -= 4; r.st = 'work'; r.f = f; r.t = 9 / (.7 + a.lv * .3); if (r.fig) { r.fig.act = 'work'; r.tag.textContent = f.name; } } }
      else if (r.t < 0) { const f1 = S.stat.yes + S.stat.wrong === 0 && S.stat.auto >= 2; if (f1 || (waiting < 3 && Math.random() < .07)) { r.st = 'block'; r.ask = V.asks[(S.stat.yes + S.stat.wrong + (Math.random() * 3 | 0) * 5) % V.asks.length]; r.t = 45; V.sfx.tap(); if (W) { r.tag.hidden = true; const q = W.waitAt(waiting); W.go(r.fig, q.x, q.z, q.r); } } else { const g = G.autoDone(a, r.f); if (r.fig) { r.fig.hop = .5; plus(r.fig, '+' + g); } r.st = 'idle'; r.f = null; r.t = 4 + Math.random() * 6; } }
      if (r.tag) r.tag.hidden = true;
    }
    return waiting;
  };
  const plus = (f, t) => { if (!W) return; const p = W.project(f.x, f.y + 2.6, f.z); if (!p.on || p.x < 0 || p.x > W.w || p.y < 0) return; const e = el('div', 'plus', t); e.style.transform = `translate(${p.x}px,${p.y}px)`; pins.append(e); setTimeout(() => e.remove(), 1300); };

  // Jemanden ansprechen: hält an, kommt zum Bildschirm. Weit weg heißt: beide starten am Tor der Abteilung, die Kamera fliegt derweil hin.
  const near = (f, id, p) => { if (f.you && !W.calm) return; if (Math.hypot(f.x - p.x, f.z - p.z) > 13) { const g = W.gate(id === 'runde' ? 'server' : id); W.put(f, g); } };
  const holen = (pid, id, at) => { const p = B.L.per[pid], f = B.fig[pid]; if (!p || !f) return null; if (p.zu === 'weg') { p.zu = 'frei'; f.fort = false; f.m.visible = true; W.put(f, W.gate(id === 'runde' ? 'server' : id)); } else near(f, id, at); p.ort = { ...p.ort, x: f.x, z: f.z }; B.L.halt(pid, { ...at, haus: p.haus, pose: 'stehen' }); hold.push(pid); return f; };
  const lass = () => { if (!hold.length && !W?.with) return; for (const p of hold) { if (p === talked) B.L.geredet(p); B.L.los(p); } hold = []; talked = null; if (W) { W.with = null; W.you = null; you && (you.look = null); if (W.focused && W.focused !== 'server') W.focus(W.focused); } };

  const game = V.game = {
    orders, run: a => runs.get(a.id) || { st: 'idle' },
    visit(id) {
      if (!W || id === 'runde') return; lass(); if (id === 'server') { near(you, id, W.chefAt()); const p = W.chefAt(); W.go(you, p.x, p.z, p.r); return W.focus('server'); }
      const pid = headId(id), f = holen(pid, id, W.headAt(id)); if (!f) return W.focus(id); W.with = f; W.you = you; B.wahl = pid; const p = W.youAt(id); near(you, id, p); W.go(you, p.x, p.z, p.r); W.focus(id, true);
    },
    gather(ids) { if (!W) return; lass(); ids.forEach((id, i) => { const q = W.waitAt(i); holen(headId(id), 'runde', i < 6 ? q : { x: q.x + 1.2, z: q.z + 1.2, r: q.r }); }); const p = W.chefAt(); near(you, 'server', p); W.go(you, p.x, p.z, p.r); W.focus('server'); B.L.runde(); },
    play(f) { const id = Object.keys(orders).find(k => orders[k].f === f) || null; lastType = f.type; V.weg.beginnt(); Z.play(f, id); },
    finished(f, stars, order) { const r = G.finish(f, stars, !!order); if (order) drop(order, true); for (const k in orders) if (orders[k].f === f) drop(k, true); B?.L.gelernt(f.id); r.weg = V.weg.pruefe(f); U.hud(); if (r.all && !S.finale) setTimeout(finale, 1500); return r; },
    next(f) { if (V.weg.an || V.weg.fest) return V.weg.naechster(); const id = orders[f.house] ? f.house : null, n = V.fns.find(x => x.house === f.house && !S.learned[x.id] && V.isReal(x)) || V.fns.find(x => x.house === f.house && !S.learned[x.id]); if (id) return { label: 'Nächste Bitte', go: () => game.play(orders[id].f) }; if (n) return { label: `Weiter mit „${n.name}“`, go: () => game.play(n) }; const o = Object.keys(orders)[0]; return o ? { label: `Zu ${first(headId(o))}, ${G.house(o).name}`, go: () => { Z.close(); T.open(o); } } : null; },
    decide(a, good) { const r = runs.get(a.id); S.stat[good ? 'yes' : 'wrong']++; if (good) { G.earn(6); V.sfx.win(2); G.log(`Rückfrage von ${a.name} entschieden`); } else V.sfx.no(); if (r) back(a, r); G.quest(); G.save(); U.hud(); },
    closed() { if (!Z.open) V.arbeit.zurueck(); if (V.weg.fest && !Z.open) V.weg.fertig(); },
    quality(v) { Q.setze(v === 'auto' ? 'auto' : +v); }, qualityInfo: () => W ? `Gerade: ${Q.w.name}. Das Spiel misst mit und passt Schärfe, Schatten und Glanz laufend an dein Gerät an.` : 'Dieses Gerät zeigt kein 3D. Alles andere funktioniert trotzdem.',
    welt: () => W, leben: () => B, weltAuf: a => weltAuf(a), weltZu: () => weltZu(), firmaNeu: () => firmaNeu(),
  };

  // Ereignisse aus dem Spielstand
  G.on('punkte', n => { U.bump(); if (n > 0) V.sfx.coin(); }).on('quest', q => U.toast(`Geschafft. ${q.gift} Punkte dazu.`))
    .on('learned', f => { if (!W) return; W.spark(f.house, G.house(f.house).color, () => W.lamp(f.i, true)); }).on('hired', a => { join(a); U.hud(); }).on('fired', leave).on('moved', a => { const r = runs.get(a.id); if (!r) return; r.house = a.house; r.seat = seatFree(a.house, a.id); if (r.st !== 'block') back(a, r); W && W.focus(a.house); }).on('reload', () => rebuild());
  const rebuild = () => { for (const id in orders) drop(id); for (const a of [...runs.keys()]) leave({ id: a }); if (W) { for (const h of V.houses) if (S.built[h.id] && !W.h[h.id].built) W.build(h.id, true); W.lampsAll(); } if (!S.intro) showTitle(); else if (title()) enter(true); U.hud(); flat(); };

  // Tageszeit: helles Thema folgt dem Arbeitstag, dunkles bleibt Nacht
  const dark = () => { if (document.documentElement.dataset.thema === 'nacht') return true; const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
  const mood = () => { if (W) W.setMood(dark() || W.party || gone ? 'kiranacht' : B?.L.phase === 'ausklang' && !title() ? 'abend' : 'kira'); };

  // Blasen: Bitte über dem Kopf, Gedanken der Leute
  const mkPins = () => { for (const h of V.houses) { const b = pin[h.id] = el('button', 'pin'); b.type = 'button'; b.style.setProperty('--h', h.color); b.append(U.face(h.head), el('span', 'tx')); b.hidden = true; b.onclick = () => { V.sfx.start(); T.open(h.id); }; pins.append(b); } helpPin = el('button', 'pin help'); helpPin.type = 'button'; helpPin.hidden = true; helpPin.onclick = () => U.desk(); pins.append(helpPin); };
  const blase = (b, f) => { const haus = B.L.per[b.p].haus; if (orders[haus] || W.with === f || title() || V.weg.film || V.weg.an) return; const e = el(b.fn ? 'button' : 'div', 'pin think' + (b.fn ? ' tap' : ''), b.t); if (b.fn) { e.type = 'button'; e.onclick = () => { V.sfx.tap(); T.open(haus); }; } pins.append(e); sit.set(b, { e, f }); }, blaseWeg = b => { const x = sit.get(b); if (x) { x.e.remove(); sit.delete(b); } };
  const place = (b, x, y, z, m = 40) => { const p = W.project(x, y, z), out = !p.on || p.x < -m || p.x > W.w - W.inset.r + m || p.x < W.inset.l - m || p.y < 40 || p.y > W.hh - W.inset.b + 60; b.style.visibility = out ? 'hidden' : ''; if (!out) { const k = b.className + b.textContent.length; if (b.txt !== k) { b.txt = k; b.halb = b.offsetWidth / 2 + 8; } const r = W.w - W.inset.r, l = W.inset.l, x = r - l > 2 * b.halb ? Math.min(r - b.halb, Math.max(l + b.halb, p.x)) : p.x; b.style.transform = `translate(${x.toFixed(1)}px,${p.y.toFixed(1)}px)`; } return out ? null : p; };
  const showPins = waiting => {
    if (!W || title()) return; const cx = (W.w - W.inset.r + W.inset.l) / 2, cy = (W.hh - W.inset.b) / 2, phone = W.w < 760; let best = null, bd = 1e9;
    for (const h of V.houses) { const b = pin[h.id], p = V.place[h.id], o = orders[h.id], f = B.fig[h.head]; if (W.with && W.with === f) { b.hidden = true; continue; }
      b.hidden = !o || !f || !f.m.visible || !V.leiste.nah(W); if (b.hidden) continue; const q = place(b, f.x, f.y + 3.25, f.z); if (!q) continue; const d = Math.hypot(q.x - cx, (q.y - cy) * 1.2); if (d < bd && q.y > 90) { bd = d; best = h.id; } }
    for (const id in orders) pin[id].classList.toggle('near', id === best && !(phone && U.view) && (bd < 330 || !phone));
    helpPin.hidden = !waiting; if (waiting) { const t = waiting === 1 ? 'Rückfrage' : `${waiting} Rückfragen`; if (helpPin.textContent !== t) helpPin.textContent = t; place(helpPin, 2.25, V.place.server.y + 2.7, 2.25); }
    for (const { e, f } of sit.values()) { const far = W.cur.dist > W.fit(phone ? 26 : 62, 40); e.hidden = far; if (!far) place(e, f.x, f.y + 3.1, f.z); }
    const close = W.cur.dist < W.fit(20, 18); for (const r of runs.values()) if (r.tag && r.st === 'work' && close && !r.fig.path.length) { r.tag.hidden = false; place(r.tag, r.fig.x, r.fig.y + 2.5, r.fig.z); }
  };

  // Kreismenü und Tippen in die Welt
  const icon = { reden: 'halle', helfen: 'screen', tafel: 'screen', kaffee: 'kaffee', terrasse: 'sonne', kollege: 'team', info: 'heart', tisch: 'werk', server: 'kira' };
  const karte = pid => { const k = B.L.karte(pid), s = B.L.kristall(pid), h = V.houses.find(h => h.head === pid), id = h?.id || 'empfang'; U.open('karte', h?.color || '#3b7fd0', b => {
    const m = el('p', 'mood', ''); m.style.setProperty('--m', s.farbe); m.append(el('i'), el('span', '', `${k.robot ? s.name[0].toUpperCase() + s.name.slice(1) : k.stimmung[0].toUpperCase() + k.stimmung.slice(1)}, ${k.tut}`)); b.append(m); if (k.werte.length) { const n = el('div', 'needs'); for (const w of k.werte) { const d = el('div', 'need'), me = el('div', 'meter'), i = el('i'); i.style.width = w.wert + '%'; me.append(i); d.append(el('span', '', w.name), me); d.title = w.frage; n.append(d); } b.append(n); } else b.append(el('p', 'quote', k.stimmung));
    if (k.wunsch) { b.append(el('h3', '', 'Was klemmt'), el('p', 'quote', k.wunsch.text)); const c = U.btn(`„${k.wunsch.name}“ zeigen`, 'btn', () => game.play(V.byId[k.wunsch.fn])); b.append(c); } if (k.warum.length) { const u = el('ul', 'plain'); u.append(...k.warum.slice(0, 5).map(w => el('li', '', typeof w === 'string' ? w : `${w.t || w.text || ''}${w.w ? ` (${w.w > 0 ? '+' : ''}${Math.round(w.w)})` : ''}`))); b.append(el('h3', '', 'Zuletzt erlebt'), u); }
    b.append(U.btn(`Mit ${first(pid)} reden`, k.wunsch ? 'btn alt' : 'btn', () => T.open(id))); if (k.werte.length) b.append(el('p', 'small', 'Die Balken sind eine Spielregel und keine Messung an echten Menschen.'));
  }, { title: k.name, sub: V.people[pid].role, face: pid }); };
  const menue = (pid, x, y) => { const h = V.houses.find(h => h.head === pid), id = h?.id || 'empfang'; B.wahl = pid; const items = B.L.menue(pid).map(m => ({ t: m.t, i: icon[m.id] || 'halle', hot: m.id === 'reden' && !!orders[id] || m.id === 'helfen', f: () => { if (!m.geht) return U.toast(m.grund); if (m.id === 'reden') return T.open(id); if (m.id === 'helfen') return game.play(V.byId[m.fn]); if (m.id === 'info') return karte(pid); B.L.bitte(pid, m.id); } })); U.ring(x, y, first(pid), items); };
  const tapped = (t, x, y) => {
    V.sfx.start(); if (title()) return; if (V.weg.film) return V.weg.frei(); if (t.fig) { const q = t.fig.tap; if (q.agent) return U.agent(q.agent); if (q.person) { return menue(q.person, x, y); } } if (t.orb || t.server) return T.open('server'); if (t.desk) return U.desk();
    if (t.screen) return V.live?.da ? Z.frei(t.screen) : T.open(t.screen); if (t.house === 'garten') { U.view && U.close(); return W.focus('garten'); } if (t.house) return T.open(t.house); if (U.view) U.close();
  };
  $('chat').onsubmit = e => { e.preventDefault(); const i = $('ask'), q = i.value.trim(); V.sfx.start(); if (!q) return i.focus(); i.value = ''; i.blur(); T.open('server'); T.ask(q); }; $('chat-kira').onclick = () => { V.sfx.start(); T.open('server'); };
  $('quest').onclick = () => { V.sfx.start(); const z = G.quests[S.quest]?.geh, o = Object.keys(orders)[0], neu = () => V.houses.find(h => !G.fnsOf(h.id).some(f => S.learned[f.id])) || V.houses.find(h => G.fnsOf(h.id).some(f => !S.learned[f.id])); if (z === 'team') return U.hire(); if (z === 'runde') { T.open('server', { quiet: true }); return T.round(); } if (z === 'tisch') return U.desk(); if (z === 'suche') return U.katalog(); if (z === 'melden') return V.leiste.melden(); if (z === 'haus') { const h = neu(); return h && T.open(h.id); } T.open(o || 'server'); };
  $('b-voice').onclick = () => { V.sfx.start(); if (!V.voice.canSpeak) return U.toast('Vorlesen ist hier nicht möglich. Alles steht als Text da.'); S.set.voice = !S.set.voice; if (!S.set.voice) V.voice.hush(); U.voiceUi(); G.save(); U.toast(S.set.voice ? 'Deine Leute sprechen jetzt mit dir.' : 'Stimmen sind aus.'); };

  // Einstieg: Clara begrüßt, dann führt der Kundenauftrag durch die Firma (js/auftrag.js)
  const cap = $('cap'), say = (who, t) => { cap.hidden = false; cap.replaceChildren(U.face(who), el('p', '', t)); V.voice.say([[who, t]]); const f = B?.fig[who]; if (f && !S.set.voice) { f.speaks = true; setTimeout(() => { f.speaks = 0; }, t.length * 58); } return Math.max(2.2, t.length / (S.set.voice ? 13.5 : 17)); };
  // Über der Auswahl: die Frage und gleich daneben „Schrift größer“, für alle, die ohne Lesebrille da sind
  const kopf = () => { const k = el('div', 'wkopf'), b = U.btn('', 'gr', () => { V.sfx.tap(); V.schrift.stufen.at(-1)[0] === S.set.schrift ? V.schrift.setze('') : V.schrift.um(1); wort(); }), t = el('span'), wort = () => { t.textContent = V.schrift.stufen.at(-1)[0] === S.set.schrift ? 'Schrift normal' : 'Schrift größer'; }; b.id = 'start-schrift'; b.append(el('i', '', 'Aa'), t); wort(); k.append(el('h2', '', 'Womit kennst du dich aus?'), b); return k; };
  const wahl = () => { const w = $('wahl'); w.replaceChildren(kopf(), V.sicht.karten('start', V.sicht.an, async id => { const p = V.sicht.wechsle(id, true); body.classList.add('laedt'); await p; body.classList.remove('laedt'); if (W && title()) { W.title(); mood(); } }, true)); };
  const showTitle = () => { body.classList.add('title'); $('intro').hidden = false; wahl(); U.close(); if (W) { W.title(); mood(); } };
  const enter = async now => { await V.sicht.bereit; if (!title()) return; const neu = !S.intro; S.intro = true; G.save(); body.classList.remove('title'); setTimeout(() => { $('intro').hidden = true; }, 600); mood(); U.hud(); U.voiceUi(); U.fit(); V.houses.forEach((h, i) => { cool[h.id] = 1 + i * 1.6; }); if (!W) { flat(); V.sicht.def?.anfang?.(neu && !now); return; } W.overview(); if (neu && !now && !W.calm) V.weg.anfang(say); else if (neu) T.open('empfang'); };
  // Wer schon tippt, während die Welt noch lädt, kommt automatisch hinein, sobald sie steht
  let vorab = null; const warte = b => { if (started) return false; V.sfx.start(); vorab = b; for (const k of [$('go-voice'), $('go-quiet')]) k.disabled = true; b.alt = [...b.childNodes]; b.replaceChildren('Firma wird geladen …'); b.setAttribute('aria-busy', 'true'); return true; }, los = () => { if (!vorab) return; const b = vorab; vorab = null; b.replaceChildren(...b.alt); for (const k of [$('go-voice'), $('go-quiet')]) k.disabled = false; b.removeAttribute('aria-busy'); if (title()) b.click(); };
  $('go-voice').onclick = e => { if (warte(e.currentTarget)) return; V.sfx.start(); S.set.voice = true; S.set.mute = false; V.sfx.mute(false); enter(); }; $('go-quiet').onclick = e => { if (warte(e.currentTarget)) return; S.set.voice = false; S.set.mute = true; V.sfx.mute(true); enter(); };
  const finale = () => { if (S.finale) return; S.finale = true; G.save(); V.sfx.big(); if (W) { W.party = 1; mood(); W.overview(); for (const p in B.fig) B.fig[p].hop = 4; } U.open('finale', '#a64a00', b => { b.append(el('p', 'quote', `Alle ${V.fns.length} Funktionen ausprobiert. Deine Firma arbeitet jetzt so, wie du es dir am ersten Tag gewünscht hast.`)); b.append(U.btn('Deinen Stand ansehen', 'btn', () => U.report())); }, { title: 'Alles leuchtet', sub: 'Jedes Licht am KI-Server ist an', leave: () => { if (W) { W.party = 0; mood(); } } }); };

  // Ohne 3D: dieselbe Firma als Karten
  const flat = () => { const f = $('flat'); if (W || !V.sicht.def?.welt) { f.hidden = true; body.classList.remove('noworld'); return; } f.hidden = false; body.classList.add('noworld'); const c = (id, pid, name, sub, col) => { const b = U.btn('', '', () => T.open(id)), t = el('span'); b.style.setProperty('--h', col); t.append(el('b', '', name), el('span', 'small', sub)); b.append(U.face(pid), t); return b; }; f.replaceChildren(c('server', 'kira', 'KIRA', 'Dein KI-Server', '#ff9f0a'), c('empfang', 'clara', 'Clara Neumann', 'Empfang', '#3b7fd0'), ...V.houses.map(h => c(h.id, h.head, h.app, `${h.name}, ${V.people[h.head].name}`, h.color))); };

  // Abgleich mit dem privaten Speicher der Person auf dieser Seite
  const sync = async () => {
    const c = window.claude; if (!c?.use) return; T.init(); c.use('sample').then(s => { T.sample = s; }, () => { }); c.use('mcp').then(V.echt.init, () => { }); V.voice.init(); const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return; const ref = db.doc(`data/users/${id}/spiel`); let ready = false, busy = false, again = false, t = 0, letzter = null, firma = V.firmen.an;
    const push = async () => { if (!ready || V.firmen.an !== 'start') return; if (busy) { again = true; return; } busy = true; try { await ref.set(G.state()); V.synced = true; } catch (e) { V.synced = false; } busy = false; if (again) { again = false; later(); } }, later = () => { clearTimeout(t); t = setTimeout(push, 5000); };
    ref.onSnapshot(s => { const d = letzter = s.exists ? s.data() : null; if (d && V.firmen.an === 'start') G.merge(d); if (!s.metadata?.fromCache && !ready) { ready = true; V.synced = true; if (S.intro && (!d || Object.keys(d.learned || {}).length < Object.keys(S.learned).length)) later(); } }, () => { ready = false; V.synced = false; }); G.on('saved', later).on('reload', () => { if (V.firmen.an === firma) return; firma = V.firmen.an; if (firma !== 'start') return; if (letzter) G.merge(letzter); later(); });
  };

  const step = d => {
    if (!started || !S.intro || title()) return 0; if (T.at && T.at !== 'server' && T.at !== 'runde') talked = headId(T.at); if (!T.at && !Z.open && (hold.length || W?.with)) lass(); if (!V.weg.film) spawnT -= d; for (const id in cool) if (cool[id] > 0) cool[id] -= d;
    if (V.weg.an) { const h = V.weg.schritt.haus; for (const id in orders) if (id !== h) drop(id); if (!V.weg.film && !orders[h] && V.weg.fn()) spawn(h, V.weg.fn(), V.weg.schritt.titel); } else if (spawnT < 0) { const dolm = S.agents.filter(a => a.role === 'dolm').length, max = 2 + Math.floor(G.count() / 8) + dolm * 2, free = V.houses.filter(h => h.id !== 'geld' && !orders[h.id] && !(cool[h.id] > 0) && B?.L.per[h.head]?.zu !== 'weg'); if (free.length && Object.keys(orders).length < max) { const open = free.filter(h => G.fnsOf(h.id).some(f => !S.learned[f.id])); spawn(rnd(open.length ? open : free).id); } spawnT = dolm ? 1.5 : 3; }
    if (B && (lifeT -= d) < 0) { lifeT = 20; try { localStorage.setItem(LEBEN(), JSON.stringify(B.L.sichern())); } catch (e) { /* ohne Speicher beginnt der Tag eben neu */ } } return agents(d);
  };
  const loop = t => { requestAnimationFrame(loop); if (document.hidden) return; const d = W ? Q.takt(t) : V.sicht.zeit(t); if (!d) return; const n = step(d); V.arbeit.tick(d); V.sicht.tick(d); U.tick(d); Z.tick(d); V.alarm.tick(d); V.leiste.tick(d); if (!W) { V.Live?.takt(d); if (!warm && started) { warm = true; body.classList.add('da'); } return; } if (V.Live && V.Live.deckt || Z.open && Z.covers) { V.Live?.takt(d); return; } V.flug.tick(d); W.move(d); V.Live?.takt(d); showPins(n); V.alarm.zeige(W); V.leiste.zeige(W); Q.vor(W.r.getContext()); W.draw(); Q.nach(); if (!warm) { warm = true; body.classList.add('da'); } };

  // Die 3D-Welt entsteht erst, wenn eine Ansicht sie braucht. Ansichten ohne 3D legen sie schlafen, das spart Akku und Speicher.
  let stufe0 = null, rast = null, weltArt = '';
  const weltAuf = async art => {
    if (W && weltArt === art) return true; if (rast && rast.art === art && !rast.W.r.getContext().isContextLost()) { ({ W, B, you } = rast); V.w = W; rast = null; weltArt = art; $('world').hidden = $('pins').hidden = false; runs.clear(); S.agents.forEach(join); mood(); W.size(); W.lampsAll(); return true; } if (W) weltZu(); $('world').hidden = false; W = null;
    const w = stufe0; if (!w?.stufe) return false; V.layout?.(art); if (rast) weltWeg(); try { await V.Crowd.warm(w.stufe >= 3 ? 2 : w.stufe >= 2 ? 1 : 0); W = V.w = new V.World($('world'), Q.w, art); } catch (e) { console.error(e); W = V.w = null; }
    if (W) { B = W.lebe({ blase, blaseWeg, leben: { gelernt: G.isLearned, gebaut: id => id === 'empfang' || G.isBuilt(id) } }); try { B.L.laden(JSON.parse(localStorage.getItem(LEBEN()))); } catch (e) { /* erster Tag */ }
      B.L.on('wunsch', e => { const h = B.L.per[e.p].haus; if (!V.weg.an && !e.umbau && V.byId[e.fn] && G.isBuilt(h) && !orders[h]) spawn(h, V.byId[e.fn], B.L.karte(e.p).wunsch?.text); }).on('phase', mood).on('nacht', () => { gone = true; mood(); }).on('morgen', () => { gone = false; mood(); });
      W.lampsAll(); W.onTap = tapped; W.moved = () => { $('ask').blur(); U.unring(); }; you = W.person({ look: V.boss.look, sp: 4.4, ...W.chefAt() }); you.you = true; for (const h of V.houses) if (S.built[h.id]) W.build(h.id, true); for (const r of runs.values()) r.tag?.remove(); runs.clear(); S.agents.forEach(join); mood(); (S.intro ? W.overview() : W.title()); Object.assign(W.cur, W.to); if (!S.intro) W.cur.dist *= 1.35; $('world').onwebglcontextlost = null; $('world').addEventListener('webglcontextlost', e => { e.preventDefault(); Q.kontextWeg(); setTimeout(() => { if (W && W.r.getContext().isContextLost()) { U.toast('Die 3D-Anzeige ist gerade weg. Hier geht es ohne sie weiter.'); V.sicht.wechsle('bruecke', true); } }, 4000); }); W.move(.016); try { await W.r.compileAsync(W.s, W.cam); await Schweben.vorwaermen(W.r, W.s, W.cam, [W.mat, W.glowMat]); } catch (e) { /* dann wird beim ersten Bild übersetzt */ } }
    weltArt = W ? art : ''; $('pins').hidden = !W; if (W && started) V.flug.init(); return !!W;
  };
  const weltZu = () => { $('pins').hidden = true; if (!W) { $('world').hidden = true; return; } lass(); for (const id in orders) pin[id].hidden = true; for (const r of runs.values()) { r.tag?.remove(); if (r.fig) W.remove(r.fig); } runs.clear(); for (const [b] of sit) blaseWeg(b); rast = { W, B, you, art: weltArt }; W = V.w = null; B = null; you = null; weltArt = ''; $('world').hidden = true; };
  // Andere Bauweise der Welt: die alte ganz abbauen, damit nie zwei im Speicher liegen
  const weltWeg = () => { if (!rast) return; try { rast.W.ende?.(); } catch (e) { console.error(e); } rast = null; const c = $('world'), n = c.cloneNode(false); c.replaceWith(n); };
  // Andere Firma: Schilder, Räume und Leute tragen andere Namen, also Leiste und Welt neu beschriften
  const firmaNeu = async () => { body.classList.add('laedt'); T.abort?.(); T.vergiss?.(); U.close(); V.leiste.namen(); const a = V.sicht.an, art = weltArt; if (W || rast) { weltZu(); weltWeg(); } if (art) { V.sicht.def.stopp?.(); if (!await weltAuf(art)) { body.classList.remove('laedt'); return V.sicht.tausche('bruecke'); } } V.sicht.frisch(a); U.hud(); body.classList.remove('laedt'); };
  const start = async data => {
    if (started) return; if (data && data.s) Object.assign(S, data.s); else G.load(); V.schrift.anwenden(); mkPins(); const off = S.intro ? G.offline() : null; V.sfx.mute(S.set.mute); V.Sound?.arm();
    const w = await Q.start({ anwenden: (w, g) => { body.classList.toggle('plain', w.stufe < 3); W && W.stufe(w); void g; }, speichern: true }); if (S.set.q !== 'auto') Q.setze(+S.set.q);
    stufe0 = w; for (const p in V.people) if (p !== 'kira') V.faces[p] ||= `img/leute/${p}.webp`;
    V.thema.setze(S.set.thema, true); await V.sicht.wechsle(V.sicht.wahl(), true);
    if (S.intro) { body.classList.remove('title'); $('intro').hidden = true; } else showTitle(); flat(); started = true; V.flug.init(); V.alarm.init(); V.leiste.init(); U.hud(); U.voiceUi(); U.fit(); requestAnimationFrame(loop); if (off && (off.runs || off.min > 30)) setTimeout(() => U.report(off), 900); sync().catch(() => { }); setTimeout(gesichter, 400); los();
    new MutationObserver(mood).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', mood); addEventListener('resize', () => Q.neuGross()); addEventListener('pagehide', () => G.sofort()); document.addEventListener('visibilitychange', () => { V.sfx.sleep(document.hidden); if (document.hidden) G.sofort(); });
  };
  // Porträts entstehen aus den Figuren, eins nach dem anderen, damit kein Bild hängt
  const gesichter = async () => { if (!W || !V.neueGesichter) return; for (const p in V.people) { if (p === 'kira') continue; try { V.faces[p] = W.portraet(p, V.people[p].look, V.people[p].robot); } catch (e) { return; } await wait(60); } for (const h of V.houses) pin[h.id].querySelector('.face')?.replaceWith(U.face(h.head)); const k = $('auftrag'); if (k.childElementCount) { k.dataset.nr = ''; V.weg.karte(); } };
  V.voice.hum = lines => { if (S.set.mute || !V.Sound) return; const [p, t] = lines[0] || []; if (!t) return; const m = V.Sound.murmur(p, t), f = B?.fig[p]; if (f) { f.speaks = true; setTimeout(() => { f.speaks = 0; }, (m?.dur || 1.5) * 1e3); } };
  window.claude?.hot?.snapshot?.(() => ({ s: G.state() }));
  if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
}
