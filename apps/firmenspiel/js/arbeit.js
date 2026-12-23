// Arbeit der KI-Kollegen: ein Kern für alle Ansichten. Wer woran sitzt, was er gerade klickt, wann er fragt, was herauskam.
// Die Bildschirme sind Aufnahmen aus dem echten Macro mit Beispieldaten. Eigene Daten kommen nur über V.echt und nur nach einem Tipp.
{
  const S = V.S, G = V.G, el = V.el, body = document.body, on = new Set(), schirme = new Set(), laeufe = new Map(), schlange = [], ruhig = matchMedia('(prefers-reduced-motion:reduce)'); let zaehler = 0, ruhe = 0;
  const K = id => V.kollegen.find(k => k.id === id), R = id => V.auftraege.find(r => r.id === id), weg = r => V.tours?.[r.fn], karten = new Set(), melde = (was, l) => { if (was !== 'tipp') { merke(); for (const k of karten) if (k.da) { k.war = true; k.neu(); } else if (k.war || Date.now() - (k.seit ||= Date.now()) > 6e4) karten.delete(k); /* nie gezeigt und eine Minute alt: loslassen, sonst bleibt die ganze Ansicht im Speicher */ body.toggleAttribute('data-fragt', A.fragen().some(l => l.vonDir)); } for (const f of [...on]) try { f(was, l); } catch (e) { console.error(e); } };
  const DAUER = { schaut: 1.5, geht: 1, tut: .7 }, HOECHSTENS = 3, LOHN = 4, FRIST = 10000, SELBSTFRAGE = 300000, abgelehnt = new Set(), geholt = new Set(), selbst = new Map(); let gefragtUm = 0, stille = 0; // von selbst fragt höchstens alle fünf Minuten jemand, und nie zweimal, was du abgelehnt hast
  const bild = l => { const t = weg(l.r), s = l.schritt < t.steps.length ? t.steps[l.schritt] : t.end; return { img: s.img, box: l.phase === 'fertig' ? null : s.box, tut: s.do, text: s.text || '' }; };
  const schreib = (l, t) => { l.log.push({ t, wann: Date.now() }); if (l.log.length > 12) l.log.shift(); };
  const phase = (l, p, t) => { l.phase = p; l.t = t ?? DAUER[p] ?? 0; };

  const roh = r => r.frag ? r.frag.wortlaut || weg(r).steps.slice(0, r.frag.bei).filter(s => s.do === 'type' && s.text?.trim().length > 24).pop()?.text.trim() || '' : '';

  // Neuladen: Was du aufgetragen hast und jede offene Frage liegen in S.ki.laeufe und S.ki.schlange. Beispiele werden nicht gesichert, die entstehen von selbst neu
  const FELDER = ['nr', 'wer', 'schritt', 'phase', 't', 'satz', 'vonDir', 'gefragt', 'ja', 'ohne', 'statt', 'hinweis', 'pause', 'du', 'weit', 'wann', 'seit', 'fragtSeit', 'gezahlt', 'gesehen', 'wort', 'plan']; let geladen = false;
  const merke = () => {
    if (!geladen) return; const war = S.ki.laeufe?.length || S.ki.schlange?.length; S.ki.laeufe = [...laeufe.values()].filter(l => (l.vonDir || l.phase === 'fragt' || l.ja && l.phase !== 'fertig') && R(l.r.id) === l.r).map(l => { const o = { id: l.r.id, log: [...l.log] }; for (const f of FELDER) if (l[f] !== undefined) o[f] = l[f]; if (l.bFrage) Object.assign(o, { pause: false, satz: l.r.ich[l.schritt] }); /* js/budget.js fragt nach dem Laden selbst noch einmal */ return o; });
    S.ki.schlange = schlange.filter(x => x.vonDir && R(x.r.id) === x.r).map(x => ({ nr: x.nr, wer: x.wer, id: x.r.id, ab: x.ab })); if (war || S.ki.laeufe.length || S.ki.schlange.length) G.save(true);
  };

  const A = V.arbeit = {
    // Nach dem Laden und nach einem Wechsel des Spielstands: Aufträge und Fragen von vorher zurücklegen. Wer mitten in einem Schritt war, beginnt denselben Schritt neu.
    // Eine offene Frage bleibt eine Frage. War dein Ja noch nicht ausgeführt, wird noch einmal gefragt, denn nach dem Laden geht nie von selbst etwas hinaus
    fortsetzen() {
      laeufe.clear(); schlange.length = 0; geladen = true; const da = x => { const r = R(x.id); zaehler = Math.max(zaehler, x.nr || 0); return K(x.wer) && r && weg(r) ? r : null; };
      for (const x of S.ki.laeufe || []) {
        const r = da(x); if (!r || laeufe.has(x.wer)) continue; const { id, ...l } = x, bei = r.frag?.bei; void id; Object.assign(l, { r, von: weg(r).steps.length, getippt: 0, log: x.log || [], satz: x.satz || r.ich[0] }); laeufe.set(l.wer, l); if (l.phase === 'fertig') continue; l.schritt = Math.min(l.schritt || 0, l.von - 1);
        if (r.frag && (l.phase === 'fragt' || l.gefragt && l.schritt === bei)) { if (l.phase !== 'fragt') l.hinweis = 'Die Seite wurde neu geladen. Bisher ist nichts passiert.'; Object.assign(l, { schritt: bei, gefragt: false, ja: undefined, wann: 0, pause: false, du: false, satz: r.frag.text, fragtSeit: l.fragtSeit || Date.now() }); phase(l, 'fragt'); }
        else { phase(l, 'schaut'); if (l.du) { l.du = l.pause = false; weiter(l); } }
      }
      for (const x of S.ki.schlange || []) { const r = da(x); if (r) schlange.push({ nr: x.nr, wer: x.wer, r, vonDir: true, ab: x.ab }); } for (const w of new Set(schlange.map(x => x.wer))) if (!laeufe.has(w)) naechster(w); melde('fertig', null); zeige(null);
    },
    leute: V.kollegen, auftraege: V.auftraege, von: K, rezept: R,
    // Zuhören: f(was, lauf) mit was = neu | schritt | tipp | frage | hinweis | antwort | fertig | pause | schlange. Rückgabe: Abmelden
    auf(f) { on.add(f); return () => on.delete(f); }, get wach() { return on.size > 0; },
    // Der laufende Auftrag eines KI-Kollegen: { nr, wer, r, schritt, von, phase: schaut|geht|tut|fragt|fertig, pause, satz, log, vonDir } oder null
    lauf: id => laeufe.get(id) || null, alle: () => [...laeufe.values()], fragen: () => [...laeufe.values()].filter(l => l.phase === 'fragt').sort((a, b) => (a.fragtSeit || 0) - (b.fragtSeit || 0)), schlange: id => schlange.filter(x => dran(x) && (!id || x.wer === id)),
    // idle | arbeitet | fragt | fertig | pause: damit zeichnen Avatare ihre Haltung
    stand(id) { const l = laeufe.get(id); return !l ? 'idle' : l.pause ? 'pause' : l.phase === 'fragt' ? 'fragt' : l.phase === 'fertig' ? 'fertig' : 'arbeitet'; },
    kurz: r => r.kurz || r.titel, nachNein: l => !!l?.ohne && l.ja === false,
    satz(id) { const l = laeufe.get(id); return l ? l.satz : K(id).satz; }, bild, prozent: l => l.phase === 'fertig' ? 100 : Math.round(l.schritt / l.von * 100),
    ergebnisse: () => S.ki.fertig.map(x => ({ ...x, r: R(x.id) })).filter(x => x.r).reverse(),

    // Text verstehen: Wörter vergleichen. Rückgabe: passende Aufträge, der beste zuerst
    verstehe(text, ab = 1) {
      const w = text.toLowerCase().match(/[a-zäöüß]{3,}/g) || [], treffer = V.auftraege.filter(r => weg(r)).map(r => { const l = r.worte.split(' '), t = `${r.titel} ${r.bitte}`.toLowerCase(); return [r, w.reduce((s, x) => s + (l.includes(x) ? 3 : l.some(y => y.length > 4 && x.length > 4 && (y.startsWith(x.slice(0, 5)) || x.startsWith(y.slice(0, 5)))) ? 2 : t.includes(x) && x.length > 4 ? 1 : 0), 0)]; });
      return treffer.filter(x => x[1] > ab).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    },
    vorschlaege(id, n = 3) { const l = V.auftraege.filter(r => weg(r) && (!id || r.wer === id)), z = r => S.ki.fertig.filter(x => x.id === r.id).length + ([...laeufe.values()].some(x => x.r === r && x.phase !== 'fertig') ? 9 : 0) + (schlange.some(x => x.r === r) ? 9 : 0); return l.map((r, i) => [r, z(r), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).slice(0, n).map(x => x[0]); },
    // Einen Auftrag geben. r: Kennung oder Auftrag, an: anderer KI-Kollege. Ist er beschäftigt, wartet der Auftrag. Rückgabe: { wer, sofort, davor }
    gib(r, an, vonDir = true) {
      r = typeof r === 'string' ? R(r) : r; if (!r || !weg(r)) return null; const wer = an && K(an) ? an : r.wer, l = laeufe.get(wer), nr = ++zaehler; if (vonDir) { S.ki.gesagt++; G.save(); }
      // Eine offene Frage und ein Ja, das gerade ausgeführt wird, verdrängt niemand: Der neue Auftrag wartet
      if (l && l.phase !== 'fertig' && (l.vonDir || !vonDir || l.phase === 'fragt' || l.ja)) { schlange.push({ nr, wer, r, vonDir }); melde('schlange', l); return { nr, wer, sofort: false, davor: schlange.filter(x => x.wer === wer && (x.vonDir || !vonDir)).length }; }
      if (l && l.phase !== 'fertig' && l.r !== r) schlange.push({ nr: l.nr, wer, r: l.r, vonDir: false }); /* saß er schon von sich aus an genau dieser Sache, wird sie jetzt deine und steht nicht doppelt an */ start(nr, wer, r, vonDir); return { nr, wer, sofort: true, davor: 0 };
    },
    antworte(id, ja) {
      const l = laeufe.get(id); if (!l || l.phase !== 'fragt') return false; l.gefragt = true; l.ja = ja; l.pause = l.du = false; l.hinweis = ''; l.wann = Date.now(); S.stat[ja ? 'yes' : 'wrong'] += ja ? 1 : 0; schreib(l, ja ? 'Du hast Ja gesagt.' : 'Du hast Nein gesagt.');
      if (ja) { phase(l, 'geht'); l.satz = l.r.ich[l.schritt]; melde('antwort', l); } else { abgelehnt.add(l.r.id); stille = Date.now() + 6000; /* erst lesen, was aus dem Nein wird, dann kommt die nächste Frage */ melde('antwort', l); ende(l, l.r.nein || 'Ich habe an dieser Stelle aufgehört.', true); } return true;
    },
    // Zehn Sekunden lang lässt sich jede Antwort zurücknehmen, auch wenn der Auftrag inzwischen fertig ist. Danach steht wieder die Frage da
    kannZurueck(id) { const l = laeufe.get(id); return !!l?.wann && l.phase !== 'fragt' && Date.now() - l.wann < FRIST; }, frist: FRIST,
    nimmZurueck(id, immer) {
      const l = laeufe.get(id); if (!l?.wann || l.phase === 'fragt' || !immer && !A.kannZurueck(id)) return false; for (let i = schlange.length; i--;) if (schlange[i].ab && schlange[i].wer === id && schlange[i].r === l.r) schlange.splice(i, 1); if (l.phase === 'fertig' && l.gezahlt) { S.ki.fertig = S.ki.fertig.filter(x => x.t !== l.gezahlt); l.gezahlt = undefined; const p = Math.min(LOHN, S.punkte); S.punkte -= p; G.emit('punkte', -p); }
      l.schritt = l.r.frag.bei; l.gefragt = l.ohne = l.pause = false; l.ja = l.statt = undefined; l.wann = 0; phase(l, 'fragt'); l.fragtSeit = Date.now(); l.satz = l.r.frag.text; schreib(l, 'Du hast es zurückgenommen.'); G.save(); melde('frage', l); zeige(l); return true;
    },
    // Nach einem Nein geht es weiter: doch machen oder einen anderen Vorschlag nehmen (frag.statt). Ein anderer Termin wird gleich zur neuen Frage, und „Morgen fragen“ merkt sich den Auftrag bis morgen früh
    doch(id) { const l = laeufe.get(id); return !!l?.ohne && l.ja === false && A.nimmZurueck(id, true) && A.antworte(id, true); },
    statt(id, i) { const l = laeufe.get(id), s = l?.r.frag?.statt?.[i]; if (!s || l.ja !== false || l.phase !== 'fertig') return false; if (A.gegen(id, s.t)) return true; if (s.wort) return l.wort !== s.wort && !!neuText(l, s); if (/^morgen/i.test(s.t)) schlange.push({ nr: ++zaehler, wer: l.wer, r: l.r, vonDir: true, ab: new Date().setHours(31, 0, 0, 0) }); l.wann = 0; l.statt = i; l.satz = s.satz; schreib(l, s.satz); melde('fertig', l); return true; },
    // Ja, Nein oder unklar (null). Im Zweifel nie Ja: Steht eine Verneinung im Satz, gilt er nicht als Zustimmung
    // zu: der Lauf, um dessen Frage es geht. Dann gilt auch, was auf den Knöpfen steht, und eine andere Tat ist kein Ja: „verschieb es“ auf die Frage, ob eine Mail hinaus darf
    jaNein(text, zu) {
      const t = String(text).toLowerCase().trim(), n = t.split(/\s+/).length, hat = w => new RegExp(`(^|[^a-zäöüß])(${w})(?![a-zäöüß])`).test(t), ja = /^((bitte|also|das|so),? )?(ja|jep|jo|jawohl|passt|ok|okay|gern|gerne|klar|genau|mach|freigeben|einverstanden|in ordnung|auf jeden fall|schick|abschicken|eintragen|sperren)(?![a-zäöüß])/.test(t), f = zu?.r?.frag;
      if (/\?\s*$/.test(t) || hat('warum|wieso|weshalb|ahnung|warte|moment|später|morgen|vielleicht|aber|erst|wer|wann|zeig') && !hat('nein|erst mal nicht') || /weiß.*nicht/.test(t)) return null; // eine Gegenfrage oder ein Zögern ist keine Antwort
        if (f && [f.ja, f.nein].some(x => glatt(x) === glatt(t))) return glatt(t) === glatt(f.ja); if (/^((bitte|nein|ach),? )?(lass|hör auf|aufhören|abbrechen)( (es|das|ihn|sie|bitte|lieber|sein|bleiben|liegen|damit|jetzt))*[.!]*$/.test(t)) return false;
      if (hat('nicht|nein|nee|nö|no|nope|nix|kein|keine|keinen|keinesfalls|keineswegs|stopp|stop|niemals')) return n > 9 || /^(ja|jep|ok|okay|klar)(?![a-zäöüß])/.test(t) ? null : false; if (ja && A.fragen().some(l => { const p = plan(l), w = p && wunsch(t, p); return w && w.text !== p.text; })) return null; /* „ja, Freitag“ auf den Vorschlag Donnerstag ist kein Ja */ return ja && n < 10 && !(f && andereTat(t, f)) ? true : null;
    },
    // Wer auf eine Terminfrage einen anderen Tag oder eine andere Zeit nennt, sagt Nein mit Gegenvorschlag: Der KI-Kollege wiederholt ihn und fragt neu. Eingetragen wird dabei nichts.
    // Geht bei offener Frage und nach einem Nein. Rückgabe: was er darauf sagt, sonst ''. Immer vor A.jaNein fragen. nur: bloß nachsehen, nichts ändern
    gegen(id, text, nur) {
      const l = laeufe.get(id), anders = l && (l.phase === 'fragt' || A.nachNein(l) && l.phase === 'fertig') && String(text).trim().split(/\s+/).length < 8 && !/(nicht|nie) (so )?(viel |noch )?(kürz|knapp|zu lang)/i.test(text) && l.r.frag?.statt?.find(s => s.wenn && s.wort !== l.wort && new RegExp(s.wenn, 'i').test(text)); if (anders) return nur ? anders.t : neuText(l, anders); /* „ja, aber kürzer“ */ const p = l && (l.phase === 'fragt' || A.nachNein(l) && l.phase === 'fertig') ? plan(l) : null, w = p && !neuerAuftrag(text) ? wunsch(text, p) : null; if (!w) return ''; const offen = l.phase === 'fragt', gleich = w.text === p.text;
      if (gleich && offen) { if (A.jaNein(text, l) !== null) return ''; if (nur) return p.text; l.hinweis = `Ja, das ist mein Vorschlag: ${p.text}.`; melde('hinweis', l); return `${l.hinweis} ${l.r.frag.text}`; }
      if (nur) return w.text; if (!gleich) { l.wort = A.wortlaut(l).replace(p.text, w.text); l.plan = w; } schreib(l, `Du möchtest lieber ${w.text}.`); l.hinweis = `Gut, neuer Vorschlag: ${w.text}.`;
      if (!offen) nochmal(l); melde(offen ? 'hinweis' : 'frage', l); zeige(l); return `${l.hinweis} ${l.r.frag.text}`;
    },
    // Worum es geht, bevor man Ja sagt: der Wortlaut der Mail oder der Eintrag, nie nur der kleine Bildschirm
    // x: Auftrag oder Lauf. Hast du einen anderen Tag genannt, steht schon der darin
    wortlaut(x) { const l = x.r ? x : [...laeufe.values()].find(l => l.r === x && l.wort), r = x.r || x; return l?.wort || roh(r); },
    // Dieses und das nächste Bild schon laden, damit kein Bildschirm leer bleibt
    vorab(l) { if (!l || l.phase === 'fertig') return; const w = weg(l.r); for (const i of [bild(l).img, (w.steps[l.schritt + 1] || w.end).img]) if (i && !geholt.has(i)) { geholt.add(i); V.bild(i).then(u => { if (u) new Image().src = u; }, () => geholt.delete(i)); } },
    pause(id, an) { const l = laeufe.get(id); if (!l || l.phase === 'fertig') return; l.pause = an ?? !l.pause; schreib(l, l.pause ? 'Angehalten.' : 'Weiter geht es.'); melde('pause', l); return l.pause; },
    stopp(id) { const l = laeufe.get(id); if (!l || l.phase === 'fertig') return; l.pause = false; ende(l, 'Abgebrochen. Ich lasse alles, wie es ist.', true); },
    // Selbst weitermachen: derselbe Weg im laufenden Macro. Der KI-Kollege wartet so lange
    uebernimm(id) { const l = laeufe.get(id); if (!l) return; if (l.phase !== 'fertig') { l.pause = true; l.du = true; l.weit = l.schritt; schreib(l, 'Du hast übernommen.'); melde('pause', l); } V.game.play(V.byId[l.r.fn], null, false, { titel: l.r.titel, wer: id, ab: l.phase === 'fertig' ? 0 : l.schritt, stand: i => { l.weit = i; } }); },
    raeum(id) { const l = laeufe.get(id); if (l?.phase === 'fertig') { laeufe.delete(id); naechster(id); melde('fertig', null); zeige(l); } },
    // Das Ergebnis lesen: worum es ging, was herauskam, das Bild dazu. Von hier geht es weiter ins laufende Macro. l: Lauf, Kennung des KI-Kollegen oder ein Eintrag aus A.ergebnisse()
    ergebnis(l) {
      l = typeof l === 'string' ? laeufe.get(l) : l; if (!l) return; const da = [...laeufe.values()].find(x => x === l || l.t && x.gezahlt === l.t); if (da) l = da; else if (!l.satz) l = { ...l, phase: 'fertig', satz: l.r.ergebnis }; if (l.phase === 'fertig' && !l.gesehen) { l.gesehen = true; const e = S.ki.fertig.find(x => x.t === (da ? l.gezahlt : l.t)); if (e) e.gesehen = true; merke(); G.save(true); for (const k of karten) if (k.da) k.neu(); } const k = K(l.wer), f = l.r.frag, w = l.wort || roh(l.r), t = weg(l.r), b = l.ohne ? t.steps[Math.min(l.schritt, t.steps.length - 1)] : t.end, haus = V.byId[l.r.fn].house, kn = (t, c, tun) => { const b = el('button', 'btn ' + c, t); b.type = 'button'; b.onclick = tun; return b; };
      V.ui.open('ergebnis', k.farbe, body => {
        body.append(el('p', 'eg-s', l.satz)); if (w) { const z = el('div', 'wortlaut eg-w'); z.append(el('p', '', w)); body.append(el('h3', '', /mail|antwort|angebot/.test(l.r.id + l.r.fn) ? 'Der Text' : 'Darum ging es'), z); }
        if (l.wort) return; /* die Aufnahme zeigt noch den alten Termin */ const r = el('div', 'eg-b'), im = el('img'); im.alt = `Macro: ${l.r.titel}`; r.tabIndex = 0; r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Bildschirm, lässt sich schieben'); r.append(im); body.append(el('h3', '', 'So sieht es in Macro aus'), r);
        V.bild(b.img).then(u => { if (!u) return r.remove(); im.onload = () => { const bl = !l.ohne && l.r.blick; if (bl) { r.scrollLeft = bl[0] * im.clientWidth - 8; r.scrollTop = bl[1] * im.clientHeight - 8; return; } /* linke obere Ecke dessen, was man sehen soll */ const [x, y, bw, bh] = b.box || t.steps.at(-1).box || [.5, .4, 0, 0]; r.scrollLeft = (x + bw / 2) * im.clientWidth - r.clientWidth / 2; r.scrollTop = (y + bh / 2) * im.clientHeight - r.clientHeight / 2; }; im.src = u; });
      }, { title: A.kurz(l.r), sub: `${k.name}, ${(f ? l.ohne ? f.liegt || 'nicht gemacht' : (f.getan || 'fertig').replace('.', '') : 'fertig').toLowerCase()}`, foot: z => { z.append(kn('In Macro weiterarbeiten', 'alt', () => { V.ui.close(); V.stage.frei(haus); })); if (l.phase === 'fertig' && laeufe.get(l.wer) === l) z.append(kn('Fertig', '', () => { V.ui.close(); V.sfx?.ok?.(); A.raeum(l.wer); })); } });
    },

    // Mit einem KI-Kollegen reden. Versteht er einen Auftrag, macht er sich gleich an die Arbeit. Rückgabe: { text, lauf, vorschlaege }
    async sag(id, text, beiText) {
      const k = K(id), l = laeufe.get(id), t = text.toLowerCase(); S.stat.talks++; const treffer = A.verstehe(text, l?.phase === 'fragt' || l?.bFrage ? 3 : 1); // solange er auf eine Antwort wartet, reicht ein einzelnes Wort nicht für einen neuen Auftrag
      // Wartet er auf eine Antwort, wird zuerst die verstanden. Alles andere bekommt eine Erwiderung in der Karte, und die Frage bleibt stehen
      const offen = l?.phase === 'fragt', bleibt = x => { l.hinweis = x; melde('hinweis', l); return x; };
      const gg = A.gegen(id, text); if (gg) return { text: gg };
      if (offen) { const j = A.jaNein(text, l); if (j === true) { A.antworte(id, true); return { text: l.r.frag.gleich || 'Danke. Ich erledige das.' }; } if (j === false) { A.antworte(id, false); return { text: l.satz }; } if (/^(ja|jep|ok|okay|klar|gut|alles klar|super|prima|perfekt)(?![a-zäöüß])/.test(t) && !/(später|nachher|morgen|erst)(?![a-zäöüß])/.test(t)) return { text: bleibt('Soll ich es machen? Tipp bitte auf eine der beiden Antworten.') }; if (/\b(warte|moment|pause|halt)\b/.test(t)) return { text: bleibt('Ich warte. Es geht nichts hinaus.') }; if (plan(l) && /zu (spät|früh)|früher|später|ander(er|en|e) (tag|termin|zeit|uhrzeit)|^(bitte )?(verschieb|änder)\w* (es|das|ihn)/.test(t)) return { text: bleibt('Welcher Tag und welche Uhrzeit passen dir besser?') }; if (plan(l) && /^(wann|welcher tag|um wie ?viel)(?![a-zäöüß])/.test(t)) return { text: bleibt(`${plan(l).text}.`) }; if (plan(l) && !treffer.length && /mittag|abend|woche|monat|uhr(?![a-zäöüß])|\d\./.test(t)) return { text: bleibt('Welcher Tag und welche Uhrzeit passen dir besser?') }; if (!treffer.length && /(später|nachher|morgen|nicht jetzt|erst noch)(?![a-zäöüß])/.test(t)) return { text: bleibt('Gut, das hat Zeit. Bis dahin geht nichts hinaus.') }; }
      // Nach einem Nein gilt „Doch“ dem Auftrag von eben, auch „Ja, schick ab“. Ein bloßes „Ok“ heißt dagegen: verstanden, es bleibt beim Nein. Und „doch nicht“ ist kein Doch
      if (l?.phase === 'fertig' && A.nachNein(l) && t.split(/\s+/).length < 9) { const f = l.r.frag, i = (f.statt || []).findIndex(s => { const x = glatt(s.t), w = x.split(' ')[0]; return glatt(t).includes(x) || w.length > 4 && glatt(t).split(' ').includes(w); }); /* „doch lieber morgen“ */ const j = A.jaNein(text, l), rest = /^(?:(?:ja|na|also),? )?doch(?![a-zäöüß])[,.!]* ?(.*)$/.exec(t.trim())?.[1]; if (glatt(t) === glatt(f.doch) || rest === '' || rest && A.jaNein(rest, l) === true || j === true && l.statt === undefined && tat(t).length) { l.wann ||= 1; A.doch(id); return { text: f.gleich || 'Danke. Ich erledige das.' }; } if (j !== null || /^(gut|alles klar|schön)( so)?[.!]*$/.test(t)) return { text: l.statt === undefined ? 'Gut, dabei bleibt es.' : 'Gut, so machen wir es.' }; if (i >= 0 && A.statt(id, i)) return { text: l.phase === 'fragt' ? `${l.hinweis} ${l.r.frag.text}` : l.satz }; }
      if (/\b(stopp|stop|halt|aufhören|abbrechen)\b/.test(t) && l) { A.stopp(id); return { text: 'Gut, ich höre auf.' }; } if (/\b(warte|pause|anhalten|moment)\b/.test(t) && l && !l.pause) { A.pause(id, true); return { text: 'Ich warte. Sag mir, wenn es weitergehen soll.' }; } if (/\b(weiter|mach weiter)\b/.test(t) && l?.pause) { A.pause(id, false); return { text: 'Danke, ich mache weiter.' }; }
      if (/(was|woran|wie weit|stand|status).*(machst|arbeitest|bist|gerade|stand|status|weit)|\bwie weit\b/.test(t) && !/woche|gestern/.test(t)) return { text: l ? l.phase === 'fertig' ? `Fertig mit „${l.r.titel}“. ${l.satz}` : l.phase === 'fragt' ? bleibt('Ich warte auf deine Antwort. Danach mache ich gleich weiter.') : `Ich sitze an „${l.r.titel}“, Schritt ${l.schritt + 1} von ${l.von}. ${l.satz}` : 'Gerade ist nichts zu tun. Gib mir gern etwas.' };
      if (treffer.length && !(offen && /^(warum|wieso|weshalb)(?![a-zäöüß])/.test(t))) { if (S.set.echt) V.echt?.frag(text); const r = treffer[0], g = A.gib(r, V.kollegen.some(x => x.id === r.wer) && r.wer !== id && id !== 'nova' ? r.wer : undefined), w = K(g.wer); return { text: g.wer !== id ? `Das kann ${w.name} am besten. Ich habe es weitergegeben.` : offen ? bleibt('Mache ich danach. Zuerst brauche ich deine Antwort.') : g.sofort ? `Mache ich. ${r.ich[0]}` : `Mache ich gleich danach. Vorher bin ich noch an „${l.r.titel}“.`, auftrag: r, wer: g.wer }; }
      // Höfliches bekommt eine höfliche Antwort, nicht „Das habe ich noch nicht gelernt“
      const kurz = t.trim().split(/\s+/).length < 5, nett = x => ({ text: offen ? bleibt(`${x} Ich warte noch auf deine Antwort.`) : x });
      if (kurz && /^(vielen |lieben |herzlichen |besten )?dank(e|eschön)?(?![a-zäöüß])/.test(t)) return nett('Gern.'); if (kurz && /^(hallo|hi|hey|servus|moin|grüß|guten (morgen|tag|abend))(?![a-zäöüß])/.test(t)) return offen ? nett('Hallo.') : { text: 'Hallo. Was brauchst du?' }; if (/^(tschüss|tschau|ciao|bis (bald|später|morgen)|auf wiedersehen)(?![a-zäöüß])/.test(t)) return nett('Bis bald.');
      if (!offen && /was kannst du|wobei kannst du|wie kannst du.*helfen|was machst du so/.test(t)) return { text: 'Diese Dinge kann ich dir sofort abnehmen:', vorschlaege: A.vorschlaege(id === 'nova' ? null : id) };
      // Unbekanntes geht nicht verloren: mit verbundenem Macro kann daraus eine echte Aufgabe werden
      if (text.trim().split(/\s+/).length > 2 && !/\?\s*$/.test(text)) V.echt?.frag(text);
      const sonst = () => offen && laeufe.get(id) === l && l.phase === 'fragt' ? { text: bleibt('Das weiß ich nicht. Ich warte noch auf deine Antwort.') } : { text: 'Das habe ich noch nicht gelernt. Diese Dinge kann ich dir sofort abnehmen:', vorschlaege: A.vorschlaege(id === 'nova' ? null : id) };
      if (!V.talk?.sample) return sonst();
      try {
        const sys = `Du bist ${k.name}, ein KI-Kollege (${k.macht}) in einer erfundenen Firma im Lernspiel von KIRA. Du arbeitest im Programm Macro. Antworte auf Deutsch, per Du, in höchstens zwei kurzen Sätzen, ohne Fachwörter, ohne Emojis. Erfinde keine echten Daten und behaupte nie, etwas getan zu haben, das nicht hier steht.\nGerade: ${l ? `„${l.r.titel}“, Schritt ${l.schritt + 1} von ${l.von}, ${l.phase === 'fragt' ? 'wartet auf Freigabe' : l.phase === 'fertig' ? 'fertig: ' + l.satz : l.satz}` : 'nichts'}.\nDas kannst du: ${V.auftraege.filter(r => r.wer === id || id === 'nova').map(r => r.titel).join('; ')}.\nWenn die Bitte zu keinem davon passt, sag ehrlich, dass du das noch nicht kannst.`;
        const r = await V.talk.sample([{ role: 'user', content: sys }, { role: 'assistant', content: 'Verstanden.' }, { role: 'user', content: text.slice(0, 600) }], { cache: false, modelTier: 'default', onText: ({ text: x }) => beiText?.(x) }); return r.text?.trim() ? { text: r.text.trim() } : sonst();
      } catch (e) { return sonst(); }
    },

    // Die Fragekarte, in jeder Ansicht dieselbe: Frage, Wortlaut, links Nein, rechts Ja. Danach zehn Sekunden „Rückgängig“, nach einem Nein geht es mit Vorschlägen weiter.
    // wen: Kennung oder Funktion, o: { wenn: nur zeigen, wenn wahr, immer: Karte bleibt auch leer im Platz }. Rückgabe: { el, neu(), art: '' | fragt | ja | nein }
    frage(wen, o = {}) {
      const id = typeof wen === 'function' ? wen : () => wen, box = el('div', 'fk'), hin = el('p', 'fk-h'), fr = el('p', 'fk-f'), wl = el('p', 'wortlaut'), jn = el('div', 'janein'), nach = el('div', 'fk-n'), kn = (t, c, f, ton) => { const b = el('button', 'btn ' + c, t); b.type = 'button'; b.onclick = e => { e.stopPropagation(); if (Date.now() - seit < 400) return; V.sfx?.[ton || 'tap']?.(); f(); }; return b; };
      const nein = kn('', 'alt nein', () => A.antworte(id(), false)), ja = kn('', 'ja', () => A.antworte(id(), true), 'ok'); jn.append(nein, ja); hin.setAttribute('aria-live', 'polite'); fr.setAttribute('role', 'alert'); fr.tabIndex = -1; wl.tabIndex = 0; wl.setAttribute('aria-label', 'Darum geht es'); box.append(hin, fr, wl, jn, nach); let uhr = 0, vor = null, wess = 0, seit = 0; // gerade erst erschienen? Dann zählt ein Tipp nicht, der eigentlich etwas anderem galt
      const k = { el: box, get da() { return box.isConnected; }, art: '', neu() {
        const i = id(), l = laeufe.get(i), f = l?.r.frag, art = !l || !f || o.wenn && !o.wenn(l) ? '' : l.phase === 'fragt' ? 'fragt' : l.ja === false && l.phase === 'fertig' ? 'nein' : l.ja && A.kannZurueck(i) ? 'ja' : '', key = art && [art, l.phase, l.nr, l.hinweis, l.statt, l.satz, l.wort].join('|'); clearTimeout(uhr); if (art === 'ja') uhr = setTimeout(k.neu, FRIST - (Date.now() - l.wann) + 40); if (key === vor) return; vor = key; const drin = box.contains(document.activeElement), anders = k.art !== art; if (anders || wess !== l?.nr + (l?.wort || '')) seit = Date.now(); wess = l?.nr + (l?.wort || ''); k.art = box.dataset.art = art; box.hidden = !art; if (!art) return;
        box.style.setProperty('--k', K(l.wer).farbe); hin.textContent = art === 'fragt' ? l.hinweis || '' : ''; hin.hidden = !hin.textContent; const w = art === 'fragt' ? A.wortlaut(l) : ''; wl.textContent = w; wl.hidden = !w; jn.hidden = art !== 'fragt'; nach.hidden = art === 'fragt'; const folgt = () => { if (drin && (anders || !box.contains(document.activeElement))) (art === 'fragt' ? nein : nach.firstChild || fr).focus({ preventScroll: true }); }; // Wer mit der Tastatur antwortet, steht danach auf dem nächsten Knopf der Karte
        if (art === 'fragt') { fr.textContent = f.text; nein.textContent = f.nein; ja.textContent = f.ja; return folgt(); } fr.textContent = art === 'ja' ? (l.phase === 'fertig' ? f.getan : f.gleich) || 'Ich mache es.' : l.satz; /* erst wenn es getan ist, steht „Abgeschickt.“ da, zurücknehmen geht trotzdem zehn Sekunden lang */
        nach.replaceChildren(...art === 'ja' ? [kn('Rückgängig', 'alt', () => A.nimmZurueck(i))] : l.statt !== undefined ? [kn('Fertig', 'alt', () => A.raeum(i))] : [kn(f.doch || 'Doch machen', 'alt', () => A.doch(i)), ...(f.statt || []).map((s, n) => l.wort && l.wort === s.wort ? '' : kn(s.t, 'alt', () => A.statt(i, n))).filter(Boolean)]); folgt();
      } }; karten.add(k); k.neu(); return k;
    },

    // „Kiwi wartet auf dein Ja“: Zeile zum Antippen, solange jemand anders fragt als der gerade gezeigte Kollege. hin(id) wechselt zu ihm
    wartet(jetzt, hin, o = {}) {
      const b = el('button', 'wartet'), t = el('span'); b.type = 'button'; b.append(V.ui.ic('hand'), t); let l = []; b.onclick = () => { V.sfx?.tap?.(); if (l[0]) hin(l[0].wer); };
      const k = { el: b, get da() { return b.isConnected; }, neu() { const j = jetzt(); l = laeufe.get(j)?.phase === 'fragt' ? [] : A.fragen().filter(x => x.wer !== j && (!o.wenn || o.wenn(x))); b.hidden = !l.length; const n = l.map(x => K(x.wer).name); t.textContent = n.length > 1 ? `${n.slice(0, -1).join(', ')} und ${n.at(-1)} warten auf dein Ja` : `${n[0] || ''} wartet auf dein Ja`; } }; karten.add(k); k.neu(); return k;
    },

    // „Luma arbeitet daran“: die eine Zeile für das, was du aufgetragen hast. Eine offene Frage geht vor, dann laufende Arbeit, dann Fertiges. Sie enthält A.wartet schon, also nie beide in eine Ansicht.
    //   const m = A.meins(id => zeigFrage(id)); platz.append(m.el);   einmal einbauen, sie hält sich selbst aktuell und ist versteckt, wenn nichts ist
    // hin(id, lauf): wohin ein Tipp führt, solange gefragt oder gearbeitet wird (siehe lauf.phase). Ohne hin geht A.blatt(id) auf. Fertiges öffnet immer A.ergebnis, danach ist die Zeile weg
    // o: { wenn(lauf): nur diese zeigen, auf(art): bei jedem Wechsel, damit die Ansicht sonst ihren eigenen Satz zeigt }. Rückgabe: { el, neu(), art: '' | fragt | arbeitet | fertig, lauf }
    meins(hin, o = {}) {
      const b = el('button', 'meins'), i = V.ui.ic('bot'), t = el('span'); b.type = 'button'; b.append(i, t); b.onclick = () => { const l = k.lauf; if (!l) return; V.sfx?.tap?.(); k.art === 'fertig' ? A.ergebnis(l) : (hin || A.blatt)(l.wer, l); };
      const k = { el: b, lauf: null, art: null, get da() { return b.isConnected; }, neu() {
        const alle = [...laeufe.values()].filter(l => !o.wenn || o.wenn(l)), eigen = alle.filter(l => l.vonDir).sort((x, y) => y.nr - x.nr), fr = alle.filter(l => l.phase === 'fragt').sort((x, y) => !!y.vonDir - !!x.vonDir || (x.fragtSeit || 0) - (y.fragtSeit || 0)), tut = eigen.filter(l => l.phase !== 'fertig'), gut = eigen.filter(l => l.phase === 'fertig' && !l.ohne && !l.gesehen);
        const art = fr.length ? 'fragt' : tut.length ? 'arbeitet' : gut.length ? 'fertig' : '', l = k.lauf = (fr[0] || tut[0] || gut[0]) ?? null, n = art && K(l.wer).name; b.hidden = !art; b.dataset.art = art; if (art) { b.style.setProperty('--k', K(l.wer).farbe); b.style.setProperty('--p', A.prozent(l) / 100); i.firstChild.setAttribute('href', '#i-' + { fragt: 'hand', arbeitet: 'bot', fertig: 'check' }[art]); }
        const w = !art ? '' : art === 'fragt' ? `${n} wartet auf dein Ja` : art === 'fertig' ? `${n} ist fertig` : l.du ? 'Du machst das gerade selbst' : l.pause ? `${n} ist angehalten` : tut.length > 1 ? `${tut.length > 2 ? `${n} und ${tut.length - 1} andere` : `${n} und ${K(tut[1].wer).name}`} arbeiten daran` : `${n} arbeitet daran`; if (t.textContent !== w) t.textContent = w; if (k.art !== art) { k.art = art; o.auf?.(art); }
      } }; karten.add(k); k.neu(); return k;
    },
    // Ein KI-Kollege als Blatt: seine Frage, sein Ergebnis oder sein Bildschirm, je nachdem, was gerade ist. Für Ansichten ohne eigene Stelle dafür
    blatt(id) {
      const k = K(id), l = laeufe.get(id); if (l?.phase === 'fertig' && !l.ohne) return A.ergebnis(l); let ab, uhr;
      V.ui.open('frage', k.farbe, b => {
        const f = A.frage(id), s = A.schirm(id), t = el('p', 'eg-s'), r = el('div', 'reihe'), neu = () => { const fr = !!f.art, frei = !laeufe.has(id); s.el.hidden = fr || frei; t.hidden = fr; r.hidden = !frei; t.textContent = frei ? `Ich habe gerade Zeit. Was soll ich tun?` : A.satz(id); }; let war = f.art; s.el.classList.add('bl-ks'); t.setAttribute('aria-live', 'polite');
        r.append(...A.vorschlaege(id).map(x => { const c = el('button', 'chip', A.kurz(x)); c.type = 'button'; c.onclick = () => { V.sfx?.ok?.(); A.gib(x, id); }; return c; })); b.append(f.el, s.el, t, r); neu(); ab = A.auf(w => { if (w !== 'tipp') neu(); });
        uhr = setInterval(() => { if (war && !f.art && A.stand(id) !== 'fragt') return V.ui.close(); war = f.art; neu(); }, 700); // beantwortet, und die Frist zum Zurücknehmen ist vorbei: Blatt zu
      }, { title: k.name, sub: l ? A.kurz(l.r) : k.macht, leave: () => { clearInterval(uhr); ab?.(); } });
    },

    // Der Bildschirm eines KI-Kollegen zum Zuschauen: Macro-Bild, sein Mauszeiger, was er tippt. o: { lupe: folgt dem Zeiger, name: Namensschild }
    schirm(id, o = {}) {
      const k = K(id), box = el('div', 'ks'), pane = el('div', 'ks-b'), im = el('img'), z = el('div', 'ks-z'), tipp = el('div', 'ks-t'), ring = el('i', 'ks-r'), leer = el('p', 'ks-l'); box.style.setProperty('--k', k.farbe); im.alt = ''; im.draggable = false; im.decoding = 'async'; z.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.5 20 11l-7 2.2L9.4 20z"/></svg>'; if (o.name !== false) z.append(el('span', '', k.name)); tipp.hidden = ring.hidden = true;
      const amt = el('span', 'ks-e'); amt.hidden = true; pane.append(im, ring, tipp, z); box.append(pane, leer, amt); let jetzt = '', nr = 0;
      const s = { el: box, get da() { return box.isConnected; }, async neu() {
        const l = o.quelle ? o.quelle() : laeufe.get(id); box.dataset.st = o.quelle ? l ? l.phase : 'idle' : A.stand(id); box.classList.toggle('alt', !!l?.alt); leer.hidden = !!l; pane.hidden = !l; if (!l) { amt.hidden = true; leer.textContent = `${k.name} hat gerade Zeit.`; jetzt = ''; return; } const st = l.phase === 'fertig' && l === laeufe.get(id) && (!l.ohne || l.ja === false) && l.r.frag; amt.hidden = !st; if (st) { amt.textContent = l.ohne ? st.liegt || 'Nicht gemacht' : (st.getan || 'Fertig').replace('.', ''); amt.classList.toggle('nicht', !!l.ohne); } const neuT = l.wort && !(st && l.ohne); if (neuT) { amt.hidden = false; amt.textContent = `${st ? amt.textContent : 'Neu'}: ${l.plan?.text || 'anderer Text'}`; } amt.classList.toggle('neu', !!neuT && !st); /* die Aufnahme zeigt noch den alten Tag, das Schild den, der gilt */ const b = bild(l), [x, y, w, h] = b.box || [.5, .5, 0, 0], tippt = b.tut === 'type', mitte = tippt ? [Math.min(.97, x + w * .96), Math.min(.97, y + h * .9)] : [Math.min(.985, x + w * .5), Math.min(.97, y + h * .55)];
        if (b.img !== jetzt) { const mein = ++nr, alt = jetzt; jetzt = b.img; const u = await V.bild(b.img); if (mein !== nr) return; if (u) { im.src = u; pane.classList.remove('wechsel'); void pane.offsetWidth; if (alt && !ruhig.matches) pane.classList.add('wechsel'); } }
        const da = l.phase !== 'schaut' && l.phase !== 'fertig' && b.box; if (da) { z.style.left = mitte[0] * 100 + '%'; z.style.top = mitte[1] * 100 + '%'; const f = o.lupe ? o.lupe === true ? 1.7 : o.lupe : 1, x0 = Math.min(1 - .5 / f, Math.max(.5 / f, mitte[0])) - .5 / f; z.classList.toggle('links', (mitte[0] - x0) * f > .74); z.style.scale = l.phase === 'fertig' ? '' : 1 / f; const ort = mitte.join(); if (ort !== z.ort) { z.ort = ort; z.classList.remove('leise'); clearTimeout(z.uhr); z.uhr = setTimeout(() => z.classList.add('leise'), 2100); } /* nach dem Weg (0,6 s) steht der Name noch 1,5 s da */ } z.classList.toggle('still', !b.box); // das Schild bleibt immer im sichtbaren Ausschnitt
        ring.hidden = l.phase !== 'tut' || b.tut === 'type'; if (!ring.hidden) { ring.style.left = mitte[0] * 100 + '%'; ring.style.top = mitte[1] * 100 + '%'; }
        tipp.hidden = !(l.phase === 'tut' && b.tut === 'type'); if (!tipp.hidden) { Object.assign(tipp.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', minHeight: h * 100 + '%' }); tipp.textContent = ruhig.matches ? b.text.trim() : b.text.trim().slice(0, l.getippt); }
        if (o.lupe) { const f = l.phase === 'fertig' || !b.box ? 1 : o.lupe === true ? 1.7 : o.lupe; pane.style.transform = f === 1 ? '' : `scale(${f}) translate(${(Math.min(1 - .5 / f, Math.max(.5 / f, mitte[0])) - .5) * -100}%, ${(Math.min(1 - .5 / f, Math.max(.5 / f, mitte[1])) - .5) * -100}%)`; }
      }, weg() { schirme.delete(s); } }; schirme.add(s); s.neu(); return s;
    },

    tick(d) {
      if (!(on.size > (A.grund || 0)) && !schirme.size && ![...laeufe.values()].some(l => l.vonDir && l.phase !== 'fertig') && !schlange.some(x => x.vonDir && dran(x))) return; /* dein Auftrag läuft in jeder Ansicht weiter, auch der, der noch ansteht */ for (const s of schirme) if (!s.da && s.war) schirme.delete(s); else if (s.da) s.war = true;
      for (const l of laeufe.values()) {
        if (l.pause || l.phase === 'fragt') continue; l.t -= d; const t = weg(l.r);
        if (l.phase === 'tut' && t.steps[l.schritt]?.do === 'type') { const n = Math.min(t.steps[l.schritt].text?.trim().length || 0, l.getippt + d * 34); if ((n | 0) !== (l.getippt | 0)) { l.getippt = n; melde('tipp', l); zeige(l); } else l.getippt = n; }
        if (l.t > 0) continue;
        if (l.phase === 'schaut') { if (l.r.frag?.bei === l.schritt && !l.gefragt) { if (A.fragen().length >= HOECHSTENS || Date.now() < stille) { l.t = 1; continue; } phase(l, 'fragt'); l.fragtSeit = gefragtUm = Date.now(); l.satz = l.r.frag.text; schreib(l, 'Frage an dich: ' + l.satz); melde('frage', l); } else { phase(l, 'geht'); melde('schritt', l); } zeige(l); }
        else if (l.phase === 'geht') { l.getippt = 0; const s = t.steps[l.schritt]; phase(l, 'tut', s.do === 'type' ? .6 + (s.text?.trim().length || 0) / 34 : undefined); melde('schritt', l); zeige(l); }
        else if (l.phase === 'tut') { if (++l.schritt >= l.von) ende(l, l.r.frag?.statt?.find(s => s.wort && s.wort === l.wort)?.ergebnis || l.r.ergebnis); else { phase(l, 'schaut'); l.satz = l.r.frag?.bei === l.schritt && !l.gefragt ? 'Ich bin fast fertig.' : l.r.ich[l.schritt]; // vor der Frage nie sagen, es sei schon passiert
          schreib(l, l.satz); melde('schritt', l); zeige(l); } }
        else if (l.phase === 'fertig') { laeufe.delete(l.wer); naechster(l.wer); melde('fertig', null); zeige(l); }
      }
      // Wer nichts zu tun hat, sucht sich nach einer Weile selbst Arbeit, damit es immer etwas zu sehen gibt
      if ((ruhe -= d) < 0) { ruhe = 4 + Math.random() * 5; for (const x of [...schlange]) if (dran(x) && !laeufe.has(x.wer)) naechster(x.wer); const frei = V.kollegen.filter(k => !laeufe.has(k.id)); if (frei.length && laeufe.size < 4) { const k = frei[Math.random() * frei.length | 0], still = Date.now() - gefragtUm < SELBSTFRAGE || A.fragen().length > 0, r = A.vorschlaege(k.id, 99).filter(r => !r.frag || !still && !abgelehnt.has(r.id)).sort((a, b) => (selbst.get(a.id) || 0) - (selbst.get(b.id) || 0))[0]; if (r) { selbst.set(r.id, Date.now()); A.gib(r, k.id, false); } } }
    },
  };
  const glatt = x => String(x || '').toLowerCase().replace(/[^a-zäöüß0-9]+/g, ' ').trim(), TATEN = ['schick', 'trag', 'sperr', 'verschieb'], tat = t => TATEN.filter(x => new RegExp(`(^|[^a-zäöüß])(ab|ein)?${x}`).test(t)), andereTat = (t, f) => { const l = tat(t), da = glatt(`${f.text} ${f.ja} ${f.gleich}`); return l.length > 0 && !l.some(x => da.includes(x)); };
  /* ---------- Termine in Worten: „lieber Donnerstag“, „um 14 Uhr“, „am 8. Januar“, „nächste Woche“ ---------- */
  const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'], ZAHL = 'null ein zwei drei vier fünf sechs sieben acht neun zehn elf zwölf'.split(' ');
  const PLAN = new RegExp(`(${TAGE.join('|')}), (\\d{1,2})\\.\\s(${MONATE.join('|')}), (\\d{1,2})(?::(\\d\\d))?\\sUhr`), W_TAG = `(?:${TAGE.join('|').toLowerCase()})(?:s|früh|vormittag|mittag|nachmittag|abend)?`, W_ZAHL = `(?:\\d{1,2}|eins|${ZAHL.slice(1).join('|')})`, W_ZEIT = `(?:um )?(?:halb )?${W_ZAHL}(?:[:.]\\d\\d)?(?: uhr(?: \\d\\d)?)?`, WORT = `(?:${W_TAG}|übermorgen|morgen|${W_ZEIT})`, wahl = l => l.map(x => x.toLowerCase()).join('|');
  const satzPlan = (d, h, m, tag) => { const x = new Date(d); return { d: +x, h, m, text: `${tag || `${TAGE[x.getDay()]}, ${x.getDate()}.\u00a0${MONATE[x.getMonth()]}`}, ${h}${m ? ':' + String(m).padStart(2, '0') : ''}\u00a0Uhr` }; };
  // Der Termin, um den es in der Frage geht. Das Jahr steht nicht dabei, es folgt aus dem Wochentag
  // Nach einem Nein dieselbe Frage mit neuem Inhalt stellen
  const nochmal = l => { Object.assign(l, { schritt: l.r.frag.bei, gefragt: false, ohne: false, pause: false, ja: undefined, statt: undefined, wann: 0, satz: l.r.frag.text, fragtSeit: Date.now() }); phase(l, 'fragt'); };
  // „Kürzer schreiben“: Der neue Text steht in der Frage, hinaus geht dabei nichts
  const neuText = (l, s) => { const offen = l.phase === 'fragt'; l.wort = s.wort; schreib(l, `Dein Wunsch: ${s.t}.`); l.hinweis = s.satz; nochmal(l); melde(offen ? 'hinweis' : 'frage', l); zeige(l); return `${l.hinweis} ${l.r.frag.text}`; };
  const plan = l => { if (!l?.r.frag) return null; if (l.plan) return l.plan; const x = PLAN.exec(A.wortlaut(l)); if (!x) return null; const tag = TAGE.indexOf(x[1]), mo = MONATE.indexOf(x[3]), j0 = new Date().getFullYear() - 1; for (let j = j0; j < j0 + 12; j++) { const d = new Date(j, mo, +x[2], 12); if (d.getDay() === tag) return { d: +d, h: +x[4], m: +(x[5] || 0), text: x[0] }; } return null; };
  // Was gewünscht ist, sonst null. Verneintes zählt nicht: „Donnerstag geht nicht“, „nicht am Freitag“, „statt Montag“
  const wunsch = (text, p) => {
    let t = ` ${String(text).toLowerCase().replace(/\s+/g, ' ').trim()} `.replace(/(guten|am) morgen/g, ' '); t = t.replace(new RegExp(`(?:nicht|kein\\w*|statt|anstatt)(?: am| um| den| erst| schon| der)* ${WORT}(?![a-zäöüß])`, 'g'), ' ').replace(new RegExp(`(?<![a-zäöüß\\d])${WORT}(?![a-zäöüß])[^,.;]*?(?:nicht|kein\\w*|zu spät|zu früh)(?![a-zäöüß])`, 'g'), ' ');
    const alle = re => [...t.matchAll(re)].pop(), base = new Date(p.d), z = w => /^\d/.test(w) ? +w : w === 'eins' ? 1 : ZAHL.indexOf(w), dat = alle(new RegExp(`(\\d{1,2})\\. ?(?:(${wahl(MONATE)}|jänner|feber)|(\\d{1,2})(?!\\d| uhr))`, 'g')), tag = alle(new RegExp(`(?<![a-zäöüß])(${wahl(TAGE)})(?:s|früh|vormittag|mittag|nachmittag|abend)?(?![a-zäöüß])`, 'g')), bald = alle(/(?<![a-zäöüß])(übermorgen|morgen|heute)(?![a-zäöüß])/g), woche = /nächste\w* woche|woche (darauf|drauf|später)/.test(t);
    const ohneDatum = dat ? t.replace(dat[0], ' ') : t, uhr = [...ohneDatum.matchAll(new RegExp(`(?<![a-zäöüß\\d])(?:(halb) (${W_ZAHL})|(${W_ZAHL})(?:[:.](\\d\\d))? uhr(?: (\\d\\d)(?!\\d))?|um (${W_ZAHL})(?:[:.](\\d\\d))?|(\\d{1,2}):(\\d\\d))(?![a-zäöüß\\d])`, 'g'))].pop(); if (!dat && !tag && !bald && !woche && !uhr) return null;
    let d = new Date(base), h = p.h, m = p.m, wort = ''; if (dat) { const mo = dat[2] ? { jänner: 0, feber: 1 }[dat[2]] ?? MONATE.findIndex(x => x.toLowerCase() === dat[2]) : dat[3] - 1; d = new Date(base.getFullYear(), mo, +dat[1], 12); if (d - base < -180 * 864e5) d.setFullYear(d.getFullYear() + 1); else if (d - base > 270 * 864e5) d.setFullYear(d.getFullYear() - 1); if (d.getMonth() !== mo) return null; }
    else if (tag) { const n = TAGE.findIndex(x => x.toLowerCase() === tag[1]), v = (n - base.getDay() + 7) % 7; d.setDate(d.getDate() + (woche ? 7 - (base.getDay() || 7) + (n || 7) : v)); while (/^(1\.0|6\.0|25\.11|26\.11)$/.test(`${d.getDate()}.${d.getMonth()}`)) d.setDate(d.getDate() + 7); /* Feiertage schlägt niemand vor */ } else if (woche) d.setDate(d.getDate() + 7); else if (bald) wort = bald[1][0].toUpperCase() + bald[1].slice(1);
    if (uhr) { h = z(uhr[2] || uhr[3] || uhr[6] || uhr[8]); m = +(uhr[4] || uhr[5] || uhr[7] || uhr[9] || 0); if (uhr[1]) { h--; m = 30; } if (h < 7) h += 12; /* „um drei“ heißt im Büro 15 Uhr */ if (h > 23 || m > 59) return null; } return satzPlan(d, h, m, wort);
  };
  // „Verschieb den Termin mit Frau Schmidl auf Mittwoch“ ist ein neuer Auftrag, „mach lieber Mittwoch“ und „wie wäre es mit Mittwoch?“ nicht
  const neuerAuftrag = text => { const t = String(text).toLowerCase().trim().replace(/\s+/g, ' '); return t.split(' ').length > 12 || /^(?:bitte )?(?:verschieb|leg|mach|such|find|trag|schreib|beantwort|räum|rechn|vergleich|erinner|ruf|schick|zeig|öffne|was|wann|wie|wer|wo|warum|wieso|weshalb)/.test(t) && !/^(?:wie wär|was (?:ist|wäre) mit |was hältst du von )/.test(t) && !new RegExp(`^(?:bitte )?(?:verschieb|leg|mach|trag|such|find|schick)\\w* (?:es |ihn |das |den |mir |uns |bitte |lieber |doch |halt |dann |besser )*(?:auf |am |um |für |den )?(?:${WORT}|\\d{1,2}\\.)(?![a-zäöüß])`).test(t); };
  const zeige = l => { for (const s of schirme) if (s.da) s.neu(); void l; };
  const start = (nr, wer, r, vonDir) => { const l = { nr, wer, r, schritt: 0, von: weg(r).steps.length, phase: 'schaut', t: DAUER.schaut, pause: false, satz: r.ich[0], log: [], vonDir, getippt: 0, seit: Date.now() }; laeufe.set(wer, l); schreib(l, l.satz); melde('neu', l); zeige(l); return l; };
  const dran = x => !x.ab || x.ab <= Date.now(); // auf morgen verschoben: kommt erst dann wieder
  const naechster = wer => { let i = schlange.findIndex(x => x.wer === wer && x.vonDir && dran(x)); if (i < 0) i = schlange.findIndex(x => x.wer === wer && dran(x)); /* deins zuerst, dann was sich der Kollege selbst vorgenommen hat */ if (i < 0) return; const [x] = schlange.splice(i, 1); start(x.nr, x.wer, x.r, x.vonDir); };
  const ende = (l, text, ohne) => { phase(l, 'fertig', l.vonDir ? schlange.some(x => x.wer === l.wer && dran(x)) ? 20 : 900 : l.gefragt ? 12 : 9); /* was du beauftragt hast, bleibt liegen, bis du es ansiehst */ l.pause = false; l.ohne = !!ohne; l.satz = text; if (!ohne) l.schritt = l.von; schreib(l, text); if (l.vonDir && !ohne && !l.gezahlt) { l.gezahlt = Date.now(); S.ki.fertig.push({ id: l.r.id, wer: l.wer, t: l.gezahlt }); S.ki.fertig = S.ki.fertig.slice(-20); G.earn(LOHN); G.log(`${K(l.wer).name}: ${l.r.titel}`); G.save(); } melde('fertig', l); zeige(l); };
  G.on('sichern', merke).on('stand', () => A.fortsetzen()); // vor dem Schließen noch einmal sichern, und bei „Von vorn beginnen“ oder einer anderen Firma gilt deren Stand
  // Hat die Person den Weg selbst zu Ende geklickt, ist der Auftrag erledigt. Schließt sie vorher, geht es beim KI-Kollegen weiter
  G.on('gemacht', f => { for (const l of laeufe.values()) if (l.du && l.r.fn === f.id) { l.du = false; ende(l, 'Danke, das hast du selbst erledigt.'); } });
  // Zurückgeben sagt in jeder Ansicht denselben einen Satz. still: ohne Satz, etwa beim Wechsel zu einem anderen Kollegen
  A.zurueck = still => { for (const l of laeufe.values()) if (l.du) { l.du = false; weiter(l); A.pause(l.wer, false); if (still !== true) V.ui.toast(l.phase === 'fragt' ? `${K(l.wer).name} wartet wieder auf dein Ja.` : `${K(l.wer).name} macht wieder selbst weiter.`); } };
  // Was du selbst geschafft hast, bleibt geschafft. Über die Frage geht es dabei nie hinweg
  const weiter = l => { const n = Math.min(l.weit || 0, l.gefragt ? l.von : l.r.frag?.bei ?? l.von, l.von - 1); if (l.phase === 'fragt' || n <= l.schritt) return; l.schritt = n; phase(l, 'schaut'); l.satz = l.r.frag?.bei === n && !l.gefragt ? 'Ich bin fast fertig.' : l.r.ich[n]; };
}
