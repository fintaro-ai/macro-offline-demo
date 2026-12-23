// Arbeit der KI-Kollegen: ein Kern für alle Ansichten. Wer woran sitzt, was er gerade klickt, wann er fragt, was herauskam.
// Die Bildschirme sind Aufnahmen aus dem echten Macro mit Beispieldaten. Eigene Daten kommen nur über V.echt und nur nach einem Tipp.
{
  const S = V.S, G = V.G, el = V.el, body = document.body, on = new Set(), schirme = new Set(), laeufe = new Map(), schlange = [], ruhig = matchMedia('(prefers-reduced-motion:reduce)'); let zaehler = 0, ruhe = 0;
  const K = id => V.kollegen.find(k => k.id === id), R = id => V.auftraege.find(r => r.id === id), weg = r => V.tours?.[r.fn], karten = new Set(), melde = (was, l) => { if (was !== 'tipp') { for (const k of karten) if (k.da) { k.war = true; k.neu(); } else if (k.war) karten.delete(k); body.toggleAttribute('data-fragt', A.fragen().some(l => l.vonDir)); } for (const f of [...on]) try { f(was, l); } catch (e) { console.error(e); } };
  const DAUER = { schaut: 1.5, geht: 1, tut: .7 }, HOECHSTENS = 3, FRIST = 10000, SELBSTFRAGE = 300000, abgelehnt = new Set(), geholt = new Set(), selbst = new Map(); let gefragtUm = 0, stille = 0; // von selbst fragt höchstens alle fünf Minuten jemand, und nie zweimal, was du abgelehnt hast
  const bild = l => { const t = weg(l.r), s = l.schritt < t.steps.length ? t.steps[l.schritt] : t.end; return { img: s.img, box: l.phase === 'fertig' ? null : s.box, tut: s.do, text: s.text || '' }; };
  const schreib = (l, t) => { l.log.push({ t, wann: Date.now() }); if (l.log.length > 12) l.log.shift(); };
  const phase = (l, p, t) => { l.phase = p; l.t = t ?? DAUER[p] ?? 0; };

  const A = V.arbeit = {
    leute: V.kollegen, auftraege: V.auftraege, von: K, rezept: R,
    // Zuhören: f(was, lauf) mit was = neu | schritt | tipp | frage | hinweis | antwort | fertig | pause | schlange. Rückgabe: Abmelden
    auf(f) { on.add(f); return () => on.delete(f); }, get wach() { return on.size > 0; },
    // Der laufende Auftrag eines KI-Kollegen: { nr, wer, r, schritt, von, phase: schaut|geht|tut|fragt|fertig, pause, satz, log, vonDir } oder null
    lauf: id => laeufe.get(id) || null, alle: () => [...laeufe.values()], fragen: () => [...laeufe.values()].filter(l => l.phase === 'fragt').sort((a, b) => (a.fragtSeit || 0) - (b.fragtSeit || 0)), schlange: id => schlange.filter(x => !id || x.wer === id),
    // idle | arbeitet | fragt | fertig | pause: damit zeichnen Avatare ihre Haltung
    stand(id) { const l = laeufe.get(id); return !l ? 'idle' : l.pause ? 'pause' : l.phase === 'fragt' ? 'fragt' : l.phase === 'fertig' ? 'fertig' : 'arbeitet'; },
    kurz: r => r.kurz || r.titel, nachNein: l => !!l?.ohne && l.ja === false,
    satz(id) { const l = laeufe.get(id); return l ? l.satz : K(id).satz; }, bild, prozent: l => l.phase === 'fertig' ? 100 : Math.round(l.schritt / l.von * 100),
    ergebnisse: () => S.ki.fertig.map(x => ({ ...x, r: R(x.id) })).filter(x => x.r).reverse(),

    // Text verstehen: Wörter vergleichen. Rückgabe: passende Aufträge, der beste zuerst
    verstehe(text) {
      const w = text.toLowerCase().match(/[a-zäöüß]{3,}/g) || [], treffer = V.auftraege.filter(r => weg(r)).map(r => { const l = r.worte.split(' '), t = `${r.titel} ${r.bitte}`.toLowerCase(); return [r, w.reduce((s, x) => s + (l.includes(x) ? 3 : l.some(y => y.length > 4 && x.length > 4 && (y.startsWith(x.slice(0, 5)) || x.startsWith(y.slice(0, 5)))) ? 2 : t.includes(x) && x.length > 4 ? 1 : 0), 0)]; });
      return treffer.filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    },
    vorschlaege(id, n = 3) { const l = V.auftraege.filter(r => weg(r) && (!id || r.wer === id)), z = r => S.ki.fertig.filter(x => x.id === r.id).length + ([...laeufe.values()].some(x => x.r === r && x.phase !== 'fertig') ? 9 : 0) + (schlange.some(x => x.r === r) ? 9 : 0); return l.map((r, i) => [r, z(r), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).slice(0, n).map(x => x[0]); },
    // Einen Auftrag geben. r: Kennung oder Auftrag, an: anderer KI-Kollege. Ist er beschäftigt, wartet der Auftrag. Rückgabe: { wer, sofort, davor }
    gib(r, an, vonDir = true) {
      r = typeof r === 'string' ? R(r) : r; if (!r || !weg(r)) return null; const wer = an && K(an) ? an : r.wer, l = laeufe.get(wer), nr = ++zaehler; if (vonDir) { S.ki.gesagt++; G.save(); }
      // Eine offene Frage verdrängt niemand: Der neue Auftrag wartet, bis sie beantwortet ist
      if (l && l.phase !== 'fertig' && (l.vonDir || !vonDir || l.phase === 'fragt')) { schlange.push({ nr, wer, r, vonDir }); melde('schlange', l); return { nr, wer, sofort: false, davor: schlange.filter(x => x.wer === wer).length }; }
      if (l && l.phase !== 'fertig') schlange.push({ nr: l.nr, wer, r: l.r, vonDir: false }); start(nr, wer, r, vonDir); return { nr, wer, sofort: true, davor: 0 };
    },
    antworte(id, ja) {
      const l = laeufe.get(id); if (!l || l.phase !== 'fragt') return false; l.gefragt = true; l.ja = ja; l.hinweis = ''; l.wann = Date.now(); S.stat[ja ? 'yes' : 'wrong'] += ja ? 1 : 0; schreib(l, ja ? 'Du hast Ja gesagt.' : 'Du hast Nein gesagt.');
      if (ja) { phase(l, 'geht'); l.satz = l.r.ich[l.schritt]; melde('antwort', l); } else { abgelehnt.add(l.r.id); stille = Date.now() + 6000; /* erst lesen, was aus dem Nein wird, dann kommt die nächste Frage */ melde('antwort', l); ende(l, l.r.nein || 'Ich habe an dieser Stelle aufgehört.', true); } return true;
    },
    // Zehn Sekunden lang lässt sich jede Antwort zurücknehmen, auch wenn der Auftrag inzwischen fertig ist. Danach steht wieder die Frage da
    kannZurueck(id) { const l = laeufe.get(id); return !!l?.wann && l.phase !== 'fragt' && Date.now() - l.wann < FRIST; }, frist: FRIST,
    nimmZurueck(id, immer) {
      const l = laeufe.get(id); if (!l?.wann || l.phase === 'fragt' || !immer && !A.kannZurueck(id)) return false; if (l.phase === 'fertig' && l.gezahlt) S.ki.fertig = S.ki.fertig.filter(x => x.t !== l.gezahlt);
      l.schritt = l.r.frag.bei; l.gefragt = l.ohne = l.pause = false; l.ja = l.statt = undefined; l.wann = 0; phase(l, 'fragt'); l.fragtSeit = Date.now(); l.satz = l.r.frag.text; schreib(l, 'Du hast es zurückgenommen.'); G.save(); melde('frage', l); zeige(l); return true;
    },
    // Nach einem Nein geht es weiter: doch machen oder einen anderen Vorschlag nehmen (frag.statt)
    doch(id) { const l = laeufe.get(id); return !!l?.ohne && l.ja === false && A.nimmZurueck(id, true) && A.antworte(id, true); },
    statt(id, i) { const l = laeufe.get(id), s = l?.r.frag?.statt?.[i]; if (!s || l.ja !== false || l.phase !== 'fertig') return false; l.wann = 0; l.statt = i; l.satz = s.satz; schreib(l, s.satz); melde('fertig', l); return true; },
    // Ja, Nein oder unklar (null). Im Zweifel nie Ja: Steht eine Verneinung im Satz, gilt er nicht als Zustimmung
    jaNein(text) {
      const t = String(text).toLowerCase().trim(), n = t.split(/\s+/).length, hat = w => new RegExp(`(^|[^a-zäöüß])(${w})(?![a-zäöüß])`).test(t), ja = /^(ja|jep|jo|jawohl|passt|ok|okay|gern|gerne|klar|genau|mach|freigeben|einverstanden|in ordnung|schick|abschicken|eintragen|sperren)(?![a-zäöüß])/.test(t);
      if (/\?\s*$/.test(t) || hat('warum|wieso|weshalb|ahnung|warte|moment|später|morgen|vielleicht|aber|erst|wer|wann|zeig') && !hat('nein|erst mal nicht') || /weiß.*nicht/.test(t)) return null; // eine Gegenfrage oder ein Zögern ist keine Antwort
      if (hat('nicht|nein|nee|nö|no|kein|keine|keinen|stopp|stop|niemals')) return n > 9 || /^(ja|jep|ok|okay|klar)(?![a-zäöüß])/.test(t) ? null : false; return ja && n < 10 ? true : null;
    },
    // Worum es geht, bevor man Ja sagt: der Wortlaut der Mail oder der Eintrag, nie nur der kleine Bildschirm
    wortlaut: r => r.frag ? r.frag.wortlaut || weg(r).steps.slice(0, r.frag.bei).filter(s => s.do === 'type' && s.text?.trim().length > 24).pop()?.text.trim() || '' : '',
    // Dieses und das nächste Bild schon laden, damit kein Bildschirm leer bleibt
    vorab(l) { if (!l || l.phase === 'fertig') return; const w = weg(l.r); for (const i of [bild(l).img, (w.steps[l.schritt + 1] || w.end).img]) if (i && !geholt.has(i)) { geholt.add(i); V.bild(i).then(u => { if (u) new Image().src = u; }, () => geholt.delete(i)); } },
    pause(id, an) { const l = laeufe.get(id); if (!l || l.phase === 'fertig') return; l.pause = an ?? !l.pause; schreib(l, l.pause ? 'Angehalten.' : 'Weiter geht es.'); melde('pause', l); return l.pause; },
    stopp(id) { const l = laeufe.get(id); if (!l || l.phase === 'fertig') return; l.pause = false; ende(l, 'Abgebrochen. Ich lasse alles, wie es ist.', true); },
    // Selbst weitermachen: derselbe Weg im laufenden Macro. Der KI-Kollege wartet so lange
    uebernimm(id) { const l = laeufe.get(id); if (!l) return; if (l.phase !== 'fertig') { l.pause = true; l.du = true; l.weit = l.schritt; schreib(l, 'Du hast übernommen.'); melde('pause', l); } V.game.play(V.byId[l.r.fn], null, false, { titel: l.r.titel, wer: id, ab: l.phase === 'fertig' ? 0 : l.schritt, stand: i => { l.weit = i; } }); },
    raeum(id) { const l = laeufe.get(id); if (l?.phase === 'fertig') { laeufe.delete(id); naechster(id); melde('fertig', null); zeige(l); } },
    // Das Ergebnis lesen: worum es ging, was herauskam, das Bild dazu. Von hier geht es weiter ins laufende Macro. l: Lauf, Kennung des KI-Kollegen oder ein Eintrag aus A.ergebnisse()
    ergebnis(l) {
      l = typeof l === 'string' ? laeufe.get(l) : l; if (!l) return; const da = [...laeufe.values()].find(x => x === l || l.t && x.gezahlt === l.t); if (da) l = da; else if (!l.satz) l = { ...l, phase: 'fertig', satz: l.r.ergebnis }; if (l.phase === 'fertig' && !l.gesehen) { l.gesehen = true; for (const k of karten) if (k.da) k.neu(); } const k = K(l.wer), f = l.r.frag, w = A.wortlaut(l.r), t = weg(l.r), b = l.ohne ? t.steps[Math.min(l.schritt, t.steps.length - 1)] : t.end, haus = V.byId[l.r.fn].house, kn = (t, c, tun) => { const b = el('button', 'btn ' + c, t); b.type = 'button'; b.onclick = tun; return b; };
      V.ui.open('ergebnis', k.farbe, body => {
        body.append(el('p', 'eg-s', l.satz)); if (w) { const z = el('div', 'wortlaut eg-w'); z.append(el('p', '', w)); body.append(el('h3', '', /mail|antwort|angebot/.test(l.r.id + l.r.fn) ? 'Der Text' : 'Darum ging es'), z); }
        const r = el('div', 'eg-b'), im = el('img'); im.alt = `Macro: ${l.r.titel}`; r.tabIndex = 0; r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Bildschirm, lässt sich schieben'); r.append(im); body.append(el('h3', '', 'So sieht es in Macro aus'), r);
        V.bild(b.img).then(u => { if (!u) return r.remove(); im.onload = () => { const [x, y, bw, bh] = b.box || t.steps.at(-1).box || [.5, .4, 0, 0]; r.scrollLeft = (x + bw / 2) * im.clientWidth - r.clientWidth / 2; r.scrollTop = (y + bh / 2) * im.clientHeight - r.clientHeight / 2; }; im.src = u; });
      }, { title: A.kurz(l.r), sub: `${k.name}, ${(f ? l.ohne ? f.liegt || 'nicht gemacht' : (f.getan || 'fertig').replace('.', '') : 'fertig').toLowerCase()}`, foot: z => { z.append(kn('In Macro weiterarbeiten', 'alt', () => { V.ui.close(); V.stage.frei(haus); })); if (l.phase === 'fertig' && laeufe.get(l.wer) === l) z.append(kn('Fertig', '', () => { V.ui.close(); V.sfx?.ok?.(); A.raeum(l.wer); })); } });
    },

    // Mit einem KI-Kollegen reden. Versteht er einen Auftrag, macht er sich gleich an die Arbeit. Rückgabe: { text, lauf, vorschlaege }
    async sag(id, text, beiText) {
      const k = K(id), l = laeufe.get(id), t = text.toLowerCase(); S.stat.talks++; const treffer = A.verstehe(text);
      // Wartet er auf eine Antwort, wird zuerst die verstanden. Alles andere bekommt eine Erwiderung in der Karte, und die Frage bleibt stehen
      const offen = l?.phase === 'fragt', bleibt = x => { l.hinweis = x; melde('hinweis', l); return x; };
      if (offen) { const j = A.jaNein(text); if (j === true) { A.antworte(id, true); return { text: l.r.frag.gleich || 'Danke. Ich erledige das.' }; } if (j === false) { A.antworte(id, false); return { text: l.satz }; } if (/^(ja|jep|ok|okay|klar)/.test(t)) return { text: bleibt('Soll ich es machen? Tipp bitte auf eine der beiden Antworten.') }; if (/\b(warte|moment|pause|halt)\b/.test(t)) return { text: bleibt('Ich warte. Es geht nichts hinaus.') }; }
      // Nach einem Nein gilt „Doch“ dem Auftrag von eben, und ein Tag oder eine Uhrzeit ist der bessere Vorschlag
      if (l?.phase === 'fertig' && A.nachNein(l) && t.split(/\s+/).length < 9) { const f = l.r.frag, i = (f.statt || []).findIndex(s => t.includes(s.t.toLowerCase())), z = zeitwort(t); if (/^doch(?![a-zäöüß])/.test(t) || A.jaNein(text) === true && l.statt === undefined) { l.wann ||= 1; A.doch(id); return { text: f.gleich || 'Danke. Ich erledige das.' }; } if (A.jaNein(text) === true) return { text: 'Gut, so machen wir es.' }; if (i >= 0) { A.statt(id, i); return { text: l.satz }; } if (z && l.wer === 'kiwi' && !/^(verschieb|leg|mach|such|finde|trag|was|wann|wie)/.test(t)) { l.wann = 0; l.statt = -1; l.satz = `Gut, ich schlage ${z} vor.`; schreib(l, l.satz); melde('fertig', l); return { text: l.satz }; } }
      if (/\b(stopp|stop|halt|aufhören|abbrechen)\b/.test(t) && l) { A.stopp(id); return { text: 'Gut, ich höre auf.' }; } if (/\b(warte|pause|anhalten|moment)\b/.test(t) && l && !l.pause) { A.pause(id, true); return { text: 'Ich warte. Sag mir, wenn es weitergehen soll.' }; } if (/\b(weiter|mach weiter)\b/.test(t) && l?.pause) { A.pause(id, false); return { text: 'Danke, ich mache weiter.' }; }
      if (/(was|woran|wie weit|stand|status).*(machst|arbeitest|bist|gerade|stand|status|weit)|\bwie weit\b/.test(t) && !/woche|gestern/.test(t)) return { text: l ? l.phase === 'fertig' ? `Fertig mit „${l.r.titel}“. ${l.satz}` : l.phase === 'fragt' ? `Ich warte auf dich. ${l.r.frag.text}` : `Ich sitze an „${l.r.titel}“, Schritt ${l.schritt + 1} von ${l.von}. ${l.satz}` : 'Gerade ist nichts zu tun. Gib mir gern etwas.' };
      if (treffer.length) { if (S.set.echt) V.echt?.frag(text); const r = treffer[0], g = A.gib(r, V.kollegen.some(x => x.id === r.wer) && r.wer !== id && id !== 'nova' ? r.wer : undefined), w = K(g.wer); return { text: g.wer !== id ? `Das kann ${w.name} am besten. Ich habe es weitergegeben.` : offen ? bleibt('Mache ich danach. Zuerst brauche ich deine Antwort.') : g.sofort ? `Mache ich. ${r.ich[0]}` : `Mache ich gleich danach. Vorher bin ich noch an „${l.r.titel}“.`, auftrag: r, wer: g.wer }; }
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
        const i = id(), l = laeufe.get(i), f = l?.r.frag, art = !l || !f || o.wenn && !o.wenn(l) ? '' : l.phase === 'fragt' ? 'fragt' : l.ja === false && l.phase === 'fertig' ? 'nein' : l.ja && A.kannZurueck(i) ? 'ja' : '', key = art && [art, l.nr, l.hinweis, l.statt, l.satz].join('|'); clearTimeout(uhr); if (art === 'ja') uhr = setTimeout(k.neu, FRIST - (Date.now() - l.wann) + 40); if (key === vor) return; vor = key; const drin = box.contains(document.activeElement), anders = k.art !== art; if (anders || wess !== l?.nr) seit = Date.now(); wess = l?.nr; k.art = box.dataset.art = art; box.hidden = !art; if (!art) return;
        box.style.setProperty('--k', K(l.wer).farbe); hin.textContent = art === 'fragt' ? l.hinweis || '' : ''; hin.hidden = !hin.textContent; const w = art === 'fragt' ? A.wortlaut(l.r) : ''; wl.textContent = w; wl.hidden = !w; jn.hidden = art !== 'fragt'; nach.hidden = art === 'fragt'; const folgt = () => { if (drin && (anders || !box.contains(document.activeElement))) (art === 'fragt' ? nein : nach.firstChild || fr).focus({ preventScroll: true }); }; // Wer mit der Tastatur antwortet, steht danach auf dem nächsten Knopf der Karte
        if (art === 'fragt') { fr.textContent = f.text; nein.textContent = f.nein; ja.textContent = f.ja; return folgt(); } fr.textContent = art === 'ja' ? f.gleich || 'Ich mache es.' : l.satz; /* zehn Sekunden lang geht es noch zurück, darum nicht „Abgeschickt“ */
        nach.replaceChildren(...art === 'ja' ? [kn('Rückgängig', 'alt', () => A.nimmZurueck(i))] : l.statt !== undefined ? [kn('Fertig', 'alt', () => A.raeum(i))] : [kn(f.doch || 'Doch machen', 'alt', () => A.doch(i)), ...(f.statt || []).map((s, n) => kn(s.t, 'alt', () => A.statt(i, n)))]); folgt();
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
        const f = A.frage(id), s = A.schirm(id), t = el('p', 'eg-s'), neu = () => { const fr = !!f.art; s.el.hidden = t.hidden = fr; t.textContent = A.satz(id); }; let war = f.art; s.el.classList.add('bl-ks'); t.setAttribute('aria-live', 'polite'); b.append(f.el, s.el, t); neu(); ab = A.auf(w => { if (w !== 'tipp') neu(); });
        uhr = setInterval(() => { if (war && !f.art && A.stand(id) !== 'fragt') return V.ui.close(); war = f.art; neu(); }, 700); // beantwortet, und die Frist zum Zurücknehmen ist vorbei: Blatt zu
      }, { title: k.name, sub: l ? A.kurz(l.r) : k.macht, leave: () => { clearInterval(uhr); ab?.(); } });
    },

    // Der Bildschirm eines KI-Kollegen zum Zuschauen: Macro-Bild, sein Mauszeiger, was er tippt. o: { lupe: folgt dem Zeiger, name: Namensschild }
    schirm(id, o = {}) {
      const k = K(id), box = el('div', 'ks'), pane = el('div', 'ks-b'), im = el('img'), z = el('div', 'ks-z'), tipp = el('div', 'ks-t'), ring = el('i', 'ks-r'), leer = el('p', 'ks-l'); box.style.setProperty('--k', k.farbe); im.alt = ''; im.draggable = false; im.decoding = 'async'; z.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.5 20 11l-7 2.2L9.4 20z"/></svg>'; if (o.name !== false) z.append(el('span', '', k.name)); tipp.hidden = ring.hidden = true;
      const amt = el('span', 'ks-e'); amt.hidden = true; pane.append(im, ring, tipp, z); box.append(pane, leer, amt); let jetzt = '', nr = 0;
      const s = { el: box, get da() { return box.isConnected; }, async neu() {
        const l = o.quelle ? o.quelle() : laeufe.get(id); box.dataset.st = o.quelle ? l ? l.phase : 'idle' : A.stand(id); box.classList.toggle('alt', !!l?.alt); leer.hidden = !!l; pane.hidden = !l; if (!l) { amt.hidden = true; leer.textContent = `${k.name} hat gerade Zeit.`; jetzt = ''; return; } const st = l.phase === 'fertig' && l === laeufe.get(id) && (!l.ohne || l.ja === false) && l.r.frag; amt.hidden = !st; if (st) { amt.textContent = l.ohne ? st.liegt || 'Nicht gemacht' : (st.getan || 'Fertig').replace('.', ''); amt.classList.toggle('nicht', !!l.ohne); } const b = bild(l), [x, y, w, h] = b.box || [.5, .5, 0, 0], tippt = b.tut === 'type', mitte = tippt ? [Math.min(.97, x + w * .96), Math.min(.97, y + h * .9)] : [Math.min(.985, x + w * .5), Math.min(.97, y + h * .55)];
        if (b.img !== jetzt) { const mein = ++nr, alt = jetzt; jetzt = b.img; const u = await V.bild(b.img); if (mein !== nr) return; if (u) { im.src = u; pane.classList.remove('wechsel'); void pane.offsetWidth; if (alt && !ruhig.matches) pane.classList.add('wechsel'); } }
        const da = l.phase !== 'schaut' && l.phase !== 'fertig' && b.box; if (da) { z.style.left = mitte[0] * 100 + '%'; z.style.top = mitte[1] * 100 + '%'; const f = o.lupe ? o.lupe === true ? 1.7 : o.lupe : 1, x0 = Math.min(1 - .5 / f, Math.max(.5 / f, mitte[0])) - .5 / f; z.classList.toggle('links', (mitte[0] - x0) * f > .74); z.style.scale = l.phase === 'fertig' ? '' : 1 / f; } z.classList.toggle('still', !b.box); // das Schild bleibt immer im sichtbaren Ausschnitt
        ring.hidden = l.phase !== 'tut' || b.tut === 'type'; if (!ring.hidden) { ring.style.left = mitte[0] * 100 + '%'; ring.style.top = mitte[1] * 100 + '%'; }
        tipp.hidden = !(l.phase === 'tut' && b.tut === 'type'); if (!tipp.hidden) { Object.assign(tipp.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', minHeight: h * 100 + '%' }); tipp.textContent = b.text.trim().slice(0, l.getippt); }
        if (o.lupe) { const f = l.phase === 'fertig' || !b.box ? 1 : o.lupe === true ? 1.7 : o.lupe; pane.style.transform = f === 1 ? '' : `scale(${f}) translate(${(Math.min(1 - .5 / f, Math.max(.5 / f, mitte[0])) - .5) * -100}%, ${(Math.min(1 - .5 / f, Math.max(.5 / f, mitte[1])) - .5) * -100}%)`; }
      }, weg() { schirme.delete(s); } }; schirme.add(s); s.neu(); return s;
    },

    tick(d) {
      if (!(on.size > (A.grund || 0)) && !schirme.size && ![...laeufe.values()].some(l => l.vonDir && l.phase !== 'fertig')) return; /* dein Auftrag läuft in jeder Ansicht weiter */ for (const s of schirme) if (!s.da && s.war) schirme.delete(s); else if (s.da) s.war = true;
      for (const l of laeufe.values()) {
        if (l.pause || l.phase === 'fragt') continue; l.t -= d; const t = weg(l.r);
        if (l.phase === 'tut' && t.steps[l.schritt]?.do === 'type') { const n = Math.min(t.steps[l.schritt].text?.trim().length || 0, l.getippt + d * 34); if ((n | 0) !== (l.getippt | 0)) { l.getippt = n; melde('tipp', l); zeige(l); } else l.getippt = n; }
        if (l.t > 0) continue;
        if (l.phase === 'schaut') { if (l.r.frag?.bei === l.schritt && !l.gefragt) { if (A.fragen().length >= HOECHSTENS || Date.now() < stille) { l.t = 1; continue; } phase(l, 'fragt'); l.fragtSeit = gefragtUm = Date.now(); l.satz = l.r.frag.text; schreib(l, 'Frage an dich: ' + l.satz); melde('frage', l); } else { phase(l, 'geht'); melde('schritt', l); } zeige(l); }
        else if (l.phase === 'geht') { l.getippt = 0; const s = t.steps[l.schritt]; phase(l, 'tut', s.do === 'type' ? .6 + (s.text?.trim().length || 0) / 34 : undefined); melde('schritt', l); zeige(l); }
        else if (l.phase === 'tut') { if (++l.schritt >= l.von) ende(l, l.r.ergebnis); else { phase(l, 'schaut'); l.satz = l.r.frag?.bei === l.schritt && !l.gefragt ? 'Ich bin fast fertig.' : l.r.ich[l.schritt]; // vor der Frage nie sagen, es sei schon passiert
          schreib(l, l.satz); melde('schritt', l); zeige(l); } }
        else if (l.phase === 'fertig') { laeufe.delete(l.wer); naechster(l.wer); melde('fertig', null); zeige(l); }
      }
      // Wer nichts zu tun hat, sucht sich nach einer Weile selbst Arbeit, damit es immer etwas zu sehen gibt
      if ((ruhe -= d) < 0) { ruhe = 4 + Math.random() * 5; const frei = V.kollegen.filter(k => !laeufe.has(k.id)); if (frei.length && laeufe.size < 4) { const k = frei[Math.random() * frei.length | 0], still = Date.now() - gefragtUm < SELBSTFRAGE || A.fragen().length > 0, r = A.vorschlaege(k.id, 99).filter(r => !r.frag || !still && !abgelehnt.has(r.id)).sort((a, b) => (selbst.get(a.id) || 0) - (selbst.get(b.id) || 0))[0]; if (r) { selbst.set(r.id, Date.now()); A.gib(r, k.id, false); } } }
    },
  };
  const zeitwort = t => { const tag = /(montag|dienstag|mittwoch|donnerstag|freitag|samstag|übermorgen|morgen)/.exec(t)?.[1], u = /(\d{1,2})(?::(\d\d))?\s*uhr/.exec(t); return tag || u ? [tag && (/morgen/.test(tag) ? tag : tag[0].toUpperCase() + tag.slice(1)), u && `${u[1]}${u[2] ? ':' + u[2] : ''} Uhr`].filter(Boolean).join(', ') : ''; };
  const zeige = l => { for (const s of schirme) if (s.da) s.neu(); void l; };
  const start = (nr, wer, r, vonDir) => { const l = { nr, wer, r, schritt: 0, von: weg(r).steps.length, phase: 'schaut', t: DAUER.schaut, pause: false, satz: r.ich[0], log: [], vonDir, getippt: 0, seit: Date.now() }; laeufe.set(wer, l); schreib(l, l.satz); melde('neu', l); zeige(l); return l; };
  const naechster = wer => { const i = schlange.findIndex(x => x.wer === wer); if (i < 0) return; const [x] = schlange.splice(i, 1); start(x.nr, x.wer, x.r, x.vonDir); };
  const ende = (l, text, ohne) => { phase(l, 'fertig', l.vonDir ? schlange.some(x => x.wer === l.wer) ? 20 : 900 : l.gefragt ? 12 : 9); /* was du beauftragt hast, bleibt liegen, bis du es ansiehst */ l.pause = false; l.ohne = !!ohne; l.satz = text; if (!ohne) l.schritt = l.von; schreib(l, text); if (l.vonDir && !ohne) { const neu = !l.gezahlt; l.gezahlt = Date.now(); S.ki.fertig.push({ id: l.r.id, wer: l.wer, t: l.gezahlt }); S.ki.fertig = S.ki.fertig.slice(-20); if (neu) G.earn(4); G.log(`${K(l.wer).name}: ${l.r.titel}`); G.save(); if (neu) G.emit('punkte', 4); } melde('fertig', l); zeige(l); };
  // Hat die Person den Weg selbst zu Ende geklickt, ist der Auftrag erledigt. Schließt sie vorher, geht es beim KI-Kollegen weiter
  G.on('gemacht', f => { for (const l of laeufe.values()) if (l.du && l.r.fn === f.id) { l.du = false; ende(l, 'Danke, das hast du selbst erledigt.'); } });
  A.zurueck = () => { for (const l of laeufe.values()) if (l.du) { l.du = false; weiter(l); A.pause(l.wer, false); } };
  // Was du selbst geschafft hast, bleibt geschafft. Über die Frage geht es dabei nie hinweg
  const weiter = l => { const n = Math.min(l.weit || 0, l.gefragt ? l.von : l.r.frag?.bei ?? l.von, l.von - 1); if (l.phase === 'fragt' || n <= l.schritt) return; l.schritt = n; phase(l, 'schaut'); l.satz = l.r.frag?.bei === n && !l.gefragt ? 'Ich bin fast fertig.' : l.r.ich[n]; };
}
