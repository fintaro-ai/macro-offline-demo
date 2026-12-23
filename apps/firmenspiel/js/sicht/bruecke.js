// Kommandobrücke: links das laufende Macro als große Scheibe, daneben genau eine Karte mit dem, was als Nächstes auf dich wartet, unten in der Mitte KIRA.
// Mehr steht nicht auf dem Schirm. Kommt ohne 3D-Paket aus.
// Gelesen und geschrieben wird nur über V.S, V.G und V.arbeit. Hier gemerkt wird nur, was gerade zu sehen ist (D), und das verschwindet mit stopp().
{
  const $ = id => document.getElementById(id), S = V.S, G = V.G, A = V.arbeit, U = V.ui, T = V.talk, Z = V.stage, X = V.voice, el = V.el, ic = U.ic, body = document.body, ID = 'bruecke';
  const vor = id => (V.people[id]?.name || 'KIRA').split(' ')[0], haus = id => G.house(id), kopf = id => haus(id).head, klemm = (x, a, b) => Math.min(b, Math.max(a, x)), jetzt = () => performance.now();
  const handy = () => innerWidth <= 760, breit = () => innerWidth >= 1760 && innerHeight > 600, ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches, dunkel = () => document.documentElement.dataset.theme === 'dark' || !document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches;
  const knopf = (t, cls, f, i) => { const b = U.btn('', cls, e => { V.sfx.start(); f(e); }); if (i) b.append(ic(i)); if (t) b.append(el('span', '', t)); return b; }, name = (b, t) => { b.setAttribute('aria-label', t); return b; };
  const zahl = n => ['Nichts', 'Eine Sache', 'Zwei Dinge', 'Drei Dinge', 'Vier Dinge', 'Fünf Dinge', 'Sechs Dinge', 'Sieben Dinge', 'Acht Dinge'][n] || `${n} Dinge`, FRIST = 10000;
  let D = null; // alles, was zum laufenden Aufbau gehört: Elemente, Zeitgeber, Beobachter

  const spaeter = (ms, f) => { const d = D, t = setTimeout(() => { d.uhren.delete(t); if (D === d) f(); }, ms); d.uhren.add(t); return t; };
  const halt = t => { clearTimeout(t); D?.uhren.delete(t); };

  /* ------------------------------------------------------------------ Bereiche: ein Bogen aus Scheiben, eine steht vorn */
  const platz = id => V.reihe.indexOf(id), weit = (i, at) => { const n = V.reihe.length, h = Math.floor(n / 2); return ((i - at + h + n * 2) % n) - h; };
  const nachbar = k => V.reihe[(platz(D.h) + k + V.reihe.length) % V.reihe.length];
  // Alles an seinen Platz: k = 0 steht vorn, links davon negativ, rechts positiv
  const stelle = sofort => {
    const at = platz(D.h); D.root.style.setProperty('--h', haus(D.h).color);
    V.reihe.forEach((id, i) => { const k = weit(i, at), s = D.scheibe[id], b = s.b; b.classList.toggle('springt', !!sofort || Math.abs(+b.dataset.k - k) > 6); b.dataset.k = k; b.style.setProperty('--k', k); b.classList.toggle('weg', Math.abs(k) > 1); if (Math.abs(k) < 2) bildLaden(id); });
    if (sofort) requestAnimationFrame(() => D && D.root.querySelectorAll('.springt').forEach(e => e.classList.remove('springt')));
    D.pf.forEach((b, i) => { const n = haus(nachbar(i ? 1 : -1)).app; b.lastChild.textContent = n; name(b, `${i ? 'Weiter' : 'Zurück'} zu ${n}`); }); name(D.start, `Hier arbeiten: ${haus(D.h).app} im laufenden Macro öffnen`);
  };
  const bildLaden = id => { const s = D.scheibe[id]; if (s.da) return; s.da = true; const d = D; V.bild(V.shot(id)).then(u => { if (D !== d || !u) return; s.im.src = u; s.u = u; if (id === D.h) neu(); s.im.decode?.().catch(() => { }).then(() => s.b.classList.add('da')); }); };
  const bereich = (id, o = {}) => {
    const n = platz(id); if (!D || n < 0) return; const k = weit(n, platz(D.h)); if (!k) return; D.dreh = Math.sign(k); D.h = id; stelle(); V.sfx.tap(); D.root.classList.add('dreht'); halt(D.drehT); D.drehT = spaeter(460, () => D.root.classList.remove('dreht')); D.sagt.textContent = `${haus(id).app}, ${haus(id).name}`; neu();
    if (o.folgt) return; halt(D.folgeT); // Läuft Macro gerade frei, wechselt es mit. Ist ein Gespräch offen, geht es mit der neuen Person weiter.
    D.folgeT = spaeter(220, () => { if (frei()) { D.macro = id; Z.frei(id); } else if (!Z.open && U.view === 'talk' && T.at && T.at !== id && haus(T.at)) T.open(id); });
  };
  const frei = () => Z.open && $('stage').classList.contains('frei');
  const arbeite = (id = D.h) => { if (id !== D.h) bereich(id, { folgt: true }); D.macro = id; D.auf = 1; Z.frei(id); };

  /* ------------------------------------------------------------------ Wer wartet auf mich: dieselben Dinge, die auch die Leiste zählt */
  const posten = () => {
    const l = [], a = V.weg.an && V.weg.schritt, p = x => l.push({ ...x, wer: x.wer || vor(x.von) });
    if (a) p({ key: `s-${S.kap}-${S.weg}`, art: 'auftrag', w: 55, von: kopf(a.haus), haus: a.haus, was: `Dein Auftrag, ${S.weg + 1} von ${V.auftrag.length}`, titel: a.titel, text: a.sagt });
    for (const id of Object.keys(V.game.orders)) if (id !== a?.haus) { const o = V.game.orders[id]; p({ key: 'b-' + id, art: 'bitte', w: 40, o, von: kopf(id), haus: id, was: haus(id).app, titel: o.f?.name || 'Eine Bitte an dich', text: o.text }); }
    for (const e of V.runde.offen) p({ key: 'e-' + e.id, art: 'runde', w: e.risiko === 3 ? 100 : e.risiko === 2 ? 60 : 30, e, von: e.von, haus: e.haus, was: e.risiko === 3 ? 'Bitte genau ansehen' : V.arten[e.art] || '', titel: e.titel, text: e.text, heikel: e.risiko === 3 });
    for (const k of S.agents) { const r = V.game.run(k); if (r.st === 'block' && r.ask) p({ key: 'a-' + k.id, art: 'frage', w: 80, a: k, ask: r.ask, haus: k.house, wer: k.name, was: 'KI-Kollege', titel: r.ask.t, text: r.ask.d }); }
    for (const f of A.fragen()) p({ key: 'k-' + f.wer, art: 'ki', w: f.vonDir ? 120 : 45, ki: f.wer, wer: A.von(f.wer).name, farbe: A.von(f.wer).farbe, was: f.r.titel, titel: f.r.frag.text });
    for (const z of V.alarm.offen()) p({ key: 't-' + z.nr, art: 'ticket', w: 50, z, von: !z.live && haus(z.haus) ? kopf(z.haus) : null, haus: z.haus, wer: z.live ? z.name : undefined, was: `Ticket ${z.nr}`, titel: V.alarm.satz(z) + '.', text: z.art === 'stumm' ? 'Ein kurzes Wort genügt, dann ist das Mikrofon wieder an.' : 'Ein kurzes Wort genügt, dann sehen wieder alle dasselbe.' });
    return l.filter(x => !D.schwebt.has(x.key)).sort((x, y) => (y.key === D.offen) - (x.key === D.offen) || y.w - x.w);
  };
  // Rückfragen und Tickets kennen in der Basis kein Zurück. Darum wird erst nach ein paar Sekunden wirklich entschieden, bis dahin geht „Rückgängig“.
  const schwebe = (key, tun) => { D.schwebt.set(key, { tun, t: spaeter(FRIST, () => lande(key)) }); }, lande = key => { const s = D.schwebt.get(key); if (!s) return; halt(s.t); D.schwebt.delete(key); s.tun(); };
  const naechste = () => { if (!D.folge) return; lande(D.folge.key); halt(D.folgeAus); D.folge = null; D.fokus = true; neu(); };
  const entscheide = (p, was) => {
    let f; if (D.folge) lande(D.folge.key);
    if (p.art === 'runde') { const r = V.runde.entscheide(p.e, was); if (!r) return; f = { gut: r.klug, folge: r.folge, grund: r.grund, zurueck: () => V.runde.zurueck(p.e), zeig: p.e.stand === 'da' && V.byId[p.e.zeig], plan: p.e.stand === 'da' ? '' : p.e.stand === 'bau' ? 'In Macro wird das gerade gebaut.' : 'In Macro ist das geplant.' }; }
    else if (p.art === 'frage') { const gut = (was === 'passt') === p.ask.ok; schwebe(p.key, () => V.game.decide(p.a, gut)); f = { gut, folge: was === 'passt' ? `${p.wer} macht das jetzt.` : `${p.wer} lässt es bleiben.`, grund: p.ask.why }; }
    else { schwebe(p.key, () => V.alarm.loese(p.z)); f = { gut: true, folge: 'Erledigt. Das Ticket ist zu.', grund: '' }; }
    D.folge = { ...f, key: p.key, p }; D.offen = ''; f.gut ? V.sfx.ok() : V.sfx.tap(); if (f.grund && X.active) X.say([['kira', f.grund]]);
    halt(D.folgeAus); const weg = () => { if (D.root.querySelector('.bk-folge:is(:hover,:focus-within)') && D.mal++ < 4) D.folgeAus = spaeter(4000, weg); else naechste(); }; D.mal = 0; D.folgeAus = spaeter(FRIST, weg); D.fokus = true; neu();
  };
  const zurueck = f => { const s = D.schwebt.get(f.key); if (s) { halt(s.t); D.schwebt.delete(f.key); } f.zurueck?.(); D.folge = null; D.offen = f.key; halt(D.folgeAus); V.sfx.tap(); neu(); };

  // Kritisches wird gehalten statt getippt. Ohne Halten (Vorleseprogramm) fragt der Knopf einmal nach.
  const halten = (b, f) => {
    let t = 0, ab = 0; const an = e => { if (e.type === 'keydown' && (e.key !== ' ' && e.key !== 'Enter' || e.repeat)) { if (e.repeat) e.preventDefault(); return; } if (e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); ab = jetzt(); b.classList.add('haelt'); clearTimeout(t); t = setTimeout(() => { ab = 0; b.classList.remove('haelt'); f(); }, 950); };
    const aus = e => { if (!ab) return; clearTimeout(t); ab = 0; b.classList.remove('haelt'); if (e.type !== 'blur') { b.classList.add('kurz'); setTimeout(() => b.classList.remove('kurz'), 1600); } };
    b.classList.add('halten'); for (const n of ['pointerdown', 'keydown']) b.addEventListener(n, an); for (const n of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) b.addEventListener(n, aus); b.oncontextmenu = e => e.preventDefault();
    b.onclick = e => { if (e.detail) return; if (b.dataset.sicher) return f(); b.dataset.sicher = 1; b.firstChild.textContent = 'Wirklich? Noch einmal'; }; return b;
  };

  /* ------------------------------------------------------------------ Die eine Karte */
  const kopfZeile = (bild, t, sub, mehr) => { const z = el('header', 'bk-kz'), x = el('div'); x.append(el('b', '', t)); if (sub) x.append(el('small', '', sub)); z.append(bild, x); if (mehr) z.append(knopf('Alle', 'btn alt bk-mehr', alle)); return z; };
  const zeichen = (i, c) => { const h = el('span', 'hi'); h.style.setProperty('--c', c); h.append(ic(i)); return h; }, paar = (...b) => { const r = el('div', 'janein' + (b.length < 2 ? ' eins' : '')); r.append(...b); return r; };
  const karte = p => {
    const k = el('article', 'bk-k wartend' + (p.heikel ? ' heikel' : '')), fragt = p.art === 'runde' || p.art === 'frage', w = (t, was, ja) => { const b = knopf(t, ja ? 'btn ja' : 'btn alt', () => entscheide(p, was)); return ja && p.heikel ? halten(b, () => entscheide(p, was)) : b; }, reden = ja => knopf(ja ? `${p.wer} ansprechen` : `Mit ${p.wer} reden`, ja ? 'btn ja' : 'btn alt', () => T.open(p.haus)); k.dataset.key = p.key;
    k.append(kopfZeile(p.von ? U.face(p.von) : zeichen(p.art === 'frage' ? 'bot' : 'alarm', haus(p.haus)?.color || '#4d4d52'), `${p.wer} ${fragt ? 'fragt dich' : 'braucht dich'}`, p.was, true), el('h2', '', p.titel)); if (p.text) { const t = el('p', 'wortlaut', p.text); t.tabIndex = 0; k.append(t); }
    if (p.art === 'runde') { k.append(paar(w('So nicht', 'aendern'), w('Passt', 'passt', 1))); if (p.heikel) k.append(el('p', 'bk-h', 'Zum Bestätigen „Passt“ gedrückt halten.')); if (V.runde.darfWeiter(p.e)) k.append(w(`An ${vor(p.e.an)} weitergeben`, 'weiter')); }
    else if (p.art === 'frage') k.append(paar(w('Ablehnen', 'aendern'), w('Freigeben', 'passt', 1)));
    else if (p.art === 'ticket') k.append(p.z.live ? paar(w('Passt so', 'passt', 1)) : paar(w('Passt so', 'passt'), reden(1)));
    else k.append(paar(reden(), knopf('Selbst machen', 'btn ja', () => p.art === 'auftrag' ? selbst() : V.game.play(p.o.f, p.haus)))); return k;
  };
  const folgeKarte = (f, n) => {
    const k = el('article', 'bk-k bk-folge' + (f.gut ? ' gut' : '')); k.tabIndex = -1; k.append(kopfZeile(zeichen(f.gut ? 'check' : 'stand', f.gut ? '#2c7d45' : '#6b6d76'), f.gut ? 'Gut entschieden' : 'Geht auch anders', f.p.titel), el('h2', '', f.folge)); if (f.grund) k.append(el('p', '', f.grund)); if (f.plan) k.append(el('p', 'bk-h', f.plan));
    k.append(paar(knopf('Rückgängig', 'btn alt', () => zurueck(f)), knopf(n ? 'Nächste Frage' : 'Fertig', 'btn ja', naechste))); if (f.zeig) k.append(knopf('So geht das in Macro', 'btn alt', () => { bereich(f.zeig.house, { folgt: true }); V.game.play(f.zeig); })); return k;
  };
  const leerKarte = () => { const k = el('article', 'bk-k'), t = V.kapitel[naechsterTag()]; k.append(kopfZeile(zeichen('check', '#2c7d45'), 'Niemand wartet auf dich.', `${V.weg.kap.tag} ist geschafft`), paar(knopf(`Weiter mit ${t.tag}`, 'btn ja', weiter))); return k; };
  // Fragt ein KI-Kollege, ist es dieselbe Fragekarte wie in jeder anderen Ansicht. Wer für dich arbeitet, kommt zuerst dran
  const kiKarte = id => { const k = el('article', 'bk-k'), z = kopfZeile(V.avatar.bau(id, { vor: 'licht' }), A.von(id).name, 'fragt dich', true); k.append(z, D.ki.fk.el); D.ki.karte = k; D.ki.sub = z.querySelector('small'); return k; };
  const kiWeg = () => { D.ki.seh?.disconnect(); D.ki.id = ''; D.ki.fk = D.ki.karte = null; };
  const kiSchau = p => { // Zuhören hält die KI-Kollegen am Arbeiten, darum nur, solange du ihnen etwas gegeben hast
    const l = A.alle().some(l => l.vonDir && l.phase !== 'fertig'), hin = p?.art === 'ki' ? p.ki : '', offen = () => D.ki.fk?.art || ''; if (l && !D.ki.ab) D.ki.ab = A.auf(() => D && neu()); else if (!l && D.ki.ab && !offen()) { D.ki.ab(); D.ki.ab = null; }
    if (D.ki.fk && !offen()) kiWeg(); if (hin && hin !== D.ki.id && !['ja', 'nein'].includes(offen())) { kiWeg(); D.ki.id = hin; D.ki.fk = A.frage(hin); D.ki.fk.el.hidden = !offen(); D.ki.seh = new MutationObserver(() => D && neu()); D.ki.seh.observe(D.ki.fk.el, { attributes: true, attributeFilter: ['data-art', 'hidden'] }); }
    return offen() === 'fragt' && hin !== D.ki.id ? '' : offen();
  };
  const wartet = () => {
    const l = posten(), p = l[0], ki = D.folge ? '' : kiSchau(p), sig = D.folge ? 'f' + D.folge.key : ki ? 'ki' + D.ki.id : p ? [p.key, p.titel, p.text].join('|') : 'leer' + S.kap; if (ki) { const k = D.ki.karte || kiKarte(D.ki.id); k.classList.toggle('wartend', ki === 'fragt'); D.ki.sub.textContent = ki === 'fragt' ? 'fragt dich' : A.von(D.ki.id).macht; }
    const liste = l.map(p => p.key).join(); if (liste !== D.sig.liste) { D.sig.liste = liste; D.alle?.(); } zaehl(l.length); D.sag.classList.toggle('ruht', !ki && !D.folge && p?.haus === D.h && !!p.von); // Steht dieselbe Person schon auf der Karte, sagt sie es nicht zweimal
    if (sig === D.sig.karte) return; D.sig.karte = sig; const hatte = D.platz.contains(document.activeElement) || D.fokus; D.fokus = false; D.platz.replaceChildren(D.folge ? folgeKarte(D.folge, l.length) : ki ? D.ki.karte : p ? karte(p) : leerKarte()); zaehl(l.length);
    if (hatte && !U.view) { const k = D.platz.firstChild; k.tabIndex = -1; k.focus({ preventScroll: true }); }
  };
  // Kommt nebenbei etwas dazu, ändert sich nur die Zahl. Die Karte unter dem Finger bleibt, wie sie ist
  const zaehl = n => { const b = D.platz.querySelector('.bk-mehr'); if (!b) return; b.hidden = n < 2; const t = `Alle (${n})`; if (b.textContent !== t) { b.firstChild.textContent = t; name(b, `Alle ansehen, ${n} warten auf dich`); } };
  // Alle auf einmal: Ein Tipp legt die Sache auf den Platz. Darunter, was heute schon entschieden ist
  const alle = () => U.open('warten', '#3b7fd0', b => {
    const l = el('div', 'list'), rest = el('div', 'list bk-alt'), hol = k => { D.folge && lande(D.folge.key); D.folge = null; D.offen = k; if (D.ki.fk?.art !== 'fragt') kiWeg(); U.close(); if (Z.open && !breit()) Z.close(); neu(); };
    const mal = () => { const p = posten(), done = V.runde.liste.filter(e => V.runde.los(e) && D.folge?.key !== 'e-' + e.id); l.replaceChildren(...(p.length ? p.map(p => { const r = U.btn('', 'ag', () => { V.sfx.tap(); hol(p.key); }), x = el('span'); x.append(el('b', '', p.titel), el('span', 's', `${p.wer} · ${p.was}`)); r.append(p.von ? U.face(p.von) : zeichen(p.art === 'frage' || p.ki ? 'bot' : 'alarm', p.farbe || haus(p.haus)?.color || '#4d4d52'), x, el('span')); return r; }) : [el('p', 'quote', 'Niemand wartet auf dich.')]));
      rest.replaceChildren(...(done.length ? [el('h3', '', 'Heute schon entschieden')] : []), ...done.map(e => { const r = el('div', 'bk-az'), t = el('span'); t.append(el('b', '', e.titel), el('small', '', e[V.runde.los(e)] || '')); r.append(t, U.btn('Rückgängig', 'btn alt', () => { V.runde.zurueck(e); hol('e-' + e.id); })); return r; })); };
    D.alle = mal; b.append(l, rest); mal();
  }, { title: 'Wartet auf dich', sub: 'Tipp an, was du zuerst klären willst', leave: () => { if (D) D.alle = null; } });

  /* ------------------------------------------------------------------ KIRA: Was du ins Feld schreibst */
  const kiraSagt = (t, laut) => { if (laut && X.active) X.say([['kira', t]]); U.toast(t); };
  const WORT = { post: 'e-mail|email|mails?|post|posteingang', halle: 'chats?|nachrichten', funk: 'anrufe?|telefon|besprechung(en)?', uhr: 'kalender|termine?', werk: 'aufgaben?|projekte?', halla: 'agenten|ki-?personal', markt: 'kunden?|vertrieb|kundenliste', schreib: 'drive|dateien|dokumente?|marketing', wurzel: 'wissen|firmenwissen', tor: 'passw(ö|oe)rter|passwort|tresor|zug(ä|ae)nge|sicherheit', werft: 'apps?|entwicklung', geld: 'finanzen|buchhaltung|belege?', kraft: 'einstellungen|technik' };
  // Offensichtliche Wünsche steuern die Brücke direkt, alles andere beantwortet KIRA im Gespräch
  const befehl = roh => {
    const t = roh.toLowerCase().replace(/[.!„“",]/g, ' ').replace(/\s+/g, ' ').trim(), kurz = t.split(' ').length <= 6 && !/\?|\b(wie|was|warum|wieso|wo|wer|welche[rs]?|wann|ob|kann|kannst)\b/.test(t);
    if (/^(was|wer) wartet|^was ist (los|offen)|wartet auf mich/.test(t)) { const n = posten().length; n ? alle() : kiraSagt('Gerade wartet niemand auf dich.', true); return true; } if (!kurz) return false;
    if (/^(weiter|los|mach weiter|n(ä|ae)chster (schritt|tag)|auftrag|weiter im auftrag|weiter mit .*)$/.test(t)) { weiter(); return true; }
    if (/^(zur(ü|ue)ck|schlie(ß|ss)en?|schlie(ß|ss)e? macro|(zur )?(ü|ue)bersicht|fertig)$/.test(t)) { U.close(); Z.close(); return true; }
    if (/ki-? ?kolleg/.test(t)) { /einstell|neue/.test(t) ? U.hire(D.h) : U.team(); return true; }
    const rest = t.replace(/^(bitte |kira )*/, '').replace(/^((ö|oe)ffnen?|zeige?( mir)?|geh(e)?( zu[mr]?)?|wechs(le|eln?)( zu[mr]?)?|start(e)?|bring mich zu[mr]?|zu[mr]?|mach|ich (will|m(ö|oe)chte) zu[mr]?)\s+/, '').replace(/^(den|die|das|der|meinen?|unsere?n?|mal)\s+/, '').replace(/\s+(bitte|(ö|oe)ffnen|auf|zeigen|an)$/g, '').trim();
    const id = V.reihe.find(h => new RegExp(`^(${WORT[h]}|${haus(h).app.toLowerCase()}|${haus(h).name.toLowerCase().replace(/[^a-zäöüß &-]/g, '')})$`).test(rest)); if (id) { kiraSagt(`${haus(id).app} ist offen.`, true); U.close(); arbeite(id); return true; }
    const pid = Object.keys(V.people).find(p => V.people[p].name.toLowerCase().split(' ')[0] === rest.replace(/^(mit|rede mit|sprich mit|frag)\s+/, '')); const h = V.houses.find(h => h.head === pid); if (h) { T.open(h.id); return true; } return false;
  };
  // Steht eine Frage da, gilt ihr ein klares kurzes Ja oder Nein. Im Zweifel nie Ja: „Schick Jan die Liste“ ist ein neuer Wunsch und geht an KIRA
  const antwort = t => {
    const id = D.ki.fk?.art === 'fragt' ? D.ki.id : '', p = !id && !D.folge && !D.ki.fk?.art && posten()[0]; if (!id && !(p && (p.art === 'runde' || p.art === 'frage')) || t.split(/\s+/).length > 6) return false;
    if (!/^(ja|passt|okay|ok|nein|nö|nee|((noch|lieber|so|bitte) )?nicht|stopp|abschicken|eintragen|freigeben)(?![a-zäöüß])|^(schick|mach|trag|sende?|gib|lass)\s.*\snicht(?![a-zäöüß])/i.test(t)) return false; const j = A.jaNein(t);
    if (j === null || j && p?.heikel) kiraSagt(j ? 'Drück dafür „Passt“ einen Moment lang.' : 'Tipp bitte auf eine der beiden Antworten.', true); else if (id) A.antworte(id, j); else entscheide(p, j ? 'passt' : 'aendern'); return true;
  };
  const frag = t => { t = t.trim(); if (!t) return D.ein.focus(); D.ein.value = ''; if (antwort(t) || befehl(t)) return; T.open('server', { quiet: true }); T.ask(t); };

  /* ------------------------------------------------------------------ Der Tag */
  // Die Entscheidungen gehören zum selben Tag wie der Auftrag. Ist der Auftrag einen Tag weiter, ziehen sie nach.
  const angleichen = () => { for (let i = 0; i < V.runden.length && V.runde.tag !== S.kap % V.runden.length; i++) V.runde.naechsterTag(); };
  const naechsterTag = () => V.weg.kapNeu >= 0 ? V.weg.kapNeu : (S.kap + 1) % V.kapitel.length;
  const selbst = () => { const f = V.weg.fn(); f ? V.game.play(f) : V.weg.hin(); };
  const weiter = () => {
    // Läuft der Schritt gerade, hilft derselbe Befehl weiter: Zuerst zeigt er die Stelle, dann übernimmt die Person den Handgriff
    const hilf = Z.open && !frei() && !$('stage').querySelector('.done2') && $('stage').querySelector('.foot .btn'); if (hilf) return hilf.click(); if (V.weg.an) return selbst();
    U.close(); Z.close(); V.weg.neu(naechsterTag()); D.kap = S.kap; angleichen(); bereich(V.weg.schritt.haus, { folgt: true }); neu(); kiraSagt(`${V.weg.kap.tag}: ${V.weg.kap.satz}.`, true);
  };
  const woche = () => U.open('woche', '#3b7fd0', b => {
    b.append(el('p', '', 'Jeder Tag hat vier Schritte. Jeden machst du selbst im laufenden Macro.')); V.kapitel.forEach((k, i) => {
      const an = i === S.kap && V.weg.an, da = !!S.kapFertig[k.id], w = el('section', 'bk-tag' + (an ? ' an' : '') + (da ? ' da' : '')), o = el('ol'); w.append(el('small', '', da && !an ? `${k.tag}, geschafft` : an ? `${k.tag}, heute` : k.tag), el('h3', '', k.titel), el('p', '', k.satz)); k.schritte.forEach((s, j) => { const l = el('li', an && j < S.weg || da && !an ? 'on' : an && j === S.weg ? 'jetzt' : ''); l.append(ic(s.haus), el('span', '', s.titel)); o.append(l); }); w.append(o, knopf(an ? 'Weiter' : da ? 'Noch einmal' : 'Diesen Tag beginnen', 'btn' + (an ? '' : ' alt'), () => { if (!an) { V.weg.neu(i); D.kap = S.kap; angleichen(); } U.close(); weiter(); })); b.append(w);
    });
  }, { title: 'Deine Woche', sub: 'Montag bis Freitag, vier Schritte je Tag' });

  /* ------------------------------------------------------------------ Nachziehen: nur, was sich wirklich geändert hat */
  // Unter der Scheibe: wer hier arbeitet und was er sagt
  const satz = () => {
    const id = D.h, h = haus(id), p = h.head, o = !(V.weg.an && V.weg.schritt.haus === id) && V.game.orders[id], z = V.alarm.offen().find(z => !z.live && z.haus === id), sig = [id, o?.text, z?.nr, V.firmen?.an, S.met[p]].join('|'); if (sig === D.sig.sag) return; D.sig.sag = sig;
    const t = el('div'); t.append(el('b', '', V.people[p].name), el('p', '', z ? z.art === 'stumm' ? 'Mein Mikrofon ist gerade aus. Sprich mich kurz an.' : 'Ihr seht meinen Bildschirm gerade nicht. Sprich mich kurz an.' : o ? o.text : S.met[p] ? h.jetzt : h.greet)); D.sag.replaceChildren(U.face(p), t, knopf(`Mit ${vor(p)} reden`, 'btn alt', () => T.open(id)));
  };
  const zeichne = () => {
    if (!D) return; D.soll = 0; if (D.kap !== S.kap) { D.kap = S.kap; angleichen(); } if (T.at !== D.at) { D.at = T.at; if (haus(T.at) && T.at !== D.h) { const id = T.at; bereich(id, { folgt: true }); if (frei() && D.macro !== id) { D.macro = id; Z.frei(id); } else if (Z.open && !frei()) Z.close(); } }
    lage(); const w = V.weg.an ? `${V.weg.kap.tag}, Schritt ${S.weg + 1} von ${V.auftrag.length}` : `${V.weg.kap.tag} ist geschafft`; if (D.woche.lastChild.textContent !== w) { D.woche.lastChild.textContent = w; name(D.woche, `${w}. Deine Woche ansehen`); } satz(); wartet();
  };
  const neu = () => { if (D && !D.soll) D.soll = requestAnimationFrame(zeichne); };
  // Wo liegt was: überblicken, in Macro arbeiten, daneben ein Gespräch oder die Karte
  const lage = () => {
    const an = Z.open, r = D.root.classList, c = an ? $('stage').style.getPropertyValue('--h').trim() : ''; if (c !== D.stF) { D.stF = c; const h = V.houses.filter(h => h.color === c); if (h.length === 1 && h[0].id !== D.h) bereich(h[0].id, { folgt: true }); if (h.length === 1) D.macro = h[0].id; }
    if (!an) D.blatt = false; r.toggle('arbeit', an); r.toggle('spricht', !!U.view); r.toggle('redet', !!T.at && !an); body.classList.toggle('bk-blatt', an && !!U.view && D.blatt); body.classList.toggle('bk-seite', an && !U.view && breit()); const u = D.scheibe[D.h].u; if (u !== D.bildAlt) { D.bildAlt = u; body.style.setProperty('--bk-bild', u ? `url("${u}")` : 'none'); } const s = body.className; if (s !== D.lageAlt) { D.lageAlt = s; Z.fit(); } };

  /* ------------------------------------------------------------------ Aufbau */
  const baue = host => {
    const ab = new AbortController(), sig = { signal: ab.signal }, root = el('div', 'bk'), start = V.weg.an ? V.weg.schritt.haus : V.reihe[0]; D = { root, ab, h: start, at: T.at, kap: S.kap, uhren: new Set(), beob: [], sig: {}, scheibe: {}, schwebt: new Map(), offen: '', folge: null, ki: {}, takt: 0, dreh: 0, phase: 'zu' };
    // Kopf: wo du bist, darunter der Tag
    const kp = el('header', 'bk-kopf'); D.woche = knopf(' ', 'bk-woche', woche); kp.append(el('h1', '', 'Kommandobrücke'), D.woche);
    // Mitte: Bogen aus Scheiben, darunter die Person dazu
    const mi = el('section', 'bk-mitte'), ring = D.ring = el('div', 'bk-ring'), wand = el('div', 'bk-wand'); mi.setAttribute('aria-label', 'Bereiche von Macro'); for (const id of V.reihe) { const h = haus(id), b = el('div', 'bk-s'), im = el('img'), k = el('span', 'bk-sn'), bi = el('span', 'bk-bi'); im.alt = ''; im.draggable = false; k.append(ic(id), el('b', '', h.app)); bi.append(im); b.append(k, bi); b.dataset.k = 0; b.style.setProperty('--c', h.color); b.setAttribute('aria-hidden', 'true'); ring.append(b); D.scheibe[id] = { b, im }; }
    D.start = knopf('Hier arbeiten', 'btn alt bk-start', () => arbeite()); D.sag = el('div', 'bk-sag'); D.pf = [-1, 1].map(k => knopf(' ', 'bk-pf ' + (k < 0 ? 'l' : 'r'), () => bereich(nachbar(k)), 'hoch')); wand.append(ring); mi.append(D.pf[0], wand, D.start, D.pf[1], D.sag);
    // Der Platz für die eine Karte
    D.platz = el('section', 'bk-platz'); D.platz.setAttribute('aria-label', 'Wartet auf dich');
    // Unten: Feld und KIRA. Am Handy übernimmt das die Leiste, die jede Ansicht hat
    const fuss = el('footer', 'bk-fuss'), f = el('form', 'bk-f'), ein = D.ein = el('input'), go = el('button', 'bk-los'), reihe = el('div', 'fuss-kira'); ein.type = 'text'; ein.id = 'bk-ein'; ein.maxLength = 300; ein.autocomplete = 'off'; ein.enterKeyHint = 'send'; ein.placeholder = 'Was soll KIRA tun?'; name(ein, 'KIRA sagen, was du brauchst'); go.type = 'submit'; go.append(ic('pfeil')); name(go, 'Senden'); f.append(ein, go); f.onsubmit = e => { e.preventDefault(); V.sfx.start(); frag(ein.value); };
    reihe.append(knopf('Bereiche', 'fuss-b links bk-ber', () => V.leiste.mehr(), 'hoch'), V.rede.knopf({ text: 'Reden' })); fuss.append(f, reihe);
    D.sagt = el('p', 'sr'); D.sagt.setAttribute('aria-live', 'polite'); root.append(el('div', 'bk-raum'), kp, mi, D.platz, fuss, D.sagt); host.replaceChildren(root); $('stage').setAttribute('aria-modal', 'false');

    /* Ziehen und Wischen: die Scheiben folgen dem Finger, ab einem Fünftel springt der Bogen weiter */
    let zug = null, rad = 0; ring.addEventListener('pointerdown', e => { if (e.button) return; zug = { x: e.clientX, y: e.clientY, id: e.pointerId, d: 0, an: false }; }, sig);
    ring.addEventListener('pointermove', e => { if (!zug || e.pointerId !== zug.id) return; const dx = e.clientX - zug.x; if (!zug.an) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - zug.y)) return; zug.an = true; ring.setPointerCapture(zug.id); root.classList.add('zieht'); } zug.d = klemm(dx / (D.scheibe[D.h].b.offsetWidth || 400), -1, 1); ring.style.setProperty('--zug', zug.d); }, sig);
    const los = e => { if (!zug || e.pointerId !== zug.id) return; const z = zug; zug = null; if (z.an) { root.classList.remove('zieht'); ring.style.setProperty('--zug', 0); D.zugAus = jetzt(); if (e.type === 'pointerup' && Math.abs(z.d) > .16) bereich(nachbar(z.d > 0 ? -1 : 1)); } }; ring.addEventListener('pointerup', los, sig); ring.addEventListener('pointercancel', los, sig);
    ring.addEventListener('click', e => { if (jetzt() - (D.zugAus || -999) < 250) return; const s = e.target.closest('.bk-s'); if (!s) return; V.sfx.start(); const k = +s.dataset.k; k ? bereich(nachbar(k)) : arbeite(); }, sig);
    root.addEventListener('wheel', e => { if (Z.open || Math.abs(e.deltaX) < 24 || Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.5 || jetzt() < rad) return; rad = jetzt() + 520; bereich(nachbar(e.deltaX > 0 ? 1 : -1)); }, { ...sig, passive: true });
    D.start.addEventListener('pointerenter', () => V.live?.vor(), sig);
    // Tastatur: Pfeile wechseln den Bereich, Schrägstrich führt ins Feld, Esc schließt zuerst, was neben Macro offen ist
    addEventListener('keydown', e => {
      if (body.classList.contains('title') || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return; const tippt = e.target.closest?.('input,textarea,select,[contenteditable]');
      if (e.key === 'Escape') { if (Z.open && body.classList.contains('bk-blatt')) { e.preventDefault(); return U.close(); } return; }
      if (tippt || e.target.closest?.('#sheet')) return; if (e.key === '/' && ein.offsetParent) { e.preventDefault(); ein.focus(); return; } const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!k || Z.open && !frei()) return; e.preventDefault(); bereich(nachbar(k));
    }, { ...sig, capture: true });
    // „Start“ in der Leiste führt auch aus Macro zurück zum Überblick
    $('leiste').addEventListener('click', e => { if (Z.open && e.target.closest('#l-start,#l-uebersicht')) Z.close(); }, sig);
    const farbe = () => root.classList.toggle('dunkel', dunkel()); farbe(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', farbe, sig); addEventListener('resize', neu, sig);
    const m1 = new MutationObserver(farbe), m2 = new MutationObserver(neu), m3 = new MutationObserver(() => { if (Z.open) D.blatt = true; neu(); }); m1.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); m2.observe($('stage'), { attributes: true, attributeFilter: ['hidden', 'class'] }); m3.observe($('sheet'), { childList: true, attributes: true, attributeFilter: ['hidden'] }); D.beob.push(m1, m2, m3);
    stelle(true); zeichne();
  };

  // Zuhörer der Basis kennen kein Abmelden. Darum einmal für immer anmelden und nur handeln, wenn die Brücke steht.
  G.on('entschieden', () => D && neu()).on('punkte', () => D && neu());

  V.sicht.reg({
    id: ID, name: 'Kommandobrücke', satz: 'Macro groß in der Mitte, daneben immer die nächste Sache für dich.', bild: 'img/sicht/bruecke.webp', welt: false,
    start(host) { baue(host); if (!body.classList.contains('title')) spaeter(2500, () => V.live?.vor()); },
    stopp() { if (!D) return; for (const k of [...D.schwebt.keys()]) lande(k); const d = D; D = null; d.ki.ab?.(); d.ki.seh?.disconnect(); d.ab.abort(); cancelAnimationFrame(d.soll); for (const t of d.uhren) clearTimeout(t); for (const b of d.beob) b.disconnect(); body.classList.remove('bk-blatt', 'bk-seite'); body.style.removeProperty('--bk-bild'); $('stage').setAttribute('aria-modal', 'true'); },
    neu, zeige: id => bereich(id),
    tick(d) {
      if (!D) return; if ((D.takt -= d) < 0) { D.takt = .5; if (posten().map(p => p.key).join() !== D.sig.liste || !D.ki.fk && A.alle().some(l => l.vonDir && l.phase !== 'fertig')) neu(); }
      // Sobald das laufende Macro aufgeht, kommt es aus der Tiefe nach vorn oder dreht sich von der Seite herein
      const p = V.Live?.phase; if (p === D.phase) return; const alt = D.phase; D.phase = p; if (p !== 'hin' || ruhig() || handy() || !V.Live.rahmen?.animate) return; const s = alt === 'zu' && D.auf ? 0 : D.dreh; D.auf = 0;
      V.Live.rahmen.animate([{ transform: s ? `perspective(1500px) translateX(${s * 34}%) rotateY(${s * -30}deg) scale(.86)` : 'perspective(1500px) translateY(2%) scale(.72)', opacity: 0 }, { opacity: 1, offset: .55 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.85,.25,1)' });
    },
    anfang(erstesMal) { if (!D) return; spaeter(2500, () => V.live?.vor()); const n = posten().length; if (X.active) X.say([['kira', erstesMal ? 'Links ist Macro. Daneben steht, wer dich als Nächstes braucht.' : n ? `Willkommen zurück. ${zahl(n)} ${n === 1 ? 'wartet' : 'warten'} auf dich.` : 'Willkommen zurück. Niemand wartet auf dich.']]); },
  });
}
