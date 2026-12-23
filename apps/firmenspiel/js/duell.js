// Live-Duell: zwei bis vier Leute mit offener Seite lösen gleichzeitig dieselben fünf Funktionen. Allein spielt man gegen Nova, die KI-Kollegin.
// Verbindung: Jede Seite teilt laufend ihren ganzen Stand mit (room.presence). Es gibt keine einzelnen Ereignisse, eine verlorene Nachricht macht also nichts kaputt.
// Zeit: Jede Seite misst ihre eigene Zeit ab dem eigenen Startsignal, unterschiedliche Uhren und Leitungen zählen damit nicht.
// Alles, was von anderen kommt, wird in lies(), liesStatus() und liesPunkt() geprüft und begrenzt und nur als Text gezeigt. In den Raum geht nie ein Name.
// Auch ohne Duell: Alle mit offener Seite sehen die Zeiger der anderen in der Stadt, und jede Person kann ihren Status selbst angeben (V.duell.status).
{
  const S = V.S, G = V.G, U = V.ui, Z = V.stage, el = V.el, ic = U.ic, btn = U.btn, $ = id => document.getElementById(id), body = document.body, wait = ms => new Promise(r => setTimeout(r, ms));
  const AUFGABEN = 5, MAX = 4, LIMIT = 300e3, STRAFE = 3e3, RUFZEIT = 45e3, WEGZEIT = 12e3, LADEZEIT = 30e3, SIEG = 15;
  // Nova rechnet mit Zeiten, wie Menschen sie brauchen: Satz lesen, Stelle suchen, klicken. k streckt Lesen und Suchen, p ist die Chance auf einen Fehlklick.
  const STARK = [{ name: 'Gemütlich', k: 1.6, p: .16 }, { name: 'Flott', k: 1, p: .09 }, { name: 'Schnell', k: .6, p: .04 }];
  const SPRUCH = ['Viel Glück!', 'Stark!', 'Ups', 'Gleich hab ich dich', 'Gut gespielt'], FARBE = ['#2f6fae', '#a4570a', '#1f7a5a', '#8a3f86', '#b3303f', '#4757b8', '#5a681f', '#7a4a2e'];
  const NOVA = { start: ['Viel Glück! Ich spiele mit, als KI.', 'Bereit. Lies in Ruhe, dann klick.'], antwort: ['Danke, dir auch.', 'Ich bleibe dran.', 'Das wird knapp.', 'Schön gesagt. Weiter geht es.'], fertig: ['Fertig. Du schaffst das auch.', 'Ich bin durch. Mach in Ruhe weiter.'] };

  /* ---------- Raum und eigener Stand ---------- */
  let room, user, verbunden = false, leute = [], namen = Object.create(null), gastNr = new Map(), wirt = '', rufAb = 0, erledigt = new Set(), stumm = new Map(), staerke = 1; // room: undefined = wird verbunden, null = gibt es hier nicht
  const frei = () => ({ v: 1, ph: 'frei', id: '', an: [], mit: [], f: [], nein: ich?.nein || [], a: 0, s: 0, m: 0, ms: 0, c: ich?.c || [], n: ich?.n || 0 }); let ich; ich = frei();
  const teile = o => { if (room) Promise.resolve(room.presence(o)).catch(() => { /* der nächste Stand enthält alles noch einmal */ }); }, sende = () => teile({ duell: { ...ich } });
  const setze = o => { Object.assign(ich, o); sende(); lobbyNeu(); };

  // Fremder Stand: nur bekannte Felder, nur einfache Werte, alles begrenzt
  const PH = ['frei', 'ruf', 'dabei', 'laden', 'bereit', 'spiel', 'fertig', 'auf'], zahl = (x, hi) => Number.isFinite(x) ? Math.min(hi, Math.max(0, Math.round(x))) : 0, text = (x, n) => typeof x === 'string' ? x.slice(0, 400).replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '', texte = (x, n, m) => (Array.isArray(x) ? x.slice(0, 12) : []).filter(y => typeof y === 'string' && y.length <= m).slice(0, n);
  let gelesen = new Map(); const einmal = (neu, k, x, f) => { const j = JSON.stringify(x) || '', alt = gelesen.get(k), e = alt && alt[0] === j ? alt : [j, f(x && typeof x === 'object' ? x : null)]; neu.set(k, e); return e[1]; }; // unveränderte Teile nicht bei jeder Zeigerbewegung neu prüfen
  const liesStatus = s => ({ ort: typeof s?.ort === 'string' && V.houses.some(h => h.id === s.ort) ? s.ort : '', tut: s?.tut === 'arbeitet' ? 'arbeitet' : 'schaut', mikro: s?.mikro !== false, schirm: s?.schirm !== false });
  const liesPunkt = z => z && ['x', 'y', 'z'].every(k => Number.isFinite(z[k]) && Math.abs(z[k]) <= 500) ? { x: z.x, y: z.y, z: z.z, n: zahl(z.n, 1e9), tipp: z.t === 1 } : null;
  const lies = d => { if (!d || typeof d !== 'object') d = {}; return { ph: PH.includes(d.ph) ? d.ph : 'frei', id: text(d.id, 24), an: texte(d.an, MAX - 1, 160), mit: texte(d.mit, MAX, 160), f: texte(d.f, AUFGABEN, 80), nein: texte(d.nein, 6, 24), a: zahl(d.a, AUFGABEN), s: zahl(d.s, 20), m: zahl(d.m, 99), ms: zahl(d.ms, LIMIT), c: (Array.isArray(d.c) ? d.c.slice(-4) : []).filter(Array.isArray).map(x => [zahl(x[0], 1e6), text(x[1], 80)]).filter(x => x[1]) }; };
  const eigen = () => leute.find(p => p.selbst)?.peer || '', andere = () => leute.filter(p => !p.selbst), jetzt = () => performance.now(), rnd = a => a[Math.random() * a.length | 0], uhr = ms => { const s = Math.floor(ms / 1000); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; }, genau = ms => `${ms / 60000 | 0}:${(ms % 60000 / 1000).toFixed(1).padStart(4, '0').replace('.', ',')}`, fehler = n => n === 1 ? '1 Fehlklick' : `${n} Fehlklicks`;
  const nameVon = p => { if (p.selbst) return 'Du'; if (p.meins) return 'Du, zweites Fenster'; const n = text(namen[p.by], 60); if (n) return n; if (!gastNr.has(p.peer)) gastNr.set(p.peer, gastNr.size + 1); return `Gast ${gastNr.get(p.peer)}`; }, kurz = n => n.split(/[ ,]/)[0] === 'Gast' ? n : n.split(/[ ,]/)[0];

  const neuePeers = e => {
    const g = new Map(); leute = (Array.isArray(e?.peers) ? e.peers : []).filter(p => p && typeof p.peer === 'string' && p.kind !== 'agent').slice(0, 60).map(p => ({ peer: p.peer, by: typeof p.by === 'string' ? p.by : '', selbst: p.sameTab === true, meins: p.isMe === true, d: einmal(g, p.peer + ' d', p.presence?.duell, lies), st: einmal(g, p.peer + ' s', p.presence?.status, liesStatus), z: einmal(g, p.peer + ' z', p.presence?.zeiger, liesPunkt) })); gelesen = g;
    zeigerNeu(); const k = leute.map(p => [p.peer, p.by, p.selbst, p.d, p.st]), gleich = k.length === stand0.length && k.every((x, i) => x.every((y, j) => y === stand0[i][j])); stand0 = k; if (gleich) return; // nur ein Zeiger hat sich bewegt
    namenHolen(); pruefe(); lobbyNeu(); leuteMelden();
  };
  let stand0 = []; const namenHolen = () => { const ids = [...new Set(leute.map(p => p.by).filter(b => b && !Object.hasOwn(namen, b)))]; if (!user || !ids.length) return; ids.forEach(b => { namen[b] = ''; }); Promise.resolve(user.profiles(ids)).then(ps => { ids.forEach(b => { namen[b] = ps?.[b]?.name || ''; }); benenne(); zeigerNamen(); lobbyNeu(); leuteMelden(); }).catch(() => { }); };

  /* ---------- Wer da ist und was jede Person selbst über sich angibt ---------- */
  const farben = new Map(), farbeVon = peer => { if (!farben.has(peer)) { let i = (saat(peer) >>> 0) % FARBE.length; const weg = new Set(leute.map(p => farben.get(p.peer))); for (let k = 0; k < FARBE.length && weg.has(FARBE[i]); k++) i = (i + 1) % FARBE.length; farben.set(peer, FARBE[i]); } return farben.get(peer); };
  const horcht = new Set(), liste = () => andere().map(p => ({ id: p.peer, name: nameVon(p), farbe: farbeVon(p.peer), ...p.st })); let zuletzt = '[]', mein = liesStatus(null);
  const leuteMelden = () => { const l = liste(), k = JSON.stringify(l); if (k === zuletzt) return; zuletzt = k; for (const f of [...horcht]) try { f(l); } catch (e) { console.error(e); } };
  const on = (was, f) => { if (was !== 'leute' || typeof f !== 'function') return () => { }; horcht.add(f); return () => horcht.delete(f); };
  const status = o => { if (o && typeof o === 'object') { const neu = liesStatus({ ...mein, ...o }); if (JSON.stringify(neu) !== JSON.stringify(mein)) { mein = neu; teile({ status: { ...mein } }); } } return { ...mein }; };

  // Den eigenen Stand mit dem der anderen abgleichen. Läuft bei jeder Änderung und zusätzlich im Sekundentakt.
  const pruefe = () => {
    const me = eigen(), t = jetzt();
    if (ich.ph === 'ruf') {
      const gegen = andere().find(p => p.d.ph === 'ruf' && p.d.an.includes(me) && ich.an.includes(p.peer)); if (gegen && gegen.peer < me) return zusagen(gegen); // beide haben sich gleichzeitig gefordert
      const st = ich.an.map(rufStand), da = ich.an.filter((_, i) => st[i] === 'dabei'); if (!st.includes('offen') || t - rufAb > RUFZEIT) { if (da.length) return losgeht(da); setze(frei()); melde(st.includes('nein') ? 'Diesmal wurde abgelehnt. Nova hätte Zeit.' : 'Es kam keine Antwort. Nova hätte Zeit.'); }
    } else if (ich.ph === 'dabei') {
      const h = leute.find(p => p.peer === wirt); if (!h || h.d.id !== ich.id) { setze(frei()); mitteZu(); return melde('Die Herausforderung wurde zurückgezogen.'); }
      if (h.d.mit.includes(me)) return beginne(h.d.f, h.d.mit, h.d.id); if (h.d.mit.length) { setze(frei()); mitteZu(); melde('Diese Runde hat schon begonnen.'); }
    }
    if (R) runde(t); einladung();
  };
  const rufStand = peer => { const p = leute.find(q => q.peer === peer); return !p ? 'weg' : p.d.nein.includes(ich.id) ? 'nein' : p.d.ph === 'dabei' && p.d.id === ich.id ? 'dabei' : 'offen'; }, melde = t => U.toast(t);

  /* ---------- Aufgaben aus einem Startwert ---------- */
  const zufall = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, saat = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h | 0; };
  const spielbar = id => { const f = Object.hasOwn(V.byId, id) ? V.byId[id] : null, t = f && V.tour(f); return !!t && t.steps.length > 1 && t.steps.length < 7 && t.steps.every(s => s.img && s.box); };
  const misch = (l, r) => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };
  // Fünf Funktionen aus drei Abteilungen: abwechslungsreich, und trotzdem sind nur drei Bildpakete zu laden
  const auswahl = seed => { const r = zufall(saat(seed)), je = {}; for (const f of V.fns) if (spielbar(f.id)) (je[f.house] ||= []).push(f.id); const h = misch(Object.keys(je).filter(k => je[k].length > 1), r).slice(0, 3), l = h.flatMap((k, i) => misch(je[k], r).slice(0, i < 2 ? 2 : 1)); return misch(l, r).slice(0, AUFGABEN); };
  const schritte = f => f.map(id => V.tour(V.byId[id]).steps.length);
  const novaPlan = (f, st, seed) => { const r = zufall(saat(seed + 'nova')), l = []; let t = .4; f.forEach(id => { for (const s of V.tour(V.byId[id]).steps) { const kopf = (.8 + s.say.length / 30 + .6 + r() * 1.7) * st.k, hand = s.do === 'type' ? .9 : s.do === 'drag' ? 1.5 : s.do === 'right' ? .6 : .35; if (r() < st.p) { l.push([(t + kopf * .8) * 1e3, 'm']); t += .5 + 1.2 * st.k; } t += kopf + hand; l.push([t * 1e3, 's']); } t += .9; }); return l; };

  /* ---------- Lobby ---------- */
  let lobby = null;
  // Nur neu zeichnen, wenn sich etwas Sichtbares geändert hat, sonst verschwindet ein Knopf mitten im Klick
  const lobbyNeu = () => { if (!lobby?.isConnected) return; const k = JSON.stringify([room === undefined, !!room, verbunden, ich.ph, ich.an.map(rufStand), andere().map(p => [p.peer, nameVon(p), p.d.ph, p.st.tut, p.st.ort])]); if (k !== lobby.stand) { lobby.stand = k; lobbyMalen(); } };
  const lobbyMalen = () => {
    const l = [], st = { offen: 'Eingeladen', dabei: 'Ist dabei', nein: 'Hat abgelehnt', weg: 'Nicht mehr da' }, fokus = lobby.contains(document.activeElement) ? document.activeElement.id : '';
    l.push(el('h3', '', 'Gerade auf dieser Seite'));
    if (room === undefined) l.push(el('p', 'small', 'Ich schaue, wer da ist …')); else if (room === null) l.push(el('p', 'small', 'Live-Verbindungen gibt es nur, wenn die Seite auf claude.ai geöffnet ist und deine Anmeldung sie erlaubt. Gegen Nova geht es immer.'));
    else {
      const a = andere(), ul = el('ul', 'dl-leute'); if (!verbunden) l.push(el('p', 'small', 'Die Verbindung ist gerade unterbrochen, sie kommt von selbst zurück.'));
      a.forEach((p, i) => { const li = el('li'), tx = el('span', 'dl-wer'), n = nameVon(p), ruf = ich.ph === 'ruf' && ich.an.includes(p.peer), voll = ['laden', 'bereit', 'spiel', 'dabei'].includes(p.d.ph), s = ruf ? st[rufStand(p.peer)] : voll ? 'Spielt gerade' : p.d.ph === 'fertig' ? 'Hat gerade gespielt' : p.st.tut === 'arbeitet' ? `Arbeitet gerade${p.st.ort ? `, ${G.house(p.st.ort).name}` : ''}` : 'Bereit'; tx.append(el('b', '', n), el('small', '', s)); li.append(gesicht({ name: n, farbe: farbeVon(p.peer) }), tx); if (!ruf) { const b = btn(ich.ph === 'ruf' ? 'Dazuholen' : 'Herausfordern', 'btn mini', () => rufe([p.peer], true)); b.disabled = voll || ich.ph === 'ruf' && ich.an.length >= MAX - 1; b.id = 'dl-f' + i; b.setAttribute('aria-label', `${n} herausfordern`); li.append(b); } ul.append(li); });
      const frei4 = a.filter(p => !['laden', 'bereit', 'spiel', 'dabei'].includes(p.d.ph)).slice(0, MAX - 1); if (frei4.length > 1 && ich.ph !== 'ruf') { const b = btn(frei4.length === a.length ? 'Alle herausfordern' : `${frei4.length} Leute herausfordern`, 'btn', () => rufe(frei4.map(p => p.peer))); b.id = 'dl-alle'; l.push(ul, b); } else if (a.length) l.push(ul); else l.push(el('p', 'small', 'Außer dir ist gerade niemand hier.'));
      if (ich.ph === 'ruf') { const da = ich.an.filter(x => rufStand(x) === 'dabei').length, row = el('div', 'row'); if (da) { const b = btn(da === 1 ? 'Zu zweit starten' : `Zu ${['', '', 'dritt', 'viert'][da]} starten`, 'btn', () => losgeht(ich.an.filter(x => rufStand(x) === 'dabei'))); b.id = 'dl-los'; row.append(b); } const z = btn('Zurückziehen', 'btn alt', () => { setze(frei()); }); z.id = 'dl-zurueck'; row.append(z); l.push(row); }
      l.push(el('p', 'small', 'Mitspielen kann, wem du diese Seite auf claude.ai geteilt hast und wer sie jetzt offen hat. Bis zu vier Leute treten zugleich an.'));
    }
    lobby.replaceChildren(...l); if (fokus) $(fokus)?.focus({ preventScroll: true });
  };
  const open = () => {
    if (R && !R.aus) return; mitteZu(); if (Z.open) close0.call(Z);
    U.open('duell', '#2f6fae', b => {
      b.append(el('p', 'quote', `${AUFGABEN} Funktionen in der echten Macro-Oberfläche, für alle dieselben. Es gewinnt die kürzeste Zeit, jeder Fehlklick kostet ${STRAFE / 1e3} Sekunden.`)); lobby = el('div', 'dl-lobby'); b.append(lobby); lobbyNeu(); if (room) { const z = el('div', 'set'), tz = el('span', '', 'Meinen Zeiger zeigen'), s = btn('', 'sw', () => { zeigen(!zeigerAn); s.setAttribute('aria-checked', zeigerAn); }); tz.append(el('span', 'small', 'Die anderen sehen, wohin du in der Stadt zeigst.')); s.id = 'dl-zeig'; s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', zeigerAn); s.setAttribute('aria-label', 'Meinen Zeiger zeigen'); z.append(tz, s); b.append(z); }
      const n = el('div', 'dl-nova'), kopf = el('div', 'dl-nkopf'), tx = el('span', 'dl-wer'), w = el('div', 'tabs'), go = btn('Gegen Nova starten', 'btn', () => gegenNova(staerke)); tx.append(el('b', '', 'Nova'), el('small', '', 'KI-Kollegin. Ihr Tempo ist simuliert, sie liest und sucht so lange wie ein Mensch.')); kopf.append(U.face('nova'), tx); w.setAttribute('role', 'radiogroup'); w.setAttribute('aria-label', 'Wie stark spielt Nova?'); go.id = 'dl-nova-go';
      STARK.forEach((s, i) => { const r = btn(s.name, '', () => { staerke = i; [...w.children].forEach((x, k) => { x.setAttribute('aria-checked', k === i); x.setAttribute('aria-selected', k === i); x.tabIndex = k === i ? 0 : -1; }); }); r.setAttribute('role', 'radio'); r.setAttribute('aria-checked', i === staerke); r.setAttribute('aria-selected', i === staerke); r.tabIndex = i === staerke ? 0 : -1; r.id = 'dl-st' + i; w.append(r); });
      w.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const x = w.children[(staerke + d + STARK.length) % STARK.length]; x.click(); x.focus(); }; n.append(el('h3', '', 'Sofort spielen'), kopf, w, go); b.append(n);
    }, { title: 'Live-Duell', sub: 'Wer ist schneller in Macro?', leave: () => { lobby = null; if (ich.ph === 'ruf') setze(frei()); } });
  };
  const gesicht = t => { if (t.nova) return U.face('nova'); const f = el('span', 'face dl-face', t.selbst ? 'Du' : (t.name || '?').split(' ').map(x => [...x][0] || '').slice(0, 2).join('')); f.style.setProperty('--h', t.farbe || FARBE[(t.i || 0) % 4]); f.setAttribute('aria-hidden', 'true'); return f; };

  const kennung = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const rufe = (peers, dazu) => { if (!room || R && !R.aus) return; V.sfx.start(); V.sfx.tap(); if (dazu && ich.ph === 'ruf') { rufAb = jetzt(); return setze({ an: [...new Set([...ich.an, ...peers])].slice(0, MAX - 1) }); } const f = auswahl(kennung()); if (f.length < AUFGABEN) return melde('Die Aufgaben sind noch nicht geladen.'); rufAb = jetzt(); setze({ ...frei(), ph: 'ruf', id: kennung(), an: peers.slice(0, MAX - 1), f }); pruefe(); };
  const losgeht = da => beginne(ich.f, [eigen(), ...da], ich.id);

  /* ---------- Einladung ---------- */
  const layer = el('section', ''); layer.id = 'duell'; const bar = el('header', ''), karte = el('div', ''), mitte = el('div', ''), panel = el('div', ''), sagt = el('p', 'sr'); bar.id = 'dl-bar'; karte.id = 'dl-ruf'; mitte.id = 'dl-mitte'; panel.id = 'dl-chat'; bar.hidden = karte.hidden = mitte.hidden = panel.hidden = true; bar.setAttribute('aria-label', 'Stand im Duell'); bar.setAttribute('role', 'region'); sagt.setAttribute('role', 'status'); layer.append(bar, panel, karte, mitte, sagt); body.append(layer);
  let ruft = null; const kannAnnehmen = () => ['frei', 'fertig', 'auf'].includes(ich.ph) && !(R && !R.aus) && !body.classList.contains('title');
  const einladung = () => {
    const me = eigen(), t = jetzt(), still = me ? andere().filter(p => p.d.ph === 'ruf' && p.d.an.includes(me) && !erledigt.has(p.d.id) && (stumm.get(p.peer) || 0) > t) : []; // wer eben abgelehnt wurde, bekommt gleich Bescheid statt zu warten
    if (still.length) { still.forEach(p => erledigt.add(p.d.id)); setze({ nein: [...ich.nein, ...still.map(p => p.d.id)].slice(-6) }); }
    const p = me && kannAnnehmen() ? andere().find(p => p.d.ph === 'ruf' && p.d.an.includes(me) && !erledigt.has(p.d.id)) : null; if (p?.d.id === ruft) return; ruft = p?.d.id || null; if (!p) { karte.hidden = true; return; }
    const n = nameVon(p), mehr = p.d.an.length > 1 ? ` Insgesamt bis zu ${p.d.an.length + 1} Leute.` : '', ja = btn('Annehmen', 'btn', () => zusagen(p)), no = btn('Ablehnen', 'btn alt', () => { erledigt.add(p.d.id); stumm.set(p.peer, jetzt() + 30e3); setze({ nein: [...ich.nein, p.d.id].slice(-6) }); einladung(); }), row = el('div', 'row'), tx = el('div', 'dl-wer'), kopf = el('div', 'dl-nkopf'); ja.id = 'dl-ja'; no.id = 'dl-nein'; row.append(ja, no);
    tx.append(el('b', '', `${n} fordert dich heraus`), el('small', '', `${AUFGABEN} Funktionen in Macro, auf Zeit.${mehr}`)); kopf.append(gesicht({ name: n, i: 1 }), tx); karte.replaceChildren(kopf, row); karte.setAttribute('role', 'alertdialog'); karte.setAttribute('aria-label', `${n} fordert dich zum Live-Duell heraus`); karte.hidden = false; V.sfx.pop?.();
  };
  const zusagen = p => { erledigt.add(p.d.id); V.sfx.start(); V.sfx.tap(); wirt = p.peer; ruft = null; karte.hidden = true; if (p.d.f.length !== AUFGABEN || !p.d.f.every(spielbar)) { setze({ nein: [...ich.nein, p.d.id].slice(-6) }); return melde('Eure Seiten haben verschiedene Stände. Ladet beide neu, dann klappt es.'); } setze({ ...frei(), ph: 'dabei', id: p.d.id }); if (U.view === 'duell') U.close(); warte('Du bist dabei', `Sobald ${kurz(nameVon(p))} startet, geht es los.`, () => { setze({ ...frei(), nein: [...ich.nein, p.d.id].slice(-6) }); mitteZu(); }); pruefe(); };

  /* ---------- Fenster in der Mitte ---------- */
  let zurueck = null, mitteEsc = null; const RUHEN = ['world', 'hud', 'tat', 'dock', 'pins', 'flat', 'sheet', 'stage', 'dl-bar'];
  const mitteAuf = (teile, o = {}) => { if (mitte.hidden) zurueck = document.activeElement; mitteEsc = o.esc || null; const c = el('div', 'dl-karte ' + (o.cls || '')); c.tabIndex = -1; c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); c.setAttribute('aria-label', o.label || 'Live-Duell'); c.append(...teile); mitte.replaceChildren(c); mitte.hidden = false; RUHEN.forEach(id => { const e = $(id); if (e) e.inert = true; }); (o.fokus && c.querySelector(o.fokus) || c).focus({ preventScroll: true }); return c; };
  const mitteZu = () => { if (mitte.hidden) return; mitte.hidden = true; mitte.replaceChildren(); mitteEsc = null; RUHEN.forEach(id => { const e = $(id); if (e) e.inert = false; }); zurueck?.isConnected && zurueck.focus({ preventScroll: true }); };
  const warte = (h, t, ab) => { const b = btn('Abbrechen', 'btn alt', ab); b.id = 'dl-ab'; return mitteAuf([el('h2', '', h), el('p', 'dl-text', t), el('i', 'spin'), b], { label: h, esc: ab, cls: 'warte' }); };
  addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented) return; if (!mitte.hidden) { e.preventDefault(); e.stopPropagation(); mitteEsc && mitteEsc(); } else if (!panel.hidden) { e.preventDefault(); e.stopPropagation(); chatZu(); } }, true);

  /* ---------- Runde ---------- */
  let R = null; const tour0 = Z.tour, close0 = Z.close, laeuft = () => !!R && !R.aus && R.t0 > 0;
  const gegenNova = (st, seed = kennung()) => { if (R && !R.aus) return; const f = auswahl(seed); if (f.length < AUFGABEN) return melde('Die Aufgaben sind noch nicht geladen.'); V.sfx.start(); beginne(f, null, seed, st); };
  const beginne = async (f, mit, id, st) => {
    if (V.weg?.film) V.weg.frei(); if (f.length !== AUFGABEN || !f.every(spielbar)) { setze(frei()); mitteZu(); return melde('Eure Seiten haben verschiedene Stände. Ladet beide neu, dann klappt es.'); }
    const me = eigen(), r = R = { id, f, n: schritte(f), aus: false, t0: 0, a: 0, los: jetzt(), gelernt: [], miss: 0, teil: [{ selbst: true, name: 'Du', i: 0, d: ich, weg: 0 }] };
    if (mit) mit.filter(x => x !== me).slice(0, MAX - 1).forEach((peer, i) => { const p = leute.find(q => q.peer === peer), n = p ? nameVon(p) : `Gast ${i + 1}`; r.teil.push({ peer, name: n, i: i + 1, d: lies(null), weg: 0, da: false, c: Math.max(0, ...(p?.d.c || []).map(x => x[0])) }); }); else { r.nova = st; r.plan = novaPlan(f, STARK[st], id); r.teil.push({ nova: true, name: 'Nova', i: 1, d: { ...lies(null), ph: 'spiel', id } }); }
    setze({ ...frei(), ph: 'laden', id, mit: mit || [], f }); if (U.view) U.close(); if (Z.open) close0.call(Z); body.classList.add('duell-an'); leiste();
    const w = warte('Gleich geht es los', 'Die Bildschirme werden geladen.', () => aufgeben()), zeile = w.querySelector('.dl-text'), bilder = f.flatMap(x => { const t = V.tour(V.byId[x]); return [...t.steps.map(s => s.img), t.end.img].filter(Boolean); }); let n = 0;
    await Promise.race([Promise.all(bilder.map(b => V.bild(b).then(() => { n++; if (R === r && zeile.isConnected) zeile.textContent = `Bildschirm ${n} von ${bilder.length} ist geladen.`; }))), wait(LADEZEIT)]); if (R !== r || r.aus) return;
    setze({ ph: 'bereit' }); zeile.textContent = 'Du bist bereit. Die anderen laden noch.'; const ab = jetzt(); while (r.teil.some(t => !t.selbst && !t.nova && !['bereit', 'spiel', 'fertig', 'auf'].includes(t.d.ph)) && jetzt() - ab < LADEZEIT) { await wait(120); if (R !== r || r.aus) return; }
    if (r.teil.every(t => t.selbst || t.d.ph === 'auf')) return ende('fertig'); // niemand mehr da
    const z = el('p', 'dl-zahl'); z.setAttribute('aria-live', 'assertive'); mitteAuf([z, el('p', 'dl-text', 'Lies den Satz der Person und klick die Stelle im Bild.')], { label: 'Startsignal', cls: 'zahl', esc: () => { } }); for (const x of ['3', '2', '1']) { z.textContent = x; z.classList.remove('an'); void z.offsetWidth; z.classList.add('an'); V.sfx.tap(); await wait(800); if (R !== r || r.aus) return; }
    mitteZu(); r.hilfe = S.set.help; S.set.help = false; r.t0 = jetzt(); setze({ ph: 'spiel' }); V.sfx.ok(); aufgabe(0); if (r.nova != null) setTimeout(() => R === r && blase(r.teil[1], rnd(NOVA.start)), 500);
  };
  const aufgabe = n => { R.a = n; const f = V.byId[R.f[n]]; R.c = null; Z.play(f, null, 1); sagt.textContent = `Aufgabe ${n + 1} von ${AUFGABEN}: ${f.name}`; stand(); };

  // Haken an der Bühne: Im Duell bekommt der Klickweg ein eigenes Ziel. Kein Sternebild, keine vorgelesenen Sätze, danach gleich die nächste Funktion.
  Z.tour = (scr, coach, t, c, win, ab) => {
    if (!laeuft() || c.f?.id !== R.f[R.a]) return tour0.call(Z, scr, coach, t, c, win, ab); const r = R, say = c.say; r.c = c;
    c.say = s => { say(s, true); const neu = t.steps.some(x => x.say === s); queueMicrotask(() => { if (neu) scr.querySelectorAll('.hit.show').forEach(h => h.classList.remove('show')); stand(); }); }; // Neue im Spiel bekämen den Ring sonst sofort, das wäre unfair
    const fertig = () => { if (c.over || R !== r || r.aus) return; c.over = true; r.miss += c.miss; r.gelernt.push([c.f, c.miss]); r.c = null; ich.a = r.a + 1; ich.s = 0; if (r.a + 1 >= AUFGABEN) return ende('fertig'); V.sfx.coin(); stand(); setTimeout(() => { if (R === r && !r.aus) aufgabe(r.a + 1); }, 480); };
    const o = tour0.call(Z, scr, coach, t, c, fertig, ab); r.balken = scr.querySelector('.steps2'); return o;
  };
  Z.close = () => laeuft() ? fragAuf() : close0.call(Z);
  const fragAuf = () => { const row = el('div', 'row'), w = btn('Weiterspielen', 'btn', mitteZu), a = btn('Aufgeben', 'btn alt', () => { mitteZu(); aufgeben(); }); w.id = 'dl-weiter'; a.id = 'dl-aufgeben'; row.append(w, a); mitteAuf([el('h2', '', 'Runde aufgeben?'), el('p', 'dl-text', 'Die Uhr läuft weiter. Was du schon gelöst hast, zählt für dich.'), row], { label: 'Runde aufgeben', esc: mitteZu, fokus: '#dl-weiter' }); };
  const aufgeben = () => { if (!R) { setze(frei()); return mitteZu(); } ende('auf'); };

  // Eigenen Stand aus der Bühne lesen und mitteilen, sobald sich etwas geändert hat
  const stand = () => { if (!laeuft()) return; const s = R.c && R.balken ? Math.min(R.n[R.a], R.balken.querySelectorAll('.on').length) : 0, m = Math.min(99, R.miss + (R.c?.miss || 0)); if (R.c && s !== ich.s || m !== ich.m || R.gemeldet !== ich.a) { if (R.c) ich.s = s; ich.m = m; ich.ms = Math.min(LIMIT, Math.round(jetzt() - R.t0)); R.gemeldet = ich.a; sende(); } male(); };
  const runde = t => { // Stand der anderen übernehmen, Verbindungen prüfen
    for (const x of R.teil) { if (x.selbst) continue; if (x.nova) { if (!R.t0) continue; nova(x, t - R.t0); continue; }
      const p = leute.find(q => q.peer === x.peer), vorbei = x.d.ph === 'fertig' || x.d.ph === 'auf'; if (p && p.d.id === R.id) { if (!(x.d.ph === 'fertig' && p.d.ph !== 'fertig')) x.d = p.d; x.da = true; x.weg = 0; if (x.d.ph === 'auf') x.grund ||= 'Hat aufgegeben'; } else if (!vorbei && (p && x.da)) { x.d = { ...x.d, ph: 'auf' }; x.grund = 'Hat die Runde verlassen'; } else if (!vorbei) { if (!verbunden && !(R.t0 && t - R.t0 > LIMIT + WEGZEIT)) { x.weg = 0; continue; } x.weg ||= t; if (t - x.weg > WEGZEIT) // reißt die eigene Leitung, fliegt niemand vorschnell raus
        { x.d = { ...x.d, ph: 'auf' }; x.grund = 'Verbindung verloren'; } }
      for (const [n, s] of p?.d.c || []) if (n > x.c) { x.c = n; blase(x, s); } if (['fertig', 'auf'].includes(x.d.ph) && !x.gesagt) { x.gesagt = true; if (laeuft()) sagt.textContent = x.d.ph === 'fertig' ? `${kurz(x.name)} ist fertig.` : `${kurz(x.name)} spielt nicht mehr mit.`; } }
    if (laeuft() && t - R.t0 >= LIMIT) return ende('fertig', true); if (laeuft() && R.teil.every(x => x.selbst || x.d.ph === 'auf')) return ende('fertig'); male(); if (R.aus && !R.wertung) ergebnis();
  };
  const nova = (x, t) => { if (x.d.ph === 'fertig') return; while (R.plan.length && R.plan[0][0] <= Math.min(t, LIMIT)) { const [w, a] = R.plan.shift(); if (a === 'm') x.d.m++; else { x.d.s++; if (x.d.s >= R.n[x.d.a]) { x.d.a++; x.d.s = 0; } } x.d.ms = Math.round(w); } if (!R.plan.length || t >= LIMIT) { x.d.ph = 'fertig'; if (t >= LIMIT && R.plan.length) x.d.ms = LIMIT; if (laeuft()) { blase(x, rnd(NOVA.fertig)); sagt.textContent = 'Nova ist fertig.'; } } };

  /* ---------- Leiste oben ---------- */
  const leiste = () => {
    const l = el('div', 'dl-seite'), r = el('div', 'dl-seite'), m = el('div', 'dl-uhr'), z = el('b', '', '0:00'), k = el('span', '', `0 von ${AUFGABEN}`), c = btn('', 'x', () => panel.hidden ? chatAuf() : chatZu()); c.id = 'dl-chat-b'; c.append(ic('halle')); c.setAttribute('aria-label', 'Nachricht schicken'); c.setAttribute('aria-expanded', 'false'); m.append(z, k); R.uhr = z; R.von = k;
    R.teil.forEach((t, i) => { const e = t.zelle = el('div', 'dl-p'), tx = el('div', 'dl-tx'), segs = el('div', 'dl-segs'); e.style.setProperty('--c', t.nova ? G.house('halla').color : FARBE[t.i % 4]); t.nm = el('b', '', t.nova ? 'Nova (KI)' : kurz(t.name)); t.info = el('small', ''); t.seg = R.n.map(() => { const s = el('i'); s.append(el('u')); segs.append(s); return s.firstChild; }); tx.append(t.nm, segs, t.info); e.append(gesicht(t), tx); e.setAttribute('role', 'group'); (i % 2 ? r : l).append(e); });
    bar.classList.toggle('viele', R.teil.length > 2); bar.replaceChildren(l, m, r, c); bar.hidden = false; male();
  };
  const benenne = () => { if (R) for (const t of R.teil) if (t.peer) { const p = leute.find(q => q.peer === t.peer); if (p) { t.name = nameVon(p); if (t.nm) t.nm.textContent = kurz(t.name); } } };
  const male = () => { if (!R || bar.hidden) return; if (!R.aus) R.uhr.textContent = uhr(R.t0 ? jetzt() - R.t0 : 0); R.von.textContent = `${Math.min(AUFGABEN, ich.a + (laeuft() ? 1 : 0))} von ${AUFGABEN}`; for (const t of R.teil) { const d = t.d; t.seg.forEach((s, i) => { const v = i < d.a ? 1 : i === d.a ? Math.min(1, d.s / R.n[i]) : 0; s.style.width = v * 100 + '%'; }); const i = d.ph === 'auf' ? 'Raus' : d.ph === 'fertig' && d.a >= AUFGABEN ? `Fertig, ${uhr(d.ms)}` : t.weg ? 'Verbindung weg' : d.ph === 'laden' || d.ph === 'frei' || d.ph === 'dabei' ? 'Lädt' : d.ph === 'bereit' ? 'Bereit' : `${d.a}/${AUFGABEN}, ${d.m} Fehler`; if (t.info.textContent !== i) { t.info.textContent = i; t.zelle.setAttribute('aria-label', `${t.name}: ${d.a} von ${AUFGABEN} gelöst, ${fehler(d.m)}`); } t.zelle.classList.toggle('aus', d.ph === 'auf'); } };
  new ResizeObserver(() => { body.style.setProperty('--dl-h', (bar.hidden ? 0 : bar.offsetHeight) + 'px'); Z.fit(); }).observe(bar);

  /* ---------- Kurze Nachrichten ---------- */
  const blase = (t, s) => { if (!t.zelle?.isConnected) return; (R.log ||= []).push([kurz(t.name), s]); if (!panel.hidden) return logNeu(); t.zelle.querySelector('.dl-bl')?.remove(); const b = el('div', 'dl-bl', s); t.zelle.append(b); setTimeout(() => b.remove(), 4500); };
  const schick = s => { s = text(s, 80); if (!s || !R || R.letzte && jetzt() - R.letzte < 700) return; R.letzte = jetzt(); ich.n++; ich.c = [...ich.c, [ich.n, s]].slice(-4); sende(); blase(R.teil[0], s); const x = R.teil[1]; if (x?.nova) { const r = R; setTimeout(() => { if (R === r) blase(x, rnd(NOVA.antwort)); }, 1100 + Math.random() * 900); } };
  const logNeu = () => { const l = panel.querySelector('.dl-log'); if (l) { l.replaceChildren(...(R?.log || []).slice(-3).map(([n, s]) => { const p = el('p'); p.append(el('b', '', n + ' '), s); return p; })); } };
  const chatAuf = () => { bar.querySelectorAll('.dl-bl').forEach(b => b.remove()); const q = el('div', 'dl-sp'), f = el('form', 'say2'), i = el('input'), g = btn('', 'send', () => { }); SPRUCH.forEach(s => q.append(btn(s, 'chip', () => { chatZu(); schick(s); }))); i.type = 'text'; i.id = 'dl-text'; i.maxLength = 80; i.placeholder = 'Kurze Nachricht'; i.setAttribute('aria-label', 'Nachricht an die Runde'); g.type = 'submit'; g.setAttribute('aria-label', 'Senden'); g.append(ic('send')); f.append(i, g); f.onsubmit = e => { e.preventDefault(); if (!i.value.trim()) return; const s = i.value; chatZu(); schick(s); }; panel.replaceChildren(el('div', 'dl-log'), q, f); panel.hidden = false; panel.setAttribute('role', 'group'); panel.setAttribute('aria-label', 'Nachrichten'); $('dl-chat-b')?.setAttribute('aria-expanded', 'true'); logNeu(); q.firstChild.focus({ preventScroll: true }); };
  const chatZu = () => { if (panel.hidden) return; const drin = panel.contains(document.activeElement); panel.hidden = true; panel.replaceChildren(); const b = $('dl-chat-b'); b?.setAttribute('aria-expanded', 'false'); if (drin) b?.focus({ preventScroll: true }); };

  /* ---------- Ende und Wertung ---------- */
  const hilfeZurueck = () => { if (R && R.hilfe !== undefined) { S.set.help = R.hilfe; R.hilfe = undefined; } };
  const ende = (art, zeitAus) => {
    if (!R || R.aus) return; const war = laeuft(), gespielt = R.t0 ? jetzt() - R.t0 : 0; if (R.c) { ich.m = Math.min(99, R.miss + R.c.miss); if (R.balken) ich.s = Math.min(R.n[R.a], R.balken.querySelectorAll('.on').length); } else ich.m = Math.min(99, R.miss); R.aus = true; R.zeitAus = !!zeitAus; hilfeZurueck(); chatZu(); setze({ ph: art, ms: Math.min(LIMIT, Math.round(gespielt)) });
    let plus = 0; for (const [f, m] of R.gelernt) plus += V.game.finished(f, m === 0 ? 3 : m < 3 ? 2 : 1, null).gain; R.plus = plus; if (Z.open) close0.call(Z); if (!war) { const lang = art === 'fertig'; bar.hidden = true; body.classList.remove('duell-an'); mitteZu(); if (lang) melde('Die anderen sind nicht mehr da.'); R = null; return setze(frei()); }
    male(); ergebnis(true);
  };
  const rang = () => { const w = t => ({ t, auf: t.d.ph === 'auf', s: R.n.slice(0, t.d.a).reduce((a, b) => a + b, 0) + (t.d.a < AUFGABEN ? t.d.s : 0), z: t.d.ms + t.d.m * STRAFE }); return R.teil.map(w).sort((a, b) => a.auf - b.auf || b.s - a.s || a.z - b.z); };
  const gleich = (a, b) => !!b && a.auf === b.auf && a.s === b.s && Math.abs(a.z - b.z) < 100;
  // Wird neu gezeichnet, solange andere noch spielen. Erst wenn alle durch sind, steht fest, wer gewonnen hat.
  const ergebnis = neu => {
    if (!R || !R.aus || R.zu || R.teilen) return; const offen = R.teil.filter(t => !t.selbst && !['fertig', 'auf'].includes(t.d.ph)), l = rang(), ab = ich.ph === 'auf', key = JSON.stringify(R.teil.map(t => [t.name, t.d.ph, t.d.a, t.d.s, t.d.m, t.weg > 0])); if (!neu && R.key === key && !mitte.hidden) return; R.key = key;
    const sieg = l[0].t.selbst && !l[0].auf, patt = !l[0].auf && gleich(l[0], l[1]) && (sieg || l[1].t.selbst), solo = R.teil.length === 1, titel = ab ? 'Du hast aufgegeben' : offen.length ? R.zeitAus ? 'Die Zeit ist um' : `Geschafft in ${genau(ich.ms)}` : patt ? 'Gleichstand' : sieg ? 'Du gewinnst!' : `${kurz(l[0].t.name)} gewinnt diese Runde`;
    if (!offen.length && !R.wertung) { R.wertung = true; if (sieg && !patt && !ab && !solo) { G.earn(SIEG); R.plus += SIEG; R.bonus = true; V.sfx.big(); } else V.sfx.win(patt ? 2 : 1); G.save(); U.hud(); sagt.textContent = titel; }
    const ol = el('ol', 'dl-rang'); l.forEach((x, i) => { const d = x.t.d, li = el('li', !offen.length && i === 0 && !x.auf ? 'vorn' : ''), tx = el('span', 'dl-wer'), laeuftNoch = offen.includes(x.t); li.style.setProperty('--c', x.t.nova ? G.house('halla').color : FARBE[x.t.i % 4]); tx.append(el('b', '', x.t.nova ? 'Nova (KI)' : x.t.name), el('small', '', x.auf ? `${x.t.grund || 'Hat aufgegeben'}, ${d.a} von ${AUFGABEN} gelöst` : laeuftNoch ? `Noch bei Aufgabe ${Math.min(AUFGABEN, d.a + 1)} von ${AUFGABEN}` : `${d.a < AUFGABEN ? `${d.a} von ${AUFGABEN} gelöst, ` : ''}${uhr(d.ms)} und ${fehler(d.m)}`)); li.append(gesicht(x.t), tx, el('strong', '', x.auf || laeuftNoch ? '' : genau(x.z))); ol.append(li); });
    const teile = [el('h2', '', titel)]; if (offen.length) teile.push(el('p', 'dl-text', 'Du siehst hier live, wie es bei den anderen weitergeht.')); teile.push(ol); if (!ab || R.plus) teile.push(el('p', 'small', `${R.plus} Punkte für dich${R.bonus ? `, davon ${SIEG} für den Sieg` : ''}. In der Endzeit stecken ${STRAFE / 1e3} Sekunden je Fehlklick.`));
    const row = el('div', 'row'), knopf = (t, c, f, id) => { const b = btn(t, c, f); b.id = id; row.append(b); };
    if (offen.length) { if (R.nova != null) knopf('Nova vorspulen', 'btn', () => { nova(R.teil[1], LIMIT); ergebnis(true); }, 'dl-vor'); knopf('Nicht warten', 'btn alt', schluss, 'dl-fertig'); }
    else { const da = R.teil.filter(t => t.peer && leute.some(p => p.peer === t.peer)).map(t => t.peer); if (R.nova != null) knopf('Revanche', 'btn', () => { const st = R.nova; schluss(); gegenNova(st); }, 'dl-rev'); else if (da.length) knopf('Revanche', 'btn', () => { schluss(); revanche(da); }, 'dl-rev'); knopf('Fertig', 'btn alt', schluss, 'dl-fertig'); if (V.echt?.da && V.echt.lauf && !ab) knopf('Ergebnis in Macro teilen', 'btn alt', teilen, 'dl-teilen'); }
    teile.push(row); const f = !mitte.hidden && mitte.contains(document.activeElement) ? document.activeElement.id : ''; mitteAuf(teile, { label: titel, cls: 'ende', esc: schluss, fokus: f ? '#' + f : '#dl-rev, #dl-vor, #dl-fertig' });
  };
  const schluss = () => { if (!R) return; R.zu = true; mitteZu(); chatZu(); bar.hidden = true; body.classList.remove('duell-an'); };
  // Revanche: Hat die andere Seite sie schon verlangt, wird daraus sofort die nächste Runde
  const revanche = peers => { const me = eigen(), p = andere().find(p => p.d.ph === 'ruf' && p.d.an.includes(me) && peers.includes(p.peer)); if (p) return zusagen(p); open(); rufe(peers); };

  /* ---------- Ergebnis in Macro teilen: Kanal wählen, Text sehen, dann erst senden ---------- */
  const senden = (kanal, t) => `// Posts the duel result the person has just read and confirmed, into the channel they picked.
export async function main({ macro }: CodeContext) {
  const m = await macro.channels.byId(${JSON.stringify(kanal)}).send(${JSON.stringify(t)});
  return { data: { u: m.webUrl() } };
}`;
  const teilen = async () => {
    const r = R; r.teilen = true; const l = rang(), ichW = l.find(x => x.t.selbst), rest = l.filter(x => !x.t.selbst).map(x => `${x.t.nova ? 'Nova (KI)' : /^Gast \d+$/.test(x.t.name) ? 'mein Gegenüber' : x.t.name} ${x.auf ? 'hat nicht zu Ende gespielt' : `brauchte ${genau(x.z)}`}`).join(', '), erst = `Live-Duell in Macro: ${ich.a} von ${AUFGABEN} Funktionen in ${genau(ichW.z)} gelöst, ${ich.m ? `mit ${fehler(ich.m)}` : 'ohne Fehlklick'}. ${rest[0].toUpperCase() + rest.slice(1)}. Wer traut sich als Nächstes?`;
    const zur = () => { r.teilen = false; ergebnis(true); }, st = el('p', 'small', 'Ich hole deine Kanäle …'), li = el('div', 'dl-kan'), ta = el('textarea', 'search'), go = btn('Kanal wählen', 'btn', () => los()), bk = btn('Zurück', 'btn alt', zur), row = el('div', 'row'), lb = el('label', 'small', 'Genau dieser Text wird gesendet, du kannst ihn noch ändern.'); let kanal = null; st.setAttribute('role', 'status'); li.setAttribute('role', 'radiogroup'); li.setAttribute('aria-label', 'Kanal'); ta.id = 'dl-post'; lb.htmlFor = 'dl-post'; ta.value = erst; ta.maxLength = 600; go.id = 'dl-senden'; go.disabled = true; bk.id = 'dl-zur'; row.append(go, bk);
    mitteAuf([el('h2', '', 'In Macro teilen'), st, li, lb, ta, row], { label: 'Ergebnis in Macro teilen', cls: 'ende', esc: zur, fokus: '#dl-zur' });
    const los = async () => { const t = ta.value.trim(); if (!kanal || !t || go.disabled) return; go.disabled = true; st.textContent = 'Wird gesendet …'; try { const d = await V.echt.lauf(senden(kanal.id, t)); if (R !== r || !st.isConnected) return; li.remove(); lb.remove(); ta.remove(); go.remove(); st.textContent = `Steht in ${kanal.t}. `; if (/^https:\/\//.test(d?.u || '')) { const a = el('a', '', 'In Macro öffnen'); a.href = d.u; a.target = '_blank'; a.rel = 'noopener'; st.append(a); } } catch (e) { st.textContent = V.echt.wort(e) + (['not_granted', 'server_not_connected', 'needs_reauth', 'cancelled'].includes(e?.code) ? '' : ' Schau vorher in Macro nach, ob die Nachricht schon da ist.'); go.disabled = false; } };
    try { const k = (await V.echt.liste('halle')).map(x => ({ t: x.t, id: /\/channel\/([0-9a-f-]{36})(?:[/?#]|$)/i.exec(x.u)?.[1] })).filter(x => x.id); if (R !== r || !st.isConnected) return; st.textContent = k.length ? 'In welchen Kanal? Das sind die mit den letzten Nachrichten.' : 'Ich habe keinen Kanal gefunden, in den du schreiben kannst.';
      k.forEach((x, i) => { const b = btn(x.t, 'chip', () => { kanal = x; [...li.children].forEach(y => { y.setAttribute('aria-checked', y === b); y.setAttribute('aria-pressed', y === b); }); go.disabled = false; go.textContent = `An ${x.t} senden`; }); b.id = 'dl-k' + i; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); li.append(b); }); } catch (e) { if (st.isConnected) st.textContent = V.echt.wort(e); }
  };

  /* ---------- Zeiger der anderen in der Stadt ---------- */
  const STILL = 6e3, TAKT = 100, ZKEY = 'chefsache-zeiger', himmel = el('div', ''), zeiger = new Map(), ruhig = matchMedia('(prefers-reduced-motion: reduce)'); himmel.id = 'dl-zeiger'; himmel.setAttribute('aria-hidden', 'true'); $('pins').after(himmel); let zeigerAn = true, wo = null, meinTipp = false, zTakt = 0, zStill = 0, zNr = 0, zDa = false, bild = 0, vorhin = 0; try { zeigerAn = localStorage.getItem(ZKEY) !== 'aus'; } catch (e) { /* ohne Speicher gilt die Wahl bis zum Neuladen */ }
  const inStadt = () => !!V.w && !Z.open && !document.hidden && !body.classList.contains('title') && !V.weg?.film;
  // Eigener Zeiger: als Weltpunkt, höchstens zehnmal pro Sekunde, und nur wenn jemand da ist, der ihn sehen kann
  const zeigerWeg = () => { clearTimeout(zStill); if (zDa) { zDa = false; teile({ zeiger: null }); } };
  const zeigerRaus = () => { zTakt = 0; if (!wo || !room || !zeigerAn || !inStadt() || !V.w.boden || !andere().length) return; const p = V.w.boden(wo[0], wo[1]), k = v => Math.round(v * 100) / 100; if (!p) return; const o = { x: k(p.x), y: k(p.y), z: k(p.z), n: ++zNr, t: meinTipp ? 1 : 0 }; wo = null; if (!liesPunkt(o)) return; zDa = true; teile({ zeiger: o }); clearTimeout(zStill); zStill = setTimeout(zeigerWeg, STILL); };
  const zeigen = an => { zeigerAn = !!an; if (!an) zeigerWeg(); try { localStorage.setItem(ZKEY, an ? 'an' : 'aus'); } catch (e) { /* siehe oben */ } }, merke = (e, tipp) => { wo = [e.clientX, e.clientY]; meinTipp = tipp; if (!zTakt) zTakt = setTimeout(zeigerRaus, TAKT); }, aufStadt = e => e.target === $('world') || !!e.target.closest?.('#pins'); let ab = null;
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && aufStadt(e)) merke(e, false); }, { capture: true, passive: true });
  addEventListener('pointerdown', e => { ab = e.pointerType === 'touch' && aufStadt(e) ? [e.clientX, e.clientY] : null; }, { capture: true, passive: true });
  addEventListener('pointerup', e => { if (ab && e.pointerType === 'touch' && Math.hypot(e.clientX - ab[0], e.clientY - ab[1]) < 12) merke(e, true); ab = null; }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) zeigerWeg(); });
  // Fremde Zeiger: Pfeil mit Namensschild, bei einem Tipp am Handy ein Puls
  const PFEIL = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M4 2.5 20.5 11l-7.2 2.2L9.7 20.5z" stroke-width="2" stroke-linejoin="round"/></svg>';
  const zeigerNamen = () => { for (const p of leute) { const c = zeiger.get(p.peer), g = flieger.get(p.peer); if (c) c.nm.textContent = kurz(nameVon(p)); if (g) g.nm.textContent = kurz(nameVon(p)); } };
  // Mitspielende als Figuren: Jede Person schwebt in der Farbe ihres Zeigers durch die Stadt und fliegt ihm hinterher. Ohne Zeiger wartet sie dort, wo sie zuletzt war.
  const FLIEGER = 8, flieger = new Map(), hoch = (x, z) => { const id = V.w.inHouse(x, z); return id ? V.place[id].y + (id === 'server' ? 1.3 : 1.9) : Math.max(1.6, V.w.ground(x, z) + 1.6); };
  const fliegerNeu = () => {
    const W = V.w; if (!W) return; const da = new Set(); for (const p of leute) { if (p.selbst) continue; da.add(p.peer); if (flieger.has(p.peer) || flieger.size >= FLIEGER) continue;
      const o = V.place[p.st.ort] || V.place.empfang, w = flieger.size * 2.4, x = o.x + Math.cos(w) * 5.5, z = o.z + Math.sin(w) * 5.5, farbe = farbeVon(p.peer), f = W.person({ look: { ...V.boss.look, top: farbe }, x, z }), nm = el('b', 'dl-n', kurz(nameVon(p))); if (!f.c) { W.remove(f); break; }
      f.frei = true; f.tempo = 0; f.y = hoch(x, z); nm.style.setProperty('--c', farbe); himmel.append(nm); flieger.set(p.peer, { f, nm, x, z, ph: w }); }
    for (const [k, g] of flieger) if (!da.has(k)) { W.remove(g.f); g.nm.remove(); flieger.delete(k); }
  };
  const fliegerBild = (t, d, da) => {
    const W = V.w; for (const [id, g] of flieger) { const f = g.f, c = zeiger.get(id), an = c && t - c.seit < STILL; if (an) { const dx = c.ziel.x - f.x, dz = c.ziel.z - f.z, L = Math.hypot(dx, dz); if (L > 2.2) { g.x = c.ziel.x - dx / L * 1.6; g.z = c.ziel.z - dz / L * 1.6; } }
      const ox = f.x, oz = f.z, L = Math.hypot(g.x - ox, g.z - oz), weit = ruhig.matches ? L : Math.min(L, Math.min(16, L * 2.4) * d); if (L > .01) { f.x += (g.x - ox) / L * weit; f.z += (g.z - oz) / L * weit; } const v = d ? weit / d : 0; if (L > .6) f.r += V.turn(f.r, Math.atan2(g.x - ox, g.z - oz)) * Math.min(1, d * 6);
      f.tempo += ((ruhig.matches ? 0 : Math.min(1, v / 9)) - f.tempo) * Math.min(1, d * 5); f.y += (hoch(f.x, f.z) + (W.calm || ruhig.matches ? 0 : Math.sin(t / 480 + g.ph) * .12) - f.y) * Math.min(1, d * 4);
      if (!da) continue; const q = W.project(f.x, f.y + 2.5, f.z), drin = !an && q.on && q.x > 0 && q.x < W.w && q.y > 20 && q.y < W.hh; g.nm.classList.toggle('an', drin); if (drin) g.nm.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%)`; }
  };
  const zeigerNeu = () => {
    const t = jetzt(), da = new Set(); for (const p of leute) { da.add(p.peer); if (p.selbst || !p.z) { const c = zeiger.get(p.peer); if (c) c.seit = Math.min(c.seit, t - STILL); continue; } let c = zeiger.get(p.peer); if (c && c.n === p.z.n) continue;
      if (!c) { if (zeiger.size >= 40) continue; const e = el('div', 'dl-z'), nm = el('b', ''), puls = el('i'); e.innerHTML = PFEIL; e.append(puls, nm); e.style.setProperty('--c', farbeVon(p.peer)); himmel.append(e); c = { e, nm, x: p.z.x, y: p.z.y, z: p.z.z, neu: true }; zeiger.set(p.peer, c); nm.textContent = kurz(nameVon(p)); }
      if (c.neu || t - c.seit > STILL || p.z.tipp || ruhig.matches || Math.hypot(p.z.x - c.x, p.z.y - c.y, p.z.z - c.z) > 60) { c.x = p.z.x; c.y = p.z.y; c.z = p.z.z; c.neu = false; } c.ziel = p.z; c.n = p.z.n; c.seit = t; c.e.classList.toggle('tipp', p.z.tipp); if (p.z.tipp) { c.e.classList.remove('puls'); void c.e.offsetWidth; c.e.classList.add('puls'); } }
    for (const [k, c] of zeiger) if (!da.has(k)) c.seit = Math.min(c.seit, t - STILL); fliegerNeu(); if ((zeiger.size || flieger.size) && !bild) { vorhin = t; bild = requestAnimationFrame(zeigerBild); }
  };
  const zeigerBild = () => {
    const t = jetzt(), d = Math.min(.1, (t - vorhin) / 1000), W = V.w, da = inStadt(), k = ruhig.matches ? 1 : 1 - Math.exp(-d * 11); vorhin = t; himmel.hidden = !da;
    for (const [id, c] of zeiger) { const still = t - c.seit; if (still > STILL + 500) { c.e.remove(); zeiger.delete(id); continue; } c.x += (c.ziel.x - c.x) * k; c.y += (c.ziel.y - c.y) * k; c.z += (c.ziel.z - c.z) * k; if (!da) continue; const q = W.project(c.x, c.y, c.z), drin = q.on && q.x > -20 && q.x < W.w + 20 && q.y > -20 && q.y < W.hh + 20; c.e.classList.toggle('an', drin && still < STILL); if (drin) { c.e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; c.e.classList.toggle('links', q.x > W.w - 150); } }
    fliegerBild(t, d, da); bild = zeiger.size || flieger.size ? requestAnimationFrame(zeigerBild) : 0;
  };

  /* ---------- Takt und Verbindung ---------- */
  setInterval(() => { if (V.w && !R && flieger.size < Math.min(FLIEGER, andere().length)) zeigerNeu(); if (R || ich.ph !== 'frei' || ruft) { stand(); pruefe(); } else if (!body.classList.contains('title')) einladung(); }, 250); addEventListener('pagehide', () => { hilfeZurueck(); zeigerWeg(); });
  const nutzer = u => { user = u || null; namenHolen(); };
  const init = r => { room = r || null; if (!r) return lobbyNeu(); r.onPeers(neuePeers, () => { room = null; verbunden = false; leute = []; zeigerNeu(); lobbyNeu(); leuteMelden(); }); r.onConnection?.(x => { verbunden = !!x; if (laeuft() && !x && R.nova == null) melde('Verbindung unterbrochen. Spiel weiter, dein Ergebnis zählt.'); if (x) sende(); lobbyNeu(); }, () => { verbunden = false; }); sende(); teile({ status: { ...mein } }); lobbyNeu(); };
  V.duell = { open, gegenNova, status, on, leute: liste, zeigen, auswahl, novaPlan, lies, liesStatus, liesPunkt, rang: () => R && rang(), get stand() { return ich; }, get runde() { return R; } };
  const knopf = $('b-duell'); if (knopf) knopf.onclick = () => { V.sfx.start(); open(); };
  // Jede Verbindung meldet sich für sich. Ohne Namen heißen alle „Gast“, ohne Raum bleibt Nova.
  const verbinde = () => { room = undefined; lobbyNeu(); window.claude.use('room').then(init, () => init(null)); window.claude.use('user').then(nutzer, () => { }); };
  if (window.claude?.use) verbinde(); else { init(null); addEventListener('load', () => { if (window.claude?.use) verbinde(); }, { once: true }); }
}
