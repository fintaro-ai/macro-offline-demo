// „Im Gespräch“: wie ein Videoanruf mit dem KI-Team. Einer teilt seinen Bildschirm, alle hören zu. Du redest über KIRA, unten in der Mitte, oder schreibst.
// Es redet immer nur einer. Alles Gesagte läuft als Untertitel mit und steht in der Mitschrift, deshalb geht es auch ganz ohne Ton.
// An der Stelle der Untertitel liegt höchstens eine Karte: dein fertiges Ergebnis, sonst die Frage dessen, der gerade teilt (Bausteine aus js/arbeit.js).
{
  const U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, X = V.voice, klasse = document.body.classList, name = id => id === 'kira' ? 'KIRA' : A.von(id).name;
  let D = null, an = 'luma', schirm = null, ab = null, abR = null, beob = null, wacht = null, fest = false, laut = 0, gesagt = '', denkt = false, ideen = false, rede = null, warte = [], uhr = 0, pause = 0, karteUhr = 0, selbstGesagt = false, wieder = null, kiraDran = false, getippt = 0;
  const mit = [], gefragt = new WeakSet(), drin = new WeakSet(); // Mitschrift, laut gestellte und schon mitgeschriebene Fragen, bleiben beim Wechsel der Ansicht erhalten

  const btn = (c, f, ...k) => { const b = el('button', c); b.type = 'button'; b.onclick = f; b.append(...k); return b; };
  const bild = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<path d="${d}"/>`; return s; };
  const HAND = 'M7 12V6.2a1.5 1.5 0 0 1 3 0V11V4.3a1.5 1.5 0 0 1 3 0V11V5.3a1.5 1.5 0 0 1 3 0V12V8a1.5 1.5 0 0 1 3 0v6.5c0 4-2.7 6.5-6.3 6.5-3 0-4.6-1.3-6-3.7l-2.9-4.9c-.9-1.7 1.2-2.9 2.3-1.5z', GROSS = 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', KLEIN = 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5';
  const text = (e, t) => { if (e.textContent !== t) e.textContent = t; }, setz = (b, z, t, sagt) => { if (b.key === t) return; b.key = t; b.replaceChildren(typeof z === 'string' ? ic(z) : z(), el('span', '', t)); b.setAttribute('aria-label', sagt || t); };
  const runde = () => rede?.art === 'runde' || warte.some(r => r.art === 'runde'), kira = () => !!V.rede?.offen, eigen = l => l?.phase === 'fertig' && l.vonDir, istGross = () => D.w.hasAttribute('data-gross'), tippt = () => !!D.in.value.trim() || document.activeElement === D.in;
  const weg = () => !D || klasse.contains('title') || V.stage.open || kira(); // Startseite, offenes Macro oder ein Gespräch mit KIRA: hier redet niemand dazwischen

  /* ---------- Mitschrift ---------- */
  const merk = (id, t) => { const v = mit[mit.length - 1]; if (!t || v && v.id === id && v.t === t) return; mit.push({ id, t }); if (mit.length > 80) mit.shift(); }, du = t => merk('', t);
  // Eine Frage steht immer über der Antwort, auch wenn sie noch niemand laut gestellt hat
  const notiere = l => { if (drin.has(l)) return; drin.add(l); merk(l.wer, l.r.frag.text); };

  /* ---------- Reden: einer nach dem anderen ---------- */
  // art: schritt (Kommentar zur Arbeit, entfällt, wenn gerade etwas anderes ist) | runde | frage | meldung | antwort (geht vor). Redet KIRA, wird nur mitgeschrieben
  const sprich = (id, t, art, o) => { if (!D || !t) return; if (kira()) { if (art !== 'schritt') { merk(id, t); malen(); } return; } if (weg() || U.view && art !== 'antwort') return; if (art === 'schritt' && (rede || warte.length || denkt)) return; if (art === 'antwort') ruhe(); warte.push({ id, t, art, ...o }); los(); };
  const los = () => {
    if (rede || denkt || !warte.length || weg()) return; clearTimeout(pause); const r = rede = warte.shift(); r.seit = Date.now(); if (r.nr) { zeig(r.id); if (A.stand(r.id) === 'fragt') gefragt.add(A.lauf(r.id)); } if (r.t.call) r.t = r.t(); if (r.art !== 'frage') merk(r.id, r.t);
    // Arbeitsschritte liest nur vor, wen die Person gerade beauftragt oder ausgesucht hat. Der Rest steht still im Untertitel
    const klingt = r.art !== 'schritt' || X.active && r.klingt; if (klingt) X.say([[r.id, r.t]]); r.ton = klingt && X.state === 'speak'; r.mund = klingt || !X.active; if (r.mund) V.avatar.redet(r.id, true);
    uhr = setTimeout(aus, r.ton ? 9000 + r.t.length * 120 : Math.max(r.art === 'runde' ? 2600 : 1700, r.t.length * 60), r); malen();
  };
  const aus = r => { if (!D || rede !== r) return; clearTimeout(uhr); V.avatar.redet(r.id, false); rede = null; malen(); pause = setTimeout(los, 260); };
  const ruhe = () => { const r = rede; rede = null; warte = []; clearTimeout(uhr); clearTimeout(pause); if (!kira()) X.hush(); if (r) V.avatar.redet(r.id, false); };
  X.on(s => { if (!D) return; if (s === 'idle') { if (rede?.ton) { const rest = rede.seit + rede.t.length * 45 - Date.now(); clearTimeout(uhr); if (rest > 0) V.avatar.redet(rede.id, true); uhr = setTimeout(aus, Math.max(0, rest), rede); } else pause = setTimeout(los, 300); } malen(); });
  // Was die Person zu KIRA sagt und was KIRA antwortet, gehört auch in die Mitschrift
  const hoerKira = (z, o) => { if (!D) return; if (z === 'denkt' && o.text) { kiraDran = true; du(o.text); } else if (z === 'spricht' && kiraDran) merk('kira', o.satz); if (o.frage) for (const l of A.fragen()) if (o.frage.text.includes(l.r.frag.text)) { gefragt.add(l); drin.add(l); } malen(); };

  // Was ein KI-Kollege über sich sagt. Kommt nur aus dem laufenden Auftrag
  const stand = (id, kurz) => { const l = A.lauf(id), st = A.stand(id), t = l && `„${l.r.titel}“`; return !l ? 'Ich habe gerade Zeit für dich.' : st === 'fragt' ? (kurz ? 'Ich brauche dein Ja. ' : '') + l.r.frag.text : st === 'pause' ? l.du ? `Bei ${t} machst du gerade selbst weiter.` : `Ich habe bei ${t} angehalten.` : st === 'fertig' ? l.ohne || !kurz ? l.satz : `Ich bin fertig mit ${t}.` : `Ich sitze an ${t}.${kurz ? '' : ' ' + l.satz}`; };
  // Die kurze Runde: reihum ein Satz, dazu der Bildschirm. Fragekarten kommen erst danach, damit unter dem Finger nichts wechselt
  const alle = () => {
    if (runde()) { ruhe(); return malen(); } ruhe(); ideen = fest = false; mitschrift(false); const vorher = an; V.kollegen.forEach((k, i) => warte.push({ id: k.id, art: 'runde', nr: i + 1, t: () => stand(k.id, true) }));
    warte.push({ id: 'nova', art: 'runde', t: () => { const q = A.fragen().map(l => l.wer); zeig(A.alle().find(eigen)?.wer || q[0] || vorher); return q.length ? `Das war die Runde. ${q.map(name).join(' und ')} ${q.length > 1 ? 'warten' : 'wartet'} auf dich.` : 'Das war die Runde. Gerade braucht niemand etwas von dir.'; } }); los();
  };

  /* ---------- Etwas sagen: Das Feld steht immer da, reden geht über KIRA ---------- */
  const senden = async t => {
    t = t.trim(); if (!D) return; if (!t) return D.in.focus(); if (denkt) return; ruhe(); ideen = false; D.in.value = ''; pfeil(); mitschrift(false); if (!kira()) du(t);
    // „Kiwi, ja“: Wer mit Namen angesprochen wird, übernimmt das Gespräch und ist gemeint
    const k = V.kollegen.find(k => new RegExp(`(^|[^a-zäöüß])${k.name}s?(?![a-zäöüß])`, 'i').test(t)), wort = k ? t.replace(new RegExp(`^${k.name}[,:]?\\s+`, 'i'), '') : t; if (k && k.id !== an) zeig(k.id); const antwort = A.stand(an) === 'fragt' && A.jaNein(wort) !== null;
    if (!antwort) {
      if (/^(alle|alle fragen|frag alle|(morgen)?runde)[.!]?$|woran (arbeitet|sitzt|seid) ihr|(was|wer) braucht (mich|etwas|was)/i.test(t)) return alle();
      // „Zeig mir die Tafel“ oder „Andere Ansicht“ ist keine Arbeit für die KI-Kollegen: Den Weg zeigt KIRA mit ihrem Zeiger
      const wohin = V.rede?.verstehe?.(t); if (wohin?.p >= .9 && /^(ansicht|ansichtwahl|abteilung|bereich)$/.test(wohin.art)) { malen(); return V.rede.sag(t); }
      if (k && (t.split(/\s+/).length < 2 || /zeig|macht|bildschirm/i.test(t))) return zeig(k.id, true);
    }
    const id = an, d = D; fest = denkt = selbstGesagt = true; malen(); const p = A.sag(id, wort); selbstGesagt = false; const [r] = await Promise.all([p, new Promise(f => setTimeout(f, antwort ? 0 : 500))]); denkt = false; if (D !== d) return;
    // Wartet hier noch eine Frage, bleibt sie stehen und die Erwiderung steht in der Karte. Sonst zeigt gleich der, der es übernimmt, seinen Bildschirm
    const l = A.lauf(id), woanders = r.wer && r.wer !== id; if (woanders && l?.phase === 'fragt') l.hinweis = r.text; sprich(id, r.text, 'antwort'); if (woanders && l?.phase !== 'fragt') { zeig(r.wer); sprich(r.wer, `Das ist etwas für mich. ${r.auftrag.ich[0]}`, 'meldung'); }
    if (r.auftrag) { V.sfx.ok(); const n = A.lauf(r.wer); laut = n?.nr || 0; gesagt = laut + (n?.satz || ''); } if (r.vorschlaege) { chips(r.vorschlaege); ideen = true; } malen();
  };
  const pfeil = () => { D.los.hidden = !D.in.value.trim(); }; // der Pfeil ist erst da, wenn es etwas abzuschicken gibt
  const chips = l => { D.chips.replaceChildren(...(l || A.vorschlaege(an)).map(r => { const b = btn('chip', () => { if (Date.now() - getippt < 700) return; getippt = Date.now(); /* ein doppelter Tipp gibt keinen zweiten Auftrag */ V.sfx.start(); V.sfx.tap(); senden(r.bitte); }, A.kurz(r)); b.title = r.bitte; return b; })); D.chips.scrollLeft = 0; };

  /* ---------- Zeigen ---------- */
  // selbst: die Person hat ihn ausgesucht, dann bleibt er dran und sagt gleich, woran er sitzt
  const zeig = (id, selbst) => {
    if (an !== id || !schirm) { an = id; ideen = false; schirm?.weg(); schirm = A.schirm(id, { name: false }); schirm.el.querySelector('img').decoding = 'sync'; D.schirm.replaceChildren(schirm.el); D.w.style.setProperty('--k', A.von(id).farbe); D.leerbild.replaceChildren(V.avatar.bau(id, { vor: 'gesicht' })); D.kopfbild.replaceChildren(V.avatar.bau(id, { vor: 'gesicht', stand: 'idle' })); D.in.setAttribute('aria-label', `Schreib ${name(id)}, was du brauchst`); chips(); }
    if (selbst) { V.sfx.tap(); ruhe(); fest = true; const l = A.lauf(id); laut = l?.nr || 0; gesagt = laut + (l?.satz || ''); if (A.stand(id) === 'fragt') gefragt.delete(l); else sprich(id, stand(id), 'antwort'); } malen();
  };
  // Dein fertiges Ergebnis kommt zuerst nach vorn, dann, wer fragt. Nie, solange eine Karte offen ist, jemand für dich arbeitet, du selbst jemanden ausgesucht hast oder gerade schreibst
  const naechste = () => {
    if (weg() || U.view || runde() || denkt) return; const l = A.lauf(an), n = !fest && !D.art && !l?.vonDir && !tippt() && (A.alle().find(l => eigen(l) && !l.ohne) || A.fragen()[0]); if (n && n.wer !== an) return zeig(n.wer);
    if (D.art === 'fragt' && !gefragt.has(l)) { gefragt.add(l); notiere(l); sprich(an, l.r.frag.text, 'frage'); }
  };
  const gross = auf => { D.w.toggleAttribute('data-gross', auf); mitschrift(false); setz(D.gross, () => bild(auf ? KLEIN : GROSS), auf ? 'Kleiner' : 'Groß ansehen'); malen(); };
  const mitschrift = auf => { if (D.gesagt.hidden !== auf) return; D.gesagt.hidden = !auf; for (const e of [D.kopf, D.buehne, D.leiste, D.team, D.wort, D.ein]) e.inert = auf; setz(D.mit, auf ? 'close' : 'halle', auf ? 'Schließen' : 'Mitschrift', auf ? 'Mitschrift schließen' : 'Mitschrift: Was wurde gesagt?'); D.mit.setAttribute('aria-expanded', auf); if (auf) { liste(); D.liste.scrollTop = 1e6; } };
  const liste = () => { if (D.gesagt.hidden || D.n === mit[mit.length - 1] && D.n) return; D.n = mit[mit.length - 1]; const unten = D.liste.scrollHeight - D.liste.scrollTop - D.liste.clientHeight < 60; D.liste.replaceChildren(...(mit.length ? mit.map(zeile) : [el('p', 'ag-nix', 'Noch hat niemand etwas gesagt.')])); if (unten) D.liste.scrollTop = 1e6; };
  const zeile = m => { const p = el('p', 'ag-z' + (m.id ? '' : ' du') + (m.leise ? ' leise' : '')); if (m.id) p.style.setProperty('--k', m.id === 'kira' ? '#ffae00' : A.von(m.id).farbe); p.append(el('b', '', m.id ? name(m.id) : 'Du'), el('span', '', m.t)); return p; };

  const kachel = () => {
    const ziel = X.state === 'listen' || denkt ? 'du' : rede?.mund ? rede.id : 'schirm', zi = V.kollegen.findIndex(k => k.id === ziel);
    V.kollegen.forEach((k, i) => {
      const b = D.k[k.id], l = A.lauf(k.id), st = A.stand(k.id), nein = A.nachNein(l), z = st === 'fragt' ? 'Braucht dein Ja' : st === 'pause' ? l.du ? 'Du machst das gerade' : 'Angehalten' : st === 'fertig' ? l.ohne ? 'Hat aufgehört' : 'Fertig' : l ? A.kurz(l.r) : 'Hat gerade Zeit'; b.dataset.st = st; b.toggleAttribute('data-gut', !!eigen(l) && !l.ohne); b.dataset.blick = zi < 0 ? ziel : zi === i ? '' : zi < i ? 'vor' : 'nach'; b.toggleAttribute('data-spricht', !!rede?.mund && rede.id === k.id); b.setAttribute('aria-pressed', k.id === an); text(b.z, z); b.setAttribute('aria-label', `${k.name}, ${k.macht}. ${/[.?!]$/.test(z) ? z : z + '.'} Bildschirm zeigen und reden`);
      if (b.nein !== nein) { b.nein = nein; V.avatar.stell(b.av, nein ? 'frei' : ''); } // nach einem Nein jubelt niemand
    });
  };
  const kopf = () => {
    const l = A.lauf(an), st = A.stand(an), zu = !l || st === 'fertig', leer = !l; const nr = rede ? rede.nr : warte[0]?.art === 'runde' ? (warte[0].nr || V.kollegen.length + 1) - 1 : 0; /* auch in der Atempause zwischen zweien */ text(D.sub, nr ? `Kurze Runde, ${nr} von ${V.kollegen.length}: ${name(an)}` : l ? `${name(an)} teilt den Bildschirm` : A.von(an).macht);
    D.selbst.hidden = zu; D.halt.hidden = zu || !istGross() && !l.pause; D.gross.hidden = (leer || l.pause) && !istGross(); /* steht die Arbeit, ist „Weiter“ wichtiger */ D.leiste.hidden = D.selbst.hidden && D.gross.hidden; setz(D.halt, l?.pause ? 'weiter' : 'pause', l?.pause ? 'Weiter' : 'Anhalten', l?.pause ? `${name(an)} weitermachen lassen` : `${name(an)} anhalten`);
    D.leer.hidden = !leer; D.auf.hidden = leer; D.fort.style.transform = `scaleX(${l ? Math.max(.03, A.prozent(l) / 100) : 0})`; D.w.toggleAttribute('data-leer', leer); D.w.toggleAttribute('data-ideen', leer || ideen); D.w.toggleAttribute('data-runde', !!runde()); D.w.toggleAttribute('data-wartet', !D.wartet.el.hidden);
    // Passt der ganze Titel nicht in eine Zeile, steht der kurze da
    const h = D.titel, t = l ? l.r.titel : `${name(an)} hat gerade Zeit`, kt = t + h.clientWidth; if (h.key !== kt) { h.key = kt; h.textContent = l && D.w.clientWidth < 700 ? A.kurz(l.r) : t; if (l && h.scrollWidth > h.clientWidth) h.textContent = A.kurz(l.r); }
    // Das Bild ist meist größer als sein Rahmen und fährt dem Zeiger nach, am Ende steht es oben in der Mitte. Wie groß, steht in anruf.css
    const b = l && A.bild(l).box; if (b || l) { D.schirm.style.setProperty('--x', b ? (b[0] + b[2] / 2).toFixed(3) : .5); D.schirm.style.setProperty('--y', b ? (b[1] + b[3] / 2).toFixed(3) : 0); }
    setz(D.alle, 'team', runde() ? 'Beenden' : 'Alle fragen', runde() ? 'Runde beenden' : 'Alle fragen, woran sie arbeiten'); D.in.placeholder = D.art === 'fragt' ? 'Oder schreib etwas' : 'Was brauchst du?';
  };
  // Eine Karte zur Zeit: dein Ergebnis bleibt, bis du „Fertig“ tippst, sonst die Frage dessen, der teilt, mit Rückgängig danach. Wer anders fragt, hebt nur die Hand
  const karte = () => {
    const l = A.lauf(an); D.frage.neu(); D.wartet.neu(); const f = D.frage.art, art = runde() ? '' : f !== 'nein' && eigen(l) ? 'fertig' : f, z = art === 'fertig' && A.kannZurueck(an), key = [an, art, l?.nr, z, D.wartet.el.hidden].join();
    clearTimeout(karteUhr); if (art && A.kannZurueck(an)) karteUhr = setTimeout(malen, A.frist - (Date.now() - l.wann) + 60); D.art = D.w.dataset.karte = art; if (art === 'fertig') text(D.fsatz, l.satz); if (D.key === key) return; D.key = key; D.seit = Date.now();
    D.karte.hidden = !art; D.unter.hidden = !!art; D.karte.dataset.art = art; D.frage.el.hidden = !f || art !== f; D.fertig.hidden = art !== 'fertig'; const wer = art === 'fragt' ? `${name(an)} fragt dich` : art === 'nein' ? 'Du hast Nein gesagt' : art === 'fertig' ? `${name(an)} ${l.ohne ? 'hat aufgehört' : 'ist fertig'}` : ''; text(D.werText, wer); D.werZeile.hidden = !wer; D.karte.setAttribute('aria-label', wer || name(an)); D.karte.toggleAttribute('data-fertig', art === 'fertig'); art === 'fragt' ? D.karte.setAttribute('aria-current', true) : D.karte.removeAttribute('aria-current'); // so weiß auch KIRA, um wen es geht
    text(D.gutk, z ? 'Rückgängig' : 'Fertig'); D.gutk.zurueck = z; D.wort.classList.remove('neu'); void D.wort.offsetWidth; D.wort.classList.add('neu'); if (D.tasten) { D.tasten = false; ([...D.karte.querySelectorAll('button')].find(b => b.offsetParent) || D.in).focus({ preventScroll: true }); }
  };
  // Untertitel: nur ganze Zeilen. Reicht der Platz nicht, fällt das Ältere weg, nie der Anfang des Letzten
  const unter = () => {
    if (D.unter.hidden) return; const l = mit.slice(-3); if (denkt) l.push({ id: an, t: 'Einen Moment …', leise: 1 }); const hoch = Math.round(parseFloat(getComputedStyle(D.unter).minHeight) || 0), key = l.map(m => m.id + m.t).join('|') + hoch + D.w.clientWidth; if (D.unter.key === key) return; D.unter.key = key;
    D.unter.replaceChildren(...l.map(zeile)); while (D.unter.children.length > 1 && D.unter.scrollHeight > hoch + 2) D.unter.firstChild.remove();
  };
  const malen = () => { if (!D) return; kachel(); karte(); kopf(); unter(); liste(); naechste(); };

  const hoer = (was, l) => {
    if (!D || was === 'tipp') return; A.avatare(); A.vorab(l); if (was === 'neu' && l.wer === an) { ideen = false; chips(); }
    // Zurückgenommen: Dieselbe Frage steht wieder da. „Doch“ nimmt zurück und sagt im selben Zug Ja
    if (was === 'frage') { if (drin.has(l)) { if (!selbstGesagt) { wieder = l; setTimeout(() => { if (wieder !== l) return; wieder = null; if (!kira()) du('Rückgängig'); malen(); }); } } else if (!weg()) V.sfx.pop(); }
    if (was === 'antwort') { const f = l.r.frag; notiere(l); if (!selbstGesagt && !kira()) du(l.ja ? wieder === l ? f.doch || f.ja : f.ja : f.nein); wieder = null; laut = l.nr; if (!runde()) ruhe(); }
    if (l && l.wer === an && /^(neu|schritt|antwort)$/.test(was) && !/^(fragt|fertig)$/.test(l.phase) && gesagt !== l.nr + l.satz) { gesagt = l.nr + l.satz; sprich(an, l.satz, 'schritt', { klingt: l.vonDir || l.nr === laut }); }
    if (was === 'fertig' && l && (l.vonDir || l.wer === an) && !runde()) sprich(l.wer, l.satz, l.vonDir || l.nr === laut ? 'meldung' : 'schritt');
    if (was === 'pause' && l?.wer === an && !l.du && !selbstGesagt && !kira()) sprich(an, l.pause ? 'Ich warte. Sag mir, wenn es weitergehen soll.' : 'Danke, ich mache weiter.', 'meldung');
    // Ist der, der teilt, ohne Arbeit, übernimmt der Nächste. Außer die Person hat ihn selbst ausgesucht oder schreibt gerade
    if (!A.lauf(an) && !fest && !runde() && !denkt && !tippt()) { const n = V.kollegen.find(k => A.stand(k.id) === 'arbeitet'); if (n) return zeig(n.id); } malen();
  };
  const taste = e => { if (e.key !== 'Escape' || weg() || U.view) return; if (!D.gesagt.hidden) { mitschrift(false); D.mit.focus({ preventScroll: true }); } else if (istGross()) gross(false); };

  V.sicht.reg({
    id: 'anruf', gruppe: 'ki', name: 'Im Gespräch', satz: 'Wie ein Videoanruf mit deinem KI-Team. Du redest, sie arbeiten.', bild: 'img/sicht/anruf.webp', welt: false,
    start(h) {
      const w = el('div', 'ag-raum'); D = { w, k: {}, art: '', seit: 0, titel: el('h1'), sub: el('p'), kopf: el('header', 'ag-kopf'), buehne: el('section', 'ag-buehne'), schirm: el('div', 'ag-schirm'), leer: el('div', 'ag-leer'), leerbild: el('div', 'ag-leerbild'), fort: el('i', 'ag-fort'), leiste: el('div', 'ag-leiste'), team: el('nav', 'ag-team'), wort: el('div', 'ag-wort'), karte: el('section', 'ag-karte'), unter: el('div', 'ag-unter'), ein: el('div', 'ag-ein'), gesagt: el('section', 'ag-gesagt'), liste: el('div', 'ag-liste') };
      D.kopf.append(D.titel, D.sub); D.buehne.setAttribute('aria-label', 'Geteilter Bildschirm'); D.auf = btn('ag-auf', () => { V.sfx.tap(); gross(!istGross()); }); D.auf.tabIndex = -1; D.auf.setAttribute('aria-hidden', true); /* dasselbe wie „Groß ansehen“ */ D.leer.append(D.leerbild, el('p', '', 'Was soll ich für dich tun?')); D.buehne.append(D.schirm, D.fort, D.auf, D.leer);
      D.gross = btn('fuss-b ag-gr', () => { V.sfx.tap(); gross(!istGross()); }); D.halt = btn('fuss-b', () => { V.sfx.tap(); A.pause(an); }); D.selbst = btn('fuss-b', () => { ruhe(); A.uebernimm(an); }); setz(D.selbst, 'hand', 'Selbst machen', 'Diesen Auftrag selbst weitermachen'); D.leiste.append(D.gross, D.halt, D.selbst);
      D.team.setAttribute('aria-label', 'KI-Kollegen im Gespräch'); for (const k of V.kollegen) { const b = btn('ag-k', () => { V.sfx.start(); zeig(k.id, true); }), t = el('span', 'ag-name'), hand = el('i', 'ag-hand'), haken = el('i', 'ag-hand gut'), g = el('span', 'ag-g'), te = el('i', 'ag-teilt'); b.style.setProperty('--k', k.farbe); b.z = el('small'); hand.append(bild(HAND)); haken.append(ic('check')); te.append(ic('screen')); t.append(el('b', '', k.name), b.z); g.append(b.av = V.avatar.bau(k.id, { vor: 'gesicht' })); b.append(g, t, te, hand, haken); D.k[k.id] = b; D.team.append(b); }
      // Frage und „Kiwi wartet auf dein Ja“ sind Bausteine. Nach jedem Wechsel nehmen die Knöpfe hier 700 ms lang keinen Tipp an, der noch etwas anderem galt
      D.frage = A.frage(() => an, { wenn: () => !runde() }); D.wartet = A.wartet(() => an, id => zeig(id, true)); D.kopfbild = el('span', 'ag-kb'); D.werText = el('b'); D.werZeile = el('p', 'ag-kw'); D.werZeile.append(D.kopfbild, D.werText); D.fertig = el('div', 'ag-fertig'); D.fsatz = el('p'); const gk = el('div', 'ag-gk'), fertig = () => { V.sfx.ok(); fest = false; A.raeum(an); };
      D.gutk = btn('btn alt', () => { if (D.gutk.zurueck) { V.sfx.tap(); A.nimmZurueck(an); } else fertig(); }); gk.append(D.gutk, btn('btn', () => { V.sfx.tap(); A.ergebnis(an); }, 'Ergebnis ansehen')); D.fertig.append(D.fsatz, gk); D.karte.setAttribute('role', 'group'); D.karte.append(D.werZeile, D.frage.el, D.fertig); D.unter.setAttribute('aria-live', 'polite'); D.unter.setAttribute('aria-label', 'Untertitel'); D.wort.append(D.unter, D.karte, D.wartet.el);
      D.wort.addEventListener('click', e => { if (!e.target.closest('button')) return; if (Date.now() - D.seit < 700) { e.stopPropagation(); e.preventDefault(); } else if (e.isTrusted && !e.detail) D.tasten = true; }, true);
      D.chips = el('div', 'ag-chips reihe'); D.f = el('form', 'ag-f'); D.in = el('input'); D.in.id = 'ag-in'; D.in.autocomplete = 'off'; D.in.maxLength = 300; D.in.enterKeyHint = 'send'; D.in.oninput = pfeil; D.los = btn('ag-los', null, ic('pfeil')); D.los.type = 'submit'; D.los.setAttribute('aria-label', 'Abschicken'); D.f.append(D.in, D.los); D.f.onsubmit = e => { e.preventDefault(); V.sfx.start(); senden(D.in.value); }; D.ein.append(D.chips, D.f); pfeil();
      const fuss = el('div', 'fuss-kira'), k = V.rede?.knopf?.({ text: 'Reden' }); D.alle = btn('fuss-b links', () => { V.sfx.start(); V.sfx.tap(); alle(); }); D.mit = btn('fuss-b rechts', () => { V.sfx.start(); V.sfx.tap(); mitschrift(D.gesagt.hidden); }); setz(D.mit, 'halle', 'Mitschrift', 'Mitschrift: Was wurde gesagt?'); D.mit.setAttribute('aria-expanded', false); D.mit.setAttribute('aria-controls', 'ag-gesagt'); fuss.append(D.alle, ...(k ? [k] : []), D.mit);
      D.gesagt.id = 'ag-gesagt'; D.gesagt.setAttribute('aria-label', 'Was wurde gesagt'); D.liste.tabIndex = 0; D.gesagt.append(el('h2', '', 'Was wurde gesagt'), D.liste); D.gesagt.hidden = true; w.append(D.kopf, D.buehne, D.leiste, D.team, D.wort, D.ein, D.gesagt, fuss); h.append(w);
      schirm = rede = wieder = null; fest = denkt = ideen = kiraDran = false; warte = []; gesagt = ''; ab = A.auf(hoer); abR = V.rede?.auf?.(hoerKira); addEventListener('keydown', taste); beob = new ResizeObserver(l => { if (l.some(e => e.target === D?.buehne)) { D.schirm.classList.add('still'); setTimeout(() => D?.schirm.classList.remove('still'), 120); /* ändert sich der Rahmen, springt das Bild mit, sonst zeigt sich am Rand ein leerer Streifen */ } malen(); }); beob.observe(w); beob.observe(D.buehne);
      // Ist das Gespräch mit KIRA zu Ende, reden die Kollegen weiter
      wacht = new MutationObserver(() => { if (kira()) { ruhe(); return malen(); } kiraDran = false; setTimeout(() => { malen(); los(); }, 400); }); wacht.observe(document.body, { attributeFilter: ['data-redeoffen'] });
      if (!A.alle().length) { A.gib('antwort', 0, false); A.gib('freiezeit', 0, false); A.gib('zusage', 0, false); } if (!A.lauf(an)) an = A.alle()[0]?.wer || an; laut = A.lauf(an)?.nr || 0; for (const l of A.alle()) A.vorab(l); zeig(an); gross(false);
    },
    stopp() { clearTimeout(karteUhr); ruhe(); ab?.(); abR?.(); ab = abR = null; beob?.disconnect(); wacht?.disconnect(); beob = wacht = null; removeEventListener('keydown', taste); schirm?.weg(); schirm = null; D = null; },
    neu() { if (D && !rede && warte.length) los(); },
    anfang(neu) { sprich('nova', neu ? 'Guten Tag, wir sind schon bei der Arbeit. Tipp unten auf Reden und sag, was du brauchst.' : 'Schön, dass du da bist. Wir sind schon bei der Arbeit.', 'antwort'); },
  });
}
