// Kommandobrücke: das laufende Macro als große Glasscheibe in der Mitte, links und rechts die Nachbarbereiche, davor die Leitungen im Halbkreis.
// Rechts KIRA und eine einzige Liste mit allem, was auf dich wartet, oben der Tag als Linie. Kommt ohne 3D-Paket aus.
// Gelesen und geschrieben wird nur über V.S und V.G. Hier gemerkt wird nur, was gerade zu sehen ist (D), und das verschwindet mit stopp().
{
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, T = V.talk, Z = V.stage, X = V.voice, el = V.el, ic = U.ic, body = document.body, ID = 'bruecke';
  const vor = id => (V.people[id]?.name || 'KIRA').split(' ')[0], haus = id => G.house(id), kopf = id => haus(id).head, klemm = (x, a, b) => Math.min(b, Math.max(a, x)), jetzt = () => performance.now();
  const handy = () => innerWidth <= 760, hoch = () => innerHeight > innerWidth || innerHeight <= 520, ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches, dunkel = () => document.documentElement.dataset.theme === 'dark' || !document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches;
  const knopf = (t, cls, f, i) => { const b = U.btn(t || '', cls, e => { V.sfx.start(); f(e); }); if (i) b.prepend(ic(i)); return b; }, name = (b, t) => { b.setAttribute('aria-label', t); return b; };
  const zahl = n => ['Nichts', 'Eine Sache', 'Zwei Dinge', 'Drei Dinge', 'Vier Dinge', 'Fünf Dinge', 'Sechs Dinge', 'Sieben Dinge', 'Acht Dinge'][n] || `${n} Dinge`;
  let D = null; // alles, was zum laufenden Aufbau gehört: Elemente, Zeitgeber, Beobachter

  const spaeter = (ms, f) => { const d = D, t = setTimeout(() => { d.uhren.delete(t); if (D === d) f(); }, ms); d.uhren.add(t); return t; };
  const halt = t => { clearTimeout(t); D?.uhren.delete(t); };

  /* ------------------------------------------------------------------ Bereiche: Bogen aus Scheiben und Halbkreis der Leute */
  const platz = id => V.reihe.indexOf(id), weit = (i, at) => { const n = V.reihe.length, h = Math.floor(n / 2); return ((i - at + h + n * 2) % n) - h; };
  const nachbar = k => V.reihe[(platz(D.h) + k + V.reihe.length) % V.reihe.length];
  // Alles an seinen Platz: k = 0 steht vorn, links davon negativ, rechts positiv
  const stelle = sofort => {
    const at = platz(D.h); D.root.style.setProperty('--h', haus(D.h).color);
    V.reihe.forEach((id, i) => {
      const k = weit(i, at), a = Math.abs(k), s = D.scheibe[id], p = D.figur[id];
      for (const e of [s.b, p.b]) { const alt = +e.dataset.k; e.classList.toggle('springt', !!sofort || Math.abs(alt - k) > 6); e.dataset.k = k; e.style.setProperty('--k', k); e.style.setProperty('--a', a); e.style.setProperty('--v', Math.sign(k)); e.style.setProperty('--p', a % 2); }
      s.b.classList.toggle('weg', a > 1); p.b.classList.toggle('vorn', !k); p.b.style.zIndex = k ? a : 9; p.b.setAttribute('aria-current', k ? 'false' : 'true'); if (a < 2) bildLaden(id);
    });
    if (sofort) requestAnimationFrame(() => D && D.root.querySelectorAll('.springt').forEach(e => e.classList.remove('springt')));
    D.pf[0].lastChild.textContent = haus(nachbar(-1)).app; D.pf[1].lastChild.textContent = haus(nachbar(1)).app; name(D.pf[0], `Zurück zu ${haus(nachbar(-1)).app}`); name(D.pf[1], `Weiter zu ${haus(nachbar(1)).app}`);
  };
  const bildLaden = id => { const s = D.scheibe[id]; if (s.da) return; s.da = true; const d = D; V.bild(V.shot(id)).then(u => { if (D !== d || !u) return; s.im.src = u; s.u = u; if (id === D.h) neu(); s.im.decode?.().catch(() => { }).then(() => s.b.classList.add('da')); }); };
  const bereich = (id, o = {}) => {
    const n = platz(id); if (!D || n < 0) return; const k = weit(n, platz(D.h)); if (!k) return; D.dreh = Math.sign(k); D.h = id; stelle(); V.sfx.tap(); D.root.classList.add('dreht'); halt(D.drehT); D.drehT = spaeter(460, () => D.root.classList.remove('dreht'));
    const h = haus(id); D.sagt.textContent = `${h.app}, ${h.name}, ${V.people[h.head].name}`; if (!Z.open) pose(h.head, 'winkt', 1300); neu();
    if (o.folgt) return; halt(D.folgeT); // Läuft Macro gerade frei, wechselt es mit. Ist ein Gespräch offen, geht es mit der neuen Person weiter.
    D.folgeT = spaeter(220, () => { if (frei()) { D.macro = id; Z.frei(id); } else if (!Z.open && U.view === 'talk' && T.at && T.at !== id && haus(T.at)) T.open(id); });
  };
  const frei = () => Z.open && $('stage').classList.contains('frei');
  const arbeite = (id = D.h) => { if (id !== D.h) { bereich(id, { folgt: true }); } D.macro = id; D.auf = 1; Z.frei(id); };

  /* ------------------------------------------------------------------ Figuren und ihre Haltung */
  const setzPose = pid => { const f = Object.values(D.figur).find(f => f.pid === pid); if (!f) return; const p = f.kurz || f.ruhe; if (f.jetzt === p) return; f.jetzt = p; const i = new Image(), d = D; i.src = `img/leute/${pid}-${p}.webp`; i.decode().catch(() => { }).then(() => { if (D === d && f.jetzt === p) f.im.src = i.src; }); };
  const pose = (pid, p, ms) => { const f = D && Object.values(D.figur).find(f => f.pid === pid); if (!f) return; f.kurz = p; setzPose(pid); f.b.classList.toggle('huepft', p === 'jubelt'); halt(f.t); f.t = spaeter(ms, () => { f.kurz = ''; f.b.classList.remove('huepft'); setzPose(pid); }); };
  // Wer braucht etwas? Auftrag, Bitte, Ticket oder ein Punkt aus der Liste
  const braucht = id => V.weg.an && V.weg.schritt.haus === id ? 'auftrag' : V.game.orders[id] ? 'bitte' : V.alarm.offen().some(z => !z.live && z.haus === id) ? 'ticket' : '';

  /* ------------------------------------------------------------------ Wer wartet auf mich */
  const posten = () => {
    const l = [];
    for (const e of V.runde.offen) l.push({ key: 'e-' + e.id, art: 'runde', w: e.risiko === 3 ? 100 : e.risiko === 2 ? 60 : 30, e, von: e.von, haus: e.haus, wer: vor(e.von), was: V.arten[e.art] || '', titel: e.titel, text: e.text, heikel: e.risiko === 3, plan: e.stand && e.stand !== 'da' ? e.stand : '' });
    for (const a of S.agents) { const r = V.game.run(a); if (r.st === 'block' && r.ask) l.push({ key: 'a-' + a.id, art: 'frage', w: 80, a, ask: r.ask, haus: a.house, wer: a.name, was: 'KI-Kollege fragt', titel: r.ask.t, text: r.ask.d }); }
    for (const z of V.alarm.offen()) { const p = !z.live && haus(z.haus) ? kopf(z.haus) : null; l.push({ key: 't-' + z.nr, art: 'ticket', w: 50, z, von: p, haus: z.haus, wer: z.live ? z.name : vor(p), was: `Ticket ${z.nr}`, titel: V.alarm.satz(z) + '.', text: z.art === 'stumm' ? 'Ein kurzes Wort genügt, dann ist das Mikrofon wieder an.' : 'Ein kurzes Wort genügt, dann sehen wieder alle dasselbe.' }); }
    return l.filter(p => !D.schwebt.has(p.key)).sort((p, q) => q.w - p.w);
  };
  // Rückfragen und Tickets kennen in der Basis kein Zurück. Darum wird erst nach ein paar Sekunden wirklich entschieden, bis dahin geht „Rückgängig“.
  const schwebe = (key, tun) => { D.schwebt.set(key, { tun, t: spaeter(8000, () => lande(key)) }); }, lande = key => { const s = D.schwebt.get(key); if (!s) return; halt(s.t); D.schwebt.delete(key); s.tun(); };
  const entscheide = (p, was) => {
    let f; if (D.folge) lande(D.folge.key);
    if (p.art === 'runde') { const r = V.runde.entscheide(p.e, was); if (!r) return; f = { gut: r.klug, folge: r.folge, grund: r.grund, zurueck: () => V.runde.zurueck(p.e), zeig: p.e.stand === 'da' && V.byId[p.e.zeig] }; }
    else if (p.art === 'frage') { const gut = (was === 'passt') === p.ask.ok; schwebe(p.key, () => V.game.decide(p.a, gut)); f = { gut, folge: was === 'passt' ? `${p.wer} macht das jetzt.` : `${p.wer} lässt es bleiben.`, grund: p.ask.why }; }
    else { schwebe(p.key, () => V.alarm.loese(p.z)); f = { gut: true, folge: 'Erledigt. Das Ticket ist zu.', grund: '' }; }
    D.folge = { ...f, key: p.key, p }; D.offen = ''; f.gut ? V.sfx.ok() : V.sfx.tap(); if (p.von) pose(p.von, f.gut ? 'jubelt' : 'redet', 2200); if (f.grund) kiraSagt(f.grund, 9000);
    halt(D.folgeAus); let mal = 4; const weg = () => { if (!D.folge) return; if (--mal > 0 && D.root.querySelector('.bk-folge:is(:hover,:focus-within)')) { D.folgeAus = spaeter(3000, weg); return; } D.folge = null; if (D.offen === '-') D.offen = ''; neu(); }; D.folgeAus = spaeter(9000, weg); D.fokus = true; neu();
  };
  const zurueck = f => { const s = D.schwebt.get(f.key); if (s) { halt(s.t); D.schwebt.delete(f.key); } f.zurueck?.(); D.folge = null; D.offen = f.key; halt(D.folgeAus); V.sfx.tap(); kiraSagt('Gut, ich habe es zurückgenommen.', 5000); neu(); };

  // Kritisches wird gehalten statt getippt. Ohne Halten (Vorleseprogramm) fragt der Knopf einmal nach.
  const halten = (b, f) => {
    let t = 0, ab = 0; const an = e => { if (e.type === 'keydown' && (e.key !== ' ' && e.key !== 'Enter' || e.repeat)) { if (e.repeat) e.preventDefault(); return; } if (e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); ab = jetzt(); b.classList.add('haelt'); clearTimeout(t); t = setTimeout(() => { ab = 0; b.classList.remove('haelt'); f(); }, 950); };
    const aus = e => { if (!ab) return; clearTimeout(t); ab = 0; b.classList.remove('haelt'); if (e.type !== 'blur') { b.classList.add('kurz'); setTimeout(() => b.classList.remove('kurz'), 1600); } };
    b.classList.add('halten'); for (const n of ['pointerdown', 'keydown']) b.addEventListener(n, an); for (const n of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) b.addEventListener(n, aus); b.oncontextmenu = e => e.preventDefault();
    b.onclick = e => { if (e.detail) return; if (b.dataset.sicher) return f(); b.dataset.sicher = 1; b.firstChild.textContent = 'Wirklich? Noch einmal'; }; return b;
  };
  const karte = (p, auf) => {
    const k = el('article', 'bk-k' + (auf ? ' auf' : '') + (p.heikel ? ' heikel' : '')), z = U.btn('', 'bk-kz', () => { V.sfx.tap(); D.offen = auf ? '-' : p.key; if (!auf && D.folge) { D.folge = null; halt(D.folgeAus); } neu(); }), t = el('span', 'bk-kt'), sub = el('small', '', `${p.wer} · ${p.was}`); let g; if (p.von) g = U.face(p.von); else { g = el('span', 'hi'); g.style.setProperty('--c', haus(p.haus)?.color || '#4d4d52'); g.append(ic(p.art === 'frage' ? 'bot' : 'alarm')); }
    if (p.heikel) t.append(el('em', '', 'Genau ansehen')); t.append(el('b', '', p.titel), sub); z.append(g, t); z.setAttribute('aria-expanded', !!auf); k.append(z); k.dataset.key = p.key; if (!auf) return k;
    k.append(el('p', '', p.text)); if (p.plan) k.append(U.st(p.plan)); const r = el('div', 'bk-kn'), n = (txt, cls, was) => { const b = U.btn('', 'btn mini ' + cls, () => entscheide(p, was)); b.append(el('span', '', txt)); if (p.heikel) halten(b, () => entscheide(p, was)); r.append(b); return b; };
    if (p.art === 'runde') { n('Passt', '', 'passt'); n('So nicht', 'alt', 'aendern'); if (V.runde.darfWeiter(p.e)) n(`An ${vor(p.e.an)} weitergeben`, 'alt', 'weiter'); }
    if (p.art === 'frage') { n('Freigeben', '', 'passt'); n('Ablehnen', 'alt', 'aendern'); }
    if (p.art === 'ticket') { if (!p.z.live) r.append(knopf(`${p.wer} ansprechen`, 'btn mini', () => T.open(p.haus))); n('Passt so', p.z.live ? '' : 'alt', 'passt'); }
    k.append(r); if (p.heikel) k.append(el('p', 'bk-h', 'Zum Entscheiden gedrückt halten.')); return k;
  };
  const folgeKarte = f => { const k = el('article', 'bk-k bk-folge' + (f.gut ? ' gut' : '')), z = el('div', 'bk-kz'), t = el('span', 'bk-kt'), r = el('div', 'bk-kn'), i = el('span', 'hi'); i.append(ic(f.gut ? 'check' : 'stand')); t.append(el('b', '', f.folge), el('small', '', f.p.titel)); z.append(i, t); k.tabIndex = -1; r.append(U.btn('Rückgängig', 'btn mini alt', () => zurueck(f))); if (f.zeig) r.append(knopf('So geht das in Macro', 'btn mini alt', () => { bereich(f.zeig.house, { folgt: true }); V.game.play(f.zeig); })); k.append(z, r); return k; };
  const fuelle = (box, l, max) => {
    const n = D.folge ? max - 1 : max, z = l.slice(0, n), auf = D.offen === '-' || D.folge && !D.offen && max < 9 ? '' : z.some(p => p.key === D.offen) ? D.offen : z[0]?.key, hatte = box.contains(document.activeElement); box.replaceChildren(...(D.folge ? [folgeKarte(D.folge)] : []), ...z.map(p => karte(p, p.key === auf)));
    if (D.fokus && hatte) box.querySelector('.bk-folge')?.focus({ preventScroll: true }); else if (hatte) box.querySelector(`[data-key="${CSS.escape(auf || '')}"] button`)?.focus({ preventScroll: true });
    if (!l.length && !D.folge) { const e = el('div', 'bk-leer'); e.append(ic('check'), el('b', '', 'Niemand wartet auf dich.'), el('span', '', V.weg.an ? 'Dein Auftrag geht weiter, sobald du willst.' : 'Mit dem nächsten Tag kommen neue Entscheidungen.')); box.append(e); }
  };
  // Alle auf einmal, dazu was heute schon entschieden ist
  const alle = () => U.open('warten', '#3b7fd0', b => {
    const l = el('div', 'bk-liste'), rest = el('div', 'bk-liste'), mal = () => { fuelle(l, posten(), 99); const done = V.runde.liste.filter(e => V.runde.los(e) && D.folge?.key !== 'e-' + e.id); rest.replaceChildren(...(done.length ? [el('h3', '', 'Heute schon entschieden')] : []), ...done.map(e => { const r = el('div', 'bk-alt'), t = el('span', 'bk-kt'); t.append(el('b', '', e.titel), el('small', '', e[V.runde.los(e)] || '')); r.append(t, U.btn('Zurücknehmen', 'btn mini alt', () => { V.runde.zurueck(e); D.offen = 'e-' + e.id; neu(); })); return r; })); };
    D.alle = mal; b.append(l, rest, knopf('Alles zeigen, was wartet', 'btn alt', () => V.leiste.melden())); mal();
  }, { title: 'Wer wartet auf mich', sub: 'Das Wichtigste steht oben', leave: () => { if (D) D.alle = null; } });

  // Am Handy steht nur eine Scheibe vorn. Hier liegen alle Bereiche nebeneinander, ein Tipp öffnet den Bereich in Macro.
  const bereiche = () => U.open('bereiche', '#3b7fd0', b => {
    const g = el('div', 'kacheln'); for (const id of V.reihe) { const h = haus(id), i = el('span', 'hi'), t = el('span'), k = knopf('', 'kachel', () => { U.close(); arbeite(id); }); i.style.setProperty('--c', h.color); i.append(ic(id)); t.append(el('b', '', h.app), el('small', '', vor(h.head))); k.append(i, t); if (braucht(id)) { const n = el('i', 'nr', '1'); k.append(n); name(k, `${h.app}, ${vor(h.head)} braucht dich`); } g.append(k); } b.append(g);
  }, { title: 'Wo willst du arbeiten?', sub: 'Ein Tipp öffnet den Bereich in Macro' });

  /* ------------------------------------------------------------------ KIRA: Lichtkugel, Eingabe, Vorschläge */
  const kiraSagt = (t, ms = 7000, laut) => { if (laut && X.active) X.say([['kira', t]]); D.kira.text = t; D.kira.bis = jetzt() + ms; D.regung = jetzt() + Math.min(1800, t.length * 40); wach(); neu(); if (Z.open && !handy()) U.toast(t, 'KIRA'); halt(D.kiraT); D.kiraT = spaeter(ms + 60, neu); };
  const kiraSatz = n => { if (D.kira.bis > jetzt()) return D.kira.text; const q = !V.weg.an && G.quests[S.quest]; if (n) return `${zahl(n)} ${n === 1 ? 'wartet' : 'warten'} auf dich.`; if (q) return `Mein Vorschlag: ${q.t}.`; return V.weg.an ? 'Alles ruhig. Dein Auftrag kann weitergehen.' : 'Alles ruhig. Sag mir, was du brauchst.'; };
  const WORT = { post: 'e-mail|email|mails?|post|posteingang', halle: 'chats?|nachrichten', funk: 'anrufe?|telefon|besprechung(en)?', uhr: 'kalender|termine?', werk: 'aufgaben?|projekte?', halla: 'agenten|ki-?personal', markt: 'kunden?|vertrieb|kundenliste', schreib: 'drive|dateien|dokumente?|marketing', wurzel: 'wissen|firmenwissen', tor: 'passw(ö|oe)rter|passwort|tresor|zug(ä|ae)nge|sicherheit', werft: 'apps?|entwicklung', geld: 'finanzen|buchhaltung|belege?', kraft: 'einstellungen|technik' };
  const ARTIKEL = { halle: 'den Chat', uhr: 'den Kalender', markt: 'die Kunden', funk: 'die Anrufe', werk: 'die Aufgaben', wurzel: 'das Wissen', tor: 'den Tresor', werft: 'die Apps', geld: 'die Finanzen', kraft: 'die Einstellungen', halla: 'die Agenten' }, wie = id => ARTIKEL[id] || haus(id).app;
  // So gefragt, dass die passende Funktion auch ohne Netz als erste Antwort kommt
  const FRAGE = { post: 'Schreibt die KI Antworten vor?', halle: 'Kannst du lange Chats zusammenfassen?', funk: 'Kann ich einen Anruf mitlesen?', uhr: 'Können Kunden selbst buchen?', werk: 'Kann ich Aufgaben an die KI abgeben?', halla: 'Fragt die KI vor heiklen Schritten?', markt: 'Kann ich Verträge digital unterschreiben?', schreib: 'Kann ich alte Fassungen zurückholen?', wurzel: 'Kann ich in eigenen Worten suchen?', tor: 'Kann ich Passwörter im Team teilen?', werft: 'Kann ich den Bildschirm dunkel stellen?', geld: 'Wer rechnet die Arbeitsstunden zusammen?', kraft: 'Welche KI gilt für neue Chats?' };
  // Offensichtliche Wünsche steuern die Brücke direkt, alles andere beantwortet KIRA im Gespräch
  const befehl = roh => {
    const t = roh.toLowerCase().replace(/[.!„“",]/g, ' ').replace(/\s+/g, ' ').trim(), kurz = t.split(' ').length <= 6 && !/\?|\b(wie|was|warum|wieso|wo|wer|welche[rs]?|wann|ob|kann|kannst)\b/.test(t);
    if (/^(was|wer) wartet|^was ist (los|offen)|wartet auf mich/.test(t)) { const n = posten().length; n ? alle() : 0; kiraSagt(n ? 'Das Wichtigste steht oben.' : 'Gerade wartet niemand auf dich.', 7000, true); return true; } if (!kurz) return false;
    if (/^(weiter|los|mach weiter|n(ä|ae)chster (schritt|tag)|auftrag|weiter im auftrag|weiter mit .*)$/.test(t)) { kiraSagt(V.weg.an ? `Weiter geht es bei ${vor(kopf(V.weg.schritt.haus))}.` : 'Dann fangen wir an.', 7000); weiter(); return true; }
    if (/^(zur(ü|ue)ck|schlie(ß|ss)en?|schlie(ß|ss)e? macro|(zur )?(ü|ue)bersicht|fertig)$/.test(t)) { U.close(); Z.close(); kiraSagt('Hier siehst du wieder alles.'); return true; }
    if (/ki-? ?kolleg/.test(t)) { /einstell|neue/.test(t) ? U.hire(D.h) : U.team(); return true; }
    const rest = t.replace(/^(bitte |kira )*/, '').replace(/^((ö|oe)ffnen?|zeige?( mir)?|geh(e)?( zu[mr]?)?|wechs(le|eln?)( zu[mr]?)?|start(e)?|bring mich zu[mr]?|zu[mr]?|mach|ich (will|m(ö|oe)chte) zu[mr]?)\s+/, '').replace(/^(den|die|das|der|meinen?|unsere?n?|mal)\s+/, '').replace(/\s+(bitte|(ö|oe)ffnen|auf|zeigen|an)$/g, '').trim();
    const id = V.reihe.find(h => new RegExp(`^(${WORT[h]}|${haus(h).app.toLowerCase()}|${haus(h).name.toLowerCase().replace(/[^a-zäöüß &-]/g, '')})$`).test(rest)); if (id) { kiraSagt(`${haus(id).app} ist offen.`, 5000, true); U.close(); arbeite(id); return true; }
    const pid = Object.keys(V.people).find(p => V.people[p].name.toLowerCase().split(' ')[0] === rest.replace(/^(mit|rede mit|sprich mit|frag)\s+/, '')); const h = V.houses.find(h => h.head === pid); if (h) { T.open(h.id); return true; } return false;
  };
  const frag = t => { t = t.trim(); if (!t) return; D.kira.ein.value = ''; D.root.classList.remove('kiraauf'); if (befehl(t)) return; T.open('server', { quiet: true }); T.ask(t); };
  const sprich = () => {
    V.sfx.start(); wach(); if (X.state === 'listen') return X.sent(); if (handy() && !D.root.classList.contains('kiraauf')) return kiraAuf(true); if (!X.canHear) return handy() ? kiraAuf(false) : D.kira.ein.focus();
    const d = D; D.root.classList.add('kiraauf'); X.hear(t => { if (D === d) d.kira.ein.value = t || ''; }, (t, err) => { if (D !== d) return; if (t) frag(t); else { d.kira.ein.value = ''; if (err && err !== 'dismissed') U.toast('Das Mikrofon ist hier nicht freigegeben. Tippen geht immer.'); } }); };
  const kiraAuf = an => { D.root.classList.toggle('kiraauf', an); wach(); D.kira.b.setAttribute('aria-expanded', !!an); };
  const wach = () => { if (D) D.wach = jetzt() + 14000; };
  const vorschlaege = l => { // drei, die gerade passen: weiterkommen, dorthin gehen, wo jemand wartet, etwas fragen
    const q = !V.weg.an && G.quests[S.quest], ziel = [l[0]?.haus, V.weg.an && V.weg.schritt.haus, 'uhr', 'post'].find(h => h && h !== D.h && haus(h));
    return [V.weg.an ? ['Weiter im Auftrag', () => frag('Weiter')] : q ? l.length && D.kira.rat !== S.quest ? ['Was schlägst du vor?', () => { D.kira.rat = S.quest; kiraSagt(`Mein Vorschlag: ${q.t}.`, 14000); }] : ['Mach ich', () => $('quest').click()] : ['Nächster Tag', () => frag('Weiter')], [`Öffne ${wie(ziel)}`, () => frag(`Öffne ${wie(ziel)}`)], [FRAGE[D.h], () => frag(FRAGE[D.h])]];
  };

  // Die Kugel: ein kleines Bild auf einer Zeichenfläche. Im Leerlauf zwölfmal je Sekunde, nach kurzer Ruhe steht sie still.
  const kugel = c => {
    const x = c.getContext('2d'), W = c.width, m = W / 2, r = W * .315; let kraft = 0, t = 0, offen = 0, letzter = ''; const licht = (a, b, rad, farbe, zu) => { const g = x.createRadialGradient(a, b, 0, a, b, rad); g.addColorStop(0, farbe); g.addColorStop(1, zu); return g; };
    const male = z => {
      x.clearRect(0, 0, W, W); x.globalCompositeOperation = 'source-over'; const puls = .5 + .5 * Math.sin(t * 1.1), amp = .006 + kraft * (z === 'speak' ? .05 + .03 * Math.sin(t * 9) : z === 'think' ? .03 : .016);
      const hof = x.createRadialGradient(m, m, r * .7, m, m, W / 2); hof.addColorStop(0, `rgba(255,174,0,${.42 + .12 * puls + kraft * .16})`); hof.addColorStop(.45, `rgba(255,174,0,${.13 + .05 * puls + kraft * .08})`); hof.addColorStop(1, 'rgba(255,174,0,0)'); x.fillStyle = hof; x.fillRect(0, 0, W, W);
      if (kraft > .04 && (z === 'listen' || z === 'speak')) for (let i = 0; i < 3; i++) { let f = (t * .55 + i / 3) % 1; if (z === 'listen') f = 1 - f; x.beginPath(); x.arc(m, m, r + (W / 2 - r - 3) * f, 0, 7); x.lineWidth = W * .012; x.strokeStyle = `rgba(255,174,0,${.5 * kraft * (1 - f) * (z === 'listen' ? Math.min(1, f * 4 + .2) : 1)})`; x.stroke(); }
      x.save(); x.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2, q = r * (1 + amp * (Math.sin(a * 3 + t * 2.1) + .7 * Math.sin(a * 5 - t * 3.1) + .5 * Math.sin(a * 2 + t * 1.3))); x.lineTo(m + Math.cos(a) * q, m + Math.sin(a) * q); } x.closePath(); x.clip();
      const g = x.createRadialGradient(m - r * .32, m - r * .42, r * .06, m, m, r * 1.12); g.addColorStop(0, '#fff6da'); g.addColorStop(.3, '#ffd76e'); g.addColorStop(.64, '#ffae00'); g.addColorStop(1, '#e77a00'); x.fillStyle = g; x.fillRect(0, 0, W, W); const v = z === 'think' ? 2.6 : 1;
      x.globalCompositeOperation = 'multiply'; for (let i = 0; i < 2; i++) x.fillStyle = licht(m + r * .55 * Math.cos(t * .37 * v + i * 2.6), m + r * .5 * Math.sin(t * .29 * v + i * 3.3 + .8), r * .85, 'rgba(226,112,0,.5)', 'rgba(255,255,255,0)'), x.fillRect(0, 0, W, W);
      x.globalCompositeOperation = 'screen'; for (let i = 0; i < 3; i++) x.fillStyle = licht(m + r * .58 * Math.cos(t * .43 * v + i * 2.1), m + r * .55 * Math.sin(t * .51 * v + i * 1.7), r * (.55 + .12 * i), `rgba(255,236,178,${.42 + kraft * .2})`, 'rgba(255,210,90,0)'), x.fillRect(0, 0, W, W);
      x.globalCompositeOperation = 'source-over'; const rand = x.createRadialGradient(m, m, r * .78, m, m, r * 1.02); rand.addColorStop(0, 'rgba(255,255,255,0)'); rand.addColorStop(1, 'rgba(255,248,224,.62)'); x.fillStyle = rand; x.fillRect(0, 0, W, W); x.fillStyle = licht(m - r * .34, m - r * .5, r * .42, 'rgba(255,255,255,.85)', 'rgba(255,255,255,0)'); x.fillRect(0, 0, W, W); x.restore();
      if (z === 'think') for (let i = 0; i < 3; i++) { const a = t * 2.4 + i * 2.1, q = r * 1.26; x.beginPath(); x.arc(m + Math.cos(a) * q, m + Math.sin(a) * q * .92, W * .016 * (.6 + kraft), 0, 7); x.fillStyle = `rgba(255,174,0,${.85 * kraft})`; x.fill(); }
    };
    return { male, tick(d) { const z = D.regung > jetzt() ? 'speak' : X.state === 'idle' && T.busy ? 'think' : X.state, an = z !== 'idle', ziel = an ? 1 : 0; offen += d; if (z !== letzter) { letzter = z; c.parentElement.dataset.z = z; wach(); } if (ruhig()) { if (c.dataset.z !== z) { c.dataset.z = z; kraft = ziel; t = 1.4; male(z); } return; } if (!an && kraft < .02 && D.wach < jetzt()) return; if (offen < (an || kraft > .02 ? 1 / 40 : 1 / 12)) return; t += offen; kraft += (ziel - kraft) * Math.min(1, offen * 6); offen = 0; male(z); } };
  };

  /* ------------------------------------------------------------------ Der Tag als Linie */
  // Die Entscheidungen gehören zum selben Tag wie der Auftrag. Ist der Auftrag einen Tag weiter, ziehen sie nach.
  const angleichen = () => { for (let i = 0; i < V.runden.length && V.runde.tag !== S.kap % V.runden.length; i++) V.runde.naechsterTag(); };
  const naechsterTag = () => V.weg.kapNeu >= 0 ? V.weg.kapNeu : (S.kap + 1) % V.kapitel.length;
  // Läuft der Schritt gerade, hilft der große Knopf: zuerst zeigt er die Stelle, dann übernimmt die Person den Handgriff
  const laeuft = () => Z.open && !frei() && !$('stage').querySelector('.done2') && $('stage').querySelector('.foot .btn');
  const weiter = () => {
    const hilf = laeuft(); if (hilf) return hilf.click();
    if (V.weg.an) { const a = V.weg.schritt, f = V.weg.fn(); return !Z.open && U.view === 'talk' && T.at === a.haus && f ? V.game.play(f) : V.weg.hin(); }
    U.close(); Z.close(); V.weg.neu(naechsterTag()); D.kap = S.kap; angleichen(); bereich(V.weg.schritt.haus, { folgt: true }); kiraSagt(`${V.weg.kap.tag}: ${V.weg.kap.satz}.`);
  };
  const woche = () => U.open('woche', '#3b7fd0', b => {
    b.append(el('p', 'quote', 'Jeder Tag hat vier Schritte. Jeden machst du selbst im laufenden Macro.')); V.kapitel.forEach((k, i) => {
      const an = i === S.kap && V.weg.an, da = !!S.kapFertig[k.id], w = el('section', 'bk-tag' + (an ? ' an' : '') + (da ? ' da' : '')), o = el('ol'); w.append(el('small', '', da && !an ? `${k.tag}, geschafft` : an ? `${k.tag}, heute` : k.tag), el('h3', '', k.titel), el('p', 'small', k.satz)); k.schritte.forEach((s, j) => { const l = el('li', an && j < S.weg || da && !an ? 'on' : an && j === S.weg ? 'jetzt' : ''); l.append(ic(s.haus), el('span', '', s.titel)); o.append(l); }); w.append(o, knopf(an ? 'Weiter' : da ? 'Noch einmal' : 'Diesen Tag beginnen', 'btn mini' + (an ? '' : ' alt'), () => { if (!an) { V.weg.neu(i); D.kap = S.kap; angleichen(); } U.close(); weiter(); })); b.append(w);
    });
  }, { title: 'Deine Woche', sub: 'Montag bis Freitag, vier Schritte je Tag' });
  const tagLinie = () => {
    const sig = [V.firmen?.an, S.kap, S.weg, Object.keys(S.kapFertig).join(), S.punkte, U.view === 'talk' && T.at === V.weg.schritt?.haus, !!laeuft()].join('|'); if (sig === D.sig.tag) return; D.sig.tag = sig; const l = [], a = V.weg.schritt, k = V.weg.kap;
    V.kapitel.forEach((x, i) => { const an = i === S.kap, d = el('span', 'bk-d' + (an ? ' an' : S.kapFertig[x.id] ? ' da' : '')), p = el('i'); if (S.kapFertig[x.id] && !(an && V.weg.an)) p.append(ic('check')); d.append(p, el('b', '', an ? x.tag : x.tag.slice(0, 2))); if (an) { const s = el('span', 'bk-st'); x.schritte.forEach((y, j) => { const q = el('i', j < S.weg ? 'on' : j === S.weg ? 'jetzt' : ''); s.append(q); }); d.append(s); } l.push(d); }); D.woche.replaceChildren(...l);
    name(D.woche, `Deine Woche ansehen. ${k.tag}, ${V.weg.an ? `Schritt ${S.weg + 1} von ${V.auftrag.length}` : 'geschafft'}, ${S.punkte} Punkte`); const w = D.weiter, t = el('span'), neuT = !a && V.kapitel[naechsterTag()], da = a && U.view === 'talk' && T.at === a.haus;
    const kl = el('small', '', a ? `Schritt ${S.weg + 1} von ${V.auftrag.length}` : `${k.tag} ist geschafft`); if (a) kl.append(el('span', 'bei', ` · ${vor(kopf(a.haus))}, ${haus(a.haus).app}`));
    t.append(kl, el('b', '', a ? laeuft() ? 'Zeig mir, wo' : da ? 'Jetzt selbst machen' : a.titel : `Weiter mit ${neuT.tag}: ${neuT.kurz}`)); w.replaceChildren(t, ic('pfeil')); name(w, a ? `Weiter im Auftrag: ${a.titel}, bei ${vor(kopf(a.haus))}` : `Weiter mit ${neuT.tag}: ${neuT.titel}`); D.punkte.textContent = `${S.punkte} ${S.punkte === 1 ? 'Punkt' : 'Punkte'}`;
  };

  /* ------------------------------------------------------------------ KI-Kollegen bei der Arbeit */
  const kollegen = () => S.agents.map(a => { const r = V.game.run(a), e = D.ergebnis.get(a.id); return { a, r, e, w: r.st === 'block' ? 0 : e ? 1 : r.st === 'work' ? 2 : 3 }; }).sort((p, q) => p.w - q.w);
  const schau = () => { let neuDa = false; for (const a of S.agents) { const r = V.game.run(a), m = D.lauf.get(a.id) || { done: a.done, f: null }; if (r.f) m.f = r.f; if (a.done > m.done && m.f) { D.ergebnis.set(a.id, m.f); neuDa = true; } m.done = a.done; D.lauf.set(a.id, m); } return neuDa; };
  const abholen = (a, f) => { D.ergebnis.delete(a.id); V.sfx.ok(); kiraSagt(`${a.name} hat „${f.name}“ erledigt. Schau es dir an.`); arbeite(f.house); neu(); };
  const schiene = () => {
    const l = kollegen(), sig = l.map(x => [x.a.id, x.w, x.r.f?.id, x.e?.id, x.a.name].join(':')).join('|') + G.hireCost() + (S.punkte >= G.hireCost()); if (sig === D.sig.ki) return; D.sig.ki = sig; const hatte = D.ki.contains(document.activeElement) && document.activeElement.dataset.a;
    const z = l.slice(0, 3).map(({ a, r, e }) => { const b = knopf('', 'bk-a' + (r.st === 'block' ? ' fragt' : e ? ' fertig' : r.st === 'work' ? ' tut' : ''), () => { if (V.game.run(a).st === 'block') { D.offen = 'a-' + a.id; neu(); return handy() || Z.open ? alle() : D.liste.querySelector('.auf button')?.focus(); } const f = D.ergebnis.get(a.id); f ? abholen(a, f) : U.agent(a.id); }), i = el('span', 'hi'), t = el('span'); i.style.setProperty('--c', haus(a.house).color); i.append(ic('bot')); t.append(el('b', '', a.name), el('small', '', r.st === 'block' ? 'fragt dich etwas' : e ? 'ist fertig: ansehen' : r.st === 'work' && r.f ? r.f.name : a.role === 'worker' && !G.jobFor(a) ? 'wartet, bis du ihm etwas zeigst' : 'bereit')); b.append(i, t); b.dataset.a = a.id; name(b, `${a.name}: ${t.lastChild.textContent}`); return b; });
    if (l.length > 3) z.push(knopf(`Alle ${l.length}`, 'bk-a mehr', () => U.team())); if (!l.length) z.push(el('p', '', 'Ein KI-Kollege macht für dich weiter, was du schon einmal selbst gemacht hast.')); const n = knopf(l.length ? 'Einstellen' : 'Ersten einstellen', 'bk-a neu', () => U.hire(D.h), 'plus'); name(n, `KI-Kollegen einstellen, kostet ${G.hireCost()} Punkte`); D.ki.replaceChildren(...z, n); if (hatte) D.ki.querySelector(`[data-a="${CSS.escape(hatte)}"]`)?.focus({ preventScroll: true }); D.kiZahl.textContent = l.length || '';
  };

  /* ------------------------------------------------------------------ Nachziehen: nur, was sich wirklich geändert hat */
  const satz = () => {
    const id = D.h, h = haus(id), p = h.head, a = V.weg.an && V.weg.schritt.haus === id ? V.weg.schritt : null, o = !a && V.game.orders[id], z = !a && V.alarm.offen().find(z => !z.live && z.haus === id), sig = [id, a?.titel, o?.text, z?.nr, V.firmen?.an, S.met[p]].join('|'); if (sig === D.sig.sag) return; D.sig.sag = sig;
    const t = el('div'), r = el('div', 'bk-sk'); t.append(el('b', '', `${V.people[p].name}`), el('p', '', a ? a.sagt : z ? z.art === 'stumm' ? 'Mein Mikrofon ist gerade aus. Sprich mich kurz an.' : 'Ihr seht meinen Bildschirm gerade nicht. Sprich mich kurz an.' : o ? o.text : S.met[p] ? h.jetzt : h.greet));
    if (a && V.weg.fn()) r.append(knopf('Selbst machen', 'btn mini blau', () => V.game.play(V.weg.fn()))); else if (o) r.append(knopf('Selbst machen', 'btn mini blau', () => V.game.play(o.f, id))); r.append(knopf(`Mit ${vor(p)} reden`, 'btn mini alt', () => T.open(id))); D.sag.replaceChildren(t, r); D.sag.classList.toggle('auftrag', !!a); D.sag.style.animation = 'none'; void D.sag.offsetWidth; D.sag.style.animation = ''; name(D.start, `Hier arbeiten: ${h.app} im laufenden Macro öffnen`);
  };
  const leute = () => { for (const id of V.reihe) { const f = D.figur[id], b = braucht(id), h = haus(id), redet = X.state === 'speak' && X.who === f.pid || U.view === 'talk' && T.at === id; f.b.classList.toggle('ruft', !!b); if (f.f !== b) { f.f = b; f.ruf.replaceChildren(...(b ? [ic(b === 'auftrag' ? 'pfeil' : b === 'ticket' ? 'alarm' : 'bell')] : [])); f.ruf.className = 'bk-ruf' + (b ? ' r-' + b : ''); } f.ruhe = redet ? 'redet' : b ? 'winkt' : 'steht'; setzPose(f.pid); const t = `${V.people[f.pid].name}, ${h.app}${b === 'auftrag' ? ', hier geht dein Auftrag weiter' : b ? ', braucht dich' : ''}`; if (f.t2 !== t) { f.t2 = t; name(f.b, t); f.b.title = t; } } };
  const wartet = () => {
    const l = posten(), sig = l.map(p => p.key).join() + D.offen + (D.folge?.key || '') + V.runde.tag + V.weg.an + D.schwebt.size + innerWidth + 'x' + innerHeight + Z.open; D.n = l.length; if (sig !== D.sig.liste) { D.sig.liste = sig; let m = 3; do fuelle(D.liste, l, m); while (--m && !handy() && D.liste.scrollHeight > D.liste.clientHeight + 6); D.alle?.(); D.fokus = false; const w = l[0]; D.mehr.hidden = l.length <= m + 1 && !(m < 2 && l.length) && !V.runde.liste.some(e => V.runde.los(e)); D.mehr.textContent = l.length ? `Alle (${l.length})` : 'Heute entschieden'; name(D.mehr, `Alle ansehen, ${l.length} offen`); for (const n of D.zahlen) { n.textContent = l.length; n.hidden = !l.length; } D.blick.replaceChildren(...(w ? [w.von ? U.face(w.von) : ic('bell'), el('span', '', w.titel)] : [ic('check'), el('span', '', 'Niemand wartet auf dich.')])); D.blick.append(el('i', 'nr', String(l.length))); D.blick.lastChild.hidden = !l.length; }
    const s = kiraSatz(l.length); if (D.kira.satz.textContent !== s) { D.kira.satz.textContent = s; D.kira.satz.classList.toggle('lang', s.length > 62); } const v = vorschlaege(l), vs = v.map(x => x[0]).join('|'); if (vs !== D.sig.chips) { D.sig.chips = vs; const i = [...D.kira.chips.children].indexOf(document.activeElement); D.kira.chips.replaceChildren(...v.map(([t, f]) => knopf(t, 'chip', f))); if (i >= 0) D.kira.chips.children[i]?.focus({ preventScroll: true }); } D.kira.mic.hidden = !X.canHear || !!V.rede?.knopf; D.kira.mic.classList.toggle('listen', X.state === 'listen'); D.kira.ein.placeholder = X.state === 'listen' ? 'Ich höre zu …' : 'Sag mir, was du brauchst';
  };
  const zeichne = () => {
    if (!D) return; D.soll = 0; if (D.kap !== S.kap) { D.kap = S.kap; angleichen(); } if (T.at !== D.at) { D.at = T.at; if (haus(T.at) && T.at !== D.h) { const id = T.at; bereich(id, { folgt: true }); if (frei() && D.macro !== id) { D.macro = id; Z.frei(id); } else if (Z.open && !frei()) Z.close(); } }
    lage(); tagLinie(); satz(); leute(); wartet(); schiene(); for (const b of document.querySelectorAll('#l-liste .bk-hier')) if (b.id !== 'l-' + D.h) b.classList.remove('bk-hier'); $('l-' + D.h)?.classList.add('bk-hier');
  };
  const neu = () => { if (D && !D.soll) D.soll = requestAnimationFrame(zeichne); };
  // Wo liegt was: überblicken, in Macro arbeiten, daneben ein Gespräch oder die Liste
  const lage = () => {
    const an = Z.open, r = D.root.classList, c = an ? $('stage').style.getPropertyValue('--h').trim() : ''; if (c !== D.stF) { D.stF = c; const h = V.houses.filter(h => h.color === c); if (h.length === 1 && h[0].id !== D.h) bereich(h[0].id, { folgt: true }); if (h.length === 1) D.macro = h[0].id; }
    if (!an) { D.blatt = false; D.seite = innerWidth >= 1760; } r.toggle('arbeit', an); r.toggle('fuehrt', an && !frei()); r.toggle('spricht', !!U.view); r.toggle('redet', U.view === 'talk' && T.at === D.h); body.classList.toggle('bk-blatt', an && !!U.view && D.blatt); body.classList.toggle('bk-seite', an && !U.view && D.seite && !handy() && !hoch()); body.classList.toggle('bk-mitkira', !an && U.view === 'talk' && T.at === 'server'); D.bw.setAttribute('aria-expanded', body.classList.contains('bk-seite')); const u = D.scheibe[D.h].u; if (u !== D.bildAlt) { D.bildAlt = u; body.style.setProperty('--bk-bild', u ? `url("${u}")` : 'none'); } const s = body.className; if (s !== D.lageAlt) { D.lageAlt = s; Z.fit(); } };

  /* ------------------------------------------------------------------ Einstieg: drei kurze Hinweise, jederzeit überspringbar */
  const zeigHinweise = () => {
    const l = handy() ? [[D.start, 'Das ist Macro. Tipp hier, und du arbeitest wirklich darin. Wischen wechselt den Bereich.'], [D.weiter, 'Hier geht dein Tag weiter. Dein Team führt dich Schritt für Schritt.'], [D.blick, 'Wer etwas von dir braucht, steht hier. KIRA ist der leuchtende Knopf darunter.']] : [[D.start, 'Das ist Macro. Klick hier, und du arbeitest wirklich darin.'], [D.weiter, 'Hier geht dein Tag weiter. Dein Team führt dich Schritt für Schritt.'], [D.liste, 'Wer etwas von dir braucht, steht hier. Du entscheidest mit einem Klick.']]; let i = -1, t = 0;
    const k = el('div', 'bk-tipp'), p = el('p'), n = el('small'), r = el('div', 'row'), los = U.btn('Weiter', 'btn mini', () => geh()), aus = U.btn('Überspringen', 'btn mini alt', () => ende()); k.setAttribute('role', 'dialog'); k.setAttribute('aria-label', 'Kurze Einführung'); p.setAttribute('aria-live', 'polite'); r.append(aus, los); k.append(n, p, r); D.root.append(k);
    const ende = () => { halt(t); k.remove(); D.root.classList.remove('lernt'); D.root.querySelectorAll('.bk-licht').forEach(e => e.classList.remove('bk-licht')); D.tipp = null; D.weiter.classList.add('ruft'); spaeter(6000, () => D.weiter.classList.remove('ruft')); }, geh = () => { halt(t); if (++i >= l.length) return ende(); const [z, s] = l[i]; D.root.querySelectorAll('.bk-licht').forEach(e => e.classList.remove('bk-licht')); z.classList.add('bk-licht'); n.textContent = `${i + 1} von ${l.length}`; p.textContent = s; los.textContent = i === l.length - 1 ? 'Verstanden' : 'Weiter'; k.style.animation = 'none'; void k.offsetWidth; k.style.animation = ''; const a = z.getBoundingClientRect(), o = D.root.getBoundingClientRect(), b = k.offsetWidth, h = k.offsetHeight, unter = a.bottom + h + 24 < innerHeight; k.style.left = klemm(a.left + a.width / 2 - o.left - b / 2, 12, o.width - b - 12) + 'px'; k.style.top = klemm(unter ? a.bottom - o.top + 16 : a.top - o.top - h - 16, 12, o.height - h - 12) + 'px'; k.dataset.seite = unter ? 'u' : 'o'; k.style.setProperty('--px', klemm(a.left + a.width / 2 - o.left - parseFloat(k.style.left), 28, b - 28) + 'px'); t = spaeter(4600, geh); };
    D.tipp = ende; D.root.classList.add('lernt'); geh(); los.focus({ preventScroll: true });
  };

  /* ------------------------------------------------------------------ Aufbau */
  const baue = host => {
    const ab = new AbortController(), sig = { signal: ab.signal }, root = el('div', 'bk'), start = V.weg.an ? V.weg.schritt.haus : V.reihe[0]; D = { root, ab, h: start, at: T.at, kap: S.kap, uhren: new Set(), beob: [], sig: {}, scheibe: {}, figur: {}, schwebt: new Map(), lauf: new Map(), ergebnis: new Map(), offen: '', folge: null, kira: { bis: 0 }, regung: 0, wach: jetzt() + 14000, takt: 0, zahlen: [], n: 0, dreh: 0, phase: 'zu' };
    root.append(el('div', 'bk-raum'));
    // Kopf: Tageslinie und der eine große Knopf
    const kp = el('header', 'bk-kopf'), wo = D.woche = knopf('', 'bk-woche', woche); D.punkte = el('span', 'bk-pkt'); D.weiter = knopf('', 'bk-weiter', weiter); kp.append(wo, D.punkte, D.weiter);
    // Mitte: Bogen aus Scheiben, davor Satz und Leute
    const mi = el('section', 'bk-mitte'), ring = D.ring = el('div', 'bk-ring'); mi.setAttribute('aria-label', 'Bereiche von Macro'); for (const id of V.reihe) { const h = haus(id), b = el('div', 'bk-s'), im = el('img'), k = el('span', 'bk-sn'), t = el('span'); im.alt = ''; im.draggable = false; t.append(el('b', '', h.app), el('small', '', h.name)); k.append(ic(id), t); const bi = el('span', 'bk-bi'); bi.append(im); b.append(k, bi); b.dataset.k = 0; b.style.setProperty('--c', h.color); b.setAttribute('aria-hidden', 'true'); ring.append(b); D.scheibe[id] = { b, im }; }
    D.start = knopf('', 'bk-start', () => arbeite()); D.start.append(ic('screen'), el('span', '', 'Hier arbeiten')); D.sag = el('div', 'bk-sag'); D.pf = [-1, 1].map(k => { const b = knopf('', 'bk-pf ' + (k < 0 ? 'l' : 'r'), () => bereich(nachbar(k))); b.append(ic('hoch'), el('span')); return b; });
    const le = el('div', 'bk-leute'); le.setAttribute('role', 'group'); le.setAttribute('aria-label', 'Dein Team'); for (const id of V.reihe) { const h = haus(id), b = knopf('', 'bk-p', () => { if (Z.open) return id === D.h ? T.open(id) : bereich(id); T.open(id); }), im = el('img'), f = el('span', 'bk-f'), ruf = el('i', 'bk-ruf'); im.src = `img/leute/${h.head}-steht.webp`; im.alt = ''; im.draggable = false; f.append(im); b.append(f, ruf, el('span', 'bk-n', h.app)); b.dataset.k = 0; le.append(b); D.figur[id] = { b, im, ruf, pid: h.head, ruhe: 'steht', jetzt: 'steht', kurz: '' }; }
    const bo = el('div', 'bk-boden'); bo.append(el('i'), el('i'), el('i')); const wand = el('div', 'bk-wand'); wand.append(ring); const wl = knopf('', 'bk-wahl', bereiche, 'menu'); name(wl, 'Alle Bereiche'); mi.append(bo, D.pf[0], wand, wl, D.start, D.sag, D.pf[1]);
    // KIRA
    const ki = el('section', 'bk-kira'), taste = V.rede?.knopf?.({ gross: true }), orb = taste || knopf('', 'bk-orb', sprich), c = el('canvas'), kk = el('div', 'bk-kk'), f = el('form', 'say2'), ein = el('input'), mic = knopf('', 'mic', sprich), go = el('button', 'send'); ki.setAttribute('aria-label', 'KIRA'); c.width = c.height = 280; if (taste) taste.classList.add('bk-orb', 'bk-rk'); else { orb.append(c); name(orb, 'KIRA, sag mir, was du brauchst'); } ein.type = 'text'; ein.id = 'bk-ein'; ein.maxLength = 300; ein.autocomplete = 'off'; ein.setAttribute('enterkeyhint', 'send'); name(ein, 'KIRA sagen, was du brauchst'); mic.append(ic('mic'), el('i', 'wv')); name(mic, 'Sprechen'); go.type = 'submit'; go.append(ic('send')); name(go, 'Senden'); f.append(ein, mic, go); f.onsubmit = e => { e.preventDefault(); V.sfx.start(); if (!ein.value.trim()) return ein.focus(); frag(ein.value); };
    Object.assign(D.kira, { satz: el('p', 'bk-ks'), ein, mic, chips: el('div', 'bk-chips'), orb: taste ? { male() { }, tick() { } } : kugel(c) }); D.kira.satz.setAttribute('aria-live', 'polite'); kk.append(D.kira.satz, f, D.kira.chips); ki.append(orb, kk); D.kira.b = orb;
    // Wartende
    const wa = el('section', 'bk-warten'), wh = el('header'); wa.setAttribute('aria-label', 'Wer wartet auf mich'); D.liste = el('div', 'bk-liste'); D.mehr = knopf('', 'bk-mehr', alle); wh.append(el('h2', '', 'Wer wartet auf mich'), D.mehr); wa.append(wh, D.liste); D.blick = knopf('', 'bk-blick', alle); name(D.blick, 'Wer wartet auf mich');
    // KI-Kollegen
    const ks = el('section', 'bk-schiene'); ks.setAttribute('aria-label', 'KI-Kollegen'); D.ki = el('div', 'bk-ki'); ks.append(el('b', 'bk-kh', 'KI-Kollegen'), D.ki);
    // Während der Arbeit in Macro: Liste und KI-Kollegen als zwei Knöpfe neben KIRA
    const band = el('div', 'bk-band'), bw = D.bw = knopf('', 'bk-bk', () => { if (hoch()) return alle(); D.seite = !body.classList.contains('bk-seite'); if (U.view) { U.close(); D.seite = true; } neu(); }), bn = el('i', 'nr'), bk = knopf('', 'bk-bk', () => U.team()); bw.append(ic('bell'), el('span', '', 'Wer wartet'), bn); D.kiZahl = el('i', 'nr'); bk.append(ic('bot'), el('span', '', 'KI-Kollegen'), D.kiZahl); D.zahlen.push(bn); band.append(bw, bk);
    D.sagt = el('p', 'sr'); D.sagt.setAttribute('aria-live', 'polite'); const sp = el('div', 'bk-spalte'); sp.append(ki, wa); root.append(kp, mi, le, D.blick, sp, ks, band, D.sagt); host.replaceChildren(root); $('stage').setAttribute('aria-modal', 'false');

    /* Ziehen und Wischen: die Scheiben folgen dem Finger, ab einem Fünftel springt der Bogen weiter */
    let zug = null, rad = 0; ring.addEventListener('pointerdown', e => { if (e.button) return; zug = { x: e.clientX, y: e.clientY, id: e.pointerId, d: 0, an: false }; }, sig);
    ring.addEventListener('pointermove', e => { if (!zug || e.pointerId !== zug.id) return; const dx = e.clientX - zug.x; if (!zug.an) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - zug.y)) return; zug.an = true; ring.setPointerCapture(zug.id); root.classList.add('zieht'); } zug.d = klemm(dx / (D.scheibe[D.h].b.offsetWidth || 400), -1, 1); ring.style.setProperty('--zug', zug.d); }, sig);
    const los = e => { if (!zug || e.pointerId !== zug.id) return; const z = zug; zug = null; if (z.an) { root.classList.remove('zieht'); ring.style.setProperty('--zug', 0); D.zugAus = jetzt(); if (e.type === 'pointerup' && Math.abs(z.d) > .16) bereich(nachbar(z.d > 0 ? -1 : 1)); } }; ring.addEventListener('pointerup', los, sig); ring.addEventListener('pointercancel', los, sig);
    ring.addEventListener('click', e => { if (jetzt() - (D.zugAus || -999) < 250) return; const s = e.target.closest('.bk-s'); if (!s) return; V.sfx.start(); const k = +s.dataset.k; k ? bereich(nachbar(k)) : arbeite(); }, sig);
    root.addEventListener('wheel', e => { if (Z.open || Math.abs(e.deltaX) < 24 || Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.5 || jetzt() < rad) return; rad = jetzt() + 520; bereich(nachbar(e.deltaX > 0 ? 1 : -1)); }, { ...sig, passive: true });
    // Tiefe: Scheiben und Leute verschieben sich beim Bewegen der Maus ein wenig gegeneinander
    let px = 0; root.addEventListener('pointermove', e => { wach(); if (e.pointerType !== 'mouse' || px || Z.open || body.classList.contains('plain') || ruhig()) return; px = requestAnimationFrame(() => { px = 0; if (!D) return; root.style.setProperty('--mx', (e.clientX / innerWidth - .5).toFixed(3)); root.style.setProperty('--my', (e.clientY / innerHeight - .5).toFixed(3)); }); }, { ...sig, passive: true });
    D.start.addEventListener('pointerenter', () => V.live?.vor(), sig);
    document.addEventListener('pointerdown', e => { if (root.classList.contains('kiraauf') && !e.target.closest('.bk-kk,.bk-orb')) kiraAuf(false); if (D.tipp && !e.target.closest('.bk-tipp')) D.tipp(); }, sig);
    // Tastatur: Pfeile wechseln den Bereich, Schrägstrich führt zu KIRA, Esc schließt zuerst, was daneben offen ist
    addEventListener('keydown', e => {
      if (body.classList.contains('title') || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return; wach(); const tippt = e.target.closest?.('input,textarea,select,[contenteditable]');
      if (e.key === 'Escape') { if (D.tipp) { e.preventDefault(); return D.tipp(); } if (root.classList.contains('kiraauf')) { e.preventDefault(); return kiraAuf(false); } if (Z.open && body.classList.contains('bk-blatt')) { e.preventDefault(); return U.close(); } if (Z.open && body.classList.contains('bk-seite')) { e.preventDefault(); D.seite = false; return neu(); } return; }
      if (tippt || e.target.closest?.('#sheet')) return; if (e.key === '/') { e.preventDefault(); if (handy()) kiraAuf(true); ein.focus(); return; } const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!k || Z.open && !frei()) return; e.preventDefault(); bereich(nachbar(k)); if (document.activeElement?.classList.contains('bk-p')) D.figur[D.h].b.focus({ preventScroll: true });
    }, { ...sig, capture: true });
    // Das Leistenzeichen „Start“ führt auch aus Macro zurück zum Überblick
    $('leiste').addEventListener('click', e => { if (Z.open && e.target.closest('#l-start,#l-uebersicht')) Z.close(); }, sig);
    const farbe = () => root.classList.toggle('dunkel', dunkel()); farbe(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', farbe, sig); addEventListener('resize', neu, sig);
    const m1 = new MutationObserver(farbe), m2 = new MutationObserver(neu), m3 = new MutationObserver(() => { if (Z.open) D.blatt = true; neu(); }); m1.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); m2.observe($('stage'), { attributes: true, attributeFilter: ['hidden', 'class'] }); m3.observe($('sheet'), { childList: true, attributes: true, attributeFilter: ['hidden'] }); D.beob.push(m1, m2, m3);
    stelle(true); D.kira.orb.male('idle'); zeichne();
  };

  // Zuhörer der Basis kennen kein Abmelden. Darum einmal für immer anmelden und nur handeln, wenn die Brücke steht.
  G.on('entschieden', () => D && neu()).on('learned', f => D && pose(kopf(f.house), 'jubelt', 2600)).on('hired', a => D && kiraSagt(`${a.name} gehört jetzt zum Team.`)).on('punkte', n => {
    if (!D || !(n > 0) || body.classList.contains('title')) return; const p = el('i', 'bk-plus', `+${n}`); D.punkte.after(p); spaeter(1400, () => p.remove()); neu();
  });
  X.on(() => { if (D) { wach(); neu(); } });

  V.sicht.reg({
    id: ID, name: 'Kommandobrücke', satz: 'Macro groß in der Mitte, dein Team und KIRA drumherum. Alles mit einem Griff.', bild: 'img/sicht/bruecke.webp', welt: false,
    start(host) { baue(host); if (!body.classList.contains('title')) spaeter(2500, () => V.live?.vor()); },
    stopp() { if (!D) return; for (const k of [...D.schwebt.keys()]) lande(k); const d = D; D = null; d.ab.abort(); cancelAnimationFrame(d.soll); for (const t of d.uhren) clearTimeout(t); for (const b of d.beob) b.disconnect(); body.classList.remove('bk-blatt', 'bk-seite', 'bk-mitkira'); body.style.removeProperty('--bk-bild'); $('stage').setAttribute('aria-modal', 'true'); document.querySelectorAll('.bk-hier').forEach(e => e.classList.remove('bk-hier')); },
    neu, zeige: id => bereich(id),
    tick(d) {
      if (!D) return; D.kira.orb.tick(d); if ((D.takt -= d) < 0) { D.takt = .5; const l = D.n; if (schau() || S.agents.length && kollegen().map(x => x.w + (x.r.f?.id || '')).join() !== D.kiAlt || posten().length !== l) { D.kiAlt = kollegen().map(x => x.w + (x.r.f?.id || '')).join(); neu(); } }
      // Sobald das laufende Macro aufgeht, kommt es aus der Tiefe nach vorn oder dreht sich von der Seite herein
      const p = V.Live?.phase; if (p === D.phase) return; const alt = D.phase; D.phase = p; if (p !== 'hin' || ruhig() || handy() || !V.Live.rahmen?.animate) return; const s = alt === 'zu' && D.auf ? 0 : D.dreh; D.auf = 0;
      V.Live.rahmen.animate([{ transform: s ? `perspective(1500px) translateX(${s * 34}%) rotateY(${s * -30}deg) scale(.86)` : 'perspective(1500px) translateY(2%) scale(.72)', opacity: 0 }, { opacity: 1, offset: .55 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.85,.25,1)' });
    },
    anfang(erstesMal) { if (!D) return; wach(); D.regung = jetzt() + 1500; spaeter(2500, () => V.live?.vor()); if (erstesMal) spaeter(500, zeigHinweise); else { kiraSagt(`Willkommen zurück. ${kiraSatz(posten().length)}`, 9000, true); } },
  });
}
