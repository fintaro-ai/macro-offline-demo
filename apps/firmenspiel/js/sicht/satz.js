// „Ein Satz genügt“: eine Frage, ein Feld, drei Beispiele. Du schreibst oder sagst einen Satz, siehst zu, entscheidest und bekommst das Ergebnis wie einen Brief.
// Die Mitte hat vier Zustände (data-m am Rahmen): ruhe, laeuft, frage, brief. Darunter steht immer dasselbe: das Feld und KIRA zum Reden.
// Aufträge und Stand liegen allein in V.arbeit. Gefragt wird mit A.frage, was nebenbei läuft oder wartet, sagt die eine Zeile A.meins, gelesen wird mit A.ergebnis.
{
  const S = V.S, U = V.ui, A = V.arbeit, el = V.el, ic = U.ic, ruhig = matchMedia('(prefers-reduced-motion:reduce)'), LANG = 'cubic-bezier(.3,.9,.25,1)';
  const btn = (t, c, f) => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; }, box = (c, ...k) => { const e = el('div', c); e.append(...k); return e; }, txt = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const knopf = (i, t, c, f) => { const b = btn('', c, f); b.append(ic(i), b.wort = el('span', '', t)); return b; }, name = id => A.von(id).name, zitat = t => `„${t.replace(/[.\s]+$/, '')}“`, titel = () => document.body.classList.contains('title');
  const vorhin = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} ${m === 1 ? 'Minute' : 'Minuten'}` : new Date(t).toLocaleString('de-DE', { weekday: 'long', hour: '2-digit', minute: '2-digit' }); };
  let D = null, ab = null, schirm = null, gross = null, uhr = 0, frist = 0, bau = 0, seit = 0;
  // Nur Darstellung: wessen Auftrag in der Mitte steht, wer im Ruhezustand angesprochen ist, was zuletzt gesagt wurde, welches Ergebnis als Brief offen ist, deine Worte je Auftrag
  let an = '', fuer = 'nova', rede = null, brief = null; const worte = new Map(), wort = l => worte.get(l.nr) || l.r.bitte;

  // Eine Frage, das Nein danach mit seinen Vorschlägen und ein leeres Budget sind derselbe Zustand: Die Karte ist die Hauptsache
  const modus = () => { if (brief) return 'brief'; const l = A.lauf(an); return !l ? 'ruhe' : l.phase === 'fragt' || l.bFrage || l.phase === 'fertig' && A.nachNein(l) ? 'frage' : 'laeuft'; };
  const tippt = () => !!D.in.value.trim() || document.activeElement === D.in, frei = () => modus() === 'ruhe' && !tippt() && !titel(), sag = (id, t) => { V.avatar.redet(id, S.set.voice); V.voice.say([[id, t]]); };
  // Vorschläge: von jedem KI-Kollegen einer, wer Zeit hat zuerst
  const ideen = () => fuer !== 'nova' ? A.vorschlaege(fuer, 3) : V.kollegen.filter(k => k.id !== 'nova').sort((a, b) => !!A.lauf(a.id) - !!A.lauf(b.id)).map(k => A.vorschlaege(k.id, 1)[0]).filter(Boolean).slice(0, 3);
  // Ein KI-Kollege als Licht in seiner Farbe, dazu klein, woran er sitzt
  const licht = id => { const s = el('span', 'st-ku'), m = el('i', 'st-marke'); s.style.setProperty('--k', A.von(id).farbe); m.append(ic(A.von(id).haus)); s.append(V.avatar.bau(id, { vor: 'licht' }), m); return s; };

  /* ---------- Bewegung: kurz, nur transform und opacity ---------- */
  const lage = e => { const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2, b: q.width, h: q.height }; };
  // Zustand wechseln, das Eingabefeld gleitet an seinen neuen Platz
  const wandle = f => { const a = lage(D.feld); f(); if (ruhig.matches || !a.b) return; const b = lage(D.feld); if (Math.abs(a.y - b.y) > 3) D.feld.animate([{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px)` }, { transform: 'none' }], { duration: 340, easing: LANG }); };
  // Dein Satz wandert nach oben, darunter steht, wer ihn übernimmt
  const uebergabe = von => { if (ruhig.matches || modus() !== 'laeuft') return; const s = lage(D.stext); D.stext.animate([{ transform: `translate(${von.x - s.x}px,${von.y - s.y}px) scale(.7)`, opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 350, easing: LANG }); [D.wer, D.plan, D.bild].forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 160 + i * 60, easing: LANG, fill: 'backwards' })); };

  /* ---------- Zeichnen: was sich nicht geändert hat, bleibt stehen ---------- */
  const plan = l => { if (bau !== l.nr) { bau = l.nr; D.plan.replaceChildren(...l.r.ich.slice(0, l.von).map(t => { const li = el('li'), i = el('i'); i.append(ic('check')); li.append(i, el('span', '', t), el('em', 'sr')); return li; })); } [...D.plan.children].forEach((li, i) => { const s = i < l.schritt ? 'da' : i === l.schritt ? 'jetzt' : 'offen'; if (li.dataset.s !== s) { li.dataset.s = s; li.lastChild.textContent = { da: ', fertig', jetzt: ', läuft gerade', offen: ', kommt noch' }[s]; } }); };
  const vorschlagen = l => D.vliste.replaceChildren(...l.map(r => { const b = btn('', 'chip st-v', e => { V.sfx.start(); V.sfx.tap(); senden(r.bitte, lage(e.currentTarget)); }), i = ic(A.von(r.wer).haus); i.style.color = `color-mix(in srgb,${A.von(r.wer).farbe} 78%,var(--ink))`; b.append(i, el('span', '', A.kurz(r))); return b; }));
  // Am kleinen Handy ist das Bild niedriger als der Bildschirm darin. Dann rückt es so, dass der Mauszeiger zu sehen ist
  const folge = l => { const [, y, , h] = A.bild(l).box || [0, 0, 0, 0], f = schirm.lupe, m = y + h * .55, H = schirm.el.offsetHeight, p = D.platz.clientHeight, o = Math.min(1 - .5 / f, Math.max(.5 / f, m)) - .5 / f; schirm.el.style.translate = H > p + 2 && A.bild(l).box ? `0 ${-Math.min(H - p, Math.max(0, (m - o) * f * H - p * .6))}px` : ''; };
  const inhalt = m => {
    const l = brief || A.lauf(an), k = A.von(l ? l.wer : fuer), arbeit = m === 'laeuft' || m === 'frage', n = A.ergebnisse().length; D.w.dataset.m = m; D.w.style.setProperty('--k', k.farbe); D.in.placeholder = m === 'ruhe' ? 'Schreib einen Satz' : 'Noch etwas?';
    // Neben KIRA: links zurück oder was fertig ist, rechts selbst machen oder wer hier arbeitet
    D.zur.hidden = m === 'brief' || m === 'ruhe' && fuer === 'nova' && !rede; D.fertig.hidden = !D.zur.hidden || !n; txt(D.fertig.wort, `${n} erledigt`); D.selbst.hidden = !arbeit || l.phase === 'fertig'; D.team.hidden = arbeit;
    if (m === 'ruhe') { txt(D.h, rede?.text || (fuer === 'nova' ? 'Was soll erledigt werden?' : `Was soll ${name(fuer)} erledigen?`)); D.h.classList.toggle('lang', D.h.textContent.length > 46); D.du.hidden = !rede?.du; txt(D.du, rede?.du ? zitat(rede.du) : ''); txt(D.vtitel, rede?.vor ? 'Das geht sofort' : 'Zum Beispiel'); }
    if (arbeit) {
      const dein = worte.has(l.nr) || l.vonDir; txt(D.slabel, dein ? 'Dein Auftrag' : `Daran arbeitet ${k.name} von sich aus`); txt(D.stext, dein ? zitat(wort(l)) : l.r.titel); if (D.werVon !== an) { D.werVon = an; D.wer.firstChild.replaceWith(licht(an)); }
      txt(D.wt, l.du ? 'Du machst das gerade' : l.pause ? `${k.name} ist angehalten` : `${k.name} arbeitet daran`); txt(D.ws, k.macht); txt(D.halt.wort, l.pause ? 'Weiter' : 'Anhalten'); D.halt.firstChild.firstChild.setAttribute('href', l.pause ? '#i-weiter' : '#i-pause'); plan(l);
      const s = A.schlange(an).find(x => x.vonDir); D.danach.hidden = !s; if (s) txt(D.danach, `Danach: ${zitat(wort(s))}`); D.sagt.hidden = !rede; txt(D.sagt, rede?.text || '');
      if (schirm?.wer !== an) { schirm?.weg(); const lupe = innerWidth < 700 ? 1.8 : 1.45; schirm = A.schirm(an, { lupe }); schirm.wer = an; schirm.lupe = lupe; D.platz.replaceChildren(schirm.el); D.bild.setAttribute('aria-label', `Groß ansehen, was ${k.name} macht`); } folge(l);
    } else if (schirm) { schirm.weg(); schirm = null; D.platz.replaceChildren(); }
    // Ist das Budget leer, steht diese Frage in der Karte statt am Rand
    const bf = arbeit && l.bFrage || null; if (D.bf !== bf) { D.bf = bf; D.bud.replaceChildren(...[bf && V.budget?.frage?.(an)].filter(Boolean)); } D.frage.neu(); D.w.dataset.karte = m === 'brief' ? '' : bf ? 'fragt' : D.frage.art; D.karte.hidden = !D.w.dataset.karte;
    if (m === 'brief') schreibe(l); else D.briefVon = ''; D.meins.neu();
  };
  const zeichne = () => {
    if (!D) return; A.avatare(); const m = modus(); if (m === D.w.dataset.m) inhalt(m); else { const verloren = D.w.contains(document.activeElement); seit = Date.now(); wandle(() => { if (m === 'ruhe') vorschlagen(rede?.vor || ideen()); inhalt(m); }); if (verloren && !document.activeElement?.offsetParent) (m === 'brief' ? D.bh : m === 'frage' ? D.karte.querySelector('.fk-f,button') : m === 'ruhe' ? D.h : D.stext)?.focus({ preventScroll: true }); } gross?.neu();
  };

  // Das Ergebnis als Brief: worum du gebeten hast, was daraus wurde, wer unterschreibt, dazu ein kleines Bild. Zehn Sekunden lang steht links noch „Rückgängig“
  const schreibe = l => {
    const z = A.kannZurueck(l.wer) && A.lauf(l.wer) === l; if (D.blinks && D.blinks.z !== z && D.briefVon) seit = Date.now(); clearTimeout(frist); if (z) frist = setTimeout(zeichne, A.frist - (Date.now() - l.wann) + 60);
    const war = `${l.nr} ${l.satz}`; if (D.briefVon !== war) {
      D.briefVon = war; const k = A.von(l.wer), dein = l.vonDir, kopf = box('st-bk'), im = el('img'), b = btn('', 'st-bb', () => lies(l)), u = el('span'), kn = box('st-bkn'); kopf.innerHTML = '<svg class="st-word" role="img" aria-label="KIRA"><use href="#i-word"/></svg>'; kopf.append(el('span', '', new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })));
      D.bh = el('h1', '', l.satz); D.bh.tabIndex = -1; u.append(el('b', '', k.name), el('small', '', dein ? k.macht : `${k.macht}, von sich aus erledigt`)); im.alt = ''; b.append(im); b.setAttribute('aria-label', 'Ergebnis ansehen, mit Bild'); b.hidden = true; if (!l.ohne) V.bild(V.tours[l.r.fn].end.img).then(a => { if (a) { im.src = a; b.hidden = false; } });
      D.blinks = btn('', 'btn alt', () => { V.sfx.tap(); if (!D.blinks.z) return schliess(); if (!A.nimmZurueck(l.wer)) zeichne(); }); kn.append(D.blinks, l.ohne ? btn('Doch machen', 'btn', () => { V.sfx.ok(); const r = l.r, w = wort(l); weg(l); worte.set(A.gib(r, l.wer).nr, w); an = l.wer; zeichne(); }) : btn('Ergebnis ansehen', 'btn', () => lies(l)));
      D.brief.replaceChildren(box('st-blatt', kopf, box('st-bi', box('st-bt', el('p', '', dein ? zitat(wort(l)) : l.r.titel), D.bh), b), box('st-bw', licht(l.wer), u)), kn); if (!ruhig.matches) D.brief.firstChild.animate([{ transform: 'perspective(1200px) translateY(60px) rotateX(-20deg) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 350, easing: LANG }); D.live.textContent = `${l.ohne ? '' : 'Fertig. '}${l.satz}`;
    } D.blinks.z = z; txt(D.blinks, z ? 'Rückgängig' : 'Fertig');
  };
  const lies = l => { V.sfx.start(); V.sfx.tap(); l.auf = true; A.ergebnis(l); };
  // Den Brief weglegen. Danach fängt an, was bei diesem KI-Kollegen noch wartet
  const weg = l => { brief = rede = null; fuer = 'nova'; const e = S.ki.fertig.find(x => x.t === l.gezahlt); if (e) e.gesehen = true; l.gesehen = true; if (A.lauf(l.wer) === l) A.raeum(l.wer); };
  const schliess = async () => {
    const l = brief, blatt = D.brief.firstChild; if (!l.ohne && !ruhig.matches && D.fertig.offsetParent) { const a = lage(blatt), b = lage(D.fertig); seit = Date.now(); try { await blatt.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${b.x - a.x}px,${b.y - a.y}px) scale(.08)`, opacity: .4 }], { duration: 320, easing: 'cubic-bezier(.6,0,.4,1)' }).finished; } catch (e) { } if (!D) return; } if (brief === l) weg(l); zeichne();
  };

  /* ---------- Handgriffe: sagen, entscheiden, zuschauen ---------- */
  const kurz = (t, ms = 9e3) => { const r = rede = { text: t }; clearTimeout(uhr); uhr = setTimeout(() => { if (rede === r) { rede = null; zeichne(); } }, ms); };
  const merkt = (id, t) => { const l = A.lauf(id); if (l?.phase === 'fragt') l.hinweis = t; return !!l && l.phase === 'fragt'; }; // steht über seiner Frage, und die bleibt stehen
  const senden = async (t, von) => {
    t = t.trim(); if (!t) return D.in.focus(); von ||= lage(D.in); D.in.value = ''; feld(); if (matchMedia('(pointer:coarse)').matches) { const e = [D.h, D.stext, D.karte.querySelector('.fk-f'), D.bh].find(x => x?.offsetParent); e ? e.focus({ preventScroll: true }) : D.in.blur(); } // die Bildschirmtastatur geht zu, der Fokus bleibt in der Mitte
    if (brief) weg(brief); const l = A.lauf(an), frage = modus() === 'frage', g = frage && A.gegen(an, t); if (g) { D.live.textContent = g; zeichne(); return sag(an, g); } // „Lieber Freitag“: Er schlägt es neu vor und fragt noch einmal
    // Ja und Nein versteht nur A.jaNein. „Mach einen Termin mit …“ ist kein Ja zu einer anderen Frage, sondern ein neuer Auftrag
    const ja = A.jaNein(t), r0 = A.verstehe(t)[0], neu = r0 && !(frage && ja !== null && (r0 === l.r || t.split(/\s+/).length < 4));
    if (!an && !r0) {
      const letzter = /^(stopp|stop|halt|warte|pause|weiter)\b/i.test(t) && A.alle().filter(x => x.vonDir && x.phase !== 'fertig').at(-1); if (letzter) an = letzter.wer;
      else if (ja !== null && A.fragen()[0]) { an = A.fragen()[0].wer; rede = null; return zeichne(); } // eine Antwort auf eine Frage, die nur als Zeile dasteht: erst zeigen, worum es geht
    }
    // Kein Auftrag, sondern ein Weg („Zeig mir die Buchhaltung“, „Was macht Echo?“): Den kennt KIRA und zeigt ihn
    const w = !r0 && !frage && V.rede?.verstehe(t, { knoepfe: false }) || {}; if (w.p >= .8 && w.ki && w.was === 'zeig') { an = fuer = ''; return tippe(w.id); }
    if (!r0 && !an && fuer === 'nova' && /\b(was macht|woran|wie weit|stand|überblick)\b/i.test(t)) { const x = A.alle().filter(x => x.phase !== 'fertig'); rede = { du: t, text: x.length ? x.map(x => `${name(x.wer)}: ${x.r.titel}.`).join(' ') : 'Gerade ist alles erledigt.' }; vorschlagen(ideen()); return zeichne(); }
    if (w.p >= .8 && ('ansicht ansichtwahl abteilung bereich person stell hilfe zurueck rueckgaengig'.split(' ').includes(w.art) || !an && ['auskunft', 'zeit'].includes(w.art))) { rede = null; fuer = 'nova'; zeichne(); return V.rede.sag(t); }
    // Macht das schon jemand? Dann siehst du dort zu, statt dass es zweimal geschieht
    const schon = neu && A.lauf(r0.wer); if (schon && schon.r === r0 && schon.phase !== 'fertig') { schon.vonDir = true; worte.set(schon.nr, t); an = r0.wer; rede = null; fuer = 'nova'; zeichne(); if (!merkt(an, 'Daran sitze ich schon. Mir fehlt nur noch deine Antwort.')) uebergabe(von); return zeichne(); }
    const id = neu ? frage && r0.wer === an ? an : 'nova' : an || fuer, war = frage && l.phase === 'fragt' ? an : ''; if (!neu && !frage) { rede = { du: an ? '' : t, text: 'Einen Moment.' }; zeichne(); }
    // „Schick die Preise an Donautal“ fängt an wie ein Ja. Damit es keine offene Frage beantwortet, geht so ein Satz ohne Umweg als Auftrag weiter
    const r = neu && ja !== null ? { auftrag: r0, wer: A.gib(r0).wer } : await A.sag(id, t, x => { if (rede) { rede.text = x; zeichne(); } }); if (!D) return;
    if (r.auftrag) {
      const x = A.lauf(r.wer), nr = Math.max(x?.nr || 0, ...A.schlange(r.wer).map(y => y.nr)), jetzt = x?.nr === nr && x.phase !== 'fertig'; /* der neue Auftrag hat die höchste Nummer */ if (nr) worte.set(nr, t); V.sfx.ok(); rede = null;
      if (war && A.stand(war) === 'fragt') { merkt(war, r.wer === war ? 'Mache ich danach. Zuerst brauche ich deine Antwort.' : `${name(r.wer)} macht das${jetzt ? '' : ' danach'}. Ich warte noch auf deine Antwort.`); zeichne(); return sag(war, A.lauf(war).hinweis); }
      an = r.wer; fuer = 'nova'; const s = jetzt ? r.wer === 'nova' ? 'Das übernehme ich selbst.' : `Das übernimmt ${name(r.wer)}.` : `${name(r.wer)} macht das gleich danach.`; if (!jetzt && !merkt(an, 'Mache ich danach. Zuerst brauche ich deine Antwort.')) kurz(s); D.live.textContent = s; zeichne(); if (jetzt) uebergabe(von); return sag(r.wer, s);
    }
    if (frage) { rede = null; if (r.vorschlaege) kurz('Das habe ich noch nicht gelernt.'); D.live.textContent = r.text; zeichne(); return sag(id, r.text); } // seine Antwort steht in der Karte
    if (r.vorschlaege) { an = ''; rede = { du: t, text: 'Das habe ich noch nicht gelernt.', vor: fuer === 'nova' ? ideen() : r.vorschlaege }; } else if (an) kurz(r.text); else rede = { du: t, text: r.text }; if (!an) vorschlagen(rede?.vor || ideen()); D.live.textContent = r.text; zeichne(); sag(id, r.text);
  };
  // Jemanden ansehen: seine Frage, seine Arbeit, sein Ergebnis. Hat er Zeit, sprichst du mit ihm
  const tippe = id => { const l = A.lauf(id); if (brief) weg(brief); rede = null; if (l && (l.phase !== 'fertig' || A.nachNein(l))) { an = id; fuer = 'nova'; } else if (l) { an = ''; brief = l; } else { an = ''; fuer = id; vorschlagen(ideen()); } zeichne(); };
  const zurueck = () => { V.sfx.tap(); an = ''; rede = null; fuer = 'nova'; vorschlagen(ideen()); zeichne(); };
  const feld = () => { D.los.hidden = !D.in.value.trim(); }; // der Pfeil ist erst da, wenn es etwas abzuschicken gibt

  // Groß ansehen: Das Bild ist so hoch wie der Platz und folgt dem Mauszeiger. Darunter der Rückblick, unten dieselbe Fußzeile. Kommt eine Frage, geht das Bild von selbst zu
  const grossAuf = id => {
    V.sfx.tap(); const k = A.von(id), d = el('dialog', 'st-gr'), t = el('b'), s = el('p'), g = box('st-gs'), zk = V.zeit.fuer(id), sch = A.schirm(id, { quelle: zk.quelle }), kira = V.rede?.knopf?.({ text: 'Reden' }), selbst = knopf('hand', 'Selbst machen', 'fuss-b rechts', () => { d.close(); A.uebernimm(id); }), fu = box('fuss-kira', knopf('close', 'Schließen', 'fuss-b links', () => d.close()), ...(kira ? [kira] : []), selbst);
    d.setAttribute('aria-label', `Bildschirm von ${k.name}`); d.onclick = e => { if (e.target === d) d.close(); }; d.style.setProperty('--k', k.farbe); g.append(sch.el); zk.neu = () => { sch.neu(); gross?.neu(); }; zk.probieren.onclick = () => { V.sfx.start(); V.sfx.tap(); const e = zk.eintrag; d.close(); V.zeit.kopie(e); }; d.onkeydown = e => { if (!e.target.closest('.zk')) zk.taste(e); }; // in der Leiste hört sie selbst zu
    d.append(box('st-gk', licht(id), box('', t, s)), g, zk.el, fu); D.w.append(d);
    gross = { d, id, get alt() { return zk.lage === 'rueckblick'; }, neu() {
      const alt = this.alt, l = alt ? zk.quelle() : A.lauf(id); d.dataset.lage = alt ? 'rueckblick' : 'live'; if (!alt && (!l || l.phase === 'fertig')) return d.close(); if (!l) return; selbst.hidden = alt; txt(t, l.r.titel); txt(s, alt ? `Jetzt gerade: ${A.satz(id)}` : l.satz);
      const [x, , w] = A.bild(l).box || [.5, .5, 0], b = sch.el.offsetWidth, p = g.clientWidth; sch.el.style.transform = b > p + 2 ? `translateX(${-Math.min(b - p, Math.max(0, (x + w * .5) * b - p / 2))}px)` : '';
    } }; d.addEventListener('close', () => { sch.weg(); zk.weg(); d.remove(); gross = null; }); d.showModal(); gross.neu(); requestAnimationFrame(() => gross?.neu());
  };
  const erledigt = () => { V.sfx.tap(); U.open('erledigt', '#1f7a35', b => { const l = el('div', 'list'); l.append(...A.ergebnisse().map(x => U.zeile('check', A.kurz(x.r), `${name(x.wer)}, ${vorhin(x.t)}`, () => A.ergebnis(x), '#1f7a35'))); b.append(l); }, { title: 'Erledigt', sub: 'Tipp etwas an, um es zu lesen' }); };
  const team = () => {
    V.sfx.tap(); let ab; const satz = id => { const st = A.stand(id), l = A.lauf(id); return st === 'fragt' ? 'Wartet auf dein Ja' : st === 'pause' ? 'Angehalten' : st === 'arbeitet' ? A.kurz(l.r) : st === 'fertig' ? l.ohne ? l.r.frag?.liegt || 'Nicht gemacht' : 'Fertig' : 'Hat gerade Zeit'; };
    U.open('team', '#a64a00', b => { const l = el('div', 'list'), z = V.kollegen.map(k => { const r = U.zeile(licht(k.id), `${k.name}, ${k.macht}`, satz(k.id), () => { U.close(); tippe(k.id); }); r.neu = () => txt(r.s, satz(k.id)); return r; }); l.append(...z); b.append(l); ab = A.auf(was => { if (was !== 'tipp') for (const r of z) r.neu(); }); }, { title: 'KI-Kollegen', sub: 'Tipp jemanden an, um zuzusehen', leave: () => ab?.() });
  };

  const hoer = (was, l) => {
    if (!D || was === 'tipp') return; if (brief && was === 'frage' && brief === l) { brief = null; an = l.wer; } // zurückgenommen: Der Brief gilt nicht mehr
    if (brief?.auf && A.lauf(brief.wer) !== brief) brief = null; // im Ergebnis „Fertig“ getippt
    if ((was === 'neu' || was === 'frage') && l.vonDir && frei()) { an = l.wer; rede = null; } // Dein Auftrag geht vor. Fragt jemand von sich aus, steht nur die Zeile da
    if (was === 'schritt') A.vorab(l); if (was === 'frage' && an === l.wer && !titel()) { rede = null; if (!gross?.alt) gross?.d.close(); setTimeout(() => { if (D && A.lauf(an) === l && l.phase === 'fragt') { V.sfx.pop(); sag(an, l.r.frag.text); } }, 40); }
    if (was === 'fertig' && l && brief !== l) { if (A.nachNein(l)) { if (an === l.wer) sag(an, l.satz); } else if (an === l.wer || l.vonDir && !l.ohne && frei()) { brief = l; an = ''; rede = null; if (gross?.id === l.wer && !gross.alt) gross.d.close(); if (!l.ohne) V.sfx.ok(); sag(l.wer, l.satz); } }
    if (an && !A.lauf(an)) an = ''; zeichne();
  };

  V.sicht.reg({
    id: 'satz', gruppe: 'ki', name: 'Ein Satz genügt', satz: 'Sag in einem Satz, was du brauchst, und bekomm das Ergebnis zurück.', bild: 'img/sicht/satz.webp', welt: false,
    start(h) {
      const w = el('div', 'st-raum'), schein = el('i', 'st-schein'); D = { w }; schein.setAttribute('aria-hidden', 'true');
      D.du = el('p', 'st-du'); D.h = el('h1'); D.h.tabIndex = -1; D.slabel = el('small'); D.stext = el('h1'); D.stext.tabIndex = -1; D.vtitel = el('p'); D.vliste = box('st-vl'); D.vor = box('st-vor', D.vtitel, D.vliste);
      D.wt = el('b'); D.ws = el('small'); D.halt = knopf('pause', 'Anhalten', 'st-halt', () => { V.sfx.tap(); A.pause(an); }); D.wer = box('st-wer', el('i'), box('', D.wt, D.ws), D.halt); D.sagt = el('p', 'st-sagt'); D.sagt.setAttribute('aria-live', 'polite'); D.plan = el('ol', 'st-plan'); D.danach = el('p', 'st-danach');
      D.frage = A.frage(() => an); D.bud = box('st-bud'); D.karte = box('st-karte', D.bud, D.frage.el); D.karte.querySelector('.fk-f').tabIndex = -1; D.meins = A.meins(tippe, { wenn: l => modus() !== 'frage' && l.wer !== an && l !== brief }); // eine Frage zur Zeit
      D.platz = box('st-platz'); D.bild = btn('', 'st-bild', () => grossAuf(an)); const lupe = el('span', 'st-lupe'); lupe.append(ic('ganz'), el('span', '', 'Groß ansehen')); D.bild.append(D.platz, lupe); D.brief = el('article', 'st-brief');
      const f = D.feld = el('form', 'st-feld'), lab = el('label', 'sr', 'Was soll erledigt werden?'); D.in = el('input'); D.in.id = lab.htmlFor = 'st-in'; D.in.autocomplete = 'off'; D.in.maxLength = 300; D.in.enterKeyHint = 'send'; D.in.oninput = feld; D.los = el('button', 'st-los'); D.los.type = 'submit'; D.los.append(ic('pfeil')); D.los.setAttribute('aria-label', 'Auftrag geben'); f.append(lab, D.in, D.los); f.onsubmit = e => { e.preventDefault(); V.sfx.start(); senden(D.in.value); };
      const kira = V.rede?.knopf?.({ text: 'Reden' }); D.zur = knopf('pfeil', 'Zurück', 'fuss-b links st-zur', zurueck); D.fertig = knopf('check', '', 'fuss-b links', erledigt); D.selbst = knopf('hand', 'Selbst machen', 'fuss-b rechts', () => A.uebernimm(an)); D.team = knopf('bot', 'KI-Kollegen', 'fuss-b rechts', team); D.live = el('p', 'sr'); D.live.setAttribute('aria-live', 'polite');
      w.append(schein, box('st-mitte', box('st-kopf', D.du, D.h), box('st-satz', D.slabel, D.stext), box('st-arbeit', box('st-links', D.wer, D.sagt, D.karte, D.plan, D.danach), D.bild), D.brief), f, D.vor, D.meins.el, box('fuss-kira', D.zur, D.fertig, ...(kira ? [kira] : []), D.team, D.selbst), D.live);
      // Hat gerade etwas gewechselt, galt der Tipp noch dem, was vorher da stand
      w.addEventListener('click', e => { if (e.isTrusted && e.detail && Date.now() - seit < 400 && !e.target.closest('.st-feld,.rk')) { e.stopPropagation(); e.preventDefault(); } }, true);
      w.onkeydown = e => { if (e.key !== 'Escape' || e.defaultPrevented || gross || U.view) return; if (brief) schliess(); else if (!D.zur.hidden) zurueck(); else return; e.preventDefault(); }; h.append(w);
      if (!A.alle().length) for (const r of ['zusage', 'frist']) A.gib(r, 0, false); bau = 0; const l = A.lauf(an); if (brief && A.lauf(brief.wer) !== brief) brief = null; if (!l) an = ''; else if (l.phase === 'fertig' && !A.nachNein(l)) { an = ''; brief = l; } feld(); zeichne(); seit = 0; ab = A.auf(hoer);
    },
    stopp() { ab?.(); ab = null; clearTimeout(uhr); clearTimeout(frist); rede = null; gross?.d.close(); schirm?.weg(); schirm = null; D = null; V.voice.hush(); },
    anfang(neu) { an = ''; brief = rede = null; fuer = 'nova'; if (D) vorschlagen(ideen()); zeichne(); if (neu) sag('nova', 'Sag mir in einem Satz, was erledigt werden soll. Ich finde den Richtigen dafür.'); },
  });
}
