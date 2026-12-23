// Rückblick: alles wird mitgeschrieben, überall kann man zurück und vor. Drei Lagen, immer beschriftet:
// live (es passiert jetzt) · rueckblick (du siehst eine Aufnahme) · kopie (du probierst ab hier selbst, das Original bleibt).
// Grundsatz: Beim Abspielen wird nichts noch einmal ausgeführt. Der Rückblick zeichnet nur, er ruft nie A.gib, A.antworte oder V.echt auf.
// Aufbau: 1 Gedächtnis (schreiben, verdichten, Beispiele) · 2 Leiste zum Spulen · 3 Kopie im laufenden Macro · 4 Blatt „Rückblick“, der ganze Tag
{
  const S = V.S, G = V.G, U = V.ui, el = V.el, A = V.arbeit, on = new Set(), MIN = 6e4, STD = 36e5, MEHR = 480, KEY = f => 'kira-zeit-' + (f || 'start'), ruhig = matchMedia('(prefers-reduced-motion:reduce)');
  let L = [], firma = '', era = 0, stand = 0, uhrS = 0, gemerkt = 0, letzteNr = 0; const nrs = new WeakMap(), leisten = new Set();
  const firmaJetzt = () => V.firmen?.an || 'start', kl = (x, a, b) => Math.max(a, Math.min(b, x)), hm = t => new Date(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }), hms = t => new Date(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const kurz = (t, n = 160) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
  const btn = (t, c, f) => { const b = el('button', c, t); b.onclick = f; return b; };
  // Eigene Zeichen, damit der Baustein von nichts abhängt
  const BILD = { zeit: '<path d="M4 12a8.200 8.200 0 1 0 2.500-5.900M4 4.200v4.300h4.300M12 7.600V12l3 1.900"/>', los: '<path fill="currentColor" d="M8.500 6v12l9.500-6z"/>', halt: '<path stroke-width="3" d="M9 6.500v11M15 6.500v11"/>', vorige: '<path fill="currentColor" d="M18 6.500v11L9.500 12z"/><path d="M6.500 6.500v11"/>', naechste: '<path fill="currentColor" d="M6 6.500v11l8.500-5.500z"/><path d="M17.500 6.500v11"/>', selbst: '<path d="M9.500 12.500V5.800a1.600 1.600 0 0 1 3.200 0v4.700l4.700.9a2 2 0 0 1 1.600 2.300l-.7 4a3 3 0 0 1-3 2.500h-2.800a3.500 3.500 0 0 1-2.700-1.300l-3.600-4.500a1.500 1.500 0 0 1 2.200-2z"/>', links: '<path d="m14.500 6-6 6 6 6"/>', nein: '<path fill="currentColor" stroke="none" d="M6 11.500V6.800a1.400 1.400 0 0 1 2.800 0V10h.6V4.700a1.400 1.400 0 0 1 2.800 0V10h.6V5.300a1.400 1.400 0 0 1 2.800 0v5.200h.6V7.400a1.400 1.400 0 0 1 2.800 0V15a6.200 6.200 0 0 1-6.200 6.200h-.7c-2.400 0-4-1-5.200-3.100l-2.300-4a1.450 1.450 0 0 1 2.400-1.600z"/>' };
  const zeichen = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ic'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = BILD[n]; return s; };
  const punktz = (c, z) => { const i = el('i', c); i.append(z === 'hand' ? zeichen('nein') : z); return i; }; // Ein Nein ist kein Fehler: Es bekommt eine graue Hand, kein rotes Kreuz

  /* ---------- Wer und was: KI-Kollegen, Menschen und du, alle gleich behandelt ---------- */
  const wer = id => { const k = A.von(id), h = V.houses.find(h => h.head === id), p = V.people[id]; return k ? { id, name: k.name, farbe: k.farbe, haus: k.haus, ki: true } : id === 'du' ? { id, name: 'Du', farbe: '#ffae00' } : { id, name: p?.name || L.findLast(x => x.wer === id && x.name)?.name || 'Jemand', farbe: h?.color || '#5fa3e6', haus: h?.id }; }, vor = id => wer(id).name.split(' ')[0];
  const weg = fn => V.tours?.[fn], bein = x => x.schritt !== undefined && !!weg(A.rezept(x.r)?.fn || x.fn);
  const rezept = x => A.rezept(x.r) || (weg(x.fn) ? { id: '', wer: x.wer, fn: x.fn, titel: x.titel || V.byId[x.fn]?.name || '', ich: [], ergebnis: x.satz } : null);
  // Teilt ein Mensch seinen Bildschirm gerade nicht, zeigt auch der Rückblick ihn nicht. Beispiele und KI-Kollegen sind immer zu sehen
  const darf = x => !x || !!x.bsp || x.wer === 'du' || !!A.von(x.wer) || V.freigabe?.schirm?.(x.wer)?.an !== false;

  /* ---------- 1 Gedächtnis ---------- */
  // Was sich aus dem Auftrag ergibt, wird nicht gespeichert, das hält den Speicher klein
  const folgt = x => { const r = A.rezept(x.r); return r ? { haus: V.byId[r.fn]?.house, titel: r.titel, fn: r.fn, von: weg(r.fn)?.steps.length, satz: x.art === 'frage' ? r.frag?.text : x.phase === 'fertig' ? r.ergebnis : r.ich[Math.min(x.schritt || 0, r.ich.length - 1)] } : {}; };
  const packen = x => { const d = folgt(x), o = {}; for (const k in x) if (k !== 'bild' && x[k] !== undefined && x[k] !== d[k]) o[k] = x[k]; return o; }, auspacken = o => ({ ...folgt(o), ...o });
  const sichern = () => { clearTimeout(uhrS); uhrS = 0; if (!firma) return; try { localStorage.setItem(KEY(firma), JSON.stringify(L.map(packen))); } catch (e) { /* voll oder gesperrt: dann gilt es bis zum Schließen */ } }, spaeter = () => { uhrS ||= setTimeout(sichern, 1500); };
  const laden = () => { firma = firmaJetzt(); era = S.era; let l = []; try { l = JSON.parse(localStorage.getItem(KEY(firma))) || []; } catch (e) { /* ohne Speicher beginnt die Kapsel neu */ } L = (Array.isArray(l) ? l : []).filter(x => x && Number.isFinite(x.t) && typeof x.art === 'string').map(auspacken).sort((a, b) => a.t - b.t); beispiele(); verdichten(); stand++; };
  const bereit = () => { if (firma !== firmaJetzt()) { if (firma) sichern(); laden(); } };
  /* Verdichten: Je älter, desto weniger Zwischenbilder. Fragen, Antworten und Ergebnisse bleiben immer stehen.
     bis 10 Minuten alles · bis 3 Stunden ein Bild je Schritt · danach Anfang und Ergebnis · nach 36 Stunden nichts mehr */
  const verdichten = () => {
    const j = Date.now(), halten = new Set([...leisten].map(z => z.eintrag)), lebt = new Set(A.alle().map(l => nrs.get(l))), wichtig = x => x.art !== 'arbeit' && x.art !== 'mensch' || x.phase === 'fertig', erste = new Set();
    let l = L.filter(x => { const a = j - x.t; if (a > 36 * STD) return false; if (halten.has(x) || lebt.has(x.nr) || a < 10 * MIN || wichtig(x)) return true; if (x.phase !== 'tut') return false; if (a < 3 * STD) return true; const k = x.wer + x.nr; return !erste.has(k) && !!erste.add(k); });
    if (l.length > MEHR) { const zuviel = l.length - MEHR; let n = 0; l = l.filter(x => n >= zuviel || halten.has(x) || lebt.has(x.nr) ? true : (n++, false)); } if (l.length !== L.length) { L = l; stand++; } gemerkt = 0;
  };
  const melde = x => { for (const f of [...on]) try { f(x); } catch (err) { console.error(err); } };

  // Der Tag beginnt nicht leer: glaubwürdige Vorgänge der letzten Stunden aus den vorhandenen Aufträgen, alle als Beispiel gekennzeichnet (bsp)
  const KI_TAG = [[186, 'post', 'ja', 38], [161, 'zusage'], [139, 'merken'], [118, 'frist'], [94, 'antwort', 'ja', 96], [73, 'ablage'], [57, 'freiezeit', 'nein', 52], [41, 'kundenakte'], [27, 'rueckblick'], [15, 'angebot'], [7, 'mailsuche']];
  const MENSCH_TAG = [[178, 'uhr-neu-abwesend', 'Urlaub für Mittwoch eingetragen', 'Alle sehen es im Kalender.'], [168, 'halle-channels', 'Gruppenchat fürs Sommerfest angelegt', 'Sophie ist dabei, die erste Nachricht steht.'], [152, 'post-whatsapp-chats', 'Herrn Praxmarer auf WhatsApp geantwortet', 'Er weiß jetzt, wann der Probelauf beginnt.'], [131, 'werk-task-dependencies', 'Mietvertrag abgehakt', 'Felix darf jetzt die Rechner bestellen.'], [109, 'tor-password-vault', 'Zugang zum Kundenportal in den Tresor gelegt', 'Niemand braucht mehr einen Zettel.'], [88, 'funk-meeting-links', 'Jan Petersen von Nordlicht eingeladen', 'Das erste Gespräch ist am Mittwoch um zwölf.'], [79, 'geld-neu-beleg', 'Beleg vom Westufer Hotel zugeordnet', 'Zahlung und Rechnung gehören jetzt zusammen.'], [64, 'schreib-canvas', 'Organigramm ergänzt', 'Nina Roth gehört jetzt zum Marketing.'], [49, 'werft-github-prs', 'Änderung am Programm geprüft', 'Es fehlt nur noch ein Ja.'], [35, 'kraft-agent-laeufe', 'Wochenbericht vorgezogen', 'Der Bericht ist da, die Quellen stehen dabei.'], [21, 'wurzel-neu-schnellsuche', 'Notizen zu Donautal gefunden', 'Ein Wort in der Suche hat gereicht.'], [11, 'markt-crm-records', 'Telefonat mit der Bäckerei Steinbauer festgehalten', 'Antwort bis Freitag, das steht jetzt in der Akte.']];
  const beispiele = () => {
    const j = Date.now(); if (L.some(x => !x.bsp && x.t > j - 3 * STD) && L.some(x => x.bsp) || L.some(x => x.bsp && x.t > j - STD)) return; L = L.filter(x => !x.bsp); const grenze = L.at(-1)?.t || 0;
    for (const [min, id, antwort, warten] of KI_TAG) {
      const r = A.rezept(id), w = r && weg(r.fn); if (!w) continue; let t = j - min * MIN; const nr = t, e = x => { L.push(auspacken({ t, art: 'arbeit', wer: r.wer, r: id, nr, bsp: 1, ...x })); };
      for (let i = 0; i < w.steps.length; i++) { e({ schritt: i, phase: 'schaut' }); t += 1500; if (antwort && r.frag?.bei === i) { e({ art: 'frage', schritt: i, phase: 'fragt' }); t += warten * 1000; e({ art: antwort, schritt: i, phase: antwort === 'ja' ? 'geht' : 'fragt', satz: `Clara hat ${antwort === 'ja' ? 'Ja' : 'Nein'} gesagt.` }); t += 900; if (antwort === 'nein') break; } e({ schritt: i, phase: 'tut' }); t += w.steps[i].do === 'type' ? 4200 : 1900; }
      e(antwort === 'nein' ? { schritt: r.frag.bei, phase: 'fertig', satz: r.nein } : { schritt: w.steps.length, phase: 'fertig' });
    }
    for (const [min, fn, titel, satz] of MENSCH_TAG) {
      const w = weg(fn), haus = V.byId[fn]?.house, h = haus && G.house(haus); if (!w || !h || A.von(h.head)) continue; let t = j - min * MIN; const nr = t + 1, von = w.steps.length;
      for (let i = 0; i <= von; i++) { L.push({ t, art: 'mensch', wer: h.head, haus, fn, titel, satz: i < von ? `Schritt ${i + 1} von ${von}` : satz, nr, schritt: i, von, phase: i < von ? 'tut' : 'fertig', bsp: 1 }); t += 14e3 + (fn.length * 7 + i * 5) % 9 * 1e3; }
    }
    L = L.filter(x => !x.bsp || x.t > grenze).sort((a, b) => a.t - b.t); spaeter();
  };

  // Die Reihe eines KI-Kollegen oder Menschen. Hat ein Eintrag kein eigenes Bild (ein Gespräch), gilt das letzte davor. x.bild sagt, von wann das Bild ist
  const lager = new Map(), huelle = new WeakMap();
  const reihe = id => {
    bereit(); const c = lager.get(id); if (c?.stand === stand) return c.l; let s = null, b = 0; const l = []; for (const x of L) if (x.wer === id) { if (bein(x)) { if (x.art === 'arbeit' || x.art === 'mensch' || !s || s.nr !== x.nr) b = x.t; s = x; x.bild = b; l.push(x); } else if (s) { let h = huelle.get(x); if (!h || h.s !== s) huelle.set(x, h = { s, e: { ...s, ...x, r: s.r, fn: s.fn, schritt: s.schritt, von: s.von, phase: s.phase, nr: s.nr, bild: b, ohne: true } }); l.push(h.e); } } lager.set(id, { stand, l }); return l;
  };

  const Z = V.zeit = {
    auf(f) { on.add(f); return () => on.delete(f); },
    // Etwas festhalten: { art: arbeit|frage|ja|nein|pause|gespraech|runde|mensch|punkte|kopie|…, wer, haus, titel, satz, fn, … }
    merk(e) {
      bereit(); const x = { t: Date.now(), ...e }, v = L.at(-1); x.titel &&= kurz(x.titel); x.satz &&= kurz(x.satz); if (!x.wer && (x.art === 'punkte' || !x.haus)) x.wer = 'du'; if (!x.wer) x.wer = G.house(x.haus)?.head || 'du';
      if (v && !x.r && v.art === x.art && v.wer === x.wer && v.titel === x.titel && x.t - v.t < 2000) { Object.assign(v, x, { t: v.t }); stand++; melde(v); return v; } /* dasselbe von zwei Stellen gemeldet */
      if (!x.nr && /^(budget|ja|nein)$/.test(x.art)) { const y = L.findLast(y => y.wer === x.wer); if (y?.nr && y.titel === x.titel) x.nr = y.nr; } /* gehört zum selben Vorgang */
      let i = L.length; while (i && L[i - 1].t > x.t) i--; L.splice(i, 0, x); stand++; if (++gemerkt > 60 || L.length > MEHR + 60) verdichten(); spaeter(); melde(x); return x;
    },
    alle: f => { bereit(); return f ? L.filter(f) : [...L]; }, von: id => reihe(id).filter(x => !x.ohne), uhr: hms,
    // Einen Eintrag wieder als „Lauf“ lesen, damit A.schirm ihn zeichnen kann
    lauf(x, getippt = 999) { const r = x && rezept(x); return r && weg(r.fn) ? { wer: x.wer, r, schritt: Math.min(x.schritt || 0, weg(r.fn).steps.length), von: x.von || weg(r.fn).steps.length, phase: x.phase, satz: x.satz, getippt, log: [], alt: x.t } : null; },
    // Leiste, Kopie, Blatt und Knopf folgen weiter unten
  };
  // Was ein Mensch gerade am Bildschirm hat, sagt V.status. Für KI-Kollegen ist es ihr laufender Auftrag
  const jetzt = id => { if (A.von(id)) return A.lauf(id); const x = id !== 'du' && darf({ wer: id }) && V.status?.wer(id); return x && weg(x.fn) ? { wer: id, r: { id: '', fn: x.fn, titel: x.titel || V.byId[x.fn].name, ich: [] }, schritt: 0, von: weg(x.fn).steps.length, phase: 'schaut', satz: x.satz, getippt: 0, log: [] } : null; };
  // Derselbe Bildschirm für alle: KI-Kollegen über A.schirm, Menschen mit eigenem Namen und eigener Farbe
  const schirm = (id, o) => { const w = wer(id), k = A.von(id), s = A.schirm(k ? id : V.kollegen[0].id, { ...o, name: k ? o.name : false }); if (!k) { s.el.style.setProperty('--k', w.farbe); s.el.querySelector('.ks-z').append(el('span', '', w.name.split(' ')[0])); } const leer = s.el.querySelector('.ks-l'), neu = s.neu; if (!k) s.neu = async () => { await neu(); if (!leer.hidden) leer.textContent = id === 'du' ? 'Jetzt gerade bist du hier.' : darf({ wer: id }) ? `${w.name.split(' ')[0]} arbeitet gerade nicht am Bildschirm.` : `${w.name.split(' ')[0]} teilt den Bildschirm gerade nicht.`; }; if (!k) s.neu(); return s; };

  // Mitschreiben: die Arbeit der KI-Kollegen. „geht“ lassen wir aus, der Zeiger wandert beim Abspielen von selbst
  A.auf((was, l) => {
    if (was === 'tipp' || was === 'schlange' || !l || was === 'schritt' && l.phase === 'geht') return; let nr = nrs.get(l); if (!nr) { nr = letzteNr = Math.max(Date.now(), letzteNr + 1); nrs.set(l, nr); }
    Z.merk({ art: was === 'frage' ? 'frage' : was === 'antwort' ? l.ja ? 'ja' : 'nein' : was === 'pause' ? 'pause' : 'arbeit', wer: l.wer, haus: V.byId[l.r.fn].house, titel: l.r.titel, satz: was === 'antwort' ? l.ja ? 'Du hast Ja gesagt.' : 'Du hast Nein gesagt.' : was === 'pause' ? l.pause ? l.du ? 'Du hast übernommen.' : 'Angehalten.' : 'Weiter geht es.' : l.satz, fn: l.r.fn, r: l.r.id, nr, schritt: l.schritt, von: l.von, phase: l.phase });
  });
  A.grund = (A.grund || 0) + 1; // zählt nicht als Zuschauer
  // Gespräche: mit KI-Kollegen und mit den Leuten in den Abteilungen
  { const sag = A.sag; A.sag = async function (id, text, bei) { const x = Z.merk({ art: 'gespraech', wer: id, haus: A.von(id)?.haus, titel: `Du: ${kurz(text, 120)}`, satz: '' }), r = await sag.call(A, id, text, bei); x.satz = kurz(r?.text); stand++; spaeter(); melde(x); return r; }; }
  if (V.talk?.ask) { const T = V.talk, ask = T.ask; T.ask = function (text) { if (T.at && text) { const h = G.house(T.at), id = h?.head || (T.at === 'empfang' ? 'clara' : 'kira'); Z.merk({ art: 'gespraech', wer: id, haus: h?.id, titel: `Du: ${kurz(text, 120)}`, satz: T.at === 'runde' ? 'Frage an die ganze Runde' : `Gespräch mit ${vor(id)}` }); } return ask.call(T, text); }; }
  // Entscheidungen der Morgenrunde. Zurückgenommenes bleibt als eigener Eintrag stehen, gelöscht wird nichts
  G.on('entschieden', (e, was) => { if (!e) return; Z.merk({ art: 'runde', wer: 'du', haus: e.haus, titel: e.titel, was, von2: e.von, satz: was ? `${{ passt: 'Passt', aendern: 'So nicht', weiter: `Weitergegeben${e.an ? ' an ' + vor(e.an) : ''}` }[was]}. ${e[was] || ''}` : 'Entscheidung zurückgenommen.' }); });
  // Was du selbst in Macro gemacht hast
  G.on('learned', f => { if (kop?.f === f) return; const n = weg(f.id)?.steps.length; Z.merk({ art: 'mensch', wer: 'du', haus: f.house, fn: f.id, titel: f.name, satz: 'Selbst ausprobiert.', ...(n ? { schritt: n, von: n, phase: 'fertig' } : {}) }); });
  // Die Menschen der Firma: höchstens ein Eintrag alle drei Minuten, damit der Faden lesbar bleibt, und nur, wer den Bildschirm teilt
  { let ab = Date.now(), wann = {}; V.status?.auf(() => { const j = Date.now(); if (j - ab < 3 * MIN || document.hidden) return; const l = V.status.menschen().filter(x => !A.von(x.id) && /^(tippt|klickt|zeigt)$/.test(x.tut) && weg(x.fn) && darf({ wer: x.id }) && !(j - wann[x.id] < 25 * MIN)); if (!l.length) return; const x = l[j % l.length]; ab = wann[x.id] = j; Z.merk({ art: 'mensch', wer: x.id, haus: x.haus, fn: x.fn, titel: x.titel || V.byId[x.fn].name, satz: V.status.wort(x), nr: j, schritt: 0, von: weg(x.fn).steps.length, phase: 'tut' }); }); }
  // Andere Firma: erst die alte sichern, dann die neue holen. „Von vorn beginnen“ leert auch die Kapsel
  G.on('reload', () => { if (!firma) return; if (firma !== firmaJetzt()) { sichern(); laden(); melde({ t: Date.now(), art: 'stand', wer: '' }); } else if (S.era > era) { era = S.era; L = []; beispiele(); stand++; sichern(); melde({ t: Date.now(), art: 'stand', wer: '' }); } });
  addEventListener('pagehide', () => { if (uhrS) sichern(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && uhrS) sichern(); });

  /* ---------- 2 Leiste ---------- */
  const MARKE = { frage: ['?', 'Frage', 2], budget: ['€', 'Budget', 2], ja: ['✓', 'Ja', 3], nein: ['hand', 'Nein', 4], fertig: ['', 'Fertig', 1], gespraech: ['', 'Gespräch', 0] }, marke = x => MARKE[x.art] ? x.art : x.phase === 'fertig' ? 'fertig' : '';
  const STUFEN = [1, 2, 4];
  /* Für einen KI-Kollegen oder Menschen: { el: fertige Leiste, quelle, lage, stelle(n|null), eintraege, neu: Funktion setzen, weg() }
     quelle an A.schirm(id, { quelle }) geben, el ist die Leiste zum Spulen. Dazu: zeig(eintrag), sprung(-1|1), spiel(an), taste(e), kopie()
     o: { probieren: false } lässt „Selbst probieren“ weg, { tag: false } den Knopf „Ganzer Tag“ */
  Z.fuer = (id, o = {}) => {
    const W = wer(id); let e = null, anlass = null, uhr = 0, bis = 0, tempo = 1, zieht = false, tipp = 999, breite = 0, gemalt = '', frisch = 0, seit = 0; const doppelt = ev => { if (ev?.timeStamp - seit < 500) return true; seit = ev?.timeStamp || 0; }; // zweiter Tipp eines Doppeltipps: zählt nicht, auch wenn das Gerät gerade langsam ist
    const wo = () => { if (!e) return null; const l = reihe(id), i = l.indexOf(e); if (i >= 0) return i; let k = l.findIndex(x => x.t > e.t); return Math.max(0, (k < 0 ? l.length : k) - 1); };
    const z = {
      id, get lage() { return e ? 'rueckblick' : 'live'; }, get eintraege() { return reihe(id); }, get eintrag() { return e; }, get laeuft() { return !!uhr; }, neu: () => { }, quelle: () => e ? darf(e) ? Z.lauf(e, tipp) : null : jetzt(id),
      stelle(n) { const l = reihe(id); halt(); setz(n === null || !l.length || n > l.length - 1 ? null : l[kl(Math.round(n), 0, l.length - 1)]); },
      // Einen bestimmten Eintrag zeigen. Hat er selbst kein Bild, kommt das letzte davor, und die Leiste nennt beide Zeiten
      zeig(x) { halt(); const l = reihe(id), g = l.find(y => y === x || y.t === x.t && y.art === x.art && y.wer === x.wer); if (g) return setz(g); const v = l.filter(y => y.t <= x.t).at(-1) || l[0]; setz(v || null, v ? x : null); },
      // Zurück geht es bis zum Anfang des Auftrags. Erst von dort springt der nächste Tipp an den Anfang des Auftrags davor
      sprung(d) { const l = reihe(id), i = wo() ?? l.length; if (d < 0 && anfang(l, i)) { let k = i - 1; while (k > 0 && !anfang(l, k)) k--; return z.stelle(Math.max(0, k)); } const m = l.map((x, k) => marke(x) || l[k - 1]?.nr !== x.nr ? k : -1).filter(k => k >= 0), n = d < 0 ? m.filter(k => k < i).at(-1) ?? 0 : m.find(k => k > i); z.stelle(n ?? null); },
      spiel(an = !uhr, ende = 0) { if (!an) return halt(true); const l = reihe(id); if (!l.length) return; if (!e) { /* hat er eben erst angefangen, gibt es noch nichts zu sehen: dann den Auftrag davor */ const wie = n => l.filter(x => x.nr === n).length, jetzt = l.at(-1).nr, n = wie(jetzt) > 2 ? jetzt : l.findLast(x => x.nr !== jetzt && wie(x.nr) > 2)?.nr ?? jetzt; setz(l.find(x => x.nr === n)); } bis = ende; weiter(); malen(); }, halt: () => halt(true),
      kopie: () => { const x = anlass && bein(anlass) ? anlass : e; halt(true); return x && Z.kopie(x, { nach: () => z.stelle(null) }); },
      taste(ev) {
        if (ev.altKey || ev.ctrlKey || ev.metaKey) return false; const k = ev.key, l = reihe(id), i = wo() ?? l.length, knopf = ev.target.closest?.('button,a'), tu = f => { ev.preventDefault(); f(); return true; };
        if (k === 'ArrowLeft') return tu(() => ev.shiftKey ? z.sprung(-1) : z.stelle(Math.max(0, i - 1))); if (k === 'ArrowRight') return tu(() => ev.shiftKey ? z.sprung(1) : z.stelle(i + 1)); if (k === 'PageDown') return tu(() => z.sprung(-1)); if (k === 'PageUp') return tu(() => z.sprung(1)); if (k === 'Home') return tu(() => z.stelle(0)); if (k === 'End') return tu(() => z.stelle(null)); if (k === ' ' && !knopf) return tu(() => z.spiel()); if (k === 'Escape' && e) return tu(() => z.stelle(null)); return false;
      },
      weg() { halt(); ab(); ab2(); ro?.disconnect(); leisten.delete(z); },
    };
    const anfang = (l, i) => i !== null && i < l.length && (!i || l[i - 1].nr !== l[i].nr);
    // Beim Wechsel rückt die Leiste um. Eine halbe Sekunde lang gilt darauf kein Tipp, sonst trifft der zweite eines Doppeltipps den Regler
    const setz = (x, a = null) => { const vorher = e; e = x; anlass = a; tipp = 999; if (!vorher !== !e) { box.classList.add('frisch'); clearTimeout(frisch); frisch = setTimeout(() => box.classList.remove('frisch'), 500); } malen(); if (!vorher !== !e) box.dispatchEvent(new CustomEvent('lage', { bubbles: true })); z.neu(z.lage, e); if (e) { const l = reihe(id), i = wo() ?? 0; for (const n of l.slice(i + 1, i + 5)) { const y = Z.lauf(n); if (y) V.bild(A.bild(y).img); } } };
    const halt = m => { clearTimeout(uhr); uhr = 0; if (tipp !== 999) { tipp = 999; if (m && e) z.neu(z.lage, e); } if (m) malen(); };
    // Abspielen im Takt von damals, lange Pausen verkürzt. Beim Tippen wächst der Text wie im Original
    const weiter = () => {
      clearTimeout(uhr); const l = reihe(id), i = wo(), a = l[i], b = l[i + 1]; if (!a) return halt(true); const y = Z.lauf(a), s = y && a.phase === 'tut' && !a.ohne ? weg(y.r.fn).steps[a.schritt] : null, n = s?.do === 'type' && !ruhig.matches ? (s.text || '').trim().length : 0;
      const geh = () => { if (bis && (!b || b.nr !== bis)) return halt(true); if (!b) { halt(); return setz(null); } setz(b); weiter(); };
      if (!n) { uhr = setTimeout(geh, (b && b.nr !== a.nr ? 1500 : kl(b ? b.t - a.t : 900, 650, 1900)) / tempo); return; }
      tipp = 0; const los = performance.now(), dauer = kl(n * 26, 500, 2400) / tempo, takt = () => { tipp = Math.round(kl((performance.now() - los) / dauer, 0, 1) * n); z.neu(z.lage, e); uhr = setTimeout(tipp < n ? takt : geh, tipp < n ? 90 : 650 / tempo); }; takt();
    };

    const kb = (i, t, c, f) => { const b = btn('', c, f), s = el('span', '', t); b.append(zeichen(i), s); b.wort = s; return b; }, box = el('div', 'zk'), lage = el('div', 'zk-l'), text = el('p', 'zk-w'), bahn = el('div', 'zk-b'), grund = el('div', 'zk-s'), voll = el('div', 'zk-s voll'), marken = el('div', 'zk-m'), r = el('input'), knoepfe = el('div', 'zk-k'), ansage = el('span', 'sr'); box.style.setProperty('--k', W.farbe); box.tabIndex = -1; box.setAttribute('role', 'group'); box.setAttribute('aria-label', `Zurückspulen: ${W.name}`); ansage.setAttribute('role', 'status');
    const live = btn('', 'zk-live', ev => { if (doppelt(ev)) return; V.sfx.tap(); z.stelle(null); }), punkt = el('i'), livew = el('span', '', 'Jetzt'), alt = kb('zeit', 'Rückblick', 'zk-alt', ev => { if (doppelt(ev)) return; V.sfx.start(); V.sfx.tap(); if (!e) z.spiel(true); }); live.append(punkt, livew); lage.setAttribute('role', 'group'); lage.setAttribute('aria-label', 'Jetzt oder Rückblick'); lage.append(live, alt);
    const vorige = kb('vorige', 'Vorige', '', () => { V.sfx.tap(); z.sprung(-1); }), spiel = kb('los', 'Abspielen', 'zk-los', () => { V.sfx.tap(); z.spiel(); }), naechste = kb('naechste', 'Nächste', '', () => { V.sfx.tap(); z.sprung(1); }), schnell = btn('1×', 'zk-x', () => { V.sfx.tap(); tempo = STUFEN[(STUFEN.indexOf(tempo) + 1) % STUFEN.length]; if (uhr) weiter(); malen(); }), selbst = kb('selbst', 'Selbst probieren', 'zk-p', () => { V.sfx.start(); V.sfx.tap(); z.kopie(); });
    selbst.setAttribute('aria-label', 'Ab hier selbst probieren, als Kopie'); selbst.title = 'Ab hier selbst probieren. Das Original bleibt, wie es ist.'; r.type = 'range'; r.min = 0; r.step = 1; r.setAttribute('aria-label', 'Zurück und vor spulen'); knoepfe.append(vorige, spiel, naechste, ...(o.probieren === false ? [] : [selbst])); bahn.append(grund, voll, marken, r);
    // „Ganzer Tag“ steht nur im Rückblick, neben dem Satz, und öffnet das Blatt mit allem, was heute geschah. Ein offenes Fenster darüber geht dafür zu
    const tag = o.tag === false ? '' : btn('Ganzer Tag', 'zk-x zk-tag', () => { V.sfx.start(); V.sfx.tap(); halt(true); box.closest('dialog')?.close(); if (box.closest('#rede')) V.rede?.aus?.(); Z.kapsel(); }); if (tag) { text.style.gridColumn = '1'; bahn.style.flexBasis = '120px'; }
    box.append(lage, text, tag, bahn, schnell, knoepfe, ansage); z.probieren = selbst;
    // Ziehen: Bis zum Loslassen bleibt die Aufteilung stehen, sonst rutscht der Griff unter dem Finger weg. In der Nähe einer Marke rastet er ein
    r.onpointerdown = ev => { if (box.classList.contains('frisch')) return ev.preventDefault(); zieht = true; box.classList.add('zieht'); halt(); }; const los = () => { if (!zieht) return; zieht = false; box.classList.remove('zieht'); malen(); }; r.onpointerup = r.onpointercancel = los; r.onchange = los;
    r.oninput = () => { const l = reihe(id), max = l.length; let v = +r.value; if (zieht && breite && v < max) { const eins = (breite - 30) / Math.max(1, max); let nah = 9; l.forEach((x, i) => { const d = Math.abs(i - +r.value) * eins; if (marke(x) && d < nah) { nah = d; v = i; } }); } halt(); setz(v >= max ? null : l[v]); };
    box.onkeydown = ev => { z.taste(ev); };
    const malen = () => {
      const l = reihe(id), n = l.length, i = wo(), x = anlass || e, ruft = !!e && A.stand(id) === 'fragt', q = n ? (i === null ? 1 : i / n) : 1; box.dataset.lage = z.lage; box.classList.toggle('leer', n < 2); r.disabled = n < 2; r.max = Math.max(1, n); r.value = i === null ? r.max : i; { const a = anfang(l, i) && i > 0; vorige.wort.textContent = a ? 'Voriger Auftrag' : 'Vorige'; vorige.classList.toggle('lang', a); vorige.disabled = i === 0; } box.style.setProperty('--p', q); live.setAttribute('aria-pressed', !e); alt.setAttribute('aria-pressed', !!e); box.toggleAttribute('data-ruft', ruft);
      livew.textContent = ruft ? `${W.name} fragt` : 'Jetzt'; live.setAttribute('aria-label', e ? ruft ? `Zurück zu jetzt. ${W.name} fragt dich gerade etwas` : 'Zurück zu jetzt' : 'Jetzt, das passiert gerade'); alt.wort.textContent = e ? `Rückblick ${hms(x.t)}` : 'Rückblick'; alt.setAttribute('aria-label', e ? `Rückblick, ${hms(x.t)} Uhr` : 'Rückblick starten'); alt.disabled = n < 2;
      if (x) { const m = marke(x), b = anlass ? e.bild : x.bild, zwei = b && Math.abs(x.t - b) >= 5000, w = anlass && anlass.wer !== id ? `Bild von ${W.name.split(' ')[0]}, ${hms(b)}` : `Bild von ${hms(b)}`; text.replaceChildren(...(zwei || anlass ? [el('small', '', w)] : []), el('span', '', `${m === 'frage' ? 'Frage: ' : ''}${x.art === 'gespraech' ? x.titel : x.satz || x.titel || ''}`)); r.setAttribute('aria-valuetext', `Rückblick, ${hms(x.t)} Uhr. ${x.satz || x.titel || ''}`); } else { text.replaceChildren(); r.setAttribute('aria-valuetext', 'Jetzt'); }
      if (ansage.lage !== z.lage) { if (ansage.lage) ansage.textContent = e ? 'Rückblick. Du siehst eine Aufnahme.' : 'Du siehst wieder, was jetzt passiert.'; ansage.lage = z.lage; } spiel.replaceChildren(zeichen(uhr ? 'halt' : 'los'), el('span', '', uhr ? 'Anhalten' : 'Abspielen')); schnell.textContent = tempo + '×'; schnell.setAttribute('aria-label', `Tempo ${tempo}fach. Ändern`); selbst.disabled = !!e && (!darf(e) || !bein(e));
      // Die Bahn: ein Stück je Vorgang, darüber die Marken. Nur neu zeichnen, wenn sich die Reihe oder die Breite geändert hat
      const k = `${stand}.${n}.${breite | 0}`; if (k === gemalt) return; gemalt = k; const st = []; for (const y of l) { const v = st.at(-1); if (v && v.nr === y.nr) v.n++; else st.push({ nr: y.nr, n: 1, bsp: y.bsp }); } for (const g of [grund, voll]) g.replaceChildren(...st.map(s => { const j = el('i'); j.style.flexGrow = s.n; return j; }));
      const b2 = Math.max(80, breite - 30), da = []; for (const m of l.map((y, j) => [j, marke(y)]).filter(m => m[1]).sort((p, q2) => MARKE[q2[1]][2] - MARKE[p[1]][2] || q2[0] - p[0])) { const px = m[0] / n * b2; if (da.every(d => Math.abs(d[0] - px) >= 21)) da.push([px, m]); } marken.replaceChildren(...da.map(([, [j, m]]) => { const s = punktz('zk-' + m, MARKE[m][0]); s.style.left = j / n * 100 + '%'; return s; }));
    };
    const ab = Z.auf(x => { if (x.art === 'stand' || x.wer === id) { if (e && !L.includes(e) && !e.ohne) e = reihe(id)[wo()] || null; if (!zieht) malen(); } }), ab2 = A.auf((was, l) => { if (e && was !== 'tipp' && (!l || l.wer === id)) malen(); }), ro = window.ResizeObserver && new ResizeObserver(() => { const b = bahn.clientWidth, g = box.clientWidth; if (!b) return; const vorher = box.classList.contains('breit'); breite = b; box.classList.toggle('breit', g >= 580); box.classList.toggle('eng', g < 296); if (vorher !== box.classList.contains('breit')) return requestAnimationFrame(() => { breite = bahn.clientWidth; malen(); }); if (!zieht) malen(); });
    ro?.observe(box); ro?.observe(bahn); leisten.add(z); z.el = box; malen(); return z;
  };

  /* ---------- 3 Kopie: ab hier selbst probieren ---------- */
  let kop = null; const buehne = document.getElementById('stage');
  const kopieAus = () => { const k = kop; kop = null; if (!k) return; clearInterval(k.uhr); k.schleier?.remove(); k.streifen?.remove(); };
  // Derselbe Klickweg genau ab dieser Stelle, mit eigenen Beispieldaten. Am Computer im laufenden Macro: die Kopie spielt die Schritte davor schnell nach, dann bist du dran.
  // Wo Macro nicht im Fenster läuft (Handy), beginnt der Weg in Bildern gleich an der richtigen Stelle. Der KI-Kollege arbeitet daneben weiter
  Z.kopie = (x, o = {}) => {
    const r = rezept(x), f = r && V.byId[r.fn], w = f && weg(f.id); if (!w || !darf(x)) return false; const fertig = x.phase === 'fertig' || x.schritt >= w.steps.length, n = fertig ? 0 : x.schritt || 0, imMacro = !!(V.live?.darf?.() && w.steps[0].at); kopieAus();
    Z.merk({ art: 'kopie', wer: 'du', haus: f.house, titel: `${r.titel}, selbst probiert`, satz: `Als Kopie ab ${hm(x.t)} Uhr. Das Original blieb, wie es war.` });
    const k = kop = { f, n, von: w.steps.length, t: x.t, wer: x.wer, nach: o.nach, ab: performance.now(), getan: -1 }; V.weg?.beginnt?.(); V.stage.play(f, null, imMacro ? 0 : n + 1); streifen(); if (imMacro && n) { schleier(k); k.uhr = setInterval(() => vorspulen(k), 120); } return true;
  };
  const inBildern = k => { clearInterval(k.uhr); k.uhr = 0; k.schleier?.remove(); k.schleier = null; V.stage.play(k.f, null, k.n + 1); };
  const streifen = () => {
    const k = kop; if (!k) return; const b = buehne.querySelector('.bar'); if (buehne.hidden || !b || buehne.querySelector('#stage-t')?.textContent !== k.f.name) return kopieAus(); if (k.streifen?.isConnected) return;
    const s = k.streifen = el('div', 'zk-kopie'), t = el('p'); t.append(el('b', '', 'Kopie'), ' ', el('span', '', `ab ${hm(k.t)} Uhr. Das Original bleibt, wie es ist.`)); const z = btn('', 'zk-zl', () => { V.sfx.tap(); const nach = k.nach; kopieAus(); V.stage.close(); nach?.(); }); z.append(el('i'), el('span', '', 'Zurück zu jetzt')); s.append(t, z); b.append(s); b.classList.add('zk-bar');
  };
  const schleier = k => { const s = k.schleier = el('div', 'zk-schl'), i = el('div'); k.sagt = el('p'); k.balken = el('div', 'zk-sb'); k.balken.append(el('i')); i.append(k.sagt, k.balken, btn('Lieber gleich in Bildern', 'btn alt', () => inBildern(k))); s.append(i); document.body.append(s); };
  const vorspulen = k => {
    if (kop !== k) return clearInterval(k.uhr); const slot = buehne.querySelector('.slot'), v = V.solver; if (!slot) return performance.now() - k.ab > 900 ? inBildern(k) : 0; const r = slot.getBoundingClientRect(), zu = v?.live && v.wo >= 0 && v.bei ? v.wo : -1; Object.assign(k.schleier.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    k.sagt.textContent = zu < 0 ? 'Deine Kopie wird geöffnet.' : `Deine Kopie spult vor bis ${hm(k.t)} Uhr. Schritt ${Math.min(k.n, zu + 1)} von ${k.n}.`; k.balken.firstChild.style.transform = `scaleX(${kl((zu + 1) / (k.n + 1), .04, 1)})`;
    if (v?.fehlt || performance.now() - k.ab > (zu < 0 && k.getan < 0 ? 2e4 : 45e3)) return inBildern(k); /* kommt Macro nicht in Gang, geht es ohne Warten in Bildern weiter */ if (zu < 0 || v.bei.i !== v.wo) return; if (v.wo >= k.n) { clearInterval(k.uhr); k.uhr = 0; k.schleier.classList.add('weg'); setTimeout(() => k.schleier?.remove(), 300); return; }
    if (k.getan !== v.wo) { k.getan = v.wo; setTimeout(() => { if (kop === k && k.uhr) V.Live.senden({ art: 'tue' }); }, 380); }
  };
  new MutationObserver(() => { if (kop) streifen(); }).observe(buehne, { childList: true, attributes: true, attributeFilter: ['hidden'] });

  /* ---------- 4 Das Blatt „Rückblick“: der ganze Tag der Firma als Faden ---------- */
  const ENT = /^(frage|ja|nein|runde)$/, JETZT = /^(live|fragt|pause)$/, STAND = { live: ['', 'Läuft gerade'], fragt: ['?', 'Braucht dein Ja'], fertig: ['✓', 'Fertig'], ja: ['✓', 'Mit Ja erledigt'], nein: ['hand', 'Mit Nein beendet'], offen: ['', 'Nicht zu Ende'], wort: ['', 'Gespräch'], runde: ['✓', 'Entschieden'], punkte: ['', 'Punkte'], mensch: ['', ''], kopie: ['', 'Kopie'], pause: ['', 'Angehalten'], budget: ['', 'Budget'], freigabe: ['', 'Bildschirm'] };
  // Einträge zu Vorgängen bündeln: ein Auftrag ist eine Zeile, nicht zwölf
  const vorgaenge = () => { bereit(); const m = new Map(), lebt = new Map(A.alle().map(l => [nrs.get(l), l])); for (const x of L) { const k = x.nr ? `${x.wer}${x.nr}` : x.art === 'punkte' ? `p${x.wer}${x.t / (15 * MIN) | 0}` : `${x.t}${x.art}${x.wer}`; let v = m.get(k); if (!v) m.set(k, v = { k, nr: x.nr, wer: x.wer, haus: x.haus, r: x.r, von2: x.von2, art: x.art, bsp: !!x.bsp, ab: x.t, l: [] }); v.l.push(x); } for (const v of m.values()) { const y = v.l.at(-1), x = v.l.findLast(bein) || y, lauf = v.nr && lebt.get(v.nr); v.titel = x.titel || ''; v.satz = y.satz || x.satz || ''; v.t = y.t; v.ent = v.l.some(y => ENT.test(y.art)); const ja = v.l.findLast(y => y.art === 'ja' || y.art === 'nein')?.art; v.st = lauf && lauf.phase !== 'fertig' ? lauf.pause ? 'pause' : lauf.phase === 'fragt' ? 'fragt' : 'live' : x.phase === 'fertig' ? ja || 'fertig' : v.art === 'gespraech' ? 'wort' : STAND[v.art] ? v.art : x.r ? 'offen' : 'mensch'; if (v.st === 'offen') v.satz = 'Du warst weg, hier hört die Aufnahme auf.'; if (v.art === 'punkte') { const n = v.l.reduce((s, y) => s + (y.n || 0), 0), w = [...new Set(v.l.map(y => y.titel))]; v.titel = w.length > 1 ? `${n} Punkte` : `${n} Punkte: ${w[0]}`; v.satz = w.length > 1 ? w.join(', ') : ''; } v.abt = abteilung(v); } return [...m.values()].sort((a, b) => JETZT.test(b.st) - JETZT.test(a.st) || b.ab - a.ab); };
  // Leute denken in Abteilungen, Macro in Bereichen (V.houses). Der Faden zeigt die Abteilung: nach dem Auftrag, sonst nach der Person, sonst nach dem Bereich
  const abtVon = id => { const a = V.abteilungen?.von(id); return a ? { id: a.id, name: a.name, kurz: V.abteilungen.kurz(a), farbe: a.farbe, zeichen: a.zeichen } : null; };
  const abteilung = v => { const D = V.abteilungen, h = v.haus && G.house(v.haus); if (!D) return h ? { id: h.id, name: h.name, kurz: h.app, farbe: h.color, zeichen: h.id } : null; const l = D.alle(), a = v.r && D.fuerAuftrag(v.r) || D.heim(v.von2 || (v.wer === 'du' ? '' : v.wer)) || h && (l.find(a => a.bereiche[0] === h.id) || l.find(a => a.bereiche.includes(h.id))); return a ? abtVon(a.id) : null; };
  const passt = (v, F) => (!F.wer || v.wer === F.wer) && (!F.abt || v.abt?.id === F.abt) && (!F.haus || v.haus === F.haus) && (!F.ent || v.ent);
  let kira = null; const amHandy = matchMedia('(max-width:760px),(max-height:480px)'); // am Handy sitzt KIRA wie in jedem Blatt unten in der Mitte des Streifens (js/ui.js), am Computer neben der Zeitleiste
  const gesicht = (id, st) => { const e = el('span', 'zk-g'); if (A.von(id)) e.append(V.avatar.bau(id, { vor: 'robo', stand: { live: 'arbeitet', fragt: 'fragt', fertig: 'fertig', ja: 'fertig', pause: 'pause' }[st] || 'idle' })); else if (id === 'du') e.append(el('b', 'zk-du', 'Du')); else e.append(U.face(id)); return e; };

  // filter: Kennung einer Abteilung, eines Bereichs in Macro oder einer Person, { abt, haus, wer, ent: nur Entscheidungen } oder { x: Eintrag } zum direkten Öffnen
  Z.kapsel = filter => {
    bereit(); const F = typeof filter === 'string' ? G.house(filter) ? { haus: filter } : A.von(filter) || filter === 'du' || V.people[filter] ? { wer: filter } : abtVon(filter) ? { abt: abtVon(filter).id } : { wer: filter } : { ...filter }; if (F.abt) F.abt = abtVon(F.abt)?.id || F.abt; let D = null, offen = null, fragt = '', fuhr = 0, bar = null, bs = null, nach = F.haus || F.abt ? 'abt' : 'wer', plan = 0, zeilen = new Map(); const abs = [];
    const zu = () => { clearTimeout(plan); clearTimeout(fuhr); bar?.weg(); bs?.weg(); bar = bs = null; for (const f of abs) f(); D = null; }, zweispaltig = () => D && D.w.clientWidth >= 720 && D.w.clientHeight > 430;

    /* Filter: Personen oder Abteilungen. Es stehen nur da, von denen es etwas gibt */
    const chips = l => {
      const zahl = new Map(), art = nach; for (const v of l) { const k = art === 'wer' ? v.wer : v.abt?.id; if (k) zahl.set(k, (zahl.get(k) || 0) + 1); } if (F[art] && !zahl.has(F[art])) zahl.set(F[art], 0); const rang = id => id === 'du' ? -99 : A.von(id) ? -50 + V.kollegen.findIndex(k => k.id === id) : 0, reihe2 = V.abteilungen?.alle().map(a => a.id) || V.reihe, name = id => abtVon(id)?.kurz || G.house(id)?.app || id;
      const c = (t, an, f, vorn) => { const b = btn('', 'zk-c', () => { V.sfx.tap(); f(); faden(true); }); if (vorn) b.append(vorn); b.append(el('span', '', t)); b.setAttribute('aria-pressed', !!an); return b; }, ids = [...zahl.keys()].sort((a, b) => art === 'wer' ? rang(a) - rang(b) || zahl.get(b) - zahl.get(a) : reihe2.indexOf(a) - reihe2.indexOf(b)), scheibe = (z, f) => { const i = el('i', 'zk-ch'); i.style.setProperty('--h', f || '#5b6472'); i.append(U.ic(z)); return i; }, nimm = (k, id) => () => { const an = F[k] === id; delete F.wer; delete F.haus; delete F.abt; if (!an) F[k] = id; };
      const key = art + ids.join() + F.wer + F.haus + F.abt + F.ent; if (D.chips.key === key) return; D.chips.key = key; const s = D.chips.scrollLeft;
      D.chips.replaceChildren(c('Alle', !F.wer && !F.haus && !F.abt && !F.ent, () => { delete F.wer; delete F.haus; delete F.abt; delete F.ent; }), c('Entscheidungen', F.ent, () => { F.ent = !F.ent; }, el('i', 'zk-cq', '?')), ...(F.haus ? [c(G.house(F.haus)?.app || F.haus, true, nimm('haus', F.haus), scheibe(F.haus, G.house(F.haus)?.color))] : []), ...ids.map(id => c(art === 'wer' ? vor(id) : name(id), F[art] === id, nimm(art, id), art === 'wer' ? gesicht(id) : scheibe(abtVon(id)?.zeichen || id, abtVon(id)?.farbe || G.house(id)?.color))));
      D.mehr.hidden = ids.length < 3; D.chips.scrollLeft = s; const an = D.chips.querySelector('[aria-pressed=true]'); if (an && !D.chips.auf && an.offsetLeft > D.chips.clientWidth) an.scrollIntoView({ block: 'nearest', inline: 'center' });
      for (const b of D.art.children) b.setAttribute('aria-pressed', b.dataset.a === art);
    };
    const zeile = v => { const li = el('li', 'zk-z'), b = btn('', '', () => { V.sfx.tap(); oeffne(v.k); }), t = el('time'), tx = el('span', 'zk-tx'); li.t = el('b'); li.wo = el('small'); li.ti = el('span', 'zk-ti'); li.sa = el('span', 'zk-sa'); li.st = el('span', 'zk-st'); const kopf = el('span', 'zk-kz'); kopf.append(li.t, li.wo, li.st); tx.append(kopf, li.ti, li.sa); li.uhr = t; li.ge = el('span', 'zk-gh'); b.append(t, li.ge, tx); li.append(b); li.b = b; b.onpointerenter = () => { const y = v.l.find(bein), l = y && Z.lauf(y); if (l) V.bild(A.bild(l).img); }; return li; };
    const fuell = (li, v) => {
      const k = [v.st, v.titel, v.satz, v.bsp, v.k === offen, v.abt?.kurz].join('|'); if (li.key === k) return; li.key = k; const a = v.abt, [z, w] = STAND[v.st] || ['', '']; li.dataset.st = v.st; li.dataset.art = v.art; li.style.setProperty('--h', a?.farbe || wer(v.wer).farbe); li.uhr.textContent = hm(v.ab); if (v.bsp) li.uhr.append(el('small', '', 'Beispiel')); if (li.gst !== v.st) { li.gst = v.st; li.ge.replaceChildren(gesicht(v.wer, v.st)); }
      li.t.textContent = v.wer === 'du' ? 'Du' : vor(v.wer); li.wo.textContent = a ? a.kurz : ''; li.ti.textContent = v.titel; li.sa.textContent = v.satz; li.sa.hidden = !v.satz || v.satz === v.titel; li.st.replaceChildren(...(z ? [punktz('', z)] : []), el('span', '', w)); li.st.hidden = !w; li.b.setAttribute('aria-current', v.k === offen); li.b.setAttribute('aria-label', `${hm(v.ab)} Uhr, ${li.t.textContent}${a ? ', ' + a.name : ''}: ${li.ti.textContent}. ${v.satz} ${w}${v.bsp ? ', Beispiel' : ''}`);
    };
    const faden = ganz => {
      if (!D) return; const alle = vorgaenge(), l = alle.filter(v => passt(v, F)).slice(0, 160); chips(alle); if (ganz) { zeilen.clear(); D.li.replaceChildren(); D.li.scrollTop = 0; }
      const gehts = new Set(l.map(v => v.k)); for (const [k, li] of zeilen) if (!gehts.has(k)) { li.remove(); zeilen.delete(k); } const tag = t => new Date(t).toDateString(), heute = tag(Date.now()); let vorher = null, vorLi = null; D.li.querySelectorAll('.zk-tr').forEach(e => e.remove());
      const setze = e => { const soll = vorLi ? vorLi.nextSibling : D.li.firstChild; if (soll !== e) D.li.insertBefore(e, soll); vorLi = e; };
      for (const v of l) { if (vorher && JETZT.test(vorher.st) && !JETZT.test(v.st)) setze(el('li', 'zk-tr zk-dn', 'Vorhin')); else if (!vorher && JETZT.test(v.st)) setze(el('li', 'zk-tr zk-dn', 'Jetzt gerade')); let li = zeilen.get(v.k); if (!li) zeilen.set(v.k, li = zeile(v)); fuell(li, v); if (vorher && tag(vorher.ab) !== tag(v.ab)) setze(el('li', 'zk-tr', tag(v.ab) === heute ? 'Heute' : 'Gestern')); if (v.bsp && !vorher?.bsp) { const t = el('li', 'zk-tr'); t.append(el('b', '', 'Beispiele'), el('span', '', 'So sieht ein Tag aus. Ab jetzt wird alles mitgeschrieben.')); setze(t); } setze(li); vorher = v; }
      if (!l.length) { const t = el('li', 'zk-nix'); t.append(el('p', '', F.wer ? `Von ${vor(F.wer)} ist heute nichts aufgezeichnet.` : F.abt ? `In der Abteilung ${abtVon(F.abt)?.name || ''} ist heute nichts aufgezeichnet.` : F.haus ? `Im Bereich ${G.house(F.haus)?.app || ''} ist heute nichts aufgezeichnet.` : 'Hier steht noch nichts.'), btn('Alles zeigen', 'btn alt', () => { for (const k of ['wer', 'haus', 'abt', 'ent']) delete F[k]; faden(true); })); setze(t); } D.vor = alle; return l;
    };

    /* Damals: der Bildschirm von diesem Moment mit Leiste, darunter der Ablauf */
    const ablauf = () => {
      const v = D.vor.find(v => v.k === offen); if (!v || !bar) return; const gez = bar.eintrag, l = v.nr ? v.l.filter((x, i, a) => x.art !== 'arbeit' && x.art !== 'mensch' || x.phase === 'fertig' || a[i - 1]?.schritt !== x.schritt || !i) : []; const key = v.k + l.length; if (D.ab.key !== key) { D.ab.key = key; D.ab.replaceChildren(...l.map(x => { const li = el('li'), b = btn('', '', () => { V.sfx.tap(); bar.zeig(x); }), m = marke(x); if (m) b.dataset.m = m; b.append(el('time', '', hms(x.t)), el('span', '', `${m === 'frage' ? 'Frage: ' : ''}${x.satz || x.titel}`)); li.append(b); li.x = x; return li; })); }
      let an = null; if (gez && gez.nr === v.nr) for (const li of D.ab.children) if (li.x.t <= gez.t) an = li; for (const li of D.ab.children) li.toggleAttribute('data-an', li === an); if (an && D.ab.an !== an) { D.ab.an = an; D.ab.scrollTop = an.offsetTop - D.ab.clientHeight / 2 + an.clientHeight / 2; }
    };
    const oeffne = (k, still) => {
      const v = D.vor.find(v => v.k === k); if (!v) return; offen = k; for (const [i, li] of zeilen) { li.b.setAttribute('aria-current', i === k); li.key = ''; } bar?.weg(); bs?.weg(); bar = bs = null; const h = G.house(v.haus), a = v.abt, x0 = v.l[0], eigen = reihe(v.wer).length > 0 && (bein(x0) || reihe(v.wer).some(y => y.t <= v.t));
      // Ohne eigene Aufnahme: was zur selben Zeit auf einem anderen Bildschirm zu sehen war, zuerst aus derselben Abteilung
      const vorher = eigen ? null : L.filter(y => bein(y) && y.t <= v.t && y.t > v.t - 30 * MIN && darf(y)), y = vorher && (vorher.findLast(y => y.haus === v.haus) || vorher.at(-1)), id = eigen ? v.wer : y?.wer;
      D.kopf.style.setProperty('--h', a?.farbe || wer(v.wer).farbe); D.kopf.st = v.st; D.kopf.replaceChildren(gesicht(v.wer, v.st)); const t = el('div'), s = el('p'); t.append(el('h3', '', v.titel)); s.append(v.wer === 'du' ? 'Du' : wer(v.wer).name, ...(a ? [el('span', '', `, ${a.name}`)] : []), ' ', ...(h ? [el('span', 'zk-wo', `(${h.app})`)] : [])); if (v.bsp) s.append(el('em', '', 'Beispiel')); t.append(s); D.kopf.append(t); D.ab.key = ''; D.ab.replaceChildren();
      D.wort.hidden = !(v.art === 'gespraech' || v.art === 'runde' || v.art === 'kopie' || v.art === 'punkte') || !v.satz; D.wort.textContent = v.satz; D.ohne.hidden = !!id && eigen; D.ohne.textContent = id ? `Dazu gibt es keine eigene Aufnahme. Das letzte Bild davor kommt von ${vor(id)}.` : 'Dazu gibt es keine Aufnahme vom Bildschirm.'; D.ohne.classList.toggle('allein', !id); D.schirm.hidden = D.bar.hidden = !id;
      if (id) { bar = Z.fuer(id, { tag: false }); bs = schirm(id, { quelle: bar.quelle, lupe: nah ? 1.8 : false }); bar.neu = () => { if (!bs) return; bs.neu(); ablauf(); }; D.schirm.replaceChildren(bs.el, D.nah); D.bar.replaceChildren(bar.el); if (v.st === 'live' || v.st === 'fragt' || v.st === 'pause') bar.stelle(null); else { bar.zeig(eigen && bein(x0) ? x0 : v.l.at(-1)); if (!still && !ruhig.matches && v.nr && v.l.length > 1 && eigen && darf(x0)) bar.spiel(true, v.nr); } }
      ablauf(); frage(); D.w.dataset.seite = 'damals'; if (!still) { D.da.scrollTop = 0; if (!zweispaltig()) D.zurueck.focus({ preventScroll: true }); }
    };
    const zurueck = () => { D.w.dataset.seite = 'faden'; bar?.weg(); bs?.weg(); bar = bs = null; const li = zeilen.get(offen); offen = null; li?.b.setAttribute('aria-current', false); li?.b.focus({ preventScroll: true }); li?.scrollIntoView({ block: 'nearest' }); };
    // Wartet jetzt jemand auf dich, steht das ganz oben, mit den zwei Knöpfen. Das ist live und keine Aufnahme
    // Es ist dieselbe Karte wie überall (A.frage). Nach der Antwort bleibt sie für „Rückgängig“ und den Gegenvorschlag stehen, wer sonst noch wartet, steht darunter
    const frage = () => {
      if (!D) return; if (!D.fk.art) { fragt = A.fragen()[0]?.wer || ''; D.fk.neu(); D.fwart.neu(); } const art = D.fk.art, st = fragt + art; D.frage.hidden = !art; D.frage.dataset.art = art; clearTimeout(fuhr); if (art === 'ja') fuhr = setTimeout(frage, Math.max(0, A.frist - (Date.now() - A.lauf(fragt).wann)) + 80); if (!art || D.fwer.st === st) return;
      D.fwer.st = st; D.fwer.replaceChildren(gesicht(fragt, art === 'fragt' ? 'fragt' : ''), el('span', '', art === 'fragt' ? `${vor(fragt)} fragt dich jetzt` : vor(fragt)));
    };
    let nah = innerWidth < 700;

    U.open('zeit', '#3b7fd0', b => {
      const w = el('div', 'zk-ka'), fa = el('section', 'zk-fa'), da = el('section', 'zk-da'), fi = el('div', 'zk-fi'); w.dataset.seite = 'faden'; D = { w, da, li: el('ol', 'zk-li'), chips: el('div', 'zk-cs'), art: el('div', 'zk-ar'), frage: el('div', 'zk-fr'), kopf: el('div', 'zk-kopf'), schirm: el('div', 'zk-sch'), bar: el('div', 'zk-bar2'), ab: el('ol', 'zk-ab'), wort: el('p', 'zk-wort'), ohne: el('p', 'zk-ohne'), vor: [] };
      D.fwer = el('p', 'zk-wer'); D.fk = A.frage(() => fragt); D.fwart = A.wartet(() => fragt, id => { V.sfx.tap(); fragt = id; D.fk.neu(); D.fwart.neu(); frage(); }); D.frage.append(D.fwer, D.fk.el, D.fwart.el); D.li.setAttribute('aria-label', 'Alles, was geschah, das Neueste oben'); fa.setAttribute('aria-label', 'Faden'); da.setAttribute('aria-label', 'Bildschirm von damals'); for (const [a, t] of [['wer', 'Personen'], ['abt', 'Abteilungen']]) { const x = btn(t, '', () => { V.sfx.tap(); nach = a; D.chips.scrollLeft = 0; faden(); }); x.dataset.a = a; D.art.append(x); } D.art.setAttribute('role', 'group'); D.art.setAttribute('aria-label', 'Filtern nach'); D.chips.setAttribute('role', 'group'); D.chips.setAttribute('aria-label', 'Filter');
      D.nah = btn(nah ? 'Ganzer Bildschirm' : 'Näher ran', 'zk-nah', () => { V.sfx.tap(); nah = !nah; D.nah.textContent = nah ? 'Ganzer Bildschirm' : 'Näher ran'; if (!bar) return; bs.weg(); const id = bar.id; bs = schirm(id, { quelle: bar.quelle, lupe: nah ? 1.8 : false }); D.schirm.replaceChildren(bs.el, D.nah); });
      const fuss = el('div', 'zk-fu'); D.zurueck = btn('', 'zk-back', zurueck); D.zurueck.append(zeichen('links'), el('span', '', 'Zum ganzen Tag')); fuss.append(D.zurueck); const kd = amHandy.matches ? null : kira ||= V.rede?.knopf?.({ text: 'Reden' }), zeile1 = el('div', 'zk-f1'), zeile2 = el('div', 'zk-f2'); zeile1.append(D.art); if (kd) fuss.append(kd);
      D.mehr = btn('Mehr', 'zk-c zk-mehr', () => { V.sfx.tap(); const an = D.chips.auf = !D.chips.auf; zeile2.classList.toggle('auf', an); D.mehr.textContent = an ? 'Weniger' : 'Mehr'; D.mehr.setAttribute('aria-expanded', an); D.chips.scrollLeft = D.chips.scrollTop = 0; }); D.mehr.setAttribute('aria-expanded', false); zeile2.append(D.chips, D.mehr);
      if (window.ResizeObserver) { const ro = new ResizeObserver(() => { fa.style.setProperty('--fi', fi.offsetHeight + 'px'); D?.ab.classList.toggle('kurz', D.ab.clientHeight < 46); }); ro.observe(fi); ro.observe(D.ab); /* passt keine ganze Zeile hin, bleibt der Ablauf weg */ abs.push(() => ro.disconnect()); } const rolle = el('div', 'zk-ro'); rolle.append(D.kopf, D.wort, D.schirm, D.ohne, D.ab); /* bei Entscheidung und Gespräch zählt das Wort, das Bild ist der Rahmen dazu */ fi.append(zeile1, zeile2); fa.append(D.li, fi); da.append(rolle, D.bar, fuss); w.append(D.frage, fa, da); b.append(w);
      /* Escape geht erst eine Stufe zurück, auch wenn der Fokus gerade nirgends liegt */ const esc = e => { if (e.key === 'Escape' && !e.defaultPrevented && D && offen && !zweispaltig() && !V.stage?.open && !document.querySelector('dialog[open]')) { e.preventDefault(); zurueck(); } }; document.addEventListener('keydown', esc); abs.push(() => document.removeEventListener('keydown', esc));
    }, { title: 'Rückblick', sub: 'Der ganze Tag zum Zurückspulen. Ansehen ändert nichts.', leave: zu });
    if (!D) return; const nochmal = () => { plan ||= setTimeout(() => { plan = 0; if (!D) return; faden(); if (offen) { const v = D.vor.find(v => v.k === offen); if (v && D.kopf.st !== v.st) { D.kopf.st = v.st; D.kopf.firstChild.replaceWith(gesicht(v.wer, v.st)); } ablauf(); } frage(); }, 350); }; abs.push(Z.auf(nochmal), A.auf(was => { if (was === 'tipp') return; frage(); nochmal(); })); const l = faden(true); frage();
    if (F.x) { const v = D.vor.find(v => v.l.includes(F.x)); if (v) { oeffne(v.k); if (bar) bar.zeig(F.x); } } else if (zweispaltig() && l.length) { oeffne((l.find(v => v.st === 'live' || v.st === 'fragt') || l.find(v => bein(v.l[0])) || l[0]).k, true); D.w.dataset.seite = 'faden'; }
  };

  // Der Zugang für andere Leisten. o: { art: 'leiste' } gibt eine Zeile für die Seitenleiste, sonst einen Knopf. { filter } öffnet gleich gefiltert
  Z.knopf = (o = {}) => { const l = o.art === 'leiste', b = btn('', l ? 'lz' : 'zk-knopf' + (o.klasse ? ' ' + o.klasse : ''), () => { V.sfx.start(); V.sfx.tap(); U.view === 'zeit' ? U.close() : Z.kapsel(typeof o.filter === 'function' ? o.filter() : o.filter); }); b.append(zeichen('zeit'), el(l ? 'b' : 'span', '', o.text || 'Rückblick')); b.title = 'Rückblick: den Tag zurückspulen'; return b; };
}
