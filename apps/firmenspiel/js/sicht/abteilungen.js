// „Abteilungen“: der Flur der Firma mit offenen Türen. Wer führt und wenig Zeit hat, sieht hier in fünf Sekunden, welche Abteilung ihn braucht,
// und entscheidet gleich dort, weil jede Tür zeigt, wer drin arbeitet und was offen ist.
//   Erste Minute: 1. Flur sehen, wo Licht brennt, wird gearbeitet. 2. Gelb heißt: Dort wartet jemand auf dich. Ein Tipp entscheidet. 3. Das Ergebnis an die nächste Abteilung geben und zusehen, wie dort das Licht angeht.
//   Computer: oben höchstens drei Entscheidungen, darunter die Türen. Handy: ein Zimmer groß, unten beim Daumen die Knöpfe und die Türleiste.
// Jede Bewegung hat einen Grund: Ein KI-Kollege geht über den Flur, wenn sein nächster Auftrag in einer anderen Abteilung liegt. Der Zettel in der Hand ist Arbeit, die weitergegeben wird.
// Menschen: Man sieht nur, dass jemand da ist, und den Bildschirm nur, wenn die Person ihn selbst zeigt. Einen Rückblick gibt es hier nur für KI-Kollegen.
{
  const S = V.S, U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, AB = V.abteilungen, ruhig = matchMedia('(prefers-reduced-motion:reduce)');
  const btn = (t, c, f) => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; }, kn = (i, t, c, f, an) => { const b = btn('', c, f); b.append(ic(i), el('span', '', t)); if (an) b.setAttribute('aria-label', an); return b; }, setz = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const kollege = id => V.kollegen.find(k => k.id === id), vor = id => kollege(id)?.name || (V.people[id]?.name || '').split(' ')[0], kurz = a => AB.kurz(a);
  let D = null; const ab = [];
  // Drei Zeichen, die es im Bestand noch nicht gibt: offene Tür, zurück, weitergeben
  { const n = 'http://www.w3.org/2000/svg', ort = document.querySelector('symbol')?.parentNode; if (ort) for (const [id, d] of Object.entries({ tuer: 'M4 21h16M6 21V4.500A1.500 1.500 0 0 1 7.500 3H14v18M14 5l4 1.500V21M11 12.500h.01', 'gn-zur': 'M19 12H5M11 6l-6 6 6 6', 'gn-geb': 'M5 12h14M13 6l6 6-6 6' })) if (!document.getElementById('i-' + id)) { const x = document.createElementNS(n, 'symbol'), p = document.createElementNS(n, 'path'); x.id = 'i-' + id; x.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); x.append(p); ort.append(x); } }
  // Gilt weiter, wenn man kurz in eine andere Ansicht geht: wohin ein Auftrag gegeben wurde, was fertig daliegt, was von nebenan kam
  const orte = new Map(), stuecke = new Map(), zettel = new Map(), mitDir = new Set(); let zuletzt = '';

  /* ---------- Wie steht es wo? ---------- */
  const ortVon = l => (orte.has(l.nr) && AB.von(orte.get(l.nr))) || AB.fuerAuftrag(l.r.id), ortKi = id => { const l = A.lauf(id); return (l ? ortVon(l) : AB.heim(id) || AB.der(id)[0] || AB.alle()[0])?.id || ''; };
  const WORT = { braucht: 'Wartet auf dich', hilfe: 'Braucht Hilfe', fertig: 'Fertig', laeuft: 'Läuft', halt: 'Angehalten', neu: 'Neu auf dem Tisch', ruhig: 'Ruhig' }, RANG = { braucht: 0, hilfe: 0, fertig: 1, laeuft: 2, halt: 2, neu: 3, ruhig: 4 };
  const lage = a => {
    const l = A.alle().filter(x => ortVon(x)?.id === a.id), f = l.find(x => x.phase === 'fragt'), b = l.find(x => x.pause && x.bFrage), s = stuecke.get(a.id), z = zettel.get(a.id), geht = l.find(x => x.phase !== 'fertig' && !x.pause), halt = l.find(x => x.pause), fertig = l.find(x => x.phase === 'fertig');
    if (f) return { art: 'braucht', l: f, satz: f.r.frag.text }; if (b) return { art: 'hilfe', l: b, satz: `${vor(b.wer)} hat den Tag voll und fragt, wie es weitergeht.` };
    if (s?.dir) return { art: 'fertig', l: fertig, stueck: s, satz: s.satz }; if (geht) return { art: 'laeuft', l: geht, satz: geht.satz }; if (halt) return { art: 'halt', l: halt, satz: halt.du ? 'Du machst das gerade selbst.' : `${vor(halt.wer)} wartet, bis du weitermachst.` };
    if (fertig) return { art: 'fertig', l: fertig, stueck: s, satz: fertig.satz }; if (z) return { art: 'neu', zettel: z, satz: `Von ${kurz(AB.von(z.von) || { name: 'nebenan' })}: ${z.was}` }; return { art: 'ruhig', satz: a.satz };
  };
  const da = a => ({ menschen: a.daheim, ki: V.kollegen.filter(k => ortKi(k.id) === a.id).map(k => k.id) }), zeigt = id => !!V.status?.wer?.(id)?.schirm && V.freigabe?.darf?.(id) !== false;
  // Was dich gerade braucht, höchstens drei Sachen: Fragen, Budget, fertige Arbeit zum Weitergeben
  const ziele = a => a.gibt.map(x => ({ ...x, a: AB.von(x.an) })).filter(x => x.a && x.a.id !== a.id).slice(0, 3);
  const faelle = () => {
    const l = A.fragen().sort((x, y) => x.seit - y.seit).map(x => ({ key: `f${x.nr}`, art: 'frage', a: ortVon(x), l: x, wer: x.wer })); for (const q of V.budget?.offen?.() || []) { const x = A.lauf(q.wer); l.push({ key: `b${q.wer}`, art: 'budget', a: x ? ortVon(x) : AB.von(ortKi(q.wer)), l: x, wer: q.wer }); }
    for (const [id, s] of stuecke) { const a = AB.von(id); if (s.dir && a) l.push({ key: `s${s.nr}`, art: 'fertig', a, s, wer: s.wer }); } return l;
  };

  /* ---------- Weitergeben: Der Zettel geht von Tür zu Tür ---------- */
  const ART = { post: ['der Mail', 'eine Mail'], halle: ['der Nachricht', 'eine Nachricht'], uhr: ['dem Termin', 'ein Termin'], werk: ['der Aufgabe', 'eine Aufgabe'], schreib: ['dem Dokument', 'ein Dokument'], geld: ['der Zahlung', 'eine Zahlung'], funk: ['dem Gespräch', 'ein Gespräch'], markt: ['dem Kundeneintrag', 'ein Kundeneintrag'] };
  const hausVon = r => V.byId[r?.fn]?.house || '', naechste = a => { const l = AB.arbeiten(a.id).filter(x => x.auftrag && x.stand === 'da'), frei = l.find(x => !A.alle().some(y => y.r.id === x.auftrag)); return A.rezept((frei || l[0])?.auftrag || '') || null; };
  const tuerVon = id => { const t = D?.raum ? D.bar.get(id) : D?.tuer.get(id)?.b; return t && t.getClientRects().length ? t : null; };
  // Jemand geht über den Flur. Mit Zettel: Arbeit wird weitergegeben. Rückgabe: fertig angekommen
  const gang = async (wer, von, zu, o = {}) => {
    if (!D || !zu) return; if (D.raum) { zu.scrollIntoView({ block: 'nearest', inline: 'center', behavior: ruhig.matches ? 'auto' : 'smooth' }); await new Promise(r => setTimeout(r, ruhig.matches ? 0 : 240)); if (!D) return; }
    const h = D.host.getBoundingClientRect(), p = von?.getBoundingClientRect(), q = zu.getBoundingClientRect(); if (!ruhig.matches && p?.width && q.width) {
      const e = el('div', 'gn-bote'), av = V.avatar.bau(wer, { vor: 'robo' }), x0 = p.left + p.width / 2 - h.left - 26, y0 = p.bottom - h.top - 78, x1 = q.left + q.width / 2 - h.left - 26, y1 = q.top + q.height * .62 - h.top - 60, weg = Math.hypot(x1 - x0, y1 - y0); av.dataset.geht = ''; e.setAttribute('aria-hidden', 'true'); e.append(av);
      if (o.art) { const z = el('span', 'gn-zettel'), a = ic(o.art), b = ic(o.wird || o.art); b.classList.add('wird'); z.append(a, b); e.append(z); } D.host.append(e); e.dataset.nach = x1 < x0 ? 'links' : 'rechts';
      await e.animate([{ transform: `translate(${x0}px,${y0}px) scale(.8)`, opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .88 }, { transform: `translate(${x1}px,${y1}px) scale(.8)`, opacity: 0 }], { duration: Math.min(1400, 620 + weg * .9), easing: 'cubic-bezier(.45,.1,.4,1)' }).finished.catch(() => { }); e.remove();
    } if (D && zu.isConnected) { zu.classList.remove('kam'); void zu.offsetWidth; zu.classList.add('kam'); }
  };
  const uebergib = async (von, x, s) => {
    const zu = AB.von(x.an); if (!zu || !D) return; const r = naechste(zu), quelle = A.rezept(s?.r || ''), h1 = hausVon(quelle) || von.bereiche[0], h2 = hausVon(r) || h1, wer = s?.wer || von.ki[0] || 'nova', start = D.raum ? D.raumEl.querySelector(`.gn-ki [data-wer="${wer}"]`) || D.szene : tuerVon(von.id); V.sfx.start(); V.sfx.pop(); stuecke.delete(von.id); if (A.stand(wer) === 'fertig') A.raeum(wer);
    D.unterwegs = true; male(true); const wird = ART[h1] && ART[h2] && h1 !== h2 ? `Aus ${ART[h1][0]} wird ${ART[h2][1]}. ` : ''; await gang(wer, start, tuerVon(zu.id), { art: h1, wird: h2 }); D && (D.unterwegs = false); let satz;
    if (r) { const g = A.gib(r, undefined, true); if (g) orte.set(g.nr, zu.id); satz = `${wird}${kurz(zu)} hat jetzt ${x.was}. ${g?.sofort === false ? `${vor(g.wer)} macht vorher noch etwas fertig.` : `${vor(g?.wer || r.wer)} fängt an.`}`; } else { zettel.set(zu.id, { von: von.id, was: x.was }); const m = zu.leute[0]; satz = `${kurz(zu)} hat jetzt ${x.was}.${m ? ` Es liegt bei ${vor(m)} auf dem Tisch.` : ''}`; }
    V.spiel?.gib?.(3, 'Arbeit weitergegeben'); if (!D) return; D.nachricht = { satz, zu: zu.id, bis: Date.now() + 9000, raum: D.raum }; D.ansage.textContent = satz; if (!D.raum) U.toast(satz, 'Weitergegeben'); male(true);
  };

  /* ---------- Türen am Flur ---------- */
  const figur = id => { const e = D.fig.get(id); if (e) return e; const f = el('span', 'gn-f'); f.append(V.avatar.bau(id, { vor: kollege(id) ? 'robo' : 'mensch' })); D.fig.set(id, f); return f; };
  const baueTuer = a => {
    const b = btn('', 'gn-t', () => { V.sfx.start(); V.sfx.tap(); oeffne(a.id); }), r = el('span', 'gn-z'), w = el('span', 'gn-bw'), l = el('span', 'gn-da'), s = el('span', 'gn-ns'), n = el('span', 'gn-nm'), z = el('span', 'gn-st'), wort = el('em'), satz = el('span'); b.style.setProperty('--a', a.farbe); b.setAttribute('aria-label', a.name); s.append(ic(a.zeichen)); n.append(el('b', '', a.name), z); z.append(el('i'), wort); r.append(w, el('span', 'gn-boden'), l, s); satz.className = 'gn-sz'; b.append(el('span', 'gn-blatt'), r, n, satz);
    return { a, b, w, l, wort, satz, schirm: null, wer: '' };
  };
  const maleTuer = t => {
    const x = lage(t.a), d = da(t.a), gross = RANG[x.art] < 3, leute = [...d.menschen.slice(0, gross ? 1 : 2), ...d.ki]; t.x = x; t.b.dataset.lage = x.art; t.b.classList.toggle('hell', gross); setz(t.wort, WORT[x.art]);
    const m = d.menschen[0]; setz(t.satz, gross || x.art === 'neu' ? x.satz : m && zeigt(m) ? `${vor(m)} zeigt den Bildschirm` : m ? `${vor(m)} ist da` : t.a.leute[0] ? `${vor(t.a.leute[0])} hilft hier mit` : 'Gerade niemand hier'); t.b.setAttribute('aria-description', `${WORT[x.art]}. ${t.satz.textContent}`);
    const k = leute.join(); if (t.leute !== k) { t.leute = k; t.l.replaceChildren(...leute.map(figur)); } const wer = gross && x.l && !D.raum ? x.l.wer : ''; if (t.wer !== wer) { t.schirm?.weg(); t.schirm = null; t.wer = wer; t.w.replaceChildren(); if (wer) { t.schirm = A.schirm(wer, { lupe: 1.5, name: false }); t.w.append(t.schirm.el); } }
  };
  // Die Reihenfolge ändert sich nur, wenn gerade niemand auf eine Tür zeigt. Sonst springt sie unter dem Finger weg
  const ordne = sofort => {
    if (!sofort && Date.now() < D.ruht) { clearTimeout(D.spaeter); D.spaeter = setTimeout(() => D && !D.raum && ordne(), D.ruht - Date.now() + 60); return; }
    const l = [...D.tuer.values()], hell = l.filter(t => t.b.classList.contains('hell')).sort((p, q) => RANG[p.x.art] - RANG[q.x.art] || p.x.l?.seit - q.x.l?.seit || 0), still = l.filter(t => !t.b.classList.contains('hell')).sort((p, q) => (q.x.art === 'neu') - (p.x.art === 'neu')), key = hell.map(t => t.a.id).join() + '|' + still.map(t => t.a.id).join(); if (key === D.folge) return; const war = D.folge; D.folge = key;
    const vorher = war && !ruhig.matches && !D.raum ? new Map(l.map(t => [t, t.b.getBoundingClientRect()])) : null, fokus = document.activeElement; D.hell.style.setProperty('--n', Math.max(1, hell.length)); D.hell.replaceChildren(...hell.map(t => t.b)); D.still.replaceChildren(...still.map(t => t.b)); D.hell.hidden = !hell.length; D.stillkopf.hidden = !still.length; if (fokus?.matches?.('.gn-t')) fokus.focus({ preventScroll: true });
    if (vorher) for (const [t, p] of vorher) { const q = t.b.getBoundingClientRect(), x = p.left - q.left, y = p.top - q.top; if (q.width && (Math.abs(x) > 3 || Math.abs(y) > 3)) t.b.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3,.8,.3,1)' }); }
  };

  /* ---------- Oben: höchstens drei Entscheidungen ---------- */
  const antworte = (wer, ja, b) => { V.sfx.start(); ja ? V.sfx.ok() : V.sfx.tap(); const l = A.lauf(wer); if (l) mitDir.add(l.nr); b?.closest('.gn-e')?.classList.add('weg'); A.antworte(wer, ja); };
  const entscheidungen = () => {
    const l = faelle(), drei = l.slice(0, 3), key = drei.map(f => f.key).join() + (l.length > 3 ? l.length : '') + (drei.length ? '' : 'leer'); if (key === D.faelle) return; D.faelle = key; const hatte = D.ent.contains(document.activeElement);
    D.ent.replaceChildren(...drei.map(f => {
      const e = el('article', 'gn-e'), t = el('div', 'gn-et'), k = kollege(f.wer); e.dataset.art = f.art; e.style.setProperty('--k', k.farbe); e.setAttribute('aria-label', `${f.a.name} wartet auf dich`); const wo = btn('', 'gn-wo', () => { V.sfx.start(); V.sfx.tap(); oeffne(f.a.id); }); wo.append(ic(f.a.zeichen), el('span', '', `${kurz(f.a)}, ${k.name}`)); wo.setAttribute('aria-label', `Hingehen: ${f.a.name}`); wo.setAttribute('aria-pressed', 'false');
      t.append(wo); e.append(V.avatar.bau(f.wer, { vor: 'robo' }), t); const zeile = el('div', 'gn-ek');
      if (f.art === 'frage') { t.append(el('p', '', f.l.r.frag.text)); zeile.append(btn(f.l.r.frag.nein, 'btn alt', ev => antworte(f.wer, false, ev.target)), btn(f.l.r.frag.ja, 'btn', ev => antworte(f.wer, true, ev.target))); e.append(zeile); }
      else if (f.art === 'budget') { const q = V.budget.frage(f.wer); if (q) t.append(q); } else { const z = ziele(f.a)[0]; t.append(el('p', '', z ? `Fertig. ${kurz(z.a)} braucht jetzt ${z.was}.` : f.s.satz)); zeile.append(btn('Passt so', 'btn alt', () => { V.sfx.start(); V.sfx.tap(); passt(f.a, f.s); })); if (z) zeile.append(btn('Weitergeben', 'btn', () => uebergib(f.a, z, f.s))); e.append(zeile); }
      return e;
    }), ...(drei.length ? l.length > 3 ? [el('p', 'gn-mehr', `${l.length - 3} weitere danach`)] : [] : [leer()])); if (hatte) (D.ent.querySelector('.btn') || D.host.querySelector('.gn-t'))?.focus({ preventScroll: true });
  };
  const leer = () => { const e = el('div', 'gn-frei'), t = el('div'); t.append(el('b', '', 'Gerade wartet nichts auf dich.'), el('p', '', 'Wo Licht brennt, wird gearbeitet. Tipp auf eine Tür und gib etwas hinein.')); e.append(ic('check'), t); return e; };
  const passt = (a, s) => { stuecke.delete(a.id); if (A.stand(s.wer) === 'fertig') A.raeum(s.wer); male(true); };

  /* ---------- Im Zimmer ---------- */
  const inhaltGeben = (a, ziel, n) => {
    const l = AB.arbeiten(a.id), reihe = x => x.stand !== 'da' ? 2 : x.auftrag ? 0 : 1; ziel.append(...l.map((x, i) => [x, reihe(x), i]).sort((p, q) => p[1] - q[1] || p[2] - q[2]).slice(0, n || 9).map(([x]) => {
      const r = x.auftrag && A.rezept(x.auftrag), geht = x.stand === 'da' && (r || x.weg), b = btn('', 'gn-w', () => { V.sfx.start(); if (r) gib(a, r.id); else { V.sfx.tap(); U.close(); V.game.play(V.byId[x.fn]); } }), t = el('span'); t.append(el('b', '', x.satz), el('small', '', !geht ? x.stand === 'bau' ? 'Wird gerade gebaut' : x.stand === 'da' ? 'Gibt es schon in Macro' : 'Geplant' : r ? A.stand(r.wer) === 'arbeitet' || A.stand(r.wer) === 'fragt' ? `${vor(r.wer)} macht es danach` : `${vor(r.wer)} macht es` : 'Du machst es selbst, Klick für Klick'));
      const z = el('span', 'gn-wz'); r ? z.append(V.avatar.bau(r.wer, { vor: 'robo', stand: 'idle' })) : z.append(ic(geht ? 'hand' : 'zeit')); b.append(z, t); b.disabled = !geht; return b;
    }));
  };
  const gib = (a, id) => { const g = A.gib(id, undefined, true); if (!g) return; orte.set(g.nr, a.id); zettel.delete(a.id); V.sfx.ok(); U.close(); if (D) { D.wahl = ''; D.nachricht = g.sofort ? null : { satz: `${vor(g.wer)} macht vorher noch etwas fertig und kommt dann her.`, bis: Date.now() + 9000, raum: a.id }; if (g.sofort) { V.avatar.redet(g.wer, S.set.voice); V.voice.say([['nova', A.satz(g.wer)]]); } male(true); } };
  const geben = () => { const a = AB.von(D.raum); if (!a) return; V.sfx.start(); V.sfx.tap(); U.open('gn-geben', a.farbe, b => { const l = el('div', 'gn-wl'); inhaltGeben(a, l); b.append(l); }, { title: `Etwas geben: ${kurz(a)}`, sub: 'Ein Tipp genügt. Oder sag es KIRA in deinen Worten.' }); };
  // Wer steht auf dem Bildschirm? Du hast jemanden angetippt, sonst wer hier gerade arbeitet, sonst ein Mensch, der seinen Bildschirm zeigt
  const blick = (a, x) => D.wahl || x.l?.wer || a.daheim.find(zeigt) || '';
  const person = (id, a, hier) => {
    const k = kollege(id), l = k && A.lauf(id), p = !k && V.status?.wer?.(id), b = btn('', 'gn-p', () => { V.sfx.start(); V.sfx.tap(); if (k && l && !hier) return oeffne(ortVon(l).id); D.wahl = D.blick === id ? '' : id; male(true); }), t = el('span'), wort = k ? !hier && l ? `gerade: ${kurz(ortVon(l))}` : l ? V.status?.wort?.(V.status.wer(id))?.replace(`${k.name} `, '') || 'arbeitet' : 'hat Zeit' : p && zeigt(id) ? 'zeigt den Bildschirm' : a.daheim.includes(id) ? 'ist da' : 'hilft mit';
    b.dataset.wer = id; b.classList.toggle('fern', !hier); b.append(V.avatar.bau(id, { vor: k ? 'robo' : 'mensch', ...(hier || !k ? {} : { stand: 'idle' }) }), t); t.append(el('b', '', vor(id)), el('small', '', wort)); b.setAttribute('aria-label', `${vor(id)}, ${k ? k.macht : V.people[id].role || a.name}: ${wort}`); b.setAttribute('aria-pressed', D.blick === id); return b;
  };
  const haenge = id => { // Bildschirm und Zeitleiste zu einer Person
    if (D.blick === id && D.schirm) return; D.schirm?.weg(); D.zk?.weg(); D.schirm = D.zk = null; D.blick = id; D.zeit.replaceChildren(); if (!id) return; const lupe = D.gross ? D.eng ? 2.3 : 1.35 : D.eng ? 1.55 : false;
    if (kollege(id)) { D.zk = V.zeit?.fuer(id, { probieren: !D.eng || D.gross }) || null; D.schirm = A.schirm(id, { lupe, quelle: D.zk?.quelle }); if (D.zk) { D.zk.neu = () => { if (D) { D.schirm.neu(); pult(); } }; D.zeit.append(D.zk.el); } } else D.schirm = V.status.schirm(id, { lupe }); D.bild.replaceChildren(D.schirm.el);
  };
  const damals = () => D.zk?.lage === 'rueckblick';
  // Das Pult: ein Satz, wie es steht, und was du jetzt tun kannst. Genau ein gefüllter Knopf
  const pult = () => {
    const a = AB.von(D.raum), x = lage(a), alt = damals(), e = alt ? D.zk.eintrag : null, n = D.nachricht && D.nachricht.raum === a.id && Date.now() < D.nachricht.bis ? D.nachricht : null, id = D.blick, mensch = id && !kollege(id), l = id && kollege(id) ? A.lauf(id) : null, offen = !alt && !mensch && !n ? x.art : '', auch = [...D.tuer.values()].map(t => t.a).find(b => b.id !== a.id && RANG[lage(b).art] === 0), auchx = auch && lage(auch),
      // Fragt nebenan jemand, kommt die Frage hierher. So bleibt es überall bei einem Tipp
      fremd = auchx?.art === 'braucht' && !alt && !mensch && !n && !/braucht|hilfe/.test(offen) && !(offen === 'fertig' && x.stueck) ? auchx.l : null;
    D.raumEl.dataset.lage = alt ? 'rueckblick' : x.art; D.raumEl.toggleAttribute('data-fremd', !!fremd); const key = [a.id, alt, offen, offen === 'braucht' || offen === 'hilfe' ? x.l.nr : '', offen === 'fertig' ? x.stueck?.nr || x.l?.nr : '', n?.satz, mensch ? id + zeigt(id) + V.freigabe?.gefragt?.(id) : '', D.gross, l && l.phase !== 'fertig' ? l.pause : 'zu', D.eng, auch?.id, fremd?.nr, offen === 'fertig' ? !!x.stueck : ''].join('|');
    const satz = alt ? e.satz || e.titel : fremd ? fremd.r.frag.text : n ? n.satz : mensch ? zeigt(id) ? `${vor(id)} zeigt dir gerade den Bildschirm.` : `${vor(id)} zeigt den Bildschirm gerade nicht. Das entscheidet jeder Mensch selbst.` : x.art === 'ruhig' ? a.satz : x.satz; setz(D.titel, a.name); setz(D.wort, alt ? 'Rückblick' : WORT[x.art]); if (key === D.pultkey) { const p = D.sag.querySelector('p'); if (p && !D.sag.querySelector('.bdg-f')) setz(p, satz); return; } D.pultkey = key;
    const fokus = D.pult.contains(document.activeElement) ? document.activeElement.textContent : null, zeile = el('div', 'gn-ek'), p = el('p', '', satz), wer = fremd ? kn(auch.zeichen, `${kurz(auch)}, ${vor(fremd.wer)}`, 'gn-wo', () => { V.sfx.start(); V.sfx.tap(); oeffne(auch.id); }, `Hingehen: ${auch.name}`) : el('small', 'gn-sw', alt ? 'So war es. Nichts davon passiert jetzt.' : n ? 'Weitergegeben' : mensch ? V.people[id].role || a.name : x.l || x.stueck ? `${vor((x.l || x.stueck).wer)}, ${kollege((x.l || x.stueck).wer).macht}` : x.art === 'neu' ? 'Neu auf dem Tisch' : 'Was hier gemacht wird'); D.sag.dataset.art = fremd ? 'braucht' : offen || (n ? 'fertig' : 'ruhig'); D.sag.replaceChildren(wer, p); let voll = false;
    const frage = fremd || (offen === 'braucht' ? x.l : null); if (frage) { voll = true; zeile.append(btn(frage.r.frag.nein, 'btn alt', () => antworte(frage.wer, false)), btn(frage.r.frag.ja, 'btn', () => antworte(frage.wer, true))); }
    else if (offen === 'hilfe') { const q = V.budget?.frage?.(x.l.wer); if (q) { voll = true; p.replaceWith(q); } }
    else if (offen === 'fertig' && x.stueck) { voll = true; const z = ziele(a); zeile.append(btn('Passt so', 'btn alt', () => { V.sfx.start(); V.sfx.tap(); passt(a, x.stueck); }), ...z.slice(0, D.eng ? 1 : 2).map((y, i) => { const b = btn('', i ? 'btn alt' : 'btn', () => uebergib(a, y, x.stueck)); b.append(ic('gn-geb'), el('span', '', `An: ${kurz(y.a)}`)); b.setAttribute('aria-label', `Weitergeben an ${y.a.name}: ${y.was}`); return b; })); if (z[0]) p.append(el('span', 'gn-dazu', ` ${kurz(z[0].a)} braucht jetzt ${z[0].was}.`)); }
    else if (n?.zu) zeile.append(kn('gn-geb', 'Mitgehen', 'btn alt', () => { V.sfx.start(); V.sfx.tap(); D.nachricht = null; oeffne(n.zu); }, `Mitgehen: ${AB.von(n.zu).name}`));
    else if (mensch) zeile.append(kn('chat', `${vor(id)} fragen`, 'btn alt', () => { V.sfx.start(); V.sfx.tap(); V.status.hin(id); }));
    else if (auch && !alt) zeile.append(kn(auch.zeichen, `${kurz(auch)} wartet auf dich`, 'btn alt gn-auch', () => { V.sfx.start(); V.sfx.tap(); oeffne(auch.id); })); if (zeile.childElementCount) D.sag.append(zeile);
    const laeuft = l && l.phase !== 'fertig'; D.kn.geben.classList.toggle('alt', voll); D.kn.sehen.hidden = !id; D.kn.sehen.lastChild.textContent = D.gross ? 'Kleiner' : 'Zusehen'; D.kn.sehen.setAttribute('aria-label', D.gross ? 'Zurück ins Zimmer' : 'Groß zusehen'); D.kn.sehen.setAttribute('aria-pressed', !!D.gross); D.kn.selbst.hidden = !laeuft; D.kn.halt.hidden = !laeuft || !D.gross || offen === 'braucht' || offen === 'hilfe'; if (l) { D.kn.halt.lastChild.textContent = l.pause ? 'Weiter' : 'Anhalten'; D.kn.halt.firstChild.replaceWith(ic(l.pause ? 'weiter' : 'pause')); }
    const wen = id || a.ki[0], key2 = `${a.id}|${wen}`; if (D.nebenkey !== key2) { D.nebenkey = key2; const b = V.budget?.balken?.(a.id), f = V.freigabe?.knopf?.(wen); D.neben.replaceChildren(...(b ? [b] : []), ...(f ? [f] : [])); D.neben.hidden = !b && !f; } if (fokus) [...D.pult.querySelectorAll('button')].find(b => b.textContent === fokus && !b.hidden)?.focus({ preventScroll: true });
  };
  const maleRaum = () => {
    const a = AB.von(D.raum); if (!a) return zumFlur(); const x = lage(a), d = da(a), id = blick(a, x), leute = [...a.daheim, ...a.hilft].slice(0, D.eng ? 2 : 3), helfer = a.ki.filter(k => !d.ki.includes(k)), kis = [...d.ki, ...helfer].slice(0, D.eng ? 2 : 3); haenge(id); D.raumEl.style.setProperty('--a', a.farbe); D.raumEl.style.setProperty('--k', kollege(id)?.farbe || a.farbe); D.raumEl.toggleAttribute('data-leer', !id);
    if (!id && D.leerfuer !== a.id + a.name) { D.leerfuer = a.id + a.name; const b = el('div', 'gn-los'); b.append(el('b', '', 'Womit soll es losgehen?')); inhaltGeben(a, b, 3); D.bild.replaceChildren(b); } if (id) D.leerfuer = '';
    const kp = [a.id, D.blick, ...leute.map(p => p + zeigt(p))].join(), kk = [a.id, D.blick, ...kis.map(k => `${k}${d.ki.includes(k)}${V.status?.wer?.(k)?.tut}${A.lauf(k)?.nr}`)].join(), davor = D.kiDa?.a === a.id ? D.kiDa.l : null; if (kp !== D.leuteKey) { D.leuteKey = kp; D.leute.replaceChildren(...leute.map(p => person(p, a, true))); } if (kk !== D.kiKey) { D.kiKey = kk; const fokus = D.ki.contains(document.activeElement) && document.activeElement.dataset.wer; D.ki.replaceChildren(...kis.map(k => { const e = person(k, a, d.ki.includes(k)); if (davor && !davor.includes(k) && d.ki.includes(k)) e.classList.add('kommt'); return e; })); if (fokus) D.ki.querySelector(`[data-wer="${fokus}"]`)?.focus({ preventScroll: true }); } D.kiDa = { a: a.id, l: d.ki };
    if (D.weiterfuer !== a.id + AB.nr) { D.weiterfuer = a.id + AB.nr; const z = ziele(a); D.weiter.hidden = !z.length; D.weiter.replaceChildren(el('b', '', 'Von hier geht es weiter an'), ...z.map(y => { const b = btn('', 'gn-wt', () => { V.sfx.start(); V.sfx.tap(); oeffne(y.a.id); }), t = el('span'); b.style.setProperty('--a', y.a.farbe); t.append(el('b', '', kurz(y.a)), el('small', '', y.was)); b.append(ic(y.a.zeichen), t); b.setAttribute('aria-label', `Zur Tür: ${kurz(y.a)}. Bekommt ${y.was}`); return b; })); }
    pult();
  };
  // Türleiste: wer dich braucht, steht vorn
  const leiste = sofort => {
    const l = AB.alle().map((a, i) => ({ a, x: lage(a), i })).sort((p, q) => RANG[p.x.art] - RANG[q.x.art] || p.i - q.i); if (sofort || Date.now() > D.barRuht) { const key = l.map(p => p.a.id).join(); if (key !== D.barKey) { D.barKey = key; const x = D.barL.scrollLeft; D.barL.replaceChildren(...l.map(p => D.bar.get(p.a.id))); D.barL.scrollLeft = sofort ? 0 : x; } }
    for (const { a, x } of l) { const b = D.bar.get(a.id); b.dataset.lage = x.art; if (a.id === D.raum) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); b.nr.textContent = RANG[x.art] === 0 ? '?' : ''; b.setAttribute('aria-description', WORT[x.art]); }
  };
  const oeffne = id => {
    const a = AB.von(id); if (!a || !D) return; const t = !D.raum && D.tuer.get(a.id)?.b, p = t && t.getClientRects().length ? t.getBoundingClientRect() : null, mitTaste = document.activeElement?.matches?.('.gn-t,.gn-tb'); D.raum = zuletzt = a.id; D.wahl = ''; D.gross = false; D.pultkey = D.leuteKey = D.kiKey = D.nebenkey = ''; D.kiDa = null; D.host.dataset.raum = a.id; D.host.removeAttribute('data-gross'); D.flur.hidden = true; D.raumEl.hidden = false; for (const x of D.tuer.values()) if (x.schirm) { x.schirm.weg(); x.schirm = null; x.wer = ''; x.w.replaceChildren(); }
    D.schirm?.weg(); D.zk?.weg(); D.schirm = D.zk = null; D.blick = null; D.leerfuer = ''; leiste(!D.barKey); maleRaum(); kopf(); D.bar.get(a.id).scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (mitTaste) D.zur.focus({ preventScroll: true });
    if (!ruhig.matches) { if (p) { const q = D.szene.getBoundingClientRect(); D.szene.animate([{ transform: `translate(${p.left + p.width / 2 - q.left - q.width / 2}px,${p.top + p.height / 2 - q.top - q.height / 2}px) scale(${Math.max(.15, p.width / q.width)})`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); } else D.szene.animate([{ transform: `translateX(${(D.richtung || 1) * 46}px)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'ease-out' }); } D.richtung = 0;
  };
  const zumFlur = () => { if (!D?.raum) return; const war = D.raum; D.raum = ''; D.gross = false; D.host.dataset.raum = ''; D.host.removeAttribute('data-gross'); D.schirm?.weg(); D.zk?.weg(); D.schirm = D.zk = null; D.blick = null; D.raumEl.hidden = true; D.flur.hidden = false; D.folge = ''; male(true); if (D.host.contains(document.activeElement) || document.activeElement === document.body) D.tuer.get(war)?.b.focus({ preventScroll: true }); };
  const gross = an => { if (!D.raum) return; const id = D.blick; D.gross = an; D.host.toggleAttribute('data-gross', an); D.blick = null; D.pultkey = ''; haenge(id); pult(); };
  const nebenan = d => { const l = [...D.barL.children].map(b => b.dataset.id), i = l.indexOf(D.raum), n = l[i + d]; if (n) { V.sfx.tap(); D.richtung = d; oeffne(n); } };

  /* ---------- Ganzes Bild ---------- */
  const kopf = () => { if (D.raum) return; const l = AB.alle().map(lage), w = l.filter(x => RANG[x.art] === 0).length, g = l.filter(x => x.art === 'laeuft').length; setz(D.unter, w && g ? `${w} ${w > 1 ? 'warten' : 'wartet'} auf dich, in ${g} wird gearbeitet.` : w ? `${w} ${w > 1 ? 'warten' : 'wartet'} auf dich.` : g ? `In ${g} ${g > 1 ? 'Abteilungen' : 'Abteilung'} wird gearbeitet.` : 'Gerade ist es überall ruhig.'); };
  const wege = () => { // KI-Kollegen gehen sichtbar dorthin, wo ihr nächster Auftrag liegt
    const jetzt = Object.fromEntries(V.kollegen.map(k => [k.id, ortKi(k.id)])), vorher = D.wo; D.wo = jetzt; if (!vorher || D.raum || D.unterwegs || document.hidden) return; for (const id in jetzt) if (vorher[id] !== jetzt[id] && A.lauf(id) && jetzt[id]) { const p = tuerVon(vorher[id]), f = D.fig.get(id); if (!p || !f) continue; const h = p.getBoundingClientRect(); f.classList.add('unterwegs'); setTimeout(() => D && gang(id, { getBoundingClientRect: () => h }, tuerVon(jetzt[id])).then(() => f.classList.remove('unterwegs')), 30); }
  };
  const male = sofort => {
    if (!D) return; if (!sofort) { if (D.bald) return; D.bald = setTimeout(() => { if (D) { D.bald = 0; male(true); } }, 90); return; } clearTimeout(D.bald); D.bald = 0;
    if (D.raum) { D.wo = null; maleRaum(); if (D?.raum) leiste(); } else { wege(); for (const t of D.tuer.values()) maleTuer(t); ordne(!D.folge); entscheidungen(); } kopf();
  };
  const bauen = () => { // alles, was von den Abteilungen der Firma abhängt
    for (const t of D.tuer.values()) t.schirm?.weg(); D.tuer = new Map(AB.alle().map(a => [a.id, baueTuer(a)])); D.fig = new Map(); D.folge = D.faelle = D.barKey = ''; D.weiterfuer = ''; D.wo = null; D.bar = new Map(AB.alle().map(a => { const b = btn('', 'gn-tb', () => { if (a.id === D.raum) return; V.sfx.start(); V.sfx.tap(); oeffne(a.id); }), z = el('span', 'gn-ti'); b.nr = el('em'); z.append(ic(a.zeichen), b.nr); b.append(z, el('span', '', kurz(a))); b.dataset.id = a.id; b.style.setProperty('--a', a.farbe); b.setAttribute('aria-label', a.name); return [a.id, b]; }));
    if (D.raum && !AB.von(D.raum)) D.raum = ''; if (D.raum) oeffne(D.raum); else male(true);
  };

  const taste = e => {
    if (!D || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || U.view || V.stage?.open || !document.getElementById('stage').hidden || !document.getElementById('intro').hidden || e.target.closest?.('input:not(.zk input),textarea,select,[contenteditable],dialog')) return;
    if (e.key === 'Escape') { if (damals()) return D.zk.stelle(null); if (D.gross) { e.preventDefault(); return gross(false); } if (D.raum) { e.preventDefault(); zumFlur(); } return; }
    if (D.raum) { if (D.zk && !e.target.closest?.('.zk') && !(e.target.closest?.('button') && e.key === ' ')) D.zk.taste(e); return; }
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key], von = e.target.closest?.('.gn-t'); if (!d || !von) return; const p = von.getBoundingClientRect(); let best = null; for (const t of D.tuer.values()) { if (t.b === von) continue; const q = t.b.getBoundingClientRect(), x = q.left + q.width / 2 - p.left - p.width / 2, y = q.top + q.height / 2 - p.top - p.height / 2, vorn = x * d[0] + y * d[1], quer = Math.abs(x * d[1]) + Math.abs(y * d[0]); if (vorn > 8 && (!best || vorn + quer * 2 < best.n)) best = { n: vorn + quer * 2, b: t.b }; } if (best) { e.preventDefault(); best.b.focus(); }
  };
  const form = () => { if (!D) return; const w = D.host.clientWidth, h = D.host.clientHeight, eng = w < 700 || h <= 480; if (D.eng === eng) return; const erst = D.eng === undefined; D.eng = eng; if (!erst && D.raum) { D.leuteKey = D.kiKey = D.pultkey = ''; const id = D.blick; D.blick = null; haenge(id); maleRaum(); } };

  V.sicht.reg({
    id: 'abteilungen', gruppe: 'ki', name: 'Abteilungen', kennt: 'Bürogang mit offenen Türen', satz: 'Geh über den Flur und sieh, welche Abteilung dich braucht.', bild: 'img/sicht/abteilungen.webp', welt: false,
    start(h) {
      const w = el('div', 'gn'), k = el('header', 'gn-kopf'), kt = el('div'), f = el('div', 'gn-flur'), r = el('section', 'gn-raum'), fuss = el('footer', 'gn-fuss'); D = { host: w, tuer: new Map(), fig: new Map(), bar: new Map(), ruht: 0, barRuht: 0, raum: '', blick: null, flur: f, raumEl: r }; w.dataset.raum = '';
      // Flur
      D.unter = el('p'); D.unter.setAttribute('role', 'status'); kt.append(el('h1', '', 'Unsere Abteilungen'), D.unter); k.append(kt); D.ent = el('div', 'gn-ent'); D.ent.setAttribute('role', 'region'); D.ent.setAttribute('aria-label', 'Das wartet auf dich'); D.ent.setAttribute('aria-live', 'polite'); D.hell = el('div', 'gn-hell'); D.still = el('div', 'gn-still'); D.stillkopf = el('div', 'gn-sk'); D.stillkopf.append(el('h2', '', 'Hier ist es gerade ruhig'), el('p', 'gn-ehr', 'Von Menschen siehst du nur, was sie selbst zeigen. Alle Leute hier sind erfunden.'));
      const roll = el('div', 'gn-roll'); roll.append(D.ent, D.hell, D.stillkopf, D.still); const sp = el('div', 'gn-sprich'); D.kira = V.rede?.knopf?.({ text: 'Reden' }) || null; sp.append(el('span', '', 'Sag zum Beispiel:'), ...['Zeig mir die Buchhaltung', 'Wer braucht mich?', 'Räum den Posteingang auf'].map(t => { const b = btn(`„${t}“`, 'gn-bsp', () => { V.sfx.start(); V.sfx.tap(); V.rede?.sag ? V.rede.sag(t) : V.sfx.pop(); }); return b; })); if (D.kira) fuss.append(D.kira); fuss.append(sp, AB.knopf('gn-firma')); f.append(k, roll, fuss);
      for (const n of ['pointermove', 'pointerdown', 'focusin']) roll.addEventListener(n, e => { if (n !== 'pointermove' || e.pointerType === 'mouse') D.ruht = Date.now() + 1600; }, { passive: true });
      // Zimmer
      const rk = el('header', 'gn-rk'), rt = el('div'), st = el('span', 'gn-st'); D.zur = kn('gn-zur', 'Alle Türen', 'gn-zur', () => { V.sfx.tap(); D.gross ? gross(false) : zumFlur(); }); D.titel = el('h1'); D.wort = el('em'); st.append(el('i'), D.wort); rt.append(D.titel, st); rk.append(D.zur, rt); D.szene = el('div', 'gn-szene'); D.leute = el('div', 'gn-leute'); D.leute.setAttribute('role', 'group'); D.leute.setAttribute('aria-label', 'Menschen'); D.ki = el('div', 'gn-ki'); D.ki.setAttribute('role', 'group'); D.ki.setAttribute('aria-label', 'KI-Kollegen'); D.bild = el('div', 'gn-bild'); const wand = el('div', 'gn-wand'); wand.append(D.bild); D.szene.append(el('span', 'gn-boden'), D.leute, wand, D.ki);
      D.pult = el('div', 'gn-pult'); D.zeit = el('div', 'gn-zeit'); D.sag = el('div', 'gn-sag'); D.sag.setAttribute('role', 'status'); D.neben = el('div', 'gn-neben'); D.weiter = el('div', 'gn-weiter'); D.tun = el('div', 'gn-tun'); D.kn = { geben: kn('plus', 'Etwas geben', 'btn gn-geb', geben), sehen: kn('sicht', 'Zusehen', 'gn-b', () => { V.sfx.start(); V.sfx.tap(); gross(!D.gross); }), halt: kn('pause', 'Anhalten', 'gn-b', () => { V.sfx.tap(); A.pause(D.blick); }), selbst: kn('hand', 'Selbst machen', 'gn-b', () => { V.sfx.start(); A.uebernimm(D.blick); }) }; const kira = V.rede?.knopf?.({ text: 'Reden' }); D.tun.append(D.kn.geben, D.kn.sehen, D.kn.halt, D.kn.selbst, ...(kira ? [kira] : [])); D.pult.append(D.zeit, D.sag, D.neben, D.weiter, D.tun);
      D.bild.addEventListener('click', e => { if (D.eng && !D.gross && D.blick && !e.target.closest('button')) { V.sfx.tap(); gross(true); } });
      const nav = el('nav', 'gn-bar'), alle = kn('tuer', 'Alle', 'gn-tb gn-alle', () => { V.sfx.tap(); zumFlur(); }, 'Alle Türen'); nav.setAttribute('aria-label', 'Türen'); D.barL = el('div', 'gn-bl'); D.barL.addEventListener('scroll', () => { D && (D.barRuht = Date.now() + 5000); }, { passive: true }); nav.append(alle, D.barL); r.append(rk, D.szene, D.pult, nav); r.hidden = true; D.ansage = el('span', 'sr'); D.ansage.setAttribute('role', 'status'); w.append(f, r, D.ansage); h.append(w);
      // Wischen geht auch, ist aber nie nötig: Jede Tür liegt unten einen Tipp entfernt
      let x0 = 0, y0 = 0; D.szene.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true }); D.szene.addEventListener('touchend', e => { if (!D || D.gross) return; const t = e.changedTouches[0], x = t.clientX - x0; if (Math.abs(x) > 60 && Math.abs(t.clientY - y0) < 50) nebenan(x < 0 ? 1 : -1); }, { passive: true });

      form(); const beob = new ResizeObserver(form); beob.observe(w); ab.push(() => beob.disconnect()); addEventListener('keydown', taste); ab.push(() => removeEventListener('keydown', taste));
      ab.push(A.auf((was, l) => { if (!D || was === 'tipp') return; if (l && l.phase !== 'fertig') V.bild(A.bild(l).img); if (was === 'fertig' && l && !l.ohne) { const a = ortVon(l); if (a) stuecke.set(a.id, { nr: l.nr, r: l.r.id, wer: l.wer, satz: l.satz, dir: !!l.vonDir || mitDir.has(l.nr) }); } if (was === 'neu' && l) { const a = ortVon(l); if (a && (l.vonDir || !stuecke.get(a.id)?.dir)) stuecke.delete(a.id); if (a) zettel.delete(a.id); } if (was === 'frage') V.sfx.pop(); A.avatare(); male(); }));
      ab.push(V.status?.auf?.(() => { A.avatare(); male(); }), V.budget?.auf?.(() => male()), V.freigabe?.auf?.(() => { if (D) D.pultkey = ''; male(); }), AB.auf(() => D && bauen()));
      const kann = d => { const x = V.rede?.kann?.({ sicht: 'abteilungen', ...d }); if (x) ab.push(x); };
      kann({ worte: /^(alle türen|alle abteilungen|zurück (auf den|zum) flur|(geh |zurück )?(auf den|zum) flur)/i, wenn: () => !!D?.raum, tun() { zumFlur(); return 'Hier sind alle Türen.'; }, beispiel: 'Alle Türen' });
      kann({ worte: /^(nächste|naechste|vorige|letzte) (tür|abteilung)/i, wenn: () => !!D?.raum, tun(m) { nebenan(/^n/i.test(m[1]) ? 1 : -1); return AB.von(D.raum).name; } });
      kann({ worte: /^(gib|gibs|gib's|leit).*\bweiter\b/i, wenn: () => [...stuecke.keys()].some(id => ziele(AB.von(id) || { gibt: [] }).length), tun(m) { const t = m?.input || '', id = D.raum && stuecke.has(D.raum) ? D.raum : [...stuecke.keys()].at(-1), a = AB.von(id), z = ziele(a), w = AB.finde(t.replace(/.*\ban\b/i, '')), x = z.find(y => y.a.id === w?.id) || z[0]; uebergib(a, x, stuecke.get(id)); return `${kurz(x.a)} bekommt ${x.was}.`; }, beispiel: 'Gib das weiter' });
      kann({ worte: /^(.*\b(zusehen|größer ansehen|ganz groß))/i, wenn: () => !!D?.raum && !!D.blick, tun() { gross(true); return 'Bitte sehr. Schau in Ruhe zu.'; } });

      if (!A.alle().length) { A.gib('antwort', 0, false); A.gib('freiezeit', 0, false); A.gib('zusage', 0, false); } bauen();
      if (D.eng) { const dran = AB.alle().find(a => RANG[lage(a).art] === 0) || AB.alle().find(a => a.id === zuletzt) || AB.alle().find(a => lage(a).art === 'laeuft') || AB.alle()[0]; oeffne(dran.id); }
    },
    stopp() { for (const f of ab.splice(0)) f?.(); if (D) { clearTimeout(D.bald); clearTimeout(D.spaeter); D.schirm?.weg(); D.zk?.weg(); for (const t of D.tuer.values()) t.schirm?.weg(); } D = null; V.voice.hush(); },
    neu() { male(); },
    anfang(neu) { if (neu) V.voice.say([['nova', 'Das ist der Flur deiner Firma. Wo Licht brennt, wird gearbeitet. Gelb heißt: Dort wartet jemand auf dich.']]); },
  });
}
