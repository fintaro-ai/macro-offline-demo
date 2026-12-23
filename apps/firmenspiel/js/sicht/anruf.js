// „Im Gespräch“: wie ein Videoanruf mit dem KI-Team. Einer teilt seinen Bildschirm, alle hören zu, das Mikrofon ist der Hauptweg.
// Es redet immer nur einer. Alles Gesagte läuft als Untertitel mit und steht in der Mitschrift, deshalb geht es auch ganz ohne Ton.
{
  const S = V.S, U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, X = V.voice, klasse = document.body.classList, name = id => A.von(id).name;
  const JA = /^(ja|jawohl|passt|ok|okay|gern|gerne|klar|genau|mach das)(?![a-zäöüß])/i, NEIN = /^(nein|nicht|noch nicht|lieber nicht|lass)(?![a-zäöüß])/i;
  let D = null, an = 'luma', schirm = null, ab = null, fest = false, laut = 0, gesagt = '', gehoert = '', still = false, denkt = false, ideen = null, rede = null, warte = [], uhr = 0, pause = 0;
  const mit = []; // Mitschrift, bleibt beim Wechsel der Ansicht erhalten

  const btn = (c, f, ...k) => { const b = el('button', c); b.type = 'button'; b.onclick = f; b.append(...k); return b; };
  const bild = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<path d="${d}"/>`; return s; };
  const HAND = 'M7 12V6.2a1.5 1.5 0 0 1 3 0V11V4.3a1.5 1.5 0 0 1 3 0V11V5.3a1.5 1.5 0 0 1 3 0V12V8a1.5 1.5 0 0 1 3 0v6.5c0 4-2.7 6.5-6.3 6.5-3 0-4.6-1.3-6-3.7l-2.9-4.9c-.9-1.7 1.2-2.9 2.3-1.5z', TASTEN = 'M4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6zM7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8.5 14h7', GROSS = 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', KLEIN = 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5';
  const text = (e, t) => { if (e.textContent !== t) e.textContent = t; }, hoert = () => X.state === 'listen', runde = () => rede?.art === 'runde' || warte.some(r => r.art === 'runde');
  const weg = () => !D || klasse.contains('title') || V.stage.open; // Startseite oder offenes Macro: hier redet niemand dazwischen

  /* ---------- Reden: einer nach dem anderen ---------- */
  // art: schritt (Kommentar zur Arbeit, entfällt, wenn gerade etwas anderes ist) | runde | frage | meldung | antwort (geht vor)
  const sprich = (id, t, art, o) => { if (weg() || !t || U.view && art !== 'antwort') return; if (art === 'schritt' && (rede || warte.length || denkt || hoert())) return; if (art === 'antwort') ruhe(); warte.push({ id, t, art, ...o }); los(); };
  const los = () => {
    if (rede || denkt || !warte.length || weg() || hoert()) return; clearTimeout(pause); still = false; const r = rede = warte.shift(); r.seit = Date.now(); if (r.art === 'runde' && r.nr) zeig(r.id); if (r.t.call) r.t = r.t(); const v = mit[mit.length - 1]; if (v?.id !== r.id || v.t !== r.t) mit.push({ id: r.id, t: r.t }); if (mit.length > 80) mit.shift();
    // Arbeitsschritte liest nur vor, wen die Person gerade beauftragt oder ausgesucht hat. Der Rest steht still im Untertitel
    const klingt = r.art !== 'schritt' || X.active && r.klingt; if (klingt) X.say([[r.id, r.t]]); r.ton = klingt && X.state === 'speak'; r.mund = klingt || !X.active; if (r.mund) V.avatar.redet(r.id, true);
    uhr = setTimeout(aus, r.ton ? 9000 + r.t.length * 120 : Math.max(r.art === 'runde' ? 2600 : 1700, r.t.length * 60), r); malen();
  };
  const aus = r => { if (!D || rede !== r) return; clearTimeout(uhr); V.avatar.redet(r.id, false); rede = null; malen(); pause = setTimeout(los, 260); };
  const ruhe = () => { const r = rede; rede = null; warte = []; clearTimeout(uhr); clearTimeout(pause); X.hush(); if (r) V.avatar.redet(r.id, false); };
  X.on(s => { if (!D) return; if (s === 'idle') { if (rede?.ton) { const rest = rede.seit + rede.t.length * 45 - Date.now(); clearTimeout(uhr); if (rest > 0) V.avatar.redet(rede.id, true); uhr = setTimeout(aus, Math.max(0, rest), rede); } else pause = setTimeout(los, 300); } malen(); });

  // Was ein KI-Kollege über sich sagt. Kommt nur aus dem laufenden Auftrag
  const stand = (id, kurz) => { const l = A.lauf(id), st = A.stand(id), t = l && `„${l.r.titel}“`; return !l ? 'Ich habe gerade Zeit für dich.' : st === 'fragt' ? `Ich brauche dein Ja. ${l.r.frag.text}` : st === 'pause' ? l.du ? `Bei ${t} machst du gerade selbst weiter.` : `Ich habe bei ${t} angehalten.` : st === 'fertig' ? l.ohne || !kurz ? l.satz : `Ich bin fertig mit ${t}.` : kurz ? `Ich sitze an ${t}.` : `Ich sitze an ${t}. ${l.satz}`; };
  // Die kurze Morgenrunde: reihum ein Satz, dazu der Bildschirm
  const alle = () => {
    if (runde()) { ruhe(); return malen(); } ruhe(); ideen = null; tippen(false); const vorher = an; V.kollegen.forEach((k, i) => warte.push({ id: k.id, art: 'runde', nr: i + 1, t: () => stand(k.id, true) }));
    warte.push({ id: 'nova', art: 'runde', t: () => { const q = A.fragen().map(l => l.wer); zeig(q[0] || vorher); return q.length ? `Das war die Runde. ${q.map(name).join(' und ')} ${q.length > 1 ? 'warten' : 'wartet'} auf dich.` : 'Das war die Runde. Gerade braucht niemand etwas von dir.'; } }); los();
  };

  /* ---------- Etwas sagen ---------- */
  const du = t => { mit.push({ id: '', t }); };
  const offen = () => A.stand(an) === 'fragt' ? A.lauf(an) : A.fragen()[0];
  const entscheide = (l, ja, t) => { const r = runde(); if (!r) ruhe(); du(t); ja ? V.sfx.ok() : V.sfx.tap(); if (D.karte.contains(document.activeElement)) D.mic.focus({ preventScroll: true }); if (!r && l.wer !== an) zeig(l.wer); laut = l.nr; gesagt = ''; A.antworte(l.wer, ja); malen(); };
  const senden = async t => {
    t = t.trim(); if (!t || denkt) return; V.sfx.start(); ruhe(); ideen = null; D.in.value = ''; const q = offen(), d = D, gleich = x => t.toLowerCase().replace(/[.!, ]+/g, ' ').trim() === x.toLowerCase().replace(/[.!, ]+/g, ' ').trim();
    if (q && t.split(/\s+/).length < 7) { if (gleich(q.r.frag.ja) || JA.test(t)) return entscheide(q, true, t); if (gleich(q.r.frag.nein) || NEIN.test(t)) return entscheide(q, false, t); }
    if (/^(alle|alle fragen|frag alle|(morgen)?runde)[.!]?$|woran (arbeitet|sitzt|seid) ihr|(was|wer) braucht (mich|etwas|was)/i.test(t)) { du(t); return alle(); }
    // „Zeig mir die Tafel“ oder „Andere Ansicht“ ist keine Arbeit für die KI-Kollegen: Den Weg zeigt KIRA mit ihrem Zeiger
    const wohin = V.rede?.verstehe?.(t); if (wohin?.p >= .9 && /^(ansicht|ansichtwahl|abteilung|bereich)$/.test(wohin.art)) { du(t); tippen(false); malen(); return V.rede.sag(t); }
    // Wer mit Namen angesprochen wird, übernimmt das Gespräch
    const k = V.kollegen.find(k => new RegExp(`\\b${k.name}s?\\b`, 'i').test(t)); if (k && (t.split(/\s+/).length < 3 || /zeig|macht|bildschirm/i.test(t))) { du(t); return zeig(k.id, true); } if (k && k.id !== an) zeig(k.id);
    const id = an; fest = true; du(t); denkt = true; malen(); const [r] = await Promise.all([A.sag(id, t), new Promise(f => setTimeout(f, 650))]); denkt = false; if (D !== d) return;
    sprich(id, r.text, 'antwort'); if (r.wer && r.wer !== id) { zeig(r.wer); sprich(r.wer, `Das ist etwas für mich. ${r.auftrag.ich[0]}`, 'meldung'); } if (r.auftrag) { V.sfx.ok(); laut = A.lauf(r.wer)?.nr || 0; tippen(false); } ideen = r.vorschlaege || null; malen();
  };
  const mikro = () => {
    V.sfx.start(); if (hoert()) return X.sent(); if (denkt) return; ruhe(); gehoert = ''; still = false; if (!X.canHear) { U.toast('Das Mikrofon geht hier gerade nicht. Schreib einfach, was du brauchst.'); return tippen(true); }
    const d = D; X.hear(t => { gehoert = t || ''; unter(); }, (t, err) => { if (!D || D !== d) return; if (t) return senden(t); still = !err; if (err && err !== 'dismissed') { U.toast('Das Mikrofon ist hier nicht freigegeben. Tippen geht immer.'); tippen(true); } malen(); }); malen();
  };
  const tippen = auf => { if (!auf && D.f.contains(document.activeElement)) { D.steuer.hidden = false; D.mic.focus({ preventScroll: true }); } D.w.toggleAttribute('data-tippt', auf); D.f.hidden = !auf; D.steuer.hidden = auf; if (auf) { mitschrift(false); vorschlag(D.chips, A.vorschlaege(an)); malen(); D.in.focus({ preventScroll: true }); } };
  const vorschlag = (wo, l) => wo.replaceChildren(...l.map(r => btn('ag-chip', () => { V.sfx.start(); V.sfx.tap(); senden(r.bitte); }, r.bitte)));

  /* ---------- Zeigen ---------- */
  // selbst: die Person hat ihn ausgesucht, dann bleibt er dran und sagt gleich, woran er sitzt
  const zeig = (id, selbst) => {
    if (an !== id || !schirm) { an = id; schirm?.weg(); schirm = A.schirm(id, { name: false }); schirm.el.querySelector('img').decoding = 'sync'; D.schirm.replaceChildren(schirm.el); D.w.style.setProperty('--k', A.von(id).farbe); D.leerbild.replaceChildren(V.avatar.bau(id, { vor: 'gesicht' })); vorschlag(D.leerchips, A.vorschlaege(id)); D.in.placeholder = 'Was brauchst du?'; D.in.setAttribute('aria-label', `Schreib ${name(id)}, was du brauchst`); if (!D.f.hidden) vorschlag(D.chips, A.vorschlaege(id)); }
    if (selbst) { V.sfx.tap(); fest = true; ideen = null; laut = A.lauf(id)?.nr || 0; gesagt = laut + (A.lauf(id)?.satz || ''); sprich(id, stand(id), 'antwort'); } malen();
  };
  const weiter = () => { const l = V.kollegen.map(k => k.id), i = l.indexOf(an), r = [...l.slice(i + 1), ...l.slice(0, i)]; zeig(r.find(id => A.lauf(id)) || r[0], true); };
  const gross = auf => { D.w.toggleAttribute('data-gross', auf); mitschrift(false); D.gross.replaceChildren(bild(auf ? KLEIN : GROSS), el('span', '', auf ? 'Kleiner' : 'Groß ansehen')); D.auf.hidden = auf; if (auf) D.gross.focus({ preventScroll: true }); malen(); };
  const mitschrift = auf => { D.gesagt.hidden = !auf; D.kn[3].setAttribute('aria-expanded', auf); if (auf) { ideen = null; malen(); D.liste.scrollTop = 1e6; } };
  const liste = () => { if (D.gesagt.hidden || D.n === mit[mit.length - 1]) return; D.n = mit[mit.length - 1]; const unten = D.liste.scrollHeight - D.liste.scrollTop - D.liste.clientHeight < 60; D.liste.replaceChildren(...(mit.length ? mit.map(m => zeile(m)) : [el('p', 'ag-nix', 'Noch hat niemand etwas gesagt.')])); if (unten) D.liste.scrollTop = 1e6; };
  const zeile = m => { const p = el('p', 'ag-z' + (m.id ? '' : ' du') + (m.leise ? ' leise' : '')); if (m.id) p.style.setProperty('--k', A.von(m.id).farbe); if (m.id != null) p.append(el('b', '', m.id ? name(m.id) : 'Du')); p.append(el('span', '', m.t)); return p; };

  const kachel = () => {
    const ziel = hoert() || denkt ? 'du' : rede?.mund ? rede.id : 'schirm', zi = V.kollegen.findIndex(k => k.id === ziel);
    V.kollegen.forEach((k, i) => { const b = D.k[k.id], l = A.lauf(k.id), st = A.stand(k.id), z = st === 'fragt' ? 'Braucht dein Ja' : st === 'pause' ? l.du ? 'Du machst das gerade' : 'Angehalten' : st === 'fertig' ? 'Fertig' : l ? l.r.titel : 'Hat gerade Zeit'; b.dataset.st = st; b.dataset.blick = zi < 0 ? ziel : zi === i ? '' : zi < i ? 'vor' : 'nach'; b.toggleAttribute('data-spricht', !!rede?.mund && rede.id === k.id); b.setAttribute('aria-pressed', k.id === an); text(b.z, z); b.setAttribute('aria-label', `${k.name}, ${k.macht}. ${z}. Bildschirm zeigen und reden`); });
  };
  const kopf = () => {
    const l = A.lauf(an), st = A.stand(an); text(D.titel, l ? l.r.titel : `${name(an)} hat gerade Zeit`); text(D.wer, rede?.nr ? `Kurze Runde, ${rede.nr} von ${V.kollegen.length}: ${name(an)}` : l ? `${name(an)} teilt den Bildschirm` : `${name(an)}, ${A.von(an).macht}`); D.selbst.hidden = D.halt.hidden = !l || st === 'fertig'; text(D.halt.lastChild, l?.pause ? 'Weiter' : 'Anhalten');
    D.leer.hidden = !!l; D.gross.hidden = !l && !D.w.hasAttribute('data-gross'); D.auf.hidden = !l || D.w.hasAttribute('data-gross'); D.fort.style.transform = `scaleX(${l ? Math.max(.03, A.prozent(l) / 100) : 0})`;
    // Auf dem Handy ist das Bild größer als sein Rahmen und fährt dem Zeiger nach. Wie groß, steht in anruf.css
    const b = l && A.bild(l).box; if (b) { D.schirm.style.setProperty('--x', (b[0] + b[2] / 2).toFixed(3)); D.schirm.style.setProperty('--y', (b[1] + b[3] / 2).toFixed(3)); }
  };
  // Eine Karte über den Untertiteln: offene Frage, sonst Vorschläge, sonst das fertige Ergebnis
  const karte = () => {
    const q = offen(), l = A.lauf(an), art = q ? 'frage' : ideen ? 'ideen' : l?.phase === 'fertig' ? 'fertig' : '', key = art + (art === 'ideen' ? ideen.map(r => r.id) : (q || l)?.nr) + art; if (D.karte.key === key) return; D.karte.key = key; D.karte.hidden = !art; D.karte.dataset.art = art; D.karte.t = ''; if (!art) return D.karte.replaceChildren();
    const tx = el('div', 'ag-kt'), kn = el('div', 'ag-kk'), k = q?.wer || an; D.karte.style.setProperty('--k', A.von(k).farbe);
    if (q) { mitschrift(false); D.karte.t = q.r.frag.text; tx.append(el('b', '', `${name(k)} fragt dich`), el('p', '', D.karte.t)); kn.append(btn('btn alt', () => entscheide(q, false, q.r.frag.nein), q.r.frag.nein), btn('btn ag-ja', () => entscheide(q, true, q.r.frag.ja), q.r.frag.ja)); }
    else if (ideen) { D.karte.t = mit[mit.length - 1]?.t; tx.append(el('b', '', 'Das habe ich noch nicht gelernt.'), el('p', '', 'Diese Dinge kann ich dir sofort abnehmen:')); vorschlag(kn, ideen); }
    else { D.karte.t = l.satz; tx.append(el('b', '', l.ohne ? `${name(k)} hat aufgehört` : `${name(k)} ist fertig`), el('p', '', l.satz)); kn.append(btn('btn alt', () => V.stage.frei(V.byId[l.r.fn].house), 'In Macro ansehen'), btn('btn', () => { V.sfx.ok(); A.raeum(an); }, 'Danke')); }
    const wer = btn('ag-kw', () => zeig(k, true), V.avatar.bau(k, { vor: 'gesicht', stand: q ? 'fragt' : 'idle' })); wer.setAttribute('aria-label', `${name(k)}: Bildschirm zeigen`); D.karte.replaceChildren(wer, tx, kn); if (art === 'ideen') { const zu = btn('ag-rund', () => { ideen = null; malen(); }, ic('close')); zu.setAttribute('aria-label', 'Vorschläge schließen'); tx.after(zu); } D.karte.style.animation = 'none'; void D.karte.offsetWidth; D.karte.style.animation = '';
  };
  const unter = () => {
    if (!D) return; const l = hoert() ? [gehoert ? { id: '', t: gehoert } : { t: `Sag zum Beispiel: ${A.vorschlaege(an, 1)[0]?.bitte || 'Was machst du gerade?'}`, leise: 1 }] : mit.filter(m => !D.karte.t || m.t !== D.karte.t).slice(-4); if (denkt) l.push({ id: an, t: 'Einen Moment …', leise: 1 }); else if (still && !hoert()) l.push({ t: 'Ich habe nichts gehört. Tipp noch einmal auf das Mikrofon.', leise: 1 });
    const key = l.map(m => m.id + m.t).join('|') + hoert(); if (D.unter.key === key) return; D.unter.key = key; D.unter.replaceChildren(...l.map(zeile));
  };
  const knopf = () => { const s = hoert() ? 'hoert' : denkt ? 'denkt' : rede && rede.art !== 'schritt' ? 'spricht' : 'bereit', t = s === 'hoert' ? 'Ich höre zu' : s === 'denkt' ? 'Einen Moment' : s === 'spricht' ? `${name(rede.id)} spricht` : `Mit ${name(an)} reden`; D.w.dataset.lage = s; text(D.mic.t, t); text(D.mic.k, { bereit: 'Reden', hoert: 'Ich höre', denkt: 'Moment', spricht: 'Spricht' }[s]); D.mic.setAttribute('aria-label', s === 'hoert' ? 'Ich höre zu. Antippen, wenn du fertig bist' : s === 'spricht' ? `${t}. Antippen und selbst reden` : t); text(D.kn[2].t, runde() ? 'Runde beenden' : 'Alle fragen'); D.kn[2].setAttribute('aria-pressed', runde()); };
  const malen = () => { if (!D) return; kachel(); kopf(); karte(); unter(); knopf(); liste(); };

  const hoer = (was, l) => {
    if (!D || was === 'tipp') return; A.avatare();
    if (l && l.wer === an && /^(neu|schritt|antwort)$/.test(was) && l.phase !== 'fertig' && gesagt !== l.nr + l.satz) { gesagt = l.nr + l.satz; sprich(an, l.satz, 'schritt', { klingt: l.vonDir || l.nr === laut }); }
    if (was === 'frage' && !weg()) { V.sfx.pop(); if (!runde()) { if (l.wer !== an && !fest && A.stand(an) !== 'arbeitet') zeig(l.wer); sprich(l.wer, l.satz, 'frage'); } }
    if (was === 'fertig' && l && (l.vonDir || l.wer === an) && !runde()) sprich(l.wer, l.satz, l.vonDir || l.nr === laut ? 'meldung' : 'schritt');
    // Ist der, der teilt, ohne Arbeit, übernimmt der Nächste. Außer die Person hat ihn selbst ausgesucht
    if (!A.lauf(an) && !fest && !runde() && !hoert() && !denkt && D.f.hidden) { const n = V.kollegen.find(k => A.stand(k.id) === 'arbeitet'); if (n) zeig(n.id); } malen();
  };
  const taste = e => { if (e.key !== 'Escape' || weg() || U.view) return; if (ideen) { ideen = null; malen(); } else if (!D.gesagt.hidden) mitschrift(false); else if (!D.f.hidden) tippen(false); else if (D.w.hasAttribute('data-gross')) gross(false); };

  V.sicht.reg({
    id: 'anruf', gruppe: 'ki', name: 'Im Gespräch', satz: 'Wie ein Videoanruf mit deinem KI-Team. Du redest, sie arbeiten.', bild: 'img/sicht/anruf.webp', welt: false,
    start(h) {
      const w = el('div', 'ag-raum'); D = { host: h, w, k: {}, kn: [] }; D.titel = el('h1'); D.wer = el('p'); D.halt = btn('ag-b ag-nurgross', () => { V.sfx.tap(); A.pause(an); }, el('span', '', 'Anhalten')); D.gross = btn('ag-b ag-gr', () => { V.sfx.tap(); gross(!w.hasAttribute('data-gross')); }); D.selbst = btn('ag-b ag-selbst', () => { ruhe(); A.uebernimm(an); }, ic('pfeil'), el('span', '', 'Übernehmen'));
      const kopfz = el('header', 'ag-kopf'), wer = el('div', 'ag-wer'), rechts = el('div', 'ag-kr'); wer.append(D.wer, D.titel); rechts.append(D.halt, D.gross, D.selbst); kopfz.append(wer, rechts);
      const buehne = el('section', 'ag-buehne'); buehne.setAttribute('aria-label', 'Geteilter Bildschirm'); D.schirm = el('div', 'ag-schirm'); D.auf = btn('ag-auf', () => { V.sfx.tap(); gross(true); }, bild(GROSS)); D.auf.setAttribute('aria-label', 'Bildschirm groß ansehen'); D.leer = el('div', 'ag-leer'); D.leerbild = el('div', 'ag-leerbild'); D.leerchips = el('div', 'ag-chips'); D.leer.append(D.leerbild, el('p', '', 'Das kannst du mir sofort geben:'), D.leerchips); D.fort = el('i', 'ag-fort'); buehne.append(D.schirm, D.auf, D.leer, D.fort);
      const team = el('nav', 'ag-team'); team.setAttribute('aria-label', 'KI-Kollegen im Gespräch'); for (const k of V.kollegen) { const b = btn('ag-k', () => { V.sfx.start(); zeig(k.id, true); }), t = el('span', 'ag-name'), hand = el('i', 'ag-hand'); b.style.setProperty('--k', k.farbe); b.z = el('small'); hand.append(bild(HAND)); t.append(el('b', '', k.name), b.z); const f = el('span', 'ag-g'); f.append(V.avatar.bau(k.id, { vor: 'gesicht' })); const te = el('i', 'ag-teilt'); te.append(ic('screen')); b.append(f, t, te, hand); D.k[k.id] = b; team.append(b); }
      D.karte = el('div', 'ag-karte'); D.karte.setAttribute('role', 'alert'); D.unter = el('div', 'ag-unter'); D.unter.setAttribute('aria-live', 'polite'); D.unter.setAttribute('aria-label', 'Untertitel');
      const kn = (i, t, z, f) => { const b = btn('ag-kb', () => { V.sfx.start(); V.sfx.tap(); f(); }, el('i')); b.firstChild.append(z); b.append(b.t = el('span', '', t)); D.kn[i] = b; return b; }, wellen = el('span', 'ag-wellen'); wellen.append(...Array.from({ length: 4 }, () => el('i')));
      D.mic = btn('ag-mic', mikro, el('i')); D.mic.firstChild.append(ic('mic'), wellen); D.mic.append(D.mic.t = el('span', 'ag-lang'), D.mic.k = el('span', 'ag-kurz')); D.mic.dataset.rede = ''; /* unsere Sprechtaste: dann schwebt die der Basis hier nicht darüber */ D.steuer = el('div', 'ag-steuer'); D.steuer.append(kn(0, 'Tippen', bild(TASTEN), () => tippen(true)), kn(1, 'Bildschirm wechseln', ic('screen'), weiter), D.mic, kn(2, 'Alle fragen', ic('team'), alle), kn(3, 'Was wurde gesagt', ic('halle'), () => mitschrift(D.gesagt.hidden))); for (const [i, k] of [[1, 'Wech\u00ADseln'], [3, 'Mit\u00ADschrift']]) { const t = D.kn[i].t.textContent; D.kn[i].setAttribute('aria-label', t); D.kn[i].t.replaceChildren(el('span', 'ag-lang', t), el('span', 'ag-kurz', k)); } D.kn[3].setAttribute('aria-controls', 'ag-gesagt');
      D.f = el('form', 'ag-f'); D.chips = el('div', 'ag-chips'); D.in = el('input'); D.in.id = 'ag-in'; D.in.autocomplete = 'off'; D.in.maxLength = 300; D.in.enterKeyHint = 'send'; const zeileF = el('div', 'ag-fz'), mic2 = btn('ag-rund', () => { tippen(false); mikro(); }, ic('mic')), schick = btn('ag-rund ag-los', null, ic('pfeil')), zu = btn('ag-rund', () => { V.sfx.tap(); tippen(false); D.kn[0].focus({ preventScroll: true }); }, ic('close')); mic2.dataset.rede = ''; schick.type = 'submit'; mic2.setAttribute('aria-label', 'Lieber sprechen'); schick.setAttribute('aria-label', 'Abschicken'); zu.setAttribute('aria-label', 'Eingabe schließen'); zeileF.append(mic2, D.in, schick); const reihe = el('div', 'ag-fr'); reihe.append(zeileF, zu); D.f.append(D.chips, reihe); D.f.onsubmit = e => { e.preventDefault(); senden(D.in.value); }; D.f.hidden = true;
      D.gesagt = el('section', 'ag-gesagt'); D.gesagt.id = 'ag-gesagt'; D.gesagt.setAttribute('aria-label', 'Was wurde gesagt'); const gk = el('header', '', ''), gx = btn('ag-rund', () => { mitschrift(false); D.kn[3].focus({ preventScroll: true }); }, ic('close')); gx.setAttribute('aria-label', 'Mitschrift schließen'); gk.append(el('h2', '', 'Was wurde gesagt'), gx); D.liste = el('div', 'ag-liste'); D.liste.tabIndex = 0; D.gesagt.append(gk, D.liste); D.gesagt.hidden = true;
      w.append(kopfz, buehne, team, D.karte, D.unter, D.steuer, D.f, D.gesagt); h.append(w); schirm = null; fest = denkt = still = false; ideen = null; rede = null; warte = []; gesagt = ''; ab = A.auf(hoer); addEventListener('keydown', taste);
      if (!A.alle().length) { A.gib('antwort', 0, false); A.gib('freiezeit', 0, false); A.gib('zusage', 0, false); } if (!A.lauf(an)) an = A.alle()[0]?.wer || an; laut = A.lauf(an)?.nr || 0; zeig(an); gross(false);
    },
    stopp() { ruhe(); X.drop(); ab?.(); ab = null; removeEventListener('keydown', taste); schirm?.weg(); schirm = null; D = null; },
    neu() { if (D && !rede && warte.length) los(); },
    anfang(neu) { sprich('nova', neu ? 'Guten Tag, wir sind schon bei der Arbeit. Tipp auf das Mikrofon und sag, was du brauchst.' : 'Schön, dass du da bist. Wir sind schon bei der Arbeit.', 'antwort'); },
  });
}
