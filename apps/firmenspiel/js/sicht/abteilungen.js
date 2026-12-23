// „Abteilungen“: der Flur der Firma mit offenen Türen. Wer führt und wenig Zeit hat, sieht hier in fünf Sekunden, welche Abteilung ihn braucht,
// und entscheidet gleich dort, weil jede Tür zeigt, wer drin arbeitet und was offen ist.
//   Erste Minute: 1. Flur sehen, wo Licht brennt, wird gearbeitet. 2. Gelb heißt: Dort wartet jemand auf dich. 3. Das Ergebnis an die nächste Abteilung geben und zusehen, wie dort das Licht angeht.
//   Handy: ein Zimmer groß, darunter Pult, Türleiste und KIRA. Computer: der ganze Flur, im Zimmer links die Szene und rechts das Pult.
//   Es gibt immer nur eine Karte: dein fertiges Ergebnis, sonst die älteste Frage. Wer sonst noch wartet, steht als Zeile da (A.wartet) und gelb an der Tür.
// Jede Bewegung hat einen Grund: Ein KI-Kollege geht über den Flur, wenn sein nächster Auftrag in einer anderen Abteilung liegt. Der Zettel in der Hand ist Arbeit, die weitergegeben wird.
// Menschen: Man sieht nur, dass jemand da ist, und den Bildschirm nur, wenn die Person ihn selbst zeigt. Einen Rückblick gibt es hier nur für KI-Kollegen.
{
  const S = V.S, U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, AB = V.abteilungen, ruhig = matchMedia('(prefers-reduced-motion:reduce)');
  const btn = (t, c, f) => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; }, kn = (i, t, c, f, an) => { const b = btn('', c, f); b.append(ic(i), el('span', '', t)); if (an) b.setAttribute('aria-label', an); return b; }, setz = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const kollege = id => V.kollegen.find(k => k.id === id), DU = 'lena', vor = id => id === DU ? 'Du' : kollege(id)?.name || (V.people[id]?.name || '').split(' ')[0], kurz = a => AB.kurz(a);
  // Ein Satz im Vorbeigehen: „Luma: Mail an Frau Aigner“ sagt mehr als der einzelne Schritt. Von Ergebnissen genügt der erste Satz
  const knapp = t => t.match(/^.{12,}?\D[.?!](?=\s|$)/)?.[0] || t, worum = l => l ? `${vor(l.wer)}: ${A.kurz(l.r)}` : '';
  let D = null; const ab = [];
  // Drei Zeichen, die es im Bestand noch nicht gibt: offene Tür, zurück, weitergeben
  { const n = 'http://www.w3.org/2000/svg', ort = document.querySelector('symbol')?.parentNode; if (ort) for (const [id, d] of Object.entries({ tuer: 'M4 21h16M6 21V4.500A1.500 1.500 0 0 1 7.500 3H14v18M14 5l4 1.500V21M11 12.500h.01', 'gn-zur': 'M19 12H5M11 6l-6 6 6 6', 'gn-geb': 'M5 12h14M13 6l6 6-6 6' })) if (!document.getElementById('i-' + id)) { const x = document.createElementNS(n, 'symbol'), p = document.createElementNS(n, 'path'); x.id = 'i-' + id; x.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); x.append(p); ort.append(x); } }
  // Gilt weiter, wenn man kurz in eine andere Ansicht geht: wohin ein Auftrag gegeben wurde, was fertig daliegt, was von nebenan kam, was du eben entschieden hast
  const orte = new Map(), stuecke = new Map() /* Nummer des Auftrags → { l, wo, dir, mit } */, zettel = new Map(), eben = new Map(); let zuletzt = '';

  /* ---------- Wie steht es wo? ---------- */
  const ortVon = l => (orte.has(l.nr) && AB.von(orte.get(l.nr))) || AB.fuerAuftrag(l.r.id), ortKi = id => { const l = A.lauf(id); return (l ? ortVon(l) : AB.heim(id) || AB.der(id)[0] || AB.alle()[0])?.id || ''; };
  const WORT = { braucht: 'Wartet auf dich', hilfe: 'Braucht Hilfe', fertig: 'Fertig', laeuft: 'Läuft', halt: 'Angehalten', neu: 'Neu auf dem Tisch', ruhig: 'Ruhig' }, RANG = { braucht: 0, hilfe: 0, fertig: 1, laeuft: 2, halt: 2, neu: 3, ruhig: 4 };
  const lage = a => {
    const l = A.alle().filter(x => ortVon(x)?.id === a.id), f = l.find(x => x.phase === 'fragt'), b = l.find(x => x.pause && x.bFrage), s = [...stuecke.values()].filter(s => s.wo === a.id).sort((p, q) => q.dir - p.dir)[0], z = zettel.get(a.id), geht = l.find(x => x.phase !== 'fertig' && !x.pause), halt = l.find(x => x.pause), fertig = l.find(x => x.phase === 'fertig');
    if (f) return { art: 'braucht', l: f, satz: f.r.frag.text }; if (b) return { art: 'hilfe', l: b, satz: `${vor(b.wer)} hat den Tag voll und fragt, wie es weitergeht.` };
    if (s) return { art: 'fertig', l: liegt(s) ? s.l : null, stueck: s, satz: s.satz }; if (geht) return { art: 'laeuft', l: geht, satz: geht.satz }; if (halt) return { art: 'halt', l: halt, satz: halt.du ? 'Du machst das gerade selbst.' : `${vor(halt.wer)} wartet, bis du weitermachst.` };
    if (fertig) return fertig.ohne ? { art: 'halt', wort: A.nachNein(fertig) ? 'Nicht gemacht' : 'Angehalten', l: fertig, satz: fertig.satz } : { art: 'fertig', l: fertig, satz: fertig.satz }; if (z) return { art: 'neu', zettel: z, satz: `Von ${kurz(AB.von(z.von) || { name: 'nebenan' })}: ${z.was}` }; return { art: 'ruhig', satz: a.satz };
  };
  const da = a => ({ menschen: a.daheim, ki: V.kollegen.filter(k => ortKi(k.id) === a.id).map(k => k.id) }), zeigt = id => !!V.status?.wer?.(id)?.schirm && V.freigabe?.darf?.(id) !== false;
  const ziele = a => a.gibt.map(x => ({ ...x, a: AB.von(x.an) })).filter(x => x.a && x.a.id !== a.id).sort((x, y) => !!naechste(y.a) - !!naechste(x.a)).slice(0, 3);
  // Was für eine Karte in Frage kommt, das Wichtigste vorn: 0 eben entschieden, 1 dein fertiges Ergebnis, 2 wartet auf dich, 3 liegt noch da. a: nur diese Abteilung
  const liegt = s => A.lauf(s.l.wer) === s.l, frisch = nr => Date.now() - (eben.get(nr) || 0) < A.frist, offen = l => l.phase === 'fragt' || (l.phase === 'fertig' ? A.nachNein(l) : !!l.ja && A.kannZurueck(l.wer));
  const faelle = a => {
    const l = [], dazu = (art, wo, lauf, rang, s) => wo && (!a || wo.id === a.id) && l.push({ art, a: wo, l: lauf, wer: lauf.wer, s, rang, zurueck: !!s && liegt(s) && A.kannZurueck(s.l.wer), key: `${art}${lauf.nr}` });
    for (const s of stuecke.values()) if (s.dir || a || liegt(s)) dazu('fertig', AB.von(s.wo), s.l, frisch(s.l.nr) ? 0 : s.dir ? 1 : 3, s);
    for (const q of V.budget?.offen?.() || []) dazu('budget', ortVon(q.l), q.l, 2); for (const x of A.alle()) if (offen(x)) dazu('frage', ortVon(x), x, x.phase === 'fragt' ? 2 : frisch(x.nr) ? 0 : 3);
    return l.sort((p, q) => p.rang - q.rang || (p.l.fragtSeit || 0) - (q.l.fragtSeit || 0));
  };
  // Eine offene Frage, die schon dasteht, verdrängt niemand. Sonst zeigt eine Meldung ein paar Sekunden lang, was aus deinem Tipp wurde
  const fall = (ort, a) => {
    const l = faelle(a), n = D.nachricht, steht = l.find(f => f.l === ort.f?.l && f.art === 'frage' && f.l.phase === 'fragt'), vorn = a && l.find(f => f.art === 'frage' && f.wer === D.vorn && f.l.phase === 'fragt');
    return vorn || (steht && l[0]?.rang > 1 ? steht : null) || (n && Date.now() < n.bis && n.raum === (a?.id || '') ? { art: 'nachricht', key: `n${n.bis}`, a: AB.von(n.zu), wer: n.wer, n } : null) || l[0] || null;
  };

  /* ---------- Weitergeben: Der Zettel geht von Tür zu Tür ---------- */
  const ART = { post: ['der Mail', 'eine Mail'], halle: ['der Nachricht', 'eine Nachricht'], uhr: ['dem Termin', 'ein Termin'], werk: ['der Aufgabe', 'eine Aufgabe'], schreib: ['dem Dokument', 'ein Dokument'], geld: ['der Zahlung', 'eine Zahlung'], funk: ['dem Gespräch', 'ein Gespräch'], markt: ['dem Kundeneintrag', 'ein Kundeneintrag'] };
  const hausVon = r => V.byId[r?.fn]?.house || '', naechste = a => { const l = AB.arbeiten(a.id).filter(x => x.auftrag && x.stand === 'da'), frei = l.find(x => !A.alle().some(y => y.r.id === x.auftrag)); return A.rezept((frei || l[0])?.auftrag || '') || null; };
  const tuerVon = id => { const t = D?.raum ? D.bar.get(id) : D?.tuer.get(id)?.b; return t && t.getClientRects().length ? t : null; };
  // Jemand geht über den Flur. Mit Zettel: Arbeit wird weitergegeben. Rückgabe: fertig angekommen
  const gang = async (wer, von, zu, o = {}) => {
    if (!D || !zu) return; const s = (D.raum ? D.barL : D.roll).getBoundingClientRect(), z0 = zu.getBoundingClientRect(); if (D.raum ? z0.left < s.left || z0.right > s.right : z0.bottom < s.top + 70 || z0.top > s.bottom - 70) { zu.scrollIntoView({ block: D.raum ? 'nearest' : 'center', inline: 'center', behavior: ruhig.matches ? 'auto' : 'smooth' }); await new Promise(r => setTimeout(r, ruhig.matches ? 0 : 260)); if (!D) return; }
    const h = D.host.getBoundingClientRect(), p = von?.getBoundingClientRect(), q = zu.getBoundingClientRect(); if (!ruhig.matches && p?.width && q.width) {
      const e = el('div', 'gn-bote'), av = V.avatar.bau(wer, { vor: 'robo' }), x0 = p.left + p.width / 2 - h.left - 32, y0 = p.bottom - h.top - 88, x1 = q.left + q.width / 2 - h.left - 32, y1 = q.top + q.height * .6 - h.top - 70, weg = Math.hypot(x1 - x0, y1 - y0); av.dataset.geht = ''; e.setAttribute('aria-hidden', 'true'); e.append(av);
      if (o.art) { const z = el('span', 'gn-zettel'), a = ic(o.art), b = ic(o.wird || o.art); b.classList.add('wird'); z.append(a, b); e.append(z); } D.host.append(e); e.dataset.nach = x1 < x0 ? 'links' : 'rechts';
      await e.animate([{ transform: `translate(${x0}px,${y0}px) scale(.8)`, opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .88 }, { transform: `translate(${x1}px,${y1}px) scale(.8)`, opacity: 0 }], { duration: Math.min(1400, 620 + weg * .9), easing: 'cubic-bezier(.45,.1,.4,1)' }).finished.catch(() => { }); e.remove();
    } if (D && zu.isConnected) { zu.classList.remove('kam'); void zu.offsetWidth; zu.classList.add('kam'); }
  };
  const uebergib = async (von, x, s) => {
    const zu = AB.von(x.an); if (!zu || !D) return; const r = naechste(zu), h1 = hausVon(s.l.r) || von.bereiche[0], h2 = hausVon(r) || h1, wer = s.l.wer, start = D.raum ? D.raumEl.querySelector(`.gn-ki [data-wer="${wer}"]`) || D.szene : tuerVon(von.id); V.sfx.start(); V.sfx.pop(); stuecke.delete(s.l.nr); if (liegt(s)) A.raeum(wer);
    D.unterwegs = true; male(true); const wird = ART[h1] && ART[h2] && h1 !== h2 ? `Aus ${ART[h1][0]} wird ${ART[h2][1]}. ` : ''; await gang(wer, start, tuerVon(zu.id), { art: h1, wird: h2 }); D && (D.unterwegs = false); let satz;
    if (r) { const g = A.gib(r, undefined, true); if (g) orte.set(g.nr, zu.id); satz = wird + (g?.sofort === false ? `${vor(g.wer)} macht vorher noch etwas fertig.` : `${vor(g?.wer || r.wer)} fängt an.`); } else { zettel.set(zu.id, { von: von.id, was: x.was }); const m = zu.leute[0]; satz = m === DU ? 'Es liegt auf deinem Tisch.' : m ? `Es liegt bei ${vor(m)} auf dem Tisch.` : 'Es liegt dort auf dem Tisch.'; }
    V.spiel?.gib?.(3, 'Arbeit weitergegeben'); if (!D) return; sage(`Weitergegeben an ${kurz(zu)}`, satz, wer, zu.id); D.ruht = 0; male(true); if (D.raum) inLeiste(D.raum); else D.roll.scrollTo({ top: 0, behavior: ruhig.matches ? 'auto' : 'smooth' });
  };
  // Kurze Meldung in der Karte, neun Sekunden lang, dazu für Vorleseprogramme
  const sage = (kopf, satz, wer, zu) => { D.nachricht = { kopf, satz, wer, zu, bis: Date.now() + 9000, raum: D.raum }; D.ansage.textContent = `${kopf}. ${satz}`; clearTimeout(D.nachher); D.nachher = setTimeout(() => male(), 9100); };

  /* ---------- Türen am Flur ---------- */
  const figur = id => { const e = D.fig.get(id); if (e) return e; const f = el('span', 'gn-f'); f.append(V.avatar.bau(id, { vor: kollege(id) ? 'robo' : 'mensch' })); D.fig.set(id, f); return f; };
  const baueTuer = a => {
    const b = btn('', 'gn-t', () => { V.sfx.start(); V.sfx.tap(); oeffne(a.id); }), r = el('span', 'gn-z'), w = el('span', 'gn-bw'), l = el('span', 'gn-da'), s = el('span', 'gn-ns'), n = el('span', 'gn-nm'), z = el('span', 'gn-st'), wort = el('em'), satz = el('span'); b.style.setProperty('--a', a.farbe); b.setAttribute('aria-label', a.name); s.append(ic(a.zeichen)); n.append(el('b', '', kurz(a)), z); z.append(el('i'), wort); b.title = a.name; r.append(w, el('span', 'gn-boden'), l, s); const sz = el('span', 'gn-sz'), titel = el('b'); sz.append(titel, satz); b.append(el('span', 'gn-blatt'), r, n, sz);
    return { a, b, w, l, wort, titel, satz, schirm: null, wer: '', hell: false };
  };
  const maleTuer = t => {
    const x = lage(t.a), d = da(t.a), gross = t.hell, leute = [...d.menschen.slice(0, gross ? 1 : 2), ...d.ki], m = d.menschen[0]; t.x = x; t.b.dataset.lage = x.art; setz(t.wort, x.wort || WORT[x.art]); setz(t.titel, gross && RANG[x.art] < 3 ? worum(x.l || x.stueck?.l) : ''); t.titel.hidden = !t.titel.textContent;
    setz(t.satz, RANG[x.art] < 4 ? RANG[x.art] === 1 ? knapp(x.satz) : x.satz : m === DU ? 'Dein Zimmer' : m && zeigt(m) ? `${vor(m)} zeigt etwas` : m ? `${vor(m)} ist da` : t.a.leute[0] ? t.a.leute[0] === DU ? 'Du hilfst mit' : `${vor(t.a.leute[0])} hilft mit` : 'Gerade niemand hier'); t.b.setAttribute('aria-description', `${x.wort || WORT[x.art]}. ${t.titel.textContent ? t.titel.textContent + '. ' : ''}${t.satz.textContent}`);
    const k = leute.join(); if (t.leute !== k) { t.leute = k; t.l.replaceChildren(...leute.map(figur)); } const wer = gross && x.l && !D.raum ? x.l.wer : ''; if (t.wer !== wer) { t.schirm?.weg(); t.schirm = null; t.wer = wer; t.w.replaceChildren(); if (wer) { t.schirm = gleichBild(wer, A.schirm(wer, { lupe: 1.5, name: false })); t.w.append(t.schirm.el); } }
  };
  // Die Reihenfolge ändert sich nur, wenn gerade niemand auf eine Tür zeigt. Sonst springt sie unter dem Finger weg
  const ordne = sofort => {
    if (!sofort && Date.now() < D.ruht) { clearTimeout(D.spaeter); D.spaeter = setTimeout(() => D && !D.raum && ordne(), D.ruht - Date.now() + 60); return; }
    const l = [...D.tuer.values()], ist = t => RANG[t.x.art] < 3, hell = l.filter(ist).sort((p, q) => RANG[p.x.art] - RANG[q.x.art] || p.x.l?.seit - q.x.l?.seit || 0), still = l.filter(t => !ist(t)).sort((p, q) => (q.x.art === 'neu') - (p.x.art === 'neu')), key = hell.map(t => t.a.id).join() + '|' + still.map(t => t.a.id).join(); if (key === D.folge) return; const war = D.folge; D.folge = key;
    const vorher = war && !ruhig.matches && !D.raum ? new Map(l.map(t => [t, t.b.getBoundingClientRect()])) : null, fokus = document.activeElement; for (const t of l) if (t.hell !== ist(t)) { t.hell = ist(t); t.b.classList.toggle('hell', t.hell); maleTuer(t); } D.hell.style.setProperty('--n', Math.max(1, Math.min(hell.length, 5))); D.hell.style.setProperty('--n4', Math.max(1, Math.min(hell.length, 4))); D.still.style.setProperty('--m', still.length < 6 ? '215px' : '150px'); D.hell.replaceChildren(...hell.map(t => t.b)); D.still.replaceChildren(...still.map(t => t.b)); D.hell.hidden = !hell.length; D.stillkopf.hidden = !still.length; if (fokus?.matches?.('.gn-t')) fokus.focus({ preventScroll: true });
    if (vorher) for (const [t, p] of vorher) { const q = t.b.getBoundingClientRect(), x = p.left - q.left, y = p.top - q.top; if (q.width && (Math.abs(x) > 3 || Math.abs(y) > 3)) t.b.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3,.8,.3,1)' }); }
  };

  /* ---------- Die Karte: im Flur über den Türen, im Zimmer am Pult ---------- */
  const passt = f => { stuecke.delete(f.l.nr); if (liegt(f.s)) A.raeum(f.wer); male(true); }, tippe = tun => () => { V.sfx.start(); V.sfx.tap(); tun(); };
  // Frage, Wortlaut, Ja und Nein, „Rückgängig“ und die Vorschläge nach einem Nein kommen aus A.frage, gleich wie in jeder Ansicht. Hier dazu: wohin das fertige Ergebnis weitergeht
  const karte = (f, hier) => {
    const e = el('article', 'gn-e'), kopf = el('header', 'gn-eh'), reihe = el('div', 'gn-ek'), rand = (t, tun) => kopf.append(btn(t, 'gn-rg', tippe(tun))), wo = f.n ? el('p', 'gn-sw', f.n.kopf) : hier ? el('p', 'gn-sw', worum(f.l)) : kn(f.a.zeichen, `${kurz(f.a)}, ${worum(f.l)}`, 'gn-wo', tippe(() => oeffne(f.a.id)), `Hingehen: ${f.a.name}`);
    e.dataset.art = f.art; e.setAttribute('aria-label', f.n?.kopf || `${f.a.name}, ${worum(f.l)}`); kopf.append(wo); e.append(kopf); if (!hier) e.prepend(V.avatar.bau(f.wer, { vor: 'robo' }));
    if (f.art === 'frage') { rand('Fertig', () => A.raeum(f.wer)); D.frage = A.frage(f.wer, { wenn: l => l === f.l }); e.append(D.frage.el); } else if (f.art === 'budget') { const q = V.budget.frage(f.wer); if (q) e.append(q); }
    else if (f.n) { if (f.a && f.a.id !== D.raum) reihe.append(btn('Mitgehen', 'btn alt', tippe(() => { D.nachricht = null; oeffne(f.a.id); }))); e.append(el('p', 'gn-es', f.n.satz), reihe); }
    else {
      const z = ziele(f.a)[0]; f.zurueck ? rand('Rückgängig', () => A.nimmZurueck(f.wer)) : rand('Fertig', () => { V.sfx.ok(); passt(f); });
      reihe.append(btn('Ergebnis ansehen', z ? 'btn alt' : 'btn', tippe(() => A.ergebnis(f.l)))); if (z) { const b = btn(`Weiter an ${kurz(z.a)}`, 'btn', () => uebergib(f.a, z, f.s)); b.setAttribute('aria-description', `Das geht dann hinüber: ${z.was}`); reihe.append(b); } e.append(el('p', 'gn-es', f.s.satz), reihe);
    } return e;
  };
  // Gebaut wird nur, wenn wirklich etwas anderes dran ist. Dann nehmen Knöpfe kurz keinen Tipp an, der eigentlich etwas anderem galt (schutz)
  const schutz = e => { if (D && Date.now() - D.neuUm < 400 && e.target.closest?.('button')) { e.preventDefault(); e.stopPropagation(); } }, ersterKnopf = e => [...e.querySelectorAll('button')].find(b => b.getClientRects().length);
  const stelle = (ort, f, hier) => { const key = f ? f.key + (f.zurueck ? 'r' : '') : ''; ort.f = f; if (ort.key === key) return; const drin = ort.contains(document.activeElement); if (ort.key !== undefined) D.neuUm = Date.now(); ort.key = key; ort.replaceChildren(...(f ? [karte(f, hier)] : [])); ort.hidden = !f; if (drin) (ersterKnopf(ort) || (hier ? D.sag : D.host.querySelector('.gn-hell .gn-t')))?.focus({ preventScroll: true }); };
  // Im Flur am Computer: Die Karte schiebt die Türen nach unten, darum nie, während jemand gerade auf eine Tür zeigt. Am Handy steht nur die Zeile da, ein Tipp führt ins Zimmer
  const oben = () => { const f = D.hand ? null : fall(D.ent, null), neu = (f?.key || '') !== (D.ent.key || '').replace(/r$/, ''); if (neu && Date.now() < D.ruht) { clearTimeout(D.hUhr); D.hUhr = setTimeout(() => male(), D.ruht - Date.now() + 40); } else stelle(D.ent, f, false); D.wartetF.neu(); };
  const imBlick = () => D.ent.f?.art === 'frage' && D.roll.scrollTop < 90 ? D.ent.f.wer : '', hinZu = id => { const a = A.lauf(id) && ortVon(A.lauf(id)); if (!a) return; if (!D.raum && D.ent.f?.wer === id) { D.roll.scrollTo({ top: 0, behavior: ruhig.matches ? 'auto' : 'smooth' }); return ersterKnopf(D.ent.querySelector('.fk') || D.ent)?.focus({ preventScroll: true }); } if (a.id !== D.raum) oeffne(a.id); D.vorn = id; D.wahl = ''; male(true); };

  /* ---------- Auftrag geben: ein Tipp auf etwas Fertiges oder ein eigener Satz ---------- */
  const wahl = (satz, dazu, r, zeichen, tun) => { const b = btn('', 'gn-w', tun), t = el('span'), z = el('span', 'gn-wz'); t.append(el('b', '', satz), el('small', '', dazu)); z.append(r ? V.avatar.bau(r.wer, { vor: 'robo', stand: 'idle' }) : ic(zeichen)); b.append(z, t); return b; }, wann = r => `${vor(r.wer)} macht es${/arbeitet|fragt/.test(A.stand(r.wer)) ? ' danach' : ''}`;
  const zurWahl = (a, n = 9) => a ? AB.arbeiten(a.id).filter(x => x.stand === 'da' && (x.auftrag || x.weg)).sort((p, q) => !!q.auftrag - !!p.auftrag).slice(0, n).map(x => { const r = A.rezept(x.auftrag); return wahl(x.satz, r ? wann(r) : 'Du machst es selbst in Macro', r, 'hand', () => { V.sfx.start(); if (r) return gib(a, r.id); V.sfx.tap(); U.close(); V.game.play(V.byId[x.fn]); }); }) : rezepte(A.vorschlaege(null, 6));
  const rezepte = l => l.map(r => wahl(r.titel, `${wann(r)}, ${kurz(AB.fuerAuftrag(r.id))}`, r, '', () => { V.sfx.start(); gib(null, r.id); }));
  // Fragt der KI-Kollege gerade selbst etwas, steht das Ja oder Nein vor dem neuen Auftrag. Die Frage bleibt stehen und sagt es dazu
  const gib = (a, id) => { const r = A.rezept(id), l = A.lauf(r.wer); if (l?.phase === 'fragt') l.hinweis = 'Mache ich danach. Zuerst brauche ich deine Antwort.'; const g = A.gib(id, undefined, true), wo = a || AB.fuerAuftrag(id); if (!g || !wo) return; orte.set(g.nr, wo.id); zettel.delete(wo.id); V.sfx.ok(); U.close(); angenommen(g.wer, wo, g.sofort); };
  // Nach jedem neuen Auftrag sieht man, wer ihn hat. Am Handy geht es gleich in das Zimmer, in dem jetzt Licht brennt
  const angenommen = (wer, wo, sofort) => { if (!D) return; const fragt = A.stand(wer) === 'fragt'; D.wahl = D.vorn = ''; if (D.raum ? sofort && D.raum !== wo.id : D.hand) oeffne(wo.id); if (!sofort || !D.raum) sage(sofort ? 'Auftrag angenommen' : 'Kommt danach', sofort ? `${vor(wer)} fängt an.` : fragt ? `${vor(wer)} braucht zuerst deine Antwort.` : `${vor(wer)} macht vorher noch etwas fertig.`, wer, wo.id); else D.nachricht = null; if (sofort) { V.avatar.redet(wer, S.set.voice); V.voice.say([['nova', A.satz(wer)]]); } male(true); };
  const geben = () => {
    const a = AB.von(D.raum); V.sfx.start(); V.sfx.tap(); let sagt = null, l = null;
    const schreiben = async (t, i) => {
      const f = (D.raum ? D.kp : D.ent).f, fragt = f?.art === 'frage' && f.l.phase === 'fragt' ? f.l : null, wer = fragt?.wer || (a && kollege(D.blick) ? D.blick : a?.ki[0]) || 'nova'; i.value = ''; i.oninput(); setz(sagt, 'Einen Moment.'); sagt.hidden = false; const r = await A.sag(wer, t, x => setz(sagt, x)); if (!D) return;
      if (fragt) { if (r.auftrag && r.wer !== fragt.wer) fragt.hinweis = `Das macht ${vor(r.wer)}. Ich brauche noch deine Antwort.`; V.sfx.tap(); U.close(); D.frage?.neu(); return male(true); } // beantwortet oder nicht: Was daraus wurde, steht in der Karte
      if (r.auftrag) { V.sfx.ok(); const g = A.lauf(r.wer), da = g?.r === r.auftrag; U.close(); return angenommen(r.wer, da ? ortVon(g) : AB.fuerAuftrag(r.auftrag.id), da); }
      setz(sagt, r.text); l.replaceChildren(...rezepte(r.vorschlaege || A.vorschlaege(a ? wer : null, 4))); i.focus({ preventScroll: true });
    };
    U.open('gn-geben', a?.farbe || '#3b5b86', b => { l = el('div', 'gn-wahl'); sagt = el('p', 'gn-sagt'); sagt.setAttribute('aria-live', 'polite'); sagt.hidden = true; l.append(...zurWahl(a)); b.append(sagt, l); }, {
      title: a ? `Auftrag für ${kurz(a)}` : 'Auftrag geben', sub: 'Ein Tipp genügt. Oder schreib unten, was du brauchst.', foot: z => {
        const f = el('form', 'gn-feld'), i = el('input'), los = el('button', 'gn-los'); i.id = 'gn-in'; i.autocomplete = 'off'; i.maxLength = 300; i.enterKeyHint = 'send'; i.placeholder = 'Was soll erledigt werden?'; i.setAttribute('aria-label', 'Auftrag in deinen Worten'); los.type = 'submit'; los.append(ic('pfeil')); los.setAttribute('aria-label', 'Auftrag geben'); i.oninput = () => { los.hidden = !i.value.trim(); }; i.oninput();
        f.onsubmit = e => { e.preventDefault(); V.sfx.start(); const t = i.value.trim(); t ? schreiben(t, i) : i.focus(); }; f.append(i, los); z.append(f);
      } });
  };

  /* ---------- Im Zimmer ---------- */
  // Wer steht auf dem Bildschirm? Wen du angetippt hast, sonst um wen es auf der Karte geht, wer hier gerade arbeitet oder den eigenen Bildschirm zeigt
  const blick = (a, x, f) => D.wahl || (f?.l && A.lauf(f.wer) === f.l ? f.wer : '') || x.l?.wer || a.daheim.find(zeigt) || '';
  const KURZ = { tippt: 'schreibt', liest: 'liest', wartet: 'fragt dich', fertig: 'ist fertig', pause: 'wartet', redet: 'spricht' }, still = id => { const l = A.lauf(id); return l?.phase === 'fertig' && !!l.ohne; };
  const person = (id, a, hier) => {
    const k = kollege(id), l = k && A.lauf(id), b = btn('', 'gn-p', tippe(() => { if (id === DU) return V.freigabe?.blatt?.('du'); if (k && l && !hier) return oeffne(ortVon(l).id); D.wahl = D.blick === id ? '' : id; male(true); })), t = el('span'), wort = id === DU ? V.freigabe?.blatt && D.weit ? 'Bildschirm zeigen' : 'dein Platz' : k ? !hier && l ? D.weit ? `gerade: ${kurz(ortVon(l))}` : 'nebenan' : l ? still(id) ? 'hat gestoppt' : l.pause && l.bFrage ? 'fragt dich' : KURZ[V.status?.wer?.(id)?.tut] || 'arbeitet' : 'hat Zeit' : zeigt(id) ? 'zeigt etwas' : a.daheim.includes(id) ? 'ist da' : 'hilft mit';
    b.dataset.wer = id; b.classList.toggle('fern', !hier); b.append(V.avatar.bau(id, { vor: k ? 'robo' : 'mensch', ...(hier || !k ? {} : { stand: 'idle' }) }), t); t.append(el('b', '', vor(id)), el('small', '', wort)); b.setAttribute('aria-label', id === DU ? 'Du. Deinen Bildschirm zeigen' : `${vor(id)}, ${k ? k.macht : V.people[id]?.role || a.name}: ${!hier && l ? `gerade in ${kurz(ortVon(l))}, hingehen` : wort}`); b.setAttribute('aria-pressed', D.blick === id); return b;
  };
  const zuletztBild = {}, merkBild = (id, s) => { const b = s?.el.querySelector('img')?.src; if (b && id) zuletztBild[id] = b; }, gleichBild = (id, s) => { const m = s.el.querySelector('.ks-b img'); if (m && !m.getAttribute('src') && zuletztBild[id]) m.src = zuletztBild[id]; if (m) m.decoding = 'sync'; return s; };
  const haenge = id => { // Bildschirm und Zeitleiste zu einer Person. „Ganzer Tag“ und „Selbst probieren“ stehen im Rückblick unten neben KIRA
    if (D.blick === id && D.schirm) return; merkBild(D.blick || D.war, D.schirm); D.schirm?.weg(); D.zk?.weg(); D.schirm = D.zk = null; D.blick = id; D.zeit.replaceChildren(); if (!id) return; const hoch = D.gross && D.hand && !D.quer, lupe = !D.eng || hoch ? false : D.gross ? 2.1 : 1.55;
    if (kollege(id)) { D.zk = V.zeit?.fuer(id, { probieren: false, tag: false }) || null; D.schirm = gleichBild(id, A.schirm(id, { lupe, quelle: D.zk?.quelle })); if (D.zk) { D.zk.neu = () => { if (D) { D.schirm.neu(); pult(); } }; D.zeit.append(D.zk.el); } } else D.schirm = V.status.schirm(id, { lupe }); D.bild.replaceChildren(D.schirm.el); if (hoch) { D.stelle = -1; folge(D.schirm); }
  };
  // Groß am Handy: Der Bildschirm füllt die Höhe und ist breiter als das Handy. Der Ausschnitt folgt dem Zeiger. Wer selbst schiebt, wird vier Sekunden in Ruhe gelassen
  const folge = s => {
    const alt = s.neu; s.neu = async () => {
      await alt(); const b = D?.bild; if (!b || b.firstChild !== s.el || Date.now() < D.schiebt) return; const z = s.el.querySelector('.ks-z'), t = s.el.querySelector('.ks-t'), x = t.hidden ? parseFloat(z.style.left || 40) : parseFloat(t.style.left) + parseFloat(t.style.width) / 2, ziel = Math.round(Math.max(0, Math.min(b.scrollWidth - b.clientWidth, b.scrollWidth * x / 100 - b.clientWidth / 2 + 34)));
      if (Math.abs(ziel - D.stelle) < 8) return; b.scrollTo({ left: ziel, behavior: ruhig.matches || D.stelle === -1 ? 'auto' : 'smooth' }); D.stelle = ziel;
    }; s.neu();
  };
  const malLog = l => { const t = (l?.log || []).slice(0, -1).slice(-5).map(x => x.t), k = t.join('|'); if (D.logkey !== k) { D.logkey = k; D.log.replaceChildren(...t.map(x => el('li', '', x))); } };
  const damals = () => D.zk?.lage === 'rueckblick';
  // Das Pult: entweder die Karte oder ein Satz, wie es steht. Darunter die Zeit. Was du tun kannst, steht immer unten links und rechts von KIRA
  const pult = () => {
    const a = AB.von(D.raum), x = lage(a), alt = damals(), f = alt ? null : D.fall, id = D.blick, k = kollege(id), l = k ? A.lauf(id) : null, laeuft = !!l && l.phase !== 'fertig', m = !k && !!id, zu = m && !zeigt(id), mensch = m && (!!D.wahl || x.art === 'ruhig'), q = l || (x.l ?? x.stueck?.l), knopf = (n, an) => { D.kn[n].hidden = !an; };
    D.raumEl.dataset.lage = alt ? 'rueckblick' : x.art; D.raumEl.dataset.karte = f ? f.art : ''; stelle(D.kp, f, true); D.sag.hidden = !!f; D.wartet.neu(); setz(D.titel, D.hand && !D.quer ? kurz(a) : a.name); setz(D.wort, alt ? 'Rückblick' : x.wort || WORT[x.art]);
    setz(D.sw, alt ? 'So war es vorhin. Nichts davon passiert jetzt.' : mensch ? V.people[id].role || a.name : q ? worum(q) : x.art === 'neu' ? 'Neu auf dem Tisch' : 'Was hier gemacht wird'); setz(D.satz, alt ? `Jetzt gerade: ${A.satz(id)}` : mensch ? zu ? `${vor(id)} ist gerade da.` : `${vor(id)} zeigt dir gerade den Bildschirm.` : l && l !== x.l ? l.satz : x.satz); if (D.gross) malLog(l);
    knopf('geben', !alt && !(D.gross && laeuft)); knopf('halt', !alt && D.gross && laeuft && !/frage|budget/.test(f?.art)); knopf('tag', alt); knopf('selbst', !alt && laeuft); knopf('fragen', !alt && !laeuft && mensch && !zu); knopf('kopie', alt); D.kn.geben.classList.toggle('voll', !f); D.kn.kopie.disabled = !!D.zk?.probieren?.disabled;
    knopf('sehen', !!id && !zu && !alt); setz(D.kn.sehen.lastChild, D.gross ? 'Kleiner' : 'Groß ansehen'); D.kn.sehen.setAttribute('aria-pressed', !!D.gross); if (l) { const i = l.pause ? 'weiter' : 'pause'; if (D.halt !== i) { D.halt = i; D.kn.halt.firstChild.replaceWith(ic(i)); setz(D.kn.halt.lastChild, l.pause ? 'Weiter' : 'Anhalten'); } } if (mensch && !zu) setz(D.kn.fragen.lastChild, `${vor(id)} fragen`);
    const wen = D.gross ? m ? zu ? '' : id : id || a.ki[0] : '', key = `${a.id}|${wen}`; if (D.nebenkey !== key) { D.nebenkey = key; D.neben.replaceChildren(...(wen ? [V.budget?.balken?.(a.id), V.freigabe?.knopf?.(wen)].filter(Boolean) : [])); D.neben.hidden = !D.neben.firstChild; }
  };
  const passe = () => { const b = D.bild.firstChild, l = b?.classList.contains('gn-start') ? [...b.querySelectorAll('.gn-w')] : []; for (const x of l) x.hidden = false; for (let i = l.length - 1; i > 0 && b.offsetHeight > D.bild.parentNode.clientHeight; i--) l[i].hidden = true; };
  const maleRaum = () => {
    const a = AB.von(D.raum); if (!a) return zumFlur(); const x = lage(a), d = da(a), f = D.fall = fall(D.kp, a), id = blick(a, x, f), leute = [...a.daheim, ...a.hilft].slice(0, D.quer ? 1 : 2), helfer = D.quer && d.ki.length ? [] : a.ki.filter(k => !d.ki.includes(k)), kis = [...d.ki, ...helfer].sort((p, q) => (q === id) - (p === id)).slice(0, D.quer && D.hand ? 1 : D.weit ? Math.max(2, Math.min(3, d.ki.length)) : 2); haenge(id); D.raumEl.style.setProperty('--a', a.farbe); D.raumEl.style.setProperty('--k', kollege(id)?.farbe || a.farbe); D.raumEl.toggleAttribute('data-leer', !id);
    if (!id && D.leerfuer !== a.id + a.name) { D.leerfuer = a.id + a.name; const b = el('div', 'gn-start'); b.append(el('b', '', 'Womit soll es losgehen?'), ...zurWahl(a, 3)); D.bild.replaceChildren(b); } if (id) D.leerfuer = '';
    const kp = [a.id, D.blick, ...leute.map(p => p + zeigt(p))].join(), kk = [a.id, D.blick, ...kis.map(k => `${k}${d.ki.includes(k)}${V.status?.wer?.(k)?.tut}${A.lauf(k)?.nr}${still(k)}`)].join(), davor = D.kiDa?.a === a.id ? D.kiDa.l : null; if (kp !== D.leuteKey) { D.leuteKey = kp; D.leute.replaceChildren(...leute.map(p => person(p, a, true))); } if (kk !== D.kiKey) { D.kiKey = kk; const fokus = D.ki.contains(document.activeElement) && document.activeElement.dataset.wer; D.ki.replaceChildren(...kis.map(k => { const e = person(k, a, d.ki.includes(k)); if (davor && !davor.includes(k) && d.ki.includes(k)) e.classList.add('kommt'); return e; })); if (fokus) D.ki.querySelector(`[data-wer="${fokus}"]`)?.focus({ preventScroll: true }); } D.kiDa = { a: a.id, l: d.ki };
    if (D.weiterfuer !== a.id + AB.nr) { D.weiterfuer = a.id + AB.nr; const z = ziele(a); D.weiter.hidden = !z.length; D.weiter.replaceChildren(el('b', '', 'Von hier geht es weiter an'), ...z.map(y => { const b = btn('', 'gn-wt', () => { V.sfx.start(); V.sfx.tap(); oeffne(y.a.id); }), t = el('span'); b.style.setProperty('--a', y.a.farbe); t.append(el('b', '', kurz(y.a)), el('small', '', y.was)); b.append(ic(y.a.zeichen), t); b.setAttribute('aria-label', `Zur Tür: ${kurz(y.a)}. Bekommt ${y.was}`); return b; })); }
    pult(); if (!id) passe();
  };
  // Türleiste: wer dich braucht, rückt nach vorn. Sonst bleibt jede Tür, wo sie ist, damit der Daumen sie blind wiederfindet
  const leiste = sofort => {
    const rang = p => RANG[p.x.art] === 0 ? 0 : p.a.id === D.raum ? .5 : RANG[p.x.art], stand = AB.alle().map(a => lage(a).art).join(); if (!sofort && stand === D.barStand) { for (const [id, b] of D.bar) if (id === D.raum) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); return; }
    const l = AB.alle().map((a, i) => ({ a, x: lage(a), i })).sort((p, q) => sofort || !D.barKey ? rang(p) - rang(q) || p.i - q.i : (RANG[q.x.art] === 0) - (RANG[p.x.art] === 0) || D.barFolge.get(p.a.id) - D.barFolge.get(q.a.id)); if (sofort || Date.now() > D.barRuht) { const key = l.map(p => p.a.id).join(); D.barStand = stand; if (key !== D.barKey) { D.barKey = key; D.barFolge = new Map(l.map((p, i) => [p.a.id, i])); const x = D.barL.scrollLeft; D.barL.replaceChildren(...l.map(p => D.bar.get(p.a.id))); D.barL.scrollLeft = sofort ? 0 : x; } }
    else D.barStand = ''; for (const { a, x } of l) { const b = D.bar.get(a.id); b.dataset.lage = x.art; if (a.id === D.raum) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); b.nr.textContent = RANG[x.art] === 0 ? '?' : ''; b.setAttribute('aria-description', WORT[x.art]); }
  };
  const inLeiste = id => { const b = D.bar.get(id), l = D.barL; if (!b) return; for (const [s, o, g, k] of [['scrollLeft', 'offsetLeft', 'offsetWidth', 'clientWidth'], ['scrollTop', 'offsetTop', 'offsetHeight', 'clientHeight']]) { const x = b[o] - l[o]; if (x < l[s]) l[s] = x; else if (x + b[g] > l[s] + l[k]) l[s] = x + b[g] - l[k]; } };
  const oeffne = id => {
    const a = AB.von(id); if (!a || !D) return; const t = !D.raum && D.tuer.get(a.id)?.b, p = t && t.getClientRects().length ? t.getBoundingClientRect() : null, mitTaste = document.activeElement?.matches?.('.gn-t,.gn-tb'); D.raum = zuletzt = a.id; D.wahl = D.vorn = ''; D.gross = false; D.leuteKey = D.kiKey = D.nebenkey = ''; D.kiDa = null; D.host.dataset.raum = a.id; D.host.removeAttribute('data-gross'); D.flur.hidden = true; D.raumEl.hidden = false; for (const x of D.tuer.values()) if (x.schirm) { merkBild(x.wer, x.schirm); x.schirm.weg(); x.schirm = null; x.wer = ''; x.w.replaceChildren(); }
    D.schirm?.weg(); D.zk?.weg(); D.schirm = D.zk = null; D.blick = null; D.leerfuer = ''; leiste(!D.barKey); maleRaum(); kopf(); inLeiste(a.id); if (mitTaste) (ersterKnopf(D.kp) || ersterKnopf(D.raumEl))?.focus({ preventScroll: true });
    if (!ruhig.matches) { if (p) { const q = D.szene.getBoundingClientRect(); D.szene.animate([{ transform: `translate(${p.left + p.width / 2 - q.left - q.width / 2}px,${p.top + p.height / 2 - q.top - q.height / 2}px) scale(${Math.max(.15, p.width / q.width)})`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); } else D.szene.animate([{ transform: `translateX(${(D.richtung || 1) * 46}px)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'ease-out' }); } D.richtung = 0;
  };
  const zumFlur = () => { if (!D?.raum) return; const war = D.raum; D.raum = D.vorn = ''; D.gross = false; D.host.dataset.raum = ''; D.host.removeAttribute('data-gross'); merkBild(D.blick, D.schirm); D.schirm?.weg(); D.zk?.weg(); D.schirm = D.zk = null; D.blick = null; stelle(D.kp, null, true); D.raumEl.hidden = true; D.flur.hidden = false; D.folge = ''; male(true); if (D.host.contains(document.activeElement) || document.activeElement === document.body) D.tuer.get(war)?.b.focus({ preventScroll: true }); };
  const gross = an => { if (!D.raum) return; const id = D.war = D.blick; D.gross = an; D.host.toggleAttribute('data-gross', an); D.blick = null; haenge(id); pult(); };
  const nebenan = d => { const l = [...D.barL.children].map(b => b.dataset.id), i = l.indexOf(D.raum), n = l[i + d]; if (n) { V.sfx.tap(); D.richtung = d; oeffne(n); } };

  /* ---------- Ganzes Bild ---------- */
  const kopf = () => { if (D.raum) return; const l = AB.alle().map(lage), w = l.filter(x => RANG[x.art] === 0).length, g = l.filter(x => x.art === 'laeuft').length, wo = g === 1 ? 'einer Abteilung' : `${g} Abteilungen`; setz(D.unter, w ? (w === 1 ? 'Eine Abteilung wartet auf dich.' : `${w} Abteilungen warten auf dich.`) + (g && !D.hand ? ` In ${g === 1 ? 'einer' : g} wird gearbeitet.` : '') : g ? `In ${wo} wird gearbeitet.${D.hand ? '' : ' Gerade braucht dich niemand.'}` : l.some(x => x.stueck?.dir) ? 'Fertige Arbeit liegt für dich bereit.' : 'Gerade ist es überall ruhig.'); D.flurGeben.classList.toggle('voll', !D.ent.f); };

  const male = sofort => {
    if (!D) return; if (!sofort) { if (D.bald) return; D.bald = setTimeout(() => { if (D) { D.bald = 0; male(true); } }, 90); return; } clearTimeout(D.bald); D.bald = 0;
    if (D.raum) { D.wo = null; maleRaum(); if (D?.raum) leiste(); } else { wege(); for (const t of D.tuer.values()) maleTuer(t); ordne(!D.folge); oben(); } kopf();
  };
  const bauen = () => { // alles, was von den Abteilungen der Firma abhängt
    for (const t of D.tuer.values()) t.schirm?.weg(); D.tuer = new Map(AB.alle().map(a => [a.id, baueTuer(a)])); D.fig = new Map(); D.folge = null; D.ent.key = D.kp.key = undefined; D.barKey = D.barStand = ''; D.weiterfuer = ''; D.wo = null; D.bar = new Map(AB.alle().map(a => { const b = btn('', 'gn-tb', () => { if (a.id === D.raum) return; V.sfx.start(); V.sfx.tap(); oeffne(a.id); }), z = el('span', 'gn-ti'); b.nr = el('em'); z.append(ic(a.zeichen), b.nr); b.append(z, el('span', '', kurz(a))); b.dataset.id = a.id; b.style.setProperty('--a', a.farbe); b.setAttribute('aria-label', a.name); return [a.id, b]; }));
    if (D.raum && !AB.von(D.raum)) D.raum = ''; if (D.raum) oeffne(D.raum); else male(true);
  };

  const vorher = e => { if (D && e.key === 'Escape') D.blattOffen = !!U.view || !!V.stage?.open || !!document.querySelector('dialog[open]'); };
  const taste = e => {
    if (!D || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || U.view || V.stage?.open || !document.getElementById('stage').hidden || !document.getElementById('intro').hidden || e.target.closest?.('input:not(.zk input),textarea,select,[contenteditable],dialog')) return;
    if (e.key === 'Escape') { if (D.blattOffen) return; if (damals()) return D.zk.stelle(null); if (D.gross) { e.preventDefault(); return gross(false); } if (D.raum) { e.preventDefault(); zumFlur(); } return; }
    if (D.raum) { if (D.zk && !e.target.closest?.('.zk') && !(e.target.closest?.('button') && e.key === ' ')) D.zk.taste(e); return; }
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key], von = e.target.closest?.('.gn-t'); if (!d || !von) return; const p = von.getBoundingClientRect(); let best = null; for (const t of D.tuer.values()) { if (t.b === von) continue; const q = t.b.getBoundingClientRect(), x = q.left + q.width / 2 - p.left - p.width / 2, y = q.top + q.height / 2 - p.top - p.height / 2, vorn = x * d[0] + y * d[1], quer = Math.abs(x * d[1]) + Math.abs(y * d[0]); if (vorn > 8 && (!best || vorn + quer * 2 < best.n)) best = { n: vorn + quer * 2, b: t.b }; } if (best) { e.preventDefault(); best.b.focus(); }
  };
  const form = () => { if (!D) return; const knoepfe = [...document.querySelectorAll('#tat button')].filter(b => b.offsetWidth).map(b => b.getBoundingClientRect().left); D.host.style.setProperty('--hud', `${knoepfe.length ? Math.max(60, Math.round(D.host.getBoundingClientRect().right - Math.min(...knoepfe) + 10)) : 160}px`);
    const w = D.host.clientWidth, h = D.host.clientHeight, quer = w >= 700 && h <= 700 || w >= 560 && h <= 480, hand = w < 700 || h <= 480, eng = w < 700 || quer, weit = w / (parseFloat(getComputedStyle(D.host).getPropertyValue('--lupe')) || 1) > 1250, key = [quer, hand, eng, weit].join(); // hand: Handy, auch quer. quer: niedriges Fenster. eng: Bild mit Lupe. weit: Platz für ganze Sätze an den Figuren
    if (D.form === key) { if (D.raum && !D.blick) passe(); return; } const erst = !D.form; Object.assign(D, { form: key, quer, hand, eng, weit, leerfuer: '' }); if (erst) return; if (!D.raum) return male(); D.leuteKey = D.kiKey = ''; const id = D.blick; D.blick = null; haenge(id); maleRaum(); };

  V.sicht.reg({
    id: 'abteilungen', gruppe: 'ki', name: 'Abteilungen', kennt: 'Bürogang mit offenen Türen', satz: 'Geh über den Flur und sieh, welche Abteilung dich braucht.', bild: 'img/sicht/abteilungen.webp', welt: false,
    start(h) {
      const w = el('div', 'gn'), k = el('header', 'gn-kopf'), kt = el('div'), f = el('div', 'gn-flur'), r = el('section', 'gn-raum'), fuss = (...l) => { const z = el('div', 'fuss-kira'), kira = V.rede?.knopf?.({ text: 'Reden' }); z.append(...l.slice(0, l.length >> 1), ...(kira ? [kira] : []), ...l.slice(l.length >> 1)); return z; }; D = { host: w, tuer: new Map(), fig: new Map(), bar: new Map(), ruht: 0, barRuht: 0, neuUm: 0, raum: '', vorn: '', blick: null, flur: f, raumEl: r }; w.dataset.raum = '';
      // Flur
      D.unter = el('p'); D.unter.setAttribute('role', 'status'); kt.append(el('h1', '', 'Unsere Abteilungen'), D.unter); k.append(kt); D.ent = el('div', 'gn-ent'); D.ent.hidden = true; D.ent.setAttribute('role', 'region'); D.ent.setAttribute('aria-label', 'Das ist gerade dran'); D.hell = el('div', 'gn-hell'); D.still = el('div', 'gn-still'); D.stillkopf = el('div', 'gn-sk'); D.stillkopf.append(el('h2', '', 'Hier ist es gerade ruhig'), el('p', 'gn-ehr', 'Von Menschen siehst du nur, was sie selbst zeigen. Alle Leute hier sind erfunden.'));
      const roll = D.roll = el('div', 'gn-roll'); roll.append(D.ent, D.hell, D.stillkopf, D.still); D.wartetF = A.wartet(imBlick, hinZu); D.flurGeben = kn('plus', 'Auftrag geben', 'fuss-b links', geben); const unten = el('footer', 'gn-fuss'); unten.append(D.wartetF.el, fuss(D.flurGeben, kn('firma', 'Meine Firma', 'fuss-b rechts', tippe(() => AB.blatt()), 'So ist meine Firma aufgebaut'))); roll.addEventListener('scroll', () => D?.wartetF.neu(), { passive: true }); f.append(k, roll, unten);
      for (const n of ['pointermove', 'pointerdown', 'focusin']) for (const f of [D.hell, D.still]) f.addEventListener(n, e => { if (D && (n !== 'pointermove' || e.pointerType === 'mouse')) D.ruht = Date.now() + 1600; }, { passive: true });
      // Zimmer
      const rk = el('header', 'gn-rk'), rt = el('div'), st = el('span', 'gn-st'); D.zur = kn('gn-zur', 'Alle Türen', 'gn-zur', () => { V.sfx.tap(); zumFlur(); }); D.titel = el('h1'); D.wort = el('em'); st.append(el('i'), D.wort); rt.append(D.titel, st); rk.append(D.zur, rt); D.szene = el('div', 'gn-szene'); D.leute = el('div', 'gn-leute'); D.leute.setAttribute('role', 'group'); D.leute.setAttribute('aria-label', 'Menschen'); D.ki = el('div', 'gn-ki'); D.ki.setAttribute('role', 'group'); D.ki.setAttribute('aria-label', 'KI-Kollegen'); D.bild = el('div', 'gn-bild'); const wand = el('div', 'gn-wand'); wand.append(D.bild); D.szene.append(el('span', 'gn-boden'), wand, D.leute, D.ki); D.log = el('ul', 'gn-log'); D.log.setAttribute('aria-label', 'Was bisher geschah');
      D.kn = { geben: kn('plus', 'Auftrag geben', 'fuss-b links', geben), halt: kn('pause', 'Anhalten', 'fuss-b links', () => { V.sfx.tap(); A.pause(D.blick); }), tag: kn('uhr', 'Ganzer Tag', 'fuss-b links', tippe(() => { D.zk?.halt(); V.zeit.kapsel(); }), 'Alles ansehen, was heute geschah'), selbst: kn('hand', 'Selbst machen', 'fuss-b rechts', () => { V.sfx.start(); A.uebernimm(D.blick); }, 'Selbst machen: diesen Auftrag selbst weitermachen'), fragen: kn('chat', 'Fragen', 'fuss-b rechts', tippe(() => V.status.hin(D.blick))), kopie: kn('hand', 'Selbst probieren', 'fuss-b rechts', tippe(() => D.zk?.kopie()), 'Selbst probieren. Das Original bleibt, wie es ist.'), sehen: kn('screen', 'Groß ansehen', 'gn-b', tippe(() => gross(!D.gross))) };
      D.pult = el('div', 'gn-pult'); D.zeit = el('div', 'gn-zeit'); D.sag = el('div', 'gn-sag'); D.sag.tabIndex = -1; D.sw = el('p', 'gn-sw'); D.satz = el('p', 'gn-satz'); D.satz.setAttribute('aria-live', 'polite'); const sagt = el('div'); sagt.append(D.sw, D.satz); D.sag.append(sagt, D.kn.sehen); D.kp = el('div', 'gn-kp'); D.kp.hidden = true; D.neben = el('div', 'gn-neben'); D.weiter = el('div', 'gn-weiter'); D.wartet = A.wartet(() => D.kp.f?.art === 'frage' ? D.kp.f.wer : '', hinZu); D.pult.append(D.sag, D.kp, D.zeit, D.neben, D.weiter, D.wartet.el);
      D.bild.addEventListener('click', e => { if (D.eng && !D.gross && D.blick && !e.target.closest('button')) { V.sfx.tap(); gross(true); } }); for (const e of [D.kp, roll]) e.addEventListener('click', schutz, true);
      D.bild.addEventListener('touchstart', () => { if (D?.gross) { D.schiebt = Date.now() + 4000; D.stelle = -2; } }, { passive: true });
      const nav = el('nav', 'gn-bar'), alle = kn('tuer', 'Alle Türen', 'gn-tb gn-alle', () => { V.sfx.tap(); zumFlur(); }); nav.setAttribute('aria-label', 'Türen'); D.barL = el('div', 'gn-bl'); D.barL.addEventListener('scroll', () => { D && (D.barRuht = Date.now() + 5000); }, { passive: true }); nav.append(alle, D.barL); r.append(rk, D.szene, D.log, D.pult, nav, fuss(D.kn.geben, D.kn.halt, D.kn.tag, D.kn.selbst, D.kn.fragen, D.kn.kopie)); r.hidden = true; D.ansage = el('span', 'sr'); D.ansage.setAttribute('role', 'status'); w.append(f, r, D.ansage); h.append(w);
      // Wischen geht auch, ist aber nie nötig: Jede Tür liegt unten einen Tipp entfernt
      let x0 = 0, y0 = 0; D.szene.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true }); D.szene.addEventListener('touchend', e => { if (!D || D.gross) return; const t = e.changedTouches[0], x = t.clientX - x0; if (Math.abs(x) > 60 && Math.abs(t.clientY - y0) < 50) nebenan(x < 0 ? 1 : -1); }, { passive: true });

      form(); const beob = new ResizeObserver(form); beob.observe(w); ab.push(() => beob.disconnect()); addEventListener('keydown', vorher, true); addEventListener('keydown', taste); ab.push(() => { removeEventListener('keydown', vorher, true); removeEventListener('keydown', taste); });
      // Fertige Arbeit bleibt liegen, bis du sie ansiehst, weitergibst oder „Fertig“ tippst. Räumt sie jemand anders weg (Blatt „Ergebnis“, neuer Auftrag), ist sie auch hier weg
      const merke = l => { const a = ortVon(l); if (a && !l.ohne && l.phase === 'fertig' && (l.vonDir || l.gefragt)) stuecke.set(l.nr, { l, wo: a.id, satz: l.satz, dir: !!l.vonDir }); }, aufraeumen = () => { for (const [nr, s] of stuecke) if (s.dir && !liegt(s) && s.l.t > 0) stuecke.delete(nr); }; A.alle().forEach(merke); aufraeumen();
      ab.push(A.auf((was, l) => {
        if (!D || was === 'tipp') return; if (l && l.phase !== 'fertig') A.vorab(l); if (l && (was === 'antwort' || was === 'fertig' && l.statt !== undefined)) { eben.set(l.nr, Date.now()); setTimeout(() => male(), A.frist + 80); }
        if (was === 'fertig' && l) merke(l); if (was === 'frage') { V.sfx.pop(); stuecke.delete(l.nr); eben.delete(l.nr); }
        if (was === 'neu' && l) queueMicrotask(() => { const o = ortVon(l)?.id; for (const [nr, s] of stuecke) if (s.wo === o && !s.dir) stuecke.delete(nr); zettel.delete(o); }); // erst danach steht fest, in welches Zimmer er gehört
        aufraeumen(); A.avatare(); male();
      }));
      ab.push(V.status?.auf?.(() => { A.avatare(); male(); }), V.budget?.auf?.(() => male()), V.freigabe?.auf?.(() => male()), AB.auf(() => D && bauen()));

      const kann = d => { const x = V.rede?.kann?.({ sicht: 'abteilungen', ...d }); if (x) ab.push(x); };
      kann({ worte: /^(alle türen|alle abteilungen|zurück (auf den|zum) flur|(geh |zurück )?(auf den|zum) flur)/i, wenn: () => !!D?.raum, tun() { zumFlur(); return 'Hier sind alle Türen.'; }, beispiel: 'Alle Türen' });
      kann({ worte: /^(nächste|naechste|vorige|letzte) (tür|abteilung)/i, wenn: () => !!D?.raum, tun(m) { nebenan(/^n/i.test(m[1]) ? 1 : -1); return AB.von(D.raum).name; } });
      kann({ worte: /^(gib|gibs|gib's|leit).*\bweiter\b/i, wenn: () => [...stuecke.values()].some(s => ziele(AB.von(s.wo) || { gibt: [] }).length), tun(m) { const l = [...stuecke.values()].filter(s => ziele(AB.von(s.wo) || { gibt: [] }).length), s = l.find(s => s.wo === D.raum) || l.at(-1), a = AB.von(s.wo), z = ziele(a), w = AB.finde((m?.input || '').replace(/.*\ban\b/i, '')), x = z.find(y => y.a.id === w?.id) || z[0]; uebergib(a, x, s); return `Geht weiter an ${kurz(x.a)}: ${x.was}.`; }, beispiel: 'Gib das weiter' });
      kann({ worte: /^(.*\b(zusehen|groß ansehen|größer ansehen|ganz groß))/i, wenn: () => !!D?.raum && !!D.blick, tun() { gross(true); return 'Bitte sehr. Schau in Ruhe zu.'; } });

      if (!A.alle().length) { A.gib('antwort', 0, false); A.gib('freiezeit', 0, false); A.gib('zusage', 0, false); } bauen();
      if (D.hand) { const mein = [...stuecke.values()].find(s => s.dir), dran = mein && AB.von(mein.wo) || AB.alle().find(a => RANG[lage(a).art] === 0) || AB.alle().find(a => a.id === zuletzt) || AB.alle().find(a => lage(a).art === 'laeuft') || AB.alle()[0]; oeffne(dran.id); }
    },
    stopp() { for (const f of ab.splice(0)) f?.(); if (D) { clearTimeout(D.bald); clearTimeout(D.spaeter); clearTimeout(D.hUhr); clearTimeout(D.nachher); D.schirm?.weg(); D.zk?.weg(); for (const t of D.tuer.values()) t.schirm?.weg(); } D = null; V.voice.hush(); },
    neu() { male(); },
    anfang(neu) { if (neu) V.voice.say([['nova', 'Das ist der Flur deiner Firma. Wo Licht brennt, wird gearbeitet. Gelb heißt: Dort wartet jemand auf dich.']]); },
  });
}
