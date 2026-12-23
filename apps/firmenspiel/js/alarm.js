// Alarme und Meldungen: Wer arbeitet, aber stumm ist oder den Bildschirm nicht teilt, löst einen Alarm aus, und dazu entsteht sofort eine Meldung.
// Zwei Quellen: die erfundenen Leute der Firma (Spiel) und alle, die diese Seite gerade offen haben (V.duell.leute). Deren Angaben setzt jede Person selbst, gemessen wird nichts.
{
  const S = V.S, G = V.G, U = V.ui, T = V.talk, Z = V.stage, el = V.el, ic = U.ic, btn = U.btn, $ = id => document.getElementById(id), KEY = () => V.firmen.schluessel('chefsache-tickets'), MAX = 3, body = document.body;
  const ART = {
    stumm: { i: 'micaus', kurz: 'arbeitet, ist aber stumm', du: 'arbeitest, bist aber stumm', titel: n => `${n}: Mikrofon ist aus`, was: 'Mikrofon einschalten oder kurz sagen, dass gerade Ruhe nötig ist.', dank: ['Oh, ich war stumm! Danke, jetzt hört ihr mich.', 'Ach, das Mikro. Ich rede seit fünf Minuten mit mir selbst.', 'Danke für den Hinweis, Mikro ist an.'] },
    schirm: { i: 'schirmaus', kurz: 'arbeitet, teilt den Bildschirm nicht', du: 'arbeitest, teilst aber deinen Bildschirm nicht', titel: n => `${n}: Bildschirm wird nicht geteilt`, was: 'Bildschirm teilen, damit alle mitsehen können.', dank: ['Stimmt, ihr seht ja nichts. Jetzt teile ich meinen Bildschirm.', 'Danke, ich dachte, ihr seht das schon. Bitte sehr.', 'Moment … so, jetzt ist er für alle da.'] },
  };
  let zettel = [], nr = 1, naechster = 14, seit = new Map(), pins = new Map(), ich = { arbeit: false, mikro: true, schirm: true }, wechsel = 0; const leute = () => typeof V.duell?.leute === 'function' ? V.duell.leute() : [], kurz = z => z.ich ? ART[z.art].du : ART[z.art].kurz; const offen = () => zettel.filter(z => !z.fertig), kopf = haus => G.house(haus)?.head, vor = p => V.people[p].name.split(' ')[0];
  const sichern = () => { try { localStorage.setItem(KEY(), JSON.stringify({ nr, z: zettel.filter(z => !z.live).slice(-20) })); } catch (e) { /* ohne Speicher gelten die Meldungen nur für heute */ } };
  const uhrzeit = t => new Date(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
  const hud = () => { const n = offen().length, b = $('b-alarm'); b.hidden = !n; b.lastElementChild.textContent = n === 1 ? '1 Alarm' : `${n} Alarme`; b.setAttribute('aria-label', `${n === 1 ? '1 offener Alarm' : `${n} offene Alarme`}. Meldungen ansehen`); for (const z of zettel) if (z.fertig && pins.has(z.nr)) { pins.get(z.nr).remove(); pins.delete(z.nr); } if (U.view === 'alarm') A.oeffne(); };

  const A = V.alarm = {
    offen, status: () => ({ ...ich }), satz: z => `${z.live ? z.name : V.people[kopf(z.haus)].name} ${kurz(z)}`,
    laden() { for (const b of pins.values()) b.remove(); pins.clear(); const live = zettel.filter(z => z.live && !z.fertig); zettel = []; nr = 1; try { const d = JSON.parse(localStorage.getItem(KEY())); if (d && Array.isArray(d.z)) { zettel = d.z.filter(z => z && ART[z.art] && V.houses.some(h => h.id === z.haus) && Number.isFinite(z.t) && Number.isInteger(z.nr)).map(z => ({ nr: z.nr, art: z.art, haus: z.haus, t: z.t, fertig: Number.isFinite(z.fertig) ? z.fertig : 0 })).slice(-20); nr = Math.max(0, ...zettel.map(z => z.nr)) + 1; } } catch (e) { /* neuer Tag */ } for (const z of offen()) A.pin(z); for (const z of live) zettel.push({ ...z, nr: nr++ }); hud(); },
    init() { A.laden(); G.on('reload', A.laden); $('b-alarm').onclick = () => { V.sfx.tap(); A.oeffne(); }; V.duell?.on?.('leute', () => { if (U.view === 'alarm') A.oeffne(); }); },
    // Neuer Alarm: Ton, Blase über dem Kopf und sofort eine Meldung
    melde(o) {
      const z = { nr: nr++, t: Date.now(), fertig: 0, ...o }; zettel.push(z); if (zettel.length > 40) { const alt = zettel.shift(); pins.get(alt.nr)?.remove(); pins.delete(alt.nr); } if (!z.live) A.pin(z); if (!S.set.mute) V.Sound?.alarm ? V.Sound.alarm() : V.sfx.no(); const n = z.live ? z.name : vor(kopf(z.haus)); const t = U.toast(`${n} ${kurz(z)}. Das steht jetzt bei „Wartet auf dich“.`); void t; const b = $('b-alarm'); hud(); b.classList.remove('neu'); void b.offsetWidth; b.classList.add('neu'); sichern(); return z;
    },
    pin(z) { const b = btn('', 'pin alarm'), n = vor(kopf(z.haus)); b.append(ic(ART[z.art].i), el('span', 'tx', z.art === 'stumm' ? 'Stumm' : 'Teilt nicht')); b.setAttribute('aria-label', `Alarm: ${n} ${ART[z.art].kurz}. Meldung öffnen`); b.onclick = () => { V.sfx.tap(); A.zettel(z); }; b.hidden = true; $('pins').append(b); pins.set(z.nr, b); },
    loese(z, wie) { if (z.fertig) return; z.fertig = Date.now(); if (!z.live) { G.earn(3); G.log(`Meldung ${z.nr} erledigt`); const f = V.game.leben()?.fig[kopf(z.haus)]; if (f) f.hop = 1; } V.sfx.ok(); G.save(true); sichern(); hud(); U.hud(); void wie; },
    // Wird ein Gespräch in der Abteilung geöffnet, ist die Sache mit einem Satz erledigt
    gespraech(haus) { const z = offen().find(z => !z.live && z.haus === haus); if (!z) return null; A.loese(z); return ART[z.art].dank[z.nr % 3]; },
    tick(d) {
      if (body.classList.contains('title') || V.weg.film || !S.intro) return; const B = V.game.leben();
      if (!V.sicht.ruhig && !U.view && !Z.open && !(V.weg.an && S.weg < 4) && (naechster -= d) < 0) { naechster = 55 + Math.random() * 50; const da = offen().filter(z => !z.live), frei = V.houses.filter(h => S.built[h.id] && !da.some(z => z.haus === h.id) && !V.game.orders[h.id] && B?.L.per[h.head]?.zu !== 'weg'); if (da.length < MAX && frei.length) A.melde({ art: Math.random() < .5 ? 'stumm' : 'schirm', haus: frei[Math.random() * frei.length | 0].id }); }
      if ((wechsel -= d) > 0) return; wechsel = 1; const l = [...leute(), { id: 'ich', ich: true, name: 'Du', tut: ich.arbeit ? 'arbeitet' : 'schaut', mikro: ich.mikro, schirm: ich.schirm }], t = Date.now(), da = new Set(); // Leute mit offener Seite: erst nach 20 Sekunden, damit ein kurzer Griff zum Mikro keinen Alarm auslöst
      for (const p of l) for (const [art, ok] of [['stumm', p.mikro], ['schirm', p.schirm]]) { const k = p.id + art; if (p.tut !== 'arbeitet' || ok !== false) continue; da.add(k); if (!seit.has(k)) seit.set(k, t); else if (t - seit.get(k) > 20e3 && !zettel.some(z => z.k === k && !z.fertig)) A.melde({ art, live: true, k, name: p.name, farbe: p.farbe, ich: !!p.ich }); }
      for (const k of [...seit.keys()]) if (!da.has(k)) { seit.delete(k); const z = zettel.find(z => z.k === k && !z.fertig); if (z) A.loese(z); }
    },
    zeige(W) { if (!pins.size) return; const B = V.game.leben(), zu = body.classList.contains('title') || V.weg.film; for (const [n, b] of pins) { const z = zettel.find(z => z.nr === n), f = B?.fig[kopf(z.haus)]; b.hidden = zu || !f || !f.m.visible || W.with === f || !V.leiste.nah(W); if (b.hidden) continue; const q = W.project(f.x, f.y + 3.3, f.z), out = !q.on || q.x < -30 || q.x > W.w - W.inset.r + 30 || q.y < 70 || q.y > W.hh - W.inset.b + 40; b.style.visibility = out ? 'hidden' : ''; if (!out) b.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; b.classList.toggle('near', W.cur.dist < W.fit(40, 34)); } },

    // Eine Meldung mit den drei Dingen, die man damit tun kann
    zettel(z) {
      const a = ART[z.art], h = G.house(z.haus), n = z.live ? z.name : V.people[h.head].name; U.open('ticket', h?.color || '#c0392b', b => {
        const k = el('div', 'ticket' + (z.fertig ? ' ok' : '')), kopfz = el('div', 'tk'), i = el('span', 'ti'); i.append(ic(z.fertig ? 'check' : a.i)); kopfz.append(i, el('b', '', `Meldung ${z.nr}`), el('span', 'small', `${uhrzeit(z.t)} Uhr`)); k.append(kopfz, el('p', '', `${n} ${kurz(z)}.`), el('p', 'small', a.was)); b.append(k); if (z.fertig) { b.append(el('p', 'small', `Erledigt um ${uhrzeit(z.fertig)} Uhr.`)); return; }
        if (!z.live) { const c = btn(`${vor(h.head)} ansprechen`, 'btn', () => T.open(z.haus)); c.id = 'tk-rede'; b.append(c); } const st = el('p', 'small'); st.setAttribute('role', 'status'); const p = btn('Meldung schließen', 'btn alt', () => { A.loese(z); A.oeffne(); }); p.id = 'tk-zu'; b.append(p);
        if (V.echt?.da) { const e = btn('Auch in meinem Macro anlegen', 'btn alt', async () => { e.disabled = true; st.textContent = 'Wird angelegt …'; try { const u = await V.echt.aufgabe(a.titel(n)); st.textContent = 'Die Aufgabe liegt jetzt in deinem Macro. '; if (u) { const l = el('a', '', 'Öffnen'); l.href = u; l.target = '_blank'; l.rel = 'noopener'; st.append(l); } } catch (x) { e.disabled = false; st.textContent = V.echt.wort(x); } }); e.id = 'tk-macro'; b.append(e, st); }
      }, { title: a.titel(z.live ? z.name : vor(h.head)), sub: z.live ? 'Gerade auf dieser Seite' : h.name, ...(h ? { face: h.head } : {}) });
    },
    oeffne() {
      U.open('alarm', '#c0392b', b => {
        const zeile = z => { const h = G.house(z.haus), r = btn('', 'ag' + (z.fertig ? ' fertig' : ''), () => A.zettel(z)), i = el('span', 'hi'), t = el('span'); i.style.setProperty('--c', z.fertig ? 'var(--mute)' : '#c0392b'); i.append(ic(z.fertig ? 'check' : ART[z.art].i)); t.append(el('b', '', z.live ? z.name : V.people[h.head].name), el('span', 's', kurz(z))); r.append(i, t, el('span', 'num2', `Nr. ${z.nr}`)); return r; }, o = offen(), l = el('div', 'list');
        if (o.length) l.append(...o.slice().reverse().map(zeile)); else l.append(el('p', 'quote', 'Alles gut. Wer gerade arbeitet, ist zu hören und zeigt seinen Bildschirm.')); b.append(l);
        const sw = (id, t, k) => { const r = el('div', 'set'), s = btn('', 'sw', () => { ich[k] = !ich[k]; s.setAttribute('aria-checked', ich[k]); V.duell?.status?.(k === 'arbeit' ? { tut: ich.arbeit ? 'arbeitet' : 'schaut', ort: T.at && G.house(T.at) ? T.at : 'halle' } : { [k]: ich[k] }); }); s.id = id; s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', ich[k]); s.setAttribute('aria-label', t); r.append(el('span', '', t), s); return r; };
        if (V.duell?.status) { const p = leute(); b.append(el('h3', '', 'Dein Status für die anderen'), sw('st-arbeit', 'Ich arbeite gerade', 'arbeit'), sw('st-mikro', 'Mikrofon an', 'mikro'), sw('st-schirm', 'Bildschirm geteilt', 'schirm'), el('p', 'small', p.length ? `${p.length === 1 ? 'Eine weitere Person hat' : `${p.length} weitere Leute haben`} diese Seite offen. Jede Person stellt ihren Status selbst ein.` : 'Jede Person stellt ihren Status selbst ein. Gemessen oder aufgezeichnet wird nichts.')); }
        const f = zettel.filter(z => z.fertig).slice(-6).reverse(); if (f.length) { const x = el('div', 'list'); x.append(...f.map(zeile)); b.append(el('h3', '', 'Erledigt'), x); }
      }, { title: 'Alarme und Meldungen', sub: 'Wer arbeitet, soll zu hören und zu sehen sein' });
    },
  };
}
