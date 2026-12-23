// „Kurz gezeigt“: Kurzvideos aus der eigenen Firma. Eine Karte, ein Auftrag, zwei passende Knöpfe. Nach oben wischen oder unten auf „Weiter“ tippen.
// Zweck: Wer nur eine Minute und eine Hand frei hat, kommt hier schneller auf den Stand, weil immer genau eine Sache groß da ist.
// Regeln: Wischen entscheidet nie etwas. Gefragt wird mit der gemeinsamen Fragekarte (A.frage), dort steht nach jeder Antwort „Rückgängig“. Der Stapel hat ein Ende.
// Aufbau: 1 Stapel · 2 Bild und Untertitel · 3 Knöpfe einer Karte · 4 Schlusskarte · 5 „Was daraus wird“ (Computer) · 6 Nachricht an das Team · 7 Blättern und Tasten
{
  const S = V.S, G = V.G, U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, ruhig = matchMedia('(prefers-reduced-motion:reduce)'), klemm = (x, a, b) => Math.max(a, Math.min(b, x));
  const BEDENK = 3000, MENSCHEN = 3, KEY = () => V.firmen?.schluessel?.('kira-kurz') || 'kira-kurz';
  const btn = (t, c, f) => { const b = el('button', c, t); b.type = 'button'; b.onclick = e => { V.sfx.start(); f(e); }; return b; }, knopf = (i, t, c, f) => { const b = btn('', c, f); b.append(ic(i), el('span', '', t)); return b; };
  let D = null, karten = [], jetzt = null, zk = null, schirm = null, form = '', ab = [], halte = new Map(), danach = new Map(), gesehen = new Set(), runde = null, vorhin = null;

  const ki = id => A.von(id), wer = id => ki(id) || V.people[id] || { name: id }, vor = id => id === 'max' ? 'Max' : wer(id).name.split(' ')[0], farbe = id => ki(id)?.farbe || V.status?.farbe?.(id) || '#5fa3e6', macht = id => ki(id)?.macht || V.people[id]?.role || '';
  const gesicht = id => ki(id) ? V.avatar.bau(id, { vor: 'robo' }) : U.face(id), budget = id => V.budget?.offen?.(id) || null, uhr = t => new Date(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
  const sprich = (id, t) => { if (!S.set.voice || S.set.mute || !t) return; V.avatar.redet(id, true); V.voice.say([[id, t]]); };
  const merkeGesehen = nr => { if (!nr || gesehen.has(nr)) return; gesehen.add(nr); try { localStorage.setItem(KEY(), JSON.stringify([...gesehen].slice(-160))); } catch (e) { /* ohne Speicher gilt es bis zum Schließen */ } };

  /* ---------- 1 Stapel: Fragen zuerst, dann deine fertigen Aufträge, dann was gerade läuft, zuletzt Neues von den Menschen. Am Ende ist Schluss ---------- */
  // Eine Karte: { id: Person, fest: Nummer eines fertigen Vorgangs oder 0 für das, was gerade läuft, eigen, ende }
  const fertige = () => { const m = new Map(); for (const x of V.zeit.alle(x => x.nr && x.phase === 'fertig' && x.wer !== 'du' && (x.art === 'arbeit' || x.art === 'mensch'))) m.set(x.nr, x); return [...m.values()].sort((a, b) => b.t - a.t); };
  const vonDir = x => S.ki.fertig.some(f => f.id === x.r && f.wer === x.wer && Math.abs(f.t - x.t) < 4000), zeigt = x => x.bsp || V.freigabe?.schirm?.(x.wer)?.an !== false;
  const stapel = () => {
    const l = [], da = new Set(), f = fertige(), neu = (id, fest = 0, eigen = false) => { l.push({ id, fest, eigen }); };
    for (const x of [...A.fragen(), ...(V.budget?.offen?.() || [])]) if (ki(x.wer) && !da.has(x.wer)) { da.add(x.wer); neu(x.wer); }
    const mein = f.filter(x => ki(x.wer) && vonDir(x) && !gesehen.has(x.nr)).slice(0, 3); for (const x of mein) neu(x.wer, x.nr, true);
    for (const x of A.alle()) if (x.phase !== 'fertig' && !da.has(x.wer)) { da.add(x.wer); neu(x.wer); }
    for (const k of V.kollegen) if (!da.has(k.id) && !mein.some(x => x.wer === k.id)) neu(k.id, f.find(x => x.wer === k.id)?.nr || 0);
    for (const x of f.filter(x => x.art === 'mensch' && V.people[x.wer] && !gesehen.has(x.nr) && zeigt(x)).slice(0, MENSCHEN)) neu(x.wer, x.nr);
    l.push({ id: '', ende: true, fest: 0 }); return l;
  };
  const reihe = k => V.zeit.von(k.id).filter(x => x.nr === k.fest), letzter = k => reihe(k).at(-1) || null, lauf = k => k.fest || k.ende ? null : A.lauf(k.id);
  // Was auf einer Karte gerade gilt: halt | zurueck | film | budget | frage | pause | live | frei | ende
  const laufNr = id => V.zeit.von(id).at(-1)?.nr || 0, fremd = k => k === jetzt && zk?.lage === 'rueckblick' && (!k.fest || zk.eintrag?.nr !== k.fest), frisch = k => !!A.lauf(k.id) && (!k.fest || laufNr(k.id) === k.fest); // frisch: Der Vorgang der Karte ist noch im Gang oder eben erst fertig
  const lage = k => {
    if (k.ende) return 'ende'; if (halte.has(k)) return 'halt'; if (fremd(k)) return 'zurueck';
    if (k.fest) return 'film'; const l = A.lauf(k.id); if (!l) return 'frei'; if (budget(k.id)) return 'budget'; const st = A.stand(k.id); return st === 'fragt' ? 'frage' : st === 'pause' ? 'pause' : st === 'fertig' ? 'film' : 'live';
  };
  const was = k => { const l = lauf(k), e = k.fest ? letzter(k) : null, r = l?.r || e && A.rezept(e.r); return { l, e, r, fn: r?.fn || e?.fn || '', titel: l?.r.titel || e?.titel || `${vor(k.id)} hat gerade Zeit`, ergebnis: e ? e.satz : l?.phase === 'fertig' ? l.satz : '', nein: !!e && V.zeit.von(k.id).findLast(x => x.nr === e.nr && (x.art === 'ja' || x.art === 'nein'))?.art === 'nein' }; };
  const karteVon = id => karten.find(k => k.id === id && !k.fest) || karten.find(k => k.id === id && !k.eigen) || karten.find(k => k.id === id);
  const aufLive = k => { k.fest = 0; k.eigen = false; k.ok = null; k.spul = false; if (k === jetzt) { zk.stelle(null); male(k); } else bild(k); kreise(); };
  // Nächste sinnvolle Karte: der Reihe nach, nie ein Sprung
  const platz = k => karten.indexOf(k);

  // Du kommst dazu, während schon gearbeitet wird. Beim allerersten Mal ist einer deshalb schon weiter, und die erste Frage steht nach wenigen Sekunden da.
  // Was er vorher getan hat, steht wie immer im Rückblick
  const mittendrin = id => { const l = A.lauf(id), n = (l?.r.frag?.bei || 0) - 1, nr = laufNr(id); if (!l || l.schritt || n < 1) return; for (let i = 0; i < n; i++) V.zeit.merk({ art: 'arbeit', wer: id, haus: V.byId[l.r.fn].house, titel: l.r.titel, satz: l.r.ich[i], fn: l.r.fn, r: l.r.id, nr, schritt: i, von: l.von, phase: 'tut' }); l.schritt = n; l.satz = l.r.ich[n]; };

  /* ---------- 2 Bild und Untertitel: Der Ausschnitt folgt dem Mauszeiger, deshalb ist Macro auch am Handy lesbar ---------- */
  const quelle = k => k === jetzt && zk ? zk.quelle() : k.fest ? V.zeit.lauf(letzter(k)) : A.lauf(k.id);
  const blick = (k, weich) => {
    if (!k.film || !D) return; const w = k.film.clientWidth, h = k.film.clientHeight; if (!w || !h) return; const hoch = h < 104 ? 'winzig' : h < 200 ? 'flach' : ''; if (k.film.dataset.hoehe !== hoch) k.film.dataset.hoehe = hoch; const l = quelle(k), b = l && A.bild(l).box, hoehe = w / 1.6, ganz = Math.min(1, h / hoehe), s = k.spul && h > 230 || !l ? ganz : Math.max(h / hoehe, w < 560 ? 1.35 : 1);
    if (k.weite !== w) { k.weite = w; k.blick.style.width = w + 'px'; k.blick.style.height = hoehe + 'px'; } const mitte = b && l.phase !== 'fertig', cx = mitte ? A.bild(l).tut === 'type' ? b[0] + Math.min(b[2], .4) / 2 : b[0] + b[2] / 2 : .5, cy = mitte ? b[1] + b[3] / 2 : .3, bw = w * s, bh = hoehe * s;
    let y = bh <= h + 1 ? (h - bh) / 2 : klemm(h * .46 - cy * bh, h - bh, 0); const x = bw <= w ? (w - bw) / 2 : klemm(w * .5 - cx * bw, w - bw, 0);
    // Oben liegen Schild und Knöpfe, unten der Untertitel. Läge die Stelle, um die es geht, darunter, rückt das Bild ein Stück beiseite. So verdeckt nie ein Satz, was er beschreibt
    if (mitte && hoch !== 'winzig') { const o = k.schild.hidden ? 0 : k.schild.offsetTop + Math.max(k.schild.offsetHeight, form === 'hoch' ? 50 : 0) + 6, u = h - (k.satz.hidden ? 0 : k.satz.offsetHeight + 24), tippt = A.bild(l).tut === 'type', f = Math.max(klemm(w * .015, 9, 14), 13.5 / s), zeilen = tippt ? Math.ceil(A.bild(l).text.trim().length * f * .52 / Math.max(40, b[2] * w - f * 1.4)) : 0 /* so hoch wird das Feld, wenn alles geschrieben ist */, t = b[1] * bh, e = Math.max((b[1] + b[3]) * bh, t + (zeilen * 1.4 + .6) * f * s * !!zeilen), zeiger = tippt ? 0 : 36 * s; if (y + e + zeiger > u) y -= klemm(y + e + zeiger - u, 0, Math.max(0, h - u + 6)); k.blick.toggleAttribute('data-tief', y + e + zeiger > u + 4); if (y + t < o + 4) y += klemm(o + 4 - y - t, 0, o);
      const z = x + (b[0] + b[2] * (tippt ? .96 : .5)) * bw; k.blick.dataset.rand = zeilen > 1 || z > w - 4 ? 'weg' : z > w - 84 ? 'links' : ''; } // Stößt der Zeiger rechts an, steht sein Name links von ihm, unten steht er darüber
    k.blick.style.transition = weich && !ruhig.matches ? 'transform .7s cubic-bezier(.35,.05,.2,1)' : 'none'; k.blick.style.setProperty('--s', s.toFixed(3)); k.blick.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${s.toFixed(4)})`;
  };
  const bild = k => { if (k.ende || !k.poster) return; const l = k.fest ? V.zeit.lauf(letzter(k)) : A.lauf(k.id), n = l ? A.bild(l).img : ''; if (n && k.posterBild !== n) { k.posterBild = n; V.bild(n).then(u => { if (u && k.posterBild === n) k.poster.src = u; }, () => { }); } blick(k); };
  const abspielen = k => { const l = reihe(k); if (!l.length || !zk) return; k.gelaufen = true; zk.zeig(l[0]); if (l.length > 1) zk.spiel(true, k.fest); male(k); };
  const anhaltenOderWeiter = () => { const k = jetzt; if (!k || k.ende || !zk) return; V.sfx.tap(); if (zk.laeuft) zk.halt(); else if (k.fest && zk.eintrag === reihe(k).at(-1)) abspielen(k); else if (zk.lage === 'rueckblick') zk.spiel(true, k.fest || 0); male(k); };
  const spulen = an => { const k = jetzt; if (!k || k.ende) return; k.spul = an; if (an) { if (zk.lage === 'live') zk.sprung(-1); else zk.halt(); } else if (k.fest) zk.zeig(letzter(k)); else zk.stelle(null); male(k); blick(k, true); };

  // Karte zeichnen. Der untere Teil wird nur neu gebaut, wenn sich die Lage ändert, damit nichts unter dem Finger wegspringt
  const male = k => {
    if (!D || !k?.el) return; if (k.ende) return schluss(k); if (k.fk) { k.fk.neu(); k.fk.el.hidden = !k.fk.art; } const q = lage(k), w = was(k), da = k === jetzt, e = da && zk?.lage === 'rueckblick' ? zk.eintrag : null, l = w.l, mensch = !ki(k.id); k.el.dataset.lage = q; k.el.setAttribute('aria-label', `${vor(k.id)}: ${w.titel}`);
    // Schild oben: Jetzt oder Rückblick, immer beschriftet
    const alt = !!k.fest || !!e, x = e || w.e, t = alt ? `Rückblick ${x ? uhr(x.t) : ''}${x?.bsp ? ', Beispiel' : ''}` : q === 'frei' ? 'Hat gerade Zeit' : q === 'pause' ? l?.du ? 'Du machst das gerade' : 'Angehalten' : q === 'frage' || q === 'budget' ? 'Wartet auf dich' : l ? `Jetzt, Schritt ${Math.min(l.von, l.schritt + 1)} von ${l.von}` : 'Jetzt';
    if (k.schild.lastChild.textContent !== t) k.schild.lastChild.textContent = t; k.schild.dataset.art = alt ? 'alt' : q === 'frei' || q === 'pause' ? 'ruht' : 'live'; k.zurueck.hidden = form === 'breit' || da && zk.eintraege.length < 2; k.zurueck.disabled = !da;
    // Untertitel: was er gerade sagt. Am Ende einer Aufnahme steht unten schon das Ergebnis, dann bleibt das Bild frei
    const aus = da && k.fest && !zk.laeuft && zk.eintrag?.phase === 'fertig', satz = k.spul ? e?.satz || l?.satz || '' : q === 'frage' ? '' : q === 'budget' ? budget(k.id).text : mensch ? '' : k.fest ? e && !aus ? e.satz : '' : e ? e.satz : l ? l.satz : ki(k.id)?.satz || '';
    k.satz.hidden = !satz; if (satz && k.satz.firstChild.textContent !== satz) { k.satz.firstChild.textContent = satz; if (da) { k.satz.classList.remove('neu'); void k.satz.offsetWidth; k.satz.classList.add('neu'); } }
    const steht = da && zk.lage === 'rueckblick' && !zk.laeuft && !k.spul && k.fest; k.los.hidden = !steht || !!k.fk?.art; if (steht) { const n = aus && k.gelaufen ? 'Nochmal ansehen' : aus ? 'Abspielen' : 'Weiter ansehen'; if (k.los.dataset.wort !== n) { k.los.dataset.wort = n; k.los.lastChild.textContent = n; } }
    // Schritte wie bei kurzen Filmen: ein Strich je Schritt
    const von = e?.von || l?.von || w.e?.von || 0, bis = e ? e.phase === 'fertig' ? von : e.schritt : l ? l.schritt : von; if (k.striche.childElementCount !== von) k.striche.replaceChildren(...Array.from({ length: von }, () => el('i'))); [...k.striche.children].forEach((s, i) => { s.className = i < bis ? 'da' : i === bis ? 'jetzt' : ''; });
    unten(k, q, w); blick(k, true); if (da) { D.w.dataset.lage = q; D.w.toggleAttribute('data-spul', !!k.spul); weiterKnopf(); rechts(k, q, w); }
  };

  /* ---------- 3 Knöpfe einer Karte ---------- */
  const unten = (k, q, w) => {
    const h = halte.get(k), art = k.fk?.art || '', mensch = !ki(k.id), sig = [q, art, w.titel, k.fest, k.wahl, k.spul, k.ok?.text, h?.text, w.nein, w.ergebnis].join('|'); k.kopf.hidden = k.schild.hidden = !!k.spul; k.el.dataset.frage = art; if (k === jetzt) D.w.dataset.frage = art; if (k.sig === sig) return; k.sig = sig;
    k.titel.textContent = w.titel; if (!k.macht.firstChild) mensch ? k.macht.append(`${vor(k.id)}, ${macht(k.id)}`) : k.macht.append(`${vor(k.id)}, KI-Kollege`, el('span', '', ` für ${macht(k.id)}`)); const p = k.rest, fokus = p.contains(document.activeElement), tu = el('div', 'kg-tun'), l = [];
    if (k.spul) l.push(zk.el, reiheAus([knopf('check', 'Fertig', 'btn kg-gross', () => { V.sfx.tap(); spulen(false); })]));
    else if (q === 'halt') { const m = el('div', 'kg-halt'), b = el('i'); b.style.animationDuration = h.dauer + 'ms'; const x = el('span', 'kg-balken'); x.append(b); m.append(el('b', '', h.text), el('small', '', h.klein), x); m.setAttribute('role', 'status'); l.push(m, reiheAus([knopf('zurueck', 'Rückgängig', 'btn alt kg-gross', () => zuruecknehmen(k))])); }
    else if (k.ok) { const m = el('div', 'kg-gut'), n = k.ok; m.setAttribute('role', 'status'); m.append(ic('check'), el('p', '', n.text)); l.push(m); tu.append(...[btn('Gut', 'btn alt', () => { V.sfx.tap(); k.ok = null; male(k); }), n.knopf && btn(n.knopf, 'btn', () => { V.sfx.tap(); k.ok = null; n.tun(); })].filter(Boolean)); tu.classList.add('zwei'); l.push(tu); }
    else if (k.wahl) l.push(auswahl(k, w));
    else if (q === 'frage' || art === 'nein' || art === 'ja' && !k.fest) { /* Hier spricht nur die Fragekarte */ }
    else if (q === 'budget') { const f = V.budget.frage?.(k.id); if (f) { f.querySelector('p')?.remove(); l.push(f); } }
    else if (q === 'zurueck') { const m = el('p', 'kg-satz2', A.stand(k.id) === 'fragt' ? `Das ist eine Aufnahme. ${vor(k.id)} wartet inzwischen auf dein Ja.` : 'Das ist eine Aufnahme. Hier geschieht nichts noch einmal.'); l.push(m, reiheAus([knopf('weiter', k.fest ? 'Zum Ergebnis' : 'Zu jetzt', 'btn kg-gross', () => { V.sfx.tap(); k.fest ? zk.zeig(letzter(k)) : zk.stelle(null); male(k); })])); }
    else if (q === 'frei') { l.push(el('p', 'kg-satz2', `Gib ${vor(k.id)} etwas, dann siehst du hier gleich zu.`)); for (const r of A.vorschlaege(k.id, 2)) tu.append(btn(A.kurz(r), 'btn alt', () => { V.sfx.ok(); if (A.gib(r, k.id)) runde.gegeben++; aufLive(k); })); tu.classList.add('unter'); l.push(tu); }
    else {
      if (w.ergebnis) l.push(el('p', 'kg-erg', w.ergebnis));
      // Läuft es noch, hältst du an oder lässt weitermachen. Ist es fertig, geht es noch einmal
      const live = !k.fest && w.l && w.l.phase !== 'fertig', steht = q === 'pause'; if (steht) l.push(el('p', 'kg-satz2', `${vor(k.id)} wartet, bis du etwas sagst.`));
      const wieder = mensch ? knopf('heart', 'Danke sagen', 'kg-t', () => danke(k, w)) : live ? knopf(steht ? 'weiter' : 'pause', steht ? 'Weitermachen' : 'Anhalten', 'kg-t' + (steht ? ' haupt' : ''), () => { V.sfx.tap(); A.pause(k.id, !steht); }) : w.nein ? knopf('check', w.r?.frag?.doch || 'Doch machen', 'kg-t', () => mehr(k, w)) : knopf('plus', 'Nochmal machen', 'kg-t', () => mehr(k, w)); if (live) wieder.setAttribute('aria-label', steht ? `${vor(k.id)} weitermachen lassen` : `${vor(k.id)} anhalten`);
      tu.append(wieder, w.nein ? knopf('halle', 'Anders sagen', 'kg-t', () => { V.sfx.tap(); blatt({ an: k.id, r: w.r }); }) : knopf('team', 'Weitergeben', 'kg-t', () => { V.sfx.tap(); k.wahl = 'weiter'; male(k); }), knopf('hand', 'Selbst machen', 'kg-t', () => selbst(k, w))); tu.classList.add('drei'); l.push(tu);
    }
    p.replaceChildren(...l); if (fokus) (p.querySelector('.btn:not(.alt)') || p.querySelector('button'))?.focus({ preventScroll: true });
  };
  const reiheAus = l => { const t = el('div', 'kg-tun'); t.append(...l); return t; };
  // Weitergeben gilt erst nach drei Sekunden. So lange steht „Rückgängig“ da
  const halt = (k, h) => { h.dauer = BEDENK; h.uhr = setTimeout(() => vollzieh(k), BEDENK); halte.set(k, h); k.wahl = ''; navigator.vibrate?.(12); male(k); kreise(); };
  const vollzieh = k => { const h = halte.get(k); if (!h) return; clearTimeout(h.uhr); halte.delete(k); if (!h.gilt || h.gilt()) h.tun(); if (D) { male(k); kreise(); } };
  const zuruecknehmen = k => { const h = halte.get(k); if (!h) return; clearTimeout(h.uhr); halte.delete(k); V.sfx.tap(); male(k); kreise(); ansage('Rückgängig gemacht.'); };
  const mehr = (k, w) => {
    const r = w.r; if (!r) return; V.sfx.ok();
    if (!k.fest && w.l) { danach.has(k.id) ? danach.delete(k.id) : danach.set(k.id, r); ansage(danach.has(k.id) ? `${vor(k.id)} macht es danach noch einmal.` : 'Es bleibt bei einem Mal.'); return male(k); } // läuft noch: kommt danach
    const g = A.gib(r, k.id); if (!g) return; runde.gegeben++; k.ok = { text: g.sofort ? `${vor(k.id)} macht es noch einmal.` : `${vor(k.id)} macht es gleich danach.`, knopf: g.sofort ? 'Zusehen' : '', tun: () => aufLive(k) }; male(k); kreise();
  };
  const danke = (k, w) => { V.sfx.ok(); V.zeit.merk({ art: 'gespraech', wer: k.id, haus: V.byId[w.fn]?.house, titel: `Du: Danke für „${w.titel}“`, satz: '' }); k.ok = { text: `Dein Danke ist bei ${vor(k.id)}.` }; male(k); };
  const selbst = (k, w) => { V.voice.hush(); if (zk?.laeuft) zk.halt(); if (!k.fest && w.l && w.l.phase !== 'fertig') return A.uebernimm(k.id); if (V.byId[w.fn]) V.game.play(V.byId[w.fn]); };
  // Weitergeben: Läuft es noch, macht es ein anderer KI-Kollege. Ist es fertig, erfährt es der Mensch, den es angeht
  const leute = w => { const h = V.houses.find(h => h.id === V.byId[w.fn]?.house)?.head, l = [...(w.r ? V.abteilungen?.fuerAuftrag?.(w.r.id)?.leute || [] : []), h, ...V.houses.map(h => h.head)]; return [...new Set(l)].filter(id => id && !ki(id) && V.people[id]?.look && !V.people[id].robot).slice(0, 5); };
  const auswahl = (k, w) => {
    const live = !k.fest && w.l && w.l.phase !== 'fertig', b = el('div', 'kg-wahl'), z = el('div', 'kg-leute'), ids = live ? V.kollegen.map(x => x.id).filter(id => id !== k.id) : leute(w).filter(id => id !== k.id).slice(0, 4); b.append(el('p', 'kg-satz2', live ? 'Wer soll das weitermachen?' : 'Wer soll das wissen?'));
    for (const id of ids) { const x = btn('', 'kg-person', () => { V.sfx.tap(); const t = w.titel, r = w.r, nr = w.l?.nr; halt(k, live
      ? { text: `${vor(id)} soll das machen`, klein: `${vor(k.id)} hört gleich auf.`, gilt: () => A.lauf(k.id)?.nr === nr && A.stand(k.id) !== 'fertig', tun: () => { runde.weiter++; A.stopp(k.id); const g = A.gib(r, id); k.ok = { text: g?.sofort ? `${vor(id)} macht das jetzt.` : `${vor(id)} macht das gleich danach.`, knopf: 'Zusehen', tun: () => springe(id) }; } }
      : { text: `${vor(id)} soll das wissen`, klein: 'Titel und Ergebnis gehen gleich hinaus.', tun: () => { runde.weiter++; V.zeit.merk({ art: 'gespraech', wer: id, haus: V.byId[w.fn]?.house, titel: `Du: Schau dir „${t}“ an`, satz: w.ergebnis || '' }); k.ok = { text: `${vor(id)} hat es bekommen.` }; } }); }); x.style.setProperty('--k', farbe(id)); x.append(gesicht(id), el('span', '', vor(id))); z.append(x); }
    b.append(z, btn('Doch nicht', 'kg-text', () => { V.sfx.tap(); k.wahl = ''; male(k); })); return b;
  };

  /* ---------- 4 Schlusskarte: endlich statt endlos ---------- */
  const offen = () => [...new Set([...A.fragen().map(l => l.wer), ...(V.budget?.offen?.() || []).map(q => q.wer)])].filter(id => ki(id) && ![...halte.keys()].some(k => k.id === id));
  const mal = (n, eins, viele) => n === 1 ? `1 ${eins}` : `${n} ${viele}`;
  const schluss = k => {
    const o = offen(), r = runde, sig = [o.join(), r.entschieden.size, r.weiter, r.gegeben, r.gesehen.size, r.punkte, V.spiel?.an].join('|'); if (k.sig === sig) return; k.sig = sig; const w = k.rahmen, b = V.spiel?.an && V.spiel.wabeBild?.();
    const alle = karten.filter(x => !x.ende), da = alle.filter(x => r.gesehen.has(x)).length, t = [!da ? '' : da < alle.length ? `${da} von ${alle.length} Karten angesehen` : `Alle ${alle.length} Karten angesehen`, r.entschieden.size && mal(r.entschieden.size, 'Entscheidung', 'Entscheidungen'), r.weiter + r.gegeben && mal(r.weiter + r.gegeben, 'Auftrag vergeben', 'Aufträge vergeben')].filter(Boolean).join(', ');
    const l = [el('h2', '', o.length ? 'Fast auf dem Stand.' : da < alle.length ? 'Nichts wartet auf dich.' : 'Du bist auf dem Stand.'), el('p', 'kg-satz2', `${t ? t + '. ' : ''}${o.length ? o.length > 1 ? 'Diese Fragen warten noch.' : 'Eine Frage wartet noch.' : da < alle.length ? 'Der Rest läuft auch ohne dich.' : 'Mehr Neues gibt es gerade nicht.'}`)];
    if (b) { const f = el('div', 'kg-wabe'); f.append(b); l.unshift(f); } else { const f = el('div', 'kg-haken'); f.append(ic('check')); l.unshift(f); }
    if (V.spiel?.an && r.punkte) { const p = el('p', 'kg-punkte'); p.append(el('b', '', `+${r.punkte} Punkte`), el('span', '', r.entschieden.size ? 'Dafür, dass du entschieden hast.' : r.weiter + r.gegeben ? 'Dafür, dass du etwas abgegeben hast.' : 'Dafür, dass du hingeschaut hast.')); l.push(p); }
    for (const id of o.slice(0, 3)) { const x = btn('', 'kg-wartet', () => { V.sfx.tap(); springe(id); }), s = el('span'); s.append(el('b', '', `${vor(id)} wartet auf dich`), el('small', '', A.lauf(id)?.r.titel || '')); x.append(gesicht(id), s, ic('weiter')); l.push(x); }
    l.push(knopf('plus', 'Etwas abgeben', 'btn alt', () => { V.sfx.tap(); blatt({}); })); const innen = el('div', 'kg-ende'); innen.append(...l); w.replaceChildren(innen); if (k === jetzt) { D.w.dataset.lage = 'ende'; D.w.dataset.frage = ''; weiterKnopf(); rechts(k, 'ende'); }
  };

  /* ---------- 5 Computer: rechts steht, was daraus wird ---------- */
  const rechts = (k, q, w) => {
    if (form !== 'breit') { D.rechts.hidden = true; D.rechts.sig = ''; return; } D.rechts.hidden = false;
    if (k.ende) { const sig = 'ende' + runde.gesehen.size; if (D.rechts.sig === sig) return; D.rechts.sig = sig; const l = el('div', 'kg-liste'); for (const x of runde.gesehen) if (karten.includes(x)) { const b = btn('', 'kg-zeile', () => { V.sfx.tap(); geh(platz(x)); }), t = el('span'); t.append(el('b', '', was(x).titel), el('small', '', vor(x.id))); b.append(gesicht(x.id), t); l.append(b); } if (!l.childElementCount) l.append(el('p', 'kg-satz2', 'Was du dir ansiehst, steht dann hier.')); D.rechts.replaceChildren(el('h2', '', 'Das hast du gesehen'), l); return; }
    const r = w.r, e = zk.lage === 'rueckblick' ? zk.eintrag : null, nr = k.fest || (e ? e.nr : zk.eintraege.at(-1)?.nr), am = e ? e.phase === 'fertig' ? 99 : e.schritt : w.l ? w.l.phase === 'fertig' ? 99 : w.l.schritt : 99, haus = V.houses.find(h => h.id === V.byId[w.fn]?.house), sig = [k.id, k.fest, w.titel, q === 'frage', w.ergebnis, haus?.id].join('|');
    if (D.rechts.sig !== sig) {
      D.rechts.sig = sig; const l = [el('h2', '', 'Was daraus wird')], block = (t, s, c = '') => { const b = el('div', 'kg-block ' + c); b.append(el('b', '', t), el('p', '', s)); return b; };
      if (q === 'frage' && r?.frag) l.push(block(`Bei „${r.frag.ja}“`, r.ergebnis, 'ja'), block(`Bei „${r.frag.nein}“`, r.nein || 'Es bleibt alles, wie es ist.', 'nein')); else if (w.ergebnis) l.push(block('Ergebnis', w.ergebnis, w.nein ? 'nein' : 'ja')); else if (r?.ergebnis) l.push(block('So soll es enden', r.ergebnis));
      const kunde = V.logo?.kunde?.(`${w.titel} ${r?.bitte || ''} ${w.ergebnis || ''}`), zeit = el('div', 'kg-zeit'); zeit.append(zk.el); l.push(zeit);
      if (r?.ich?.length) { const o = el('ol', 'kg-schritte'); r.ich.forEach((s, i) => { const li = el('li'), b = btn(s, '', () => { const y = zk.eintraege.filter(y => y.nr === D.rechts.nr && y.schritt === i && y.phase !== 'fertig'); if (y.length) { V.sfx.tap(); zk.zeig(y.find(z => z.phase === 'tut') || y[0]); male(jetzt); } }); li.append(b); o.append(li); }); l.push(el('h3', '', 'Schritt für Schritt'), o); D.rechts.liste = o; } else D.rechts.liste = null;
      const f = el('div', 'kg-fuss'); if (kunde) { const c = el('div', 'kg-kunde'); c.append(V.logo(kunde, { name: true, unter: 'Um diesen Kunden geht es' })); f.append(c); } if (haus) f.append(knopf('screen', `${haus.app} in Macro öffnen`, 'btn alt', () => { V.sfx.tap(); V.voice.hush(); V.stage.frei(haus.id); })); l.push(f); D.rechts.replaceChildren(...l); D.rechts.scrollTop = 0;
    }
    D.rechts.nr = nr; if (D.rechts.liste) [...D.rechts.liste.children].forEach((li, i) => { li.className = i < am ? 'da' : i === am ? 'jetzt' : ''; li.firstChild.disabled = !zk.eintraege.some(y => y.nr === nr && y.schritt === i && y.phase !== 'fertig'); });
  };

  /* ---------- 6 Kurze Nachricht an das Team: ein Satz, gesprochen oder geschrieben ---------- */
  // Solange das Blatt offen ist, liegt „Sprechen“ dort, wo sonst KIRA liegt: nie zwei Mikrofone, immer dieselbe Stelle für den Daumen
  const blatt = o => {
    if (!D) return; const X = V.voice, zu = !o; if (zu && D.blatt.hidden) return; if (X.state === 'listen') X.drop(); D.blatt.hidden = zu; D.roll.inert = !zu; D.w.toggleAttribute('data-blatt', !zu); D.nachricht.setAttribute('aria-expanded', !zu); for (const [b, i, t] of [[D.nachricht, 'halle', 'Nachricht'], [D.auf, 'hoch', 'Zurück']]) b.replaceChildren(ic(zu ? i : 'close'), el('span', '', zu ? t : 'Schließen')); D.rec.hidden = zu || !X.canHear; if (D.kira) D.kira.hidden = !D.rec.hidden; D.weiter.hidden = !zu; D.senden.hidden = true;
    if (zu) { D.blatt.replaceChildren(); weiterKnopf(); return D.nachricht.focus({ preventScroll: true }); }
    if (zk?.laeuft) zk.halt(); X.hush(); D.auf.disabled = false; const B = D.blatt, an = o.an, h = el('h2', '', an ? `Was soll ${vor(an)} anders machen?` : 'Ein Satz an dein Team'), f = el('form', 'kg-satzfeld'), feld = el('textarea'), hinweis = el('p', 'kg-satz2'), chips = el('div', 'reihe'), sag = t => { hinweis.textContent = t; };
    f.id = 'kg-form'; feld.id = 'kg-feld'; feld.rows = 3; feld.maxLength = 240; feld.enterKeyHint = 'send'; feld.placeholder = an ? 'Zum Beispiel: Schreib freundlicher.' : 'Was soll das Team wissen oder tun?'; feld.setAttribute('aria-label', h.textContent); hinweis.setAttribute('role', 'status'); sag(X.canHear ? 'Sprich oder schreib. Gespeichert wird nur der Text.' : 'Hier geht das Mikrofon nicht. Schreib es einfach.');
    const pruefe = () => { D.senden.hidden = !feld.value.trim(); }, wort = t => { D.rec.lastChild.textContent = t; }; feld.oninput = pruefe; feld.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (feld.value.trim()) senden(feld.value); } }; delete D.rec.dataset.an; wort('Sprechen');
    D.rec.onclick = () => { V.sfx.start(); V.sfx.tap(); if (X.state === 'listen') return X.sent(); D.rec.dataset.an = ''; wort('Fertig'); sag('Ich höre zu. Tipp auf Fertig, wenn alles gesagt ist.'); X.hear(t => { if (t) feld.value = t; pruefe(); }, (t, err) => { if (!D || B.hidden || !feld.isConnected) return; delete D.rec.dataset.an; wort('Nochmal'); if (t) feld.value = t; pruefe(); sag(t ? 'Passt der Satz? Dann senden.' : err && err !== 'dismissed' ? 'Das Mikrofon ist hier nicht freigegeben. Schreib es einfach.' : 'Ich habe nichts gehört. Sprich noch einmal oder schreib es.'); if (t) D.senden.focus(); }); };
    const fertig = (titel, text, k2, tun) => { const m = el('div', 'kg-gut'), t = el('div', 'kg-tun zwei'); m.setAttribute('role', 'status'); m.append(ic('check'), el('p', '', text)); t.append(btn('Gut', 'btn alt kg-gross', () => { V.sfx.tap(); blatt(null); })); if (k2) t.append(btn(k2, 'btn kg-gross', () => { V.sfx.tap(); blatt(null); tun(); })); D.senden.hidden = D.rec.hidden = true; if (D.kira) D.kira.hidden = false; h.textContent = titel; B.replaceChildren(h, m, t); t.lastChild.focus({ preventScroll: true }); };
    const gib = (r, id) => { V.sfx.ok(); const g = A.gib(r, id); if (!g) return; runde.gegeben++; fertig('Abgegeben.', g.sofort ? `${vor(g.wer)} macht das jetzt.` : `${vor(g.wer)} macht das gleich danach.`, 'Zusehen', () => springe(g.wer)); };
    const senden = t => {
      t = t.trim(); if (!t) return; if (an) { V.sfx.ok(); V.zeit.merk({ art: 'gespraech', wer: an, haus: ki(an).haus, titel: `Du: ${t}`, satz: 'Notiert.' }); return fertig('Notiert.', `Soll ${vor(an)} es noch einmal versuchen?`, 'Nochmal versuchen', () => { if (A.gib(o.r, an)) { runde.gegeben++; springe(an); } }); }
      const r = A.verstehe(t)[0]; if (r) { V.zeit.merk({ art: 'gespraech', wer: r.wer, haus: ki(r.wer)?.haus, titel: `Du: ${t}`, satz: 'Mache ich.' }); return gib(r); }
      V.sfx.ok(); V.zeit.merk({ art: 'gespraech', wer: 'du', titel: `Du an alle: ${t}`, satz: '' }); fertig('Geschickt.', 'Deine Nachricht ist beim Team. Du findest sie im Rückblick wieder.');
    };
    f.onsubmit = e => { e.preventDefault(); V.sfx.start(); senden(feld.value); }; f.append(feld); if (!an) for (const r of A.vorschlaege(null, 4)) chips.append(btn(A.kurz(r), 'chip', () => gib(r))); B.replaceChildren(h, hinweis, ...(an ? [] : [el('p', 'kg-mini', 'Oder gleich abgeben:'), chips]), f); (X.canHear && form !== 'breit' ? D.rec : feld).focus({ preventScroll: true });
  };

  /* ---------- 7 Blättern, Leiste, Tasten ---------- */
  const ansage = t => { if (D) D.ansage.textContent = t; };
  const kreise = () => {
    for (const k of karten) { const b = k.kreis; if (!b) continue; const l = lauf(k), q = k.ende ? '' : halte.has(k) ? 'live' : (A.stand(k.id) === 'fragt' || budget(k.id)) && k === karteVon(k.id) ? 'frage' : l && l.phase !== 'fertig' ? 'live' : runde.gesehen.has(k) ? 'gesehen' : 'neu'; b.dataset.st = q; b.setAttribute('aria-current', k === jetzt ? 'true' : 'false'); if (k.ende) continue; const p = l ? A.prozent(l) : 100, s = q === 'frage' ? 'Braucht dein Ja' : l ? l.pause ? 'Angehalten' : A.kurz(l.r) : k.fest ? (x => x.r ? A.kurz(x.r) : x.titel)(was(k)) : 'Hat gerade Zeit'; b.style.setProperty('--p', p); if (b.zeile.textContent !== s) b.zeile.textContent = s; b.nr.hidden = q !== 'frage'; b.setAttribute('aria-label', `${vor(k.id)}: ${k.fest && q !== 'frage' ? 'Fertig, ' : ''}${s}`); }
  };
  const weiterKnopf = () => { if (!jetzt || !D.blatt.hidden) return; const q = lage(jetzt), e = jetzt.ende, f = q === 'frage', b = D.weiter; b.lastChild.textContent = e ? 'Von vorn' : f ? 'Später' : 'Weiter'; b.toggleAttribute('data-hoch', !!e); b.classList.toggle('leise', e || ['frage', 'halt', 'budget', 'zurueck'].includes(q) || !!jetzt.spul || !!jetzt.ok?.knopf); b.setAttribute('aria-label', e ? 'Von vorn ansehen' : f ? 'Später entscheiden, nächste Karte' : 'Weiter, nächste Karte'); D.auf.disabled = platz(jetzt) < 1; D.wartet?.neu(); };
  const verlasse = k => { k.spul = false; k.wahl = ''; k.ok = null; if (k.fest && !k.ende && ki(k.id) && A.lauf(k.id) && A.stand(k.id) !== 'fertig' && k === karteVon(k.id)) { k.fest = 0; k.eigen = false; } k.sig = ''; };
  // Eine Karte wird zur aktuellen: Nur sie hat einen laufenden Bildschirm, alle anderen zeigen ein Standbild
  const setze = i => {
    const k = karten[i]; if (!D || !k || k === jetzt) return; const vorher = jetzt; if (vorher) verlasse(vorher); zk?.weg(); schirm?.weg(); schirm?.el.remove(); zk?.el.remove(); zk = schirm = null; D.rechts.sig = ''; V.voice.hush(); jetzt = k; for (const x of karten) x.el.inert = x !== k; if (vorher) { bild(vorher); male(vorher); } clearTimeout(D.sehUhr);
    if (!k.ende) {
      if (k.fest && !letzter(k)) k.fest = 0; zk = V.zeit.fuer(k.id, { tag: form === 'breit' }); schirm = (V.status?.schirm || A.schirm)(k.id, { quelle: zk.quelle }); k.blick.append(schirm.el); zk.neu = () => { if (!D || k !== jetzt) return; schirm.neu(); if (k.fest && zk.lage === 'live' && ki(k.id)) { k.fest = 0; k.eigen = false; } male(k); };
      k.sig = ''; k.el.style.setProperty('--k', farbe(k.id)); D.rechts.style.setProperty('--k', farbe(k.id)); if (k.fest) { if (ruhig.matches || k.eben) { k.eben = false; zk.zeig(letzter(k)); } else abspielen(k); } male(k); D.sehUhr = setTimeout(() => { if (k !== jetzt) return; runde.gesehen.add(k); merkeGesehen(k.fest); kreise(); }, 900);
      const w = was(k), q = lage(k); ansage(`Karte ${i + 1} von ${karten.length - 1}. ${vor(k.id)}: ${w.titel}. ${q === 'frage' ? w.r.frag.text : w.ergebnis}`); if (vorher) sprich(k.id, q === 'frage' ? w.r.frag.text : w.ergebnis || w.l?.satz);
    } else { k.sig = ''; schluss(k); if (vorher && !ruhig.matches && !offen().length) V.sfx.ok(); ansage(k.rahmen.querySelector('h2').textContent); }
    for (const x of [karten[i - 1], karten[i + 1]]) if (x && !x.ende) bild(x); k.kreis.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: ruhig.matches ? 'auto' : 'smooth' }); kreise(); weiterKnopf();
  };
  // Die neue Karte gilt sofort, das Bild rollt nur hinterher. Sonst ginge ein schneller zweiter Tipp noch an die alte Karte.
  // Hat ein Finger das Rollen aufgehalten, rückt die Karte danach an ihren Platz
  const sitzt = top => {
    if (!D || !jetzt) return; const y = D.roll.scrollTop; if (D.finger || Math.abs(y - top) > 2) { D.sitz = setTimeout(sitzt, 200, y); return; }
    const z = D.ziel; D.ziel = null; const n = karten.reduce((a, k, i) => Math.abs(k.el.offsetTop - y) < Math.abs(karten[a].el.offsetTop - y) ? i : a, 0); if (karten[n] === jetzt) return; if (z === jetzt) geh(platz(z), true); else setze(n);
  };
  const geh = (i, sofort) => { const k = karten[i]; if (!D || !k) return; blatt(null); const nah = Math.abs(i - platz(jetzt)) <= 1; if (sofort || !nah || ruhig.matches) { D.roll.style.scrollBehavior = 'auto'; D.roll.scrollTop = k.el.offsetTop; D.roll.style.scrollBehavior = ''; D.ziel = null; setze(i); } else { D.ziel = k; D.roll.scrollTo({ top: k.el.offsetTop, behavior: 'smooth' }); setze(i); } clearTimeout(D.sitz); D.sitz = setTimeout(sitzt, 600, D.roll.scrollTop); };
  const springe = id => { const k = karteVon(id); if (!k) return; if (k.fest && A.lauf(id)) aufLive(k); geh(platz(k)); };
  const weiter = () => { V.sfx.tap(); if (jetzt?.ende) return vonVorn(); geh(platz(jetzt) + 1); }, zurueck = () => { V.sfx.tap(); geh(platz(jetzt) - 1); };
  // Ein Wischen zählt ab einem Zwölftel der Höhe, auch ein langsames. Sonst spränge die Karte zurück, obwohl der Daumen schon weit war.
  // Rollt der Browser selbst nicht mit, zählt der Weg des Fingers. Wer innerhalb der Karte rollt oder am Regler zieht, blättert nie
  const wischen = roll => {
    let w = null; roll.addEventListener('wheel', () => { if (D) D.ziel = null; }, { passive: true }); roll.addEventListener('touchstart', e => {
      w = null; D.finger = true; if (e.touches.length !== 1 || !jetzt || e.target.closest('input')) return; const innen = []; for (let n = e.target; n && n !== roll; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1) innen.push([n, n.scrollTop]); w = { i: platz(jetzt), top: roll.scrollTop, x: e.touches[0].clientX, y: e.touches[0].clientY, innen };
    }, { passive: true });
    roll.addEventListener('touchend', e => {
      if (D) D.finger = false; if (!w || !D) return; const { i, top, x, y, innen } = w, t = e.changedTouches[0], weg = roll.scrollTop - top, fy = y - t.clientY, fx = x - t.clientX, h = roll.clientHeight; w = null;
      const n = i + (Math.abs(weg) >= Math.max(36, h / 12) ? Math.sign(weg) : Math.abs(fy) >= Math.max(56, h / 8) && Math.abs(fy) > Math.abs(fx) * 1.5 && innen.every(([n, s]) => n.scrollTop === s) ? Math.sign(fy) : 0); if (n === i || !karten[n]) return;
      geh(n);
    }, { passive: true });
    roll.addEventListener('touchcancel', () => { w = null; if (D) D.finger = false; }, { passive: true });
  };
  const vonVorn = () => { for (const k of [...halte.keys()]) vollzieh(k); lege(); geh(0, true); };

  // Karten und Kreise aufbauen
  const lege = () => {
    zk?.weg(); schirm?.weg(); zk = schirm = jetzt = null; D.rechts.sig = ''; D.sichtbar?.disconnect(); karten = stapel(); D.roll.replaceChildren(); D.kreise.replaceChildren();
    karten.forEach((k, i) => {
      k.el = el('article', 'kg-karte'); k.rahmen = el('div', 'kg-rahmen'); k.el.append(k.rahmen); k.el.style.setProperty('--k', farbe(k.id)); k.el.inert = true;
      if (!k.ende) {
        k.film = el('div', 'kg-film'); k.blick = el('div', 'kg-blick'); k.poster = el('img'); k.poster.alt = ''; k.poster.decoding = 'async'; k.blick.append(k.poster); k.schild = el('p', 'kg-schild'); k.schild.append(el('i'), el('span')); k.zurueck = knopf('uhrzeit', 'Rückblick', 'kg-rueck', () => { V.sfx.tap(); spulen(true); });
        k.los = btn('', 'kg-los', anhaltenOderWeiter); k.los.append(ic('weiter'), el('span')); k.satz = el('p', 'kg-satz'); k.satz.append(el('span'));  k.striche = el('div', 'kg-striche'); k.striche.setAttribute('aria-hidden', 'true'); k.unten = el('div', 'kg-unten'); k.kopf = el('div', 'kg-wer'); k.titel = el('h2'); k.macht = el('p'); k.rest = el('div', 'kg-rest'); const g = el('span', 'kg-g'), t = el('div'); g.append(gesicht(k.id)); t.append(k.titel, k.macht); k.kopf.append(g, t, k.zurueck); k.fk = ki(k.id) ? A.frage(k.id, { wenn: () => !!D && !k.spul && !fremd(k) && !k.ok && !k.wahl && frisch(k) }) : null; k.unten.append(k.kopf, ...(k.fk ? [k.fk.el] : []), k.rest); k.film.append(k.blick, k.schild, k.los, k.satz); k.film.onclick = e => { if (!e.target.closest('button') && k === jetzt && k.fest) anhaltenOderWeiter(); }; k.rahmen.append(k.film, k.striche, k.unten);
      } else k.el.classList.add('kg-schluss');
      const b = k.kreis = btn('', 'kg-kreis', () => { V.sfx.tap(); if (k === jetzt) { if (k.fest && A.lauf(k.id)) aufLive(k); return; } if (!k.ende && k.fest && !k.eigen && A.lauf(k.id) && A.stand(k.id) !== 'fertig') aufLive(k); geh(platz(k)); }), g = el('span', 'kg-ring'), t = el('span', 'kg-kt'); b.style.setProperty('--k', farbe(k.id)); b.zeile = el('small'); b.nr = el('em', '', '?'); b.nr.hidden = true;
      if (k.ende) { g.append(ic('check')); t.append(el('b', '', 'Schluss'), b.zeile); b.zeile.textContent = 'Dein Stand'; b.setAttribute('aria-label', 'Zum Schluss: dein Stand'); } else { g.append(gesicht(k.id)); t.append(el('b', '', vor(k.id)), b.zeile); } b.append(g, t, b.nr); D.kreise.append(b); D.roll.append(k.el); void i;
    });
    D.sichtbar = new IntersectionObserver(l => { for (const x of l) if (x.isIntersecting && x.intersectionRatio >= .6) if (D.ziel) { if (D.ziel.el === x.target) D.ziel = null; } else setze(karten.findIndex(k => k.el === x.target)); }, { root: D.roll, threshold: [.6] }); for (const k of karten) { D.sichtbar.observe(k.el); bild(k); male(k); } kreise();
  };
  const masse = () => {
    if (!D) return; const w = D.w.clientWidth, h = D.w.clientHeight, f = w >= 860 && h >= 520 ? 'breit' : w > h && h < 520 ? 'quer' : 'hoch'; if (f !== form) { form = f; D.w.dataset.form = f; D.rechts.sig = ''; f === 'breit' ? D.dock.append(D.nachricht) : D.tasten.prepend(D.nachricht); if (jetzt?.spul && f === 'breit') jetzt.spul = false; if (jetzt) { jetzt.sig = ''; male(jetzt); } }
    if (jetzt) { D.roll.style.scrollBehavior = 'auto'; D.roll.scrollTop = jetzt.el.offsetTop; D.roll.style.scrollBehavior = ''; } for (const k of karten) blick(k);
  };
  const taste = e => {
    if (!D || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || U.view || !document.getElementById('stage').hidden || !document.getElementById('intro').hidden || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { const k = jetzt; if (!D.blatt.hidden) blatt(null); else if (k?.spul) spulen(false); else if (k?.wahl) { k.wahl = ''; male(k); } else if (halte.has(k)) zuruecknehmen(k); else if (zk && !k.fest && zk.lage === 'rueckblick') zk.stelle(null); else return; e.preventDefault(); return; }
    if (e.target.closest?.('input,textarea,select,[contenteditable],.zk') || !D.blatt.hidden) return; const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); const i = platz(jetzt) + d; if (karten[i]) { V.sfx.tap(); geh(i); } return; } if (/^Arrow(Left|Right)$/.test(e.key)) return void zk?.taste(e); if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); anhaltenOderWeiter(); }
  };
  const ereignis = (w, l) => {
    if (!D || w === 'tipp') return; A.avatare(); if (w === 'fertig' && l) {
      const nr = laufNr(l.wer), k = karten.find(k => k.id === l.wer && !k.fest); if (k && nr) { k.fest = nr; k.eben = true; k.gelaufen = true; if (k === jetzt) { k.eben = false; merkeGesehen(nr); if (zk.lage === 'live') zk.zeig(letzter(k)); } else runde.gesehen.delete(k); k.sig = ''; } else if (jetzt?.id === l.wer && jetzt.fest === nr && !zk.laeuft) zk.zeig(letzter(jetzt)); // bleibt auf der Karte stehen, auch wenn er schon Neues anfängt
      if (danach.has(l.wer) && l.ja !== false) { const r = danach.get(l.wer); danach.delete(l.wer); if (A.gib(r, l.wer)) runde.gegeben++; }
    }
    if (w === 'antwort' && l) runde.entschieden.add(l.nr); if (w === 'frage' && l) { runde.entschieden.delete(l.nr); const k = karten.find(k => k.id === l.wer && k.fest && k.fest === laufNr(l.wer)); if (k) aufLive(k); } // zurückgenommen: Die Frage steht wieder da
    for (const k of karten) { if (k.ende) { if (k === jetzt) schluss(k); continue; } if (l && k.id !== l.wer) continue; if ((w === 'neu' || w === 'frage') && k !== jetzt && k.fest && !k.eigen && (w === 'frage' || runde.gesehen.has(k))) k.fest = 0; if (k !== jetzt) bild(k); male(k); }
    if (w === 'frage') { if (!l.wann && !l.gefragt) V.sfx.pop(); const k = karteVon(l.wer); ansage(`${vor(l.wer)} fragt dich etwas.`); if (k === jetzt && !k.fest) sprich(l.wer, l.r.frag.text); else k?.kreis.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); } kreise(); weiterKnopf();
  };
  const reden = () => {
    const kann = d => { if (V.rede?.kann) ab.push(V.rede.kann({ sicht: 'stories', satz: '', ...d })); }, k = () => jetzt && !jetzt.ende ? jetzt : null;
    kann({ worte: /^(weiter|nächste[rs]?|später)( karte| bitte)?[.!]?$/i, wenn: () => !!jetzt && !jetzt.ende, beispiel: 'Nächste Karte', was: 'Eine Karte weiter', tun() { geh(platz(jetzt) + 1); return 'Hier kommt die nächste.'; } });
    kann({ worte: /^(zurück|vorige[rs]?|letzte)( karte| bitte)?[.!]?$/i, wenn: () => platz(jetzt) > 0, beispiel: 'Vorige Karte', was: 'Eine Karte zurück', tun() { geh(platz(jetzt) - 1); return 'Da sind wir wieder.'; } });
    kann({ worte: /^(mehr davon|(mach|das) (das )?(bitte )?noch ?(ein)?mal)[.!]?$/i, wenn: () => k() && ki(jetzt.id) && ['film', 'live'].includes(lage(jetzt)), beispiel: 'Mach das noch einmal', was: 'Denselben Auftrag wieder geben', tun() { mehr(jetzt, was(jetzt)); return jetzt.ok?.text || `${vor(jetzt.id)} macht es danach noch einmal.`; } });
    kann({ worte: /^(zeig|spiel)( mir)?( das| es)? (noch ?(ein)?mal|nochmal)( ab)?[.!]?$/i, wenn: () => !!k()?.fest, beispiel: 'Zeig das nochmal', was: 'Den Film noch einmal sehen', tun() { abspielen(jetzt); return 'Bitte sehr.'; } });
    kann({ worte: /^(bin ich|was) (auf dem stand|wartet( noch)?)\??$/i, beispiel: 'Bin ich auf dem Stand?', was: 'Zur Schlusskarte', tun() { const o = offen(); if (o.length) { springe(o[0]); return `${vor(o[0])} wartet auf dich.`; } geh(karten.length - 1); return 'Du bist auf dem Stand.'; } });
    kann({ worte: /^(eine )?(kurz)?nachricht (an das|ans|an mein) team[.!]?$/i, beispiel: 'Nachricht ans Team', was: 'Einen Satz an alle schicken', tun() { blatt({}); return 'Was soll das Team wissen?'; } });
  };

  V.sicht.reg({
    id: 'stories', gruppe: 'ki', name: 'Kurz gezeigt', satz: 'Eine Karte nach der anderen: ansehen, entscheiden, weiter. In einer Minute bist du auf dem Stand.', kennt: 'Kurzvideos', bild: 'img/sicht/stories.webp', welt: false,
    start(h) {
      if (!A.alle().length) { A.gib('antwort', 0, false); A.gib('freiezeit', 0, false); A.gib('zusage', 0, false); mittendrin('luma'); } try { gesehen = new Set(JSON.parse(localStorage.getItem(KEY())) || []); } catch (e) { gesehen = new Set(); }
      const da = vorhin && Date.now() - vorhin.t < 6e5 && vorhin.runde.firma === KEY() ? vorhin : null; vorhin = null; runde = da ? { ...da.runde, gesehen: new Set() } : { firma: KEY(), gesehen: new Set(), entschieden: new Set(), weiter: 0, gegeben: 0, punkte: 0 }; halte = new Map(); danach = new Map(); form = ''; const w = el('div', 'kg'), dock = el('nav', 'kg-dock'), tasten = el('div', 'fuss-kira kg-tasten'), buehne = el('section', 'kg-buehne'); D = { w, dock, tasten, roll: el('div', 'kg-roll'), kreise: el('div', 'kg-kreise'), rechts: el('aside', 'kg-rechts'), blatt: el('section', 'kg-blatt'), ansage: el('p', 'kg-ansage') };
      buehne.setAttribute('aria-label', 'Karten'); dock.setAttribute('aria-label', 'Alle Karten'); D.ansage.setAttribute('role', 'status'); D.blatt.hidden = true; D.blatt.setAttribute('aria-label', 'Nachricht an das Team'); D.rechts.hidden = true; D.rechts.setAttribute('aria-label', 'Was daraus wird');
      D.nachricht = knopf('halle', 'Nachricht', 'fuss-b links kg-n', () => { V.sfx.tap(); D.blatt.hidden ? blatt({}) : blatt(null); }); D.nachricht.setAttribute('aria-expanded', 'false'); D.weiter = knopf('hoch', 'Weiter', 'fuss-b rechts kg-w', weiter); D.auf = knopf('hoch', 'Zurück', 'fuss-b links kg-auf', () => { if (D.blatt.hidden) zurueck(); else { V.sfx.tap(); blatt(null); } });
      D.rec = knopf('mic', 'Sprechen', 'kg-rec'); D.rec.dataset.rede = ''; D.rec.hidden = true; D.senden = knopf('pfeil', 'Senden', 'fuss-b rechts kg-w kg-los2', () => { }); D.senden.type = 'submit'; D.senden.setAttribute('form', 'kg-form'); D.senden.hidden = true; D.kira = V.rede?.knopf?.({ text: 'Reden' }) || null; D.wartet = A.wartet(() => jetzt && !jetzt.ende && !jetzt.fest ? jetzt.id : '', id => springe(id));
      tasten.append(D.nachricht, D.auf, ...(D.kira ? [D.kira] : []), D.rec, D.weiter, D.senden); dock.append(el('h1', 'kg-h1', 'Neu in deiner Firma'), D.wartet.el, D.kreise); buehne.append(D.roll, D.blatt); buehne.onclick = e => { if (e.target === buehne && !D.blatt.hidden && !document.getElementById('kg-feld')?.value.trim()) blatt(null); }; // neben das Blatt tippen schließt es, aber nie einen angefangenen Satz
      w.append(buehne, dock, tasten, D.rechts, D.ansage); h.append(w);
      wischen(D.roll); masse(); lege(); if (da) for (const k of karten) if (da.gesehen.includes(k.id) && !k.ende) runde.gesehen.add(k); // Wer nur kurz in einer anderen Ansicht war, macht dort weiter, wo er war. Eine offene Frage geht vor
      geh(da && !offen().length ? Math.max(0, platz(karteVon(da.id))) : 0, true); kreise(); D.beob = new ResizeObserver(masse); D.beob.observe(w); D.beob.observe(D.roll); addEventListener('keydown', taste);
      ab = [A.auf(ereignis)]; if (V.spiel?.auf) ab.push(V.spiel.auf(x => { if (!(x.n > 0) || !runde) return; runde.punkte += x.n; })); if (V.budget?.auf) ab.push(V.budget.auf(() => { if (D && jetzt && !jetzt.ende) { male(jetzt); kreise(); } })); reden();
      // Film und Fragekarte melden ihr Ende nicht selbst, deshalb ein ruhiger Blick darauf
      let lief = ''; D.takt = setInterval(() => { const l = `${!!zk?.laeuft}|${jetzt?.fk?.art || ''}`; if (l !== lief) { lief = l; if (jetzt) male(jetzt); } }, 200);
    },
    // Beim Verlassen gilt, was schon gesagt ist. Nichts geht verloren
    stopp() {
      if (!D) return; vorhin = { t: Date.now(), id: jetzt?.ende ? '' : jetzt?.id, runde, gesehen: karten.filter(k => runde.gesehen.has(k)).map(k => k.id) }; for (const k of [...halte.keys()]) { const h = halte.get(k); clearTimeout(h.uhr); halte.delete(k); if (!h.gilt || h.gilt()) h.tun(); } for (const [id, r] of danach) { const l = A.lauf(id); if (l && l.phase !== 'fertig' && !l.vonDir) { const g = A.gib(r, id, false), x = g && A.schlange(id).find(x => x.nr === g.nr); if (x) x.vonDir = true; } else A.gib(r, id); } danach.clear();
      if (V.voice.state === 'listen') V.voice.drop(); for (const f of ab) f?.(); ab = []; clearInterval(D.takt); clearTimeout(D.sehUhr); clearTimeout(D.sitz); D.beob?.disconnect(); D.sichtbar?.disconnect(); removeEventListener('keydown', taste); zk?.weg(); schirm?.weg(); zk = schirm = jetzt = null; karten = []; form = ''; D = null; V.voice.hush();
    },
    neu() { if (jetzt) { male(jetzt); kreise(); } },
    anfang(neu) { if (neu) V.voice.say([['nova', 'Das ist neu in deiner Firma. Wisch nach oben oder tipp auf Weiter.']]); },
  });
}
