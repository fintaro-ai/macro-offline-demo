// „Vor der Abfahrt“: Du sitzt im stehenden Auto und schaust auf den dunklen Hof. Wer auf dich wartet, steht im Licht. Ein Wort von dir, und er kann los.
// KIRA fängt an, liest vor und fragt eine Sache nach der anderen. Es sind dieselben Sachen wie in „Dein Tag“ (V.runde), jede Entscheidung gilt überall.
// Ein Ja legt nur bereit. Erst nach zehn Sekunden geht es wirklich hinaus, bis dahin stoppt „Halt“ alles.
// Drei Lagen: Stehen kann alles. Gehen: dunkler Schirm, nur Kleines und Einzelnes. Fahren: Ruhe, keine Frage, keine Freigabe.
{
  const S = V.S, U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, X = V.voice, R = V.runde, body = document.body, btn = (t, c, f) => { const b = el('button', c, t); b.onclick = f; return b; };
  const HALT = 10, NACH = 3, WORT = { passt: 'Passt', aendern: 'So nicht', weiter: 'Weitergegeben' };
  let D = null, Z = null, eigene = false; // D: was gerade auf dem Schirm ist, Z: die Stelle im Gespräch (überlebt Neuladen und Ansichtswechsel)

  /* ---------- Was KIRA zu jeder Sache sagt. Alles erfunden ----------
     wer: wartet im Hof · worum, frage: das Gesprochene · wem: an wen es geht · ganz: der volle Text, brief: genau so geht er hinaus, sonst sagt er, was dann passiert · bis, sonst, warten: Frist, wer es sonst kann, was Warten kostet
     stufe: klein (wird ganz vorgelesen, mehrere zusammen) | einzeln | heikel (nur im Stehen, mit Belegen: [was, woher, Wortlaut], woher null = fehlt)
     wort: dieses Wort gibt eine heikle Sache frei. Ohne Wort oder mit fehlendem Beleg gibt es kein Ja · geheim: wird nicht vorgelesen */
  const T = {
    'r-kleber': { rang: 1, stufe: 'einzeln', brief: 1, wer: 'lukas', worum: 'Neuer Liefertermin.', frage: 'Gilt ab jetzt Donnerstag?', wem: 'alle im Projekt', ganz: 'Neuer Liefertermin: Donnerstag.', stellen: [['Donnerstag', 'Nachricht im Chat', '„Wir liefern erst am Donnerstag.“']], bis: 'heute', sonst: 'lukas', warten: 'Die KI nennt bis dahin den alten Termin.', rat: 'Gib es an Lukas. Er leitet das Projekt.' },
    'r-freitag': { rang: 4, stufe: 'einzeln', brief: 1, wer: 'katharina', worum: 'Kürzerer Freitag.', frage: 'Ab nächstem Monat nur bis drei?', wem: 'Webseite, Telefon und KI', ganz: 'Ab nächstem Monat sind wir freitags bis 15\u00a0Uhr da.', bis: 'diese Woche', sonst: 'katharina', warten: 'Bis dahin sagt jeder etwas anderes.', rat: 'Ja. Dann sagen alle dasselbe.' },
    'r-urlaub': { rang: 5, stufe: 'klein', brief: 1, wer: 'max', worum: 'Freier Freitag.', frage: 'Darf Max frei haben?', wem: 'Max', ganz: 'Hallo Max, Freitag ist frei. David vertritt dich.', bis: 'heute', sonst: 'miriam', warten: 'Max weiß bis morgen nicht, ob er frei hat.', rat: 'Ja. Die Vertretung steht.' },
    'r-dank': { rang: 6, stufe: 'klein', brief: 1, wer: 'nova', worum: 'Dank an Frau Steinbauer.', frage: 'So abschicken?', wem: 'Frau Steinbauer', ganz: 'Guten Tag Frau Steinbauer, vielen Dank für Ihre netten Worte. Wir geben sie gern an das Team weiter.', bis: 'heute', sonst: 'tobias', warten: 'Bis morgen passiert nichts.', rat: 'Ja. Kein Preis, kein Termin, kein Versprechen.' },
    'r-liste': { rang: 8, stufe: 'heikel', brief: 1, wer: 'nova', worum: 'Kundenliste für eine Agentur.', frage: 'Soll die Liste hinaus?', wem: 'eine Werbeagentur', ganz: 'Guten Tag, anbei die Liste mit allen Kundenadressen.', stellen: [['Alle Kundenadressen', 'Datei Kundenliste', 'Name, Anschrift, E-Mail'], ['Vertrag', null, 'Ich finde keinen Vertrag mit dieser Agentur.']], fehlt: 'Bei der Kundenliste fehlt der Vertrag.', ohne: 'Ohne Vertrag', bis: 'keine Frist', sonst: 'paul', warten: 'Nichts. Die Agentur wartet.', rat: 'So nicht. Ohne Vertrag gebe ich nichts weiter.' },
    'b-angebot': { rang: 2, stufe: 'heikel', brief: 1, wort: 'Donautal', wer: 'sophie', worum: 'Angebot für Donautal.', frage: 'Für 113.760 Euro im Jahr hinaus?', wem: 'Donautal Logistik, Herr Ebner', ganz: 'Guten Tag Herr Ebner, hier ist unser Angebot: 120 Lizenzen für drei Jahre, 113.760 Euro im Jahr.', stellen: [['Herr Ebner', 'Kundenseite Donautal', 'Ansprechpartner: Markus Ebner'], ['120 Lizenzen', 'Gespräch mit Donautal', '„Wir nehmen 120 Lizenzen.“'], ['113.760 Euro', 'Staffelpreise', '120 mal 79 Euro mal 12 Monate']], bis: 'heute, 12 Uhr', warten: 'Donautal bekommt das Angebot einen Tag später.', rat: 'Ja. Name, Menge und Preis stimmen.' },
    'r-protokoll': { rang: 2, stufe: 'einzeln', wer: 'nova', worum: 'Drei Aufgaben von gestern.', frage: 'Soll ich sie verteilen?', wem: 'drei Leute aus der Besprechung', ganz: 'Drei Aufgaben, jede mit einer Person und einem Datum.', bis: 'heute', sonst: 'elif', warten: 'Drei Leute wissen noch nichts von ihrer Aufgabe.', rat: 'Ja. Jede Aufgabe hat eine Person und ein Datum.' },
    'r-sprecher': { rang: 4, stufe: 'einzeln', wer: 'elif', worum: 'Zwei Stimmen, ein Mikrofon.', frage: 'Alles dem Ersten zuschreiben?', wem: 'das Protokoll', ganz: 'Alle Sätze stehen dann beim ersten Namen.', bis: 'heute', sonst: 'elif', warten: 'Das Protokoll bleibt so lange offen.', rat: 'Gib es an Elif. Sie war dabei.' },
    'r-widerspruch': { rang: 3, stufe: 'einzeln', brief: 1, wer: 'felix', worum: 'Zwei Lieferzeiten.', frage: 'Gelten ab jetzt acht Tage?', wem: 'alle im Haus und die KI', ganz: 'Lieferzeit: acht Tage.', stellen: [['Fünf Tage', 'Alte Notiz', '„Lieferzeit fünf Tage“'], ['Acht Tage', 'Neue Notiz vom Hersteller', '„Lieferzeit acht Tage“']], bis: 'diese Woche', warten: 'Bis dahin sagt die KI: Das ist gerade offen.', rat: 'Ja. Der Hersteller weiß es am besten.' },
    'r-angebot': { rang: 1, stufe: 'einzeln', wer: 'sophie', worum: 'Zehn Prozent Nachlass.', frage: 'Darf Sophie ihn geben?', wem: 'die Bäckerei Steinbauer', ganz: 'Zehn Prozent Nachlass, dafür drei Jahre statt einem.', bis: 'heute', warten: 'Das Angebot geht erst morgen hinaus.', rat: 'Ja. Gerechnet ist es, und drei Jahre sind sicher.' },
    'r-mitschnitt': { rang: 8, stufe: 'heikel', wer: 'paul', worum: 'Aufnahme ohne Zustimmung.', frage: 'Soll sie ins Firmenwissen?', wem: 'das ganze Team', ganz: 'Die Aufnahme aus der Besprechung wird für alle sichtbar.', stellen: [['Zustimmung des Gastes', null, 'Ich finde keine Zustimmung.']], fehlt: 'Bei einer Aufnahme fehlt die Zustimmung.', ohne: 'Ohne Zustimmung', bis: 'keine Frist', warten: 'Nichts. Niemand kann sie anhören.', rat: 'So nicht. Gefragt wird vorher.' },
    'r-kurzlage': { rang: 6, stufe: 'einzeln', wer: 'nova', worum: 'Übersicht am Morgen.', frage: 'Jeden Tag um sieben?', wem: 'dich', ganz: 'Jeden Morgen um sieben: Was ist fertig, was hängt, was braucht dich?', bis: 'keine Frist', sonst: 'clara', warten: 'Nichts. Du fragst selbst, wenn du sie brauchst.', rat: 'Ja. Eine Minute am Morgen spart Lesen am Abend.' },
    'r-reklamation': { rang: 2, stufe: 'einzeln', wer: 'tobias', worum: 'Reklamation.', frage: 'Den Fall damit abschließen?', wem: 'den Kunden', ganz: 'Tobias schickt seine Antwort und schließt den Fall.', bis: 'heute', sonst: 'david', warten: 'Der Fehler bleibt noch da.', rat: 'Gib es an David. Er kennt die Ursache.' },
    'r-termin': { rang: 1, stufe: 'einzeln', wer: 'nova', worum: 'Dein Zug ist spät.', frage: 'Den Termin auf elf legen?', wem: 'alle im Termin, auch den Kunden', ganz: 'Der Termin beginnt heute um elf.', bis: 'gleich', sonst: 'miriam', warten: 'Der Kunde sitzt da und wartet auf dich.', rat: 'Ja. Um elf haben alle Zeit.' },
    'r-geraet': { rang: 7, stufe: 'heikel', wer: 'max', worum: 'Neues Handy in deinem Namen.', frage: 'Soll Max es freischalten?', wem: 'ein neues Handy', ganz: 'Das neue Handy bekommt Zugang mit deinem Namen.', stellen: [['Dein Name', 'Anmeldung', 'Neues Handy, dein Name'], ['Kauf', null, 'Ich finde keinen Kauf.']], fehlt: 'Ein neues Handy meldet sich in deinem Namen.', ohne: 'Das bin ich nicht', bis: 'heute', sonst: 'paul', warten: 'Das Handy bleibt gesperrt.', rat: 'So nicht. Du hast kein neues Handy gekauft.' },
    'r-doppelt': { rang: 5, stufe: 'klein', brief: 1, wer: 'lukas', worum: 'Eine Aufgabe doppelt.', frage: 'Die alte nehmen?', wem: 'Lukas', ganz: 'Hallo Lukas, nimm die Aufgabe „Referenz schicken“, die es schon gibt.', bis: 'heute', warten: 'Vielleicht machen zwei Leute dasselbe.', rat: 'Ja. Eine Aufgabe statt zwei.' },
    'r-grenze': { rang: 3, stufe: 'einzeln', wer: 'nova', worum: 'Mehr Rechenzeit.', frage: 'Doppelt so viel für 200 Lieferanten?', wem: 'Nova', ganz: 'Nova bekommt doppelt so viel Rechenzeit wie geplant.', bis: 'heute', sonst: 'max', warten: 'Der Vergleich wartet.', rat: 'So nicht. Lass dir zuerst zehn zeigen.' },
    'r-nacht': { rang: 6, stufe: 'klein', brief: 1, wer: 'nova', worum: 'Suche heute Nacht.', frage: 'Soll Nova anfangen?', wem: 'Nova', ganz: 'Hallo Nova, vergleiche heute Nacht alle Mitbewerber. Leg mir das Ergebnis bis morgen früh hin.', bis: 'heute Abend', sonst: 'felix', warten: 'Dann gibt es morgen früh kein Ergebnis.', rat: 'Ja. Am Morgen liest du nur das Ergebnis.' },
    'r-webseite': { rang: 1, stufe: 'einzeln', wer: 'david', worum: 'Neue Webseite.', frage: 'Heute online stellen?', wem: 'alle, die uns suchen', ganz: 'Die neue Webseite geht heute online.', bis: 'heute', warten: 'Die alte Webseite bleibt noch einen Tag.', rat: 'So nicht. Am Handy hat sie noch niemand getestet.' },
    'r-bestellen': { rang: 7, stufe: 'heikel', brief: 1, wer: 'anna', worum: 'Vierzig Kartons bestellen.', frage: 'Soll die Bestellung hinaus?', wem: 'den üblichen Händler', ganz: 'Guten Tag, wir bestellen 40 Kartons wie immer.', stellen: [['40 Kartons', 'Bestellung', '40 Kartons beim üblichen Händler'], ['Offene Lieferung', null, 'Ich weiß nicht, ob schon etwas unterwegs ist.']], fehlt: 'Bei einer Bestellung fehlt der Blick ins Lager.', ohne: 'Erst nachsehen', bis: 'diese Woche', sonst: 'anna', warten: 'Das Material wird knapp.', rat: 'Gib es an Anna. Sie sieht, ob schon etwas kommt.' },
    'r-anrede': { rang: 2, stufe: 'einzeln', brief: 1, wer: 'nova', worum: 'Mail an Herrn Ebner.', frage: 'So abschicken?', wem: 'Donautal Logistik, Herr Ebner', ganz: 'Liebe Frau Moser, anbei wie besprochen unser Angebot.', bis: 'heute', sonst: 'sophie', warten: 'Herr Ebner bekommt das Angebot später.', rat: 'So nicht. In der Anrede steht ein anderer Name.' },
    'r-lernen': { rang: 3, stufe: 'einzeln', brief: 1, wer: 'felix', worum: 'Anleitung für neue Kunden.', frage: 'Gilt sie ab jetzt?', wem: 'alle im Haus', ganz: 'So machen wir das ab jetzt: neuer Kunde in vier Schritten.', bis: 'diese Woche', warten: 'Jeder macht es weiter auf seine Art.', rat: 'Ja. Dann weiß jeder, was zu tun ist.' },
    'r-lohn': { rang: 8, stufe: 'heikel', wer: 'nova', geheim: 1, worum: 'Etwas Vertrauliches.', frage: 'Soll Nova darauf antworten?', wem: 'den Teamchat', ganz: 'Jemand fragt nach dem Gehalt eines Kollegen.', stellen: [['Erlaubnis', null, 'Ich finde keine Erlaubnis. Gehälter sind vertraulich.']], fehlt: 'Eins liegt in deiner Mappe.', ohne: 'Das bleibt vertraulich', bis: 'keine Frist', sonst: 'miriam', warten: 'Nichts. Nova schreibt nichts.', rat: 'So nicht. Miriam klärt das unter vier Augen.' },
    'r-einstellen': { rang: 2, stufe: 'einzeln', wer: 'jonas', worum: 'Der Protokoll-Rabe.', frage: 'Darf er bleiben?', wem: 'alle Besprechungen', ganz: 'Der Protokoll-Rabe schreibt ab jetzt mit, wenn ihn jemand ruft.', bis: 'heute', warten: 'Jonas schreibt so lange selbst mit.', rat: 'Ja. Durchlesen muss es trotzdem ein Mensch.' },
    'r-zugang': { rang: 1, stufe: 'einzeln', wer: 'paul', worum: 'Zugang eines früheren Kollegen.', frage: 'Soll Paul ihn schließen?', wem: 'einen früheren Kollegen', ganz: 'Der Zugang wird heute geschlossen.', bis: 'heute', sonst: 'max', warten: 'Der Zugang bleibt offen.', rat: 'Ja. Wer nicht mehr da ist, braucht keinen Schlüssel.' },
    'r-feier': { rang: 5, stufe: 'klein', brief: 1, wer: 'clara', worum: 'Kuchen für das Team.', frage: 'Soll Clara bestellen?', wem: 'Clara', ganz: 'Hallo Clara, bestell bitte Kuchen für heute um drei.', bis: 'heute Mittag', warten: 'Um drei gibt es keinen Kuchen.', rat: 'Ja. Kostet wenig und freut alle.' },
  };
  // Das große Angebot steht nicht in der Morgenrunde. Es gehört zur Grundfirma am Montag und läuft hier mit. Was damit geschah, steht nur in der Zeitkapsel:
  // Dort lesen es auch die anderen Morgenansichten, darum muss der Titel überall gleich heißen. V.runde.entscheide würde den Tag sonst doppelt abschließen
  const ANGEBOT = { id: 'b-angebot', art: 'team', von: 'sophie', haus: 'markt', risiko: 3, titel: 'Angebot an Donautal abschicken?', text: 'Sophie hat das Angebot fertig.', klug: 'passt', grund: 'Name, Menge und Preis sind belegt.', passt: 'Donautal hat das Angebot. Sophie ruft am Nachmittag an.', aendern: 'Sophie rechnet noch einmal nach.', zeig: 'markt-crm-records', stand: 'da' };
  const angebotLos = () => V.zeit.alle(x => x.art === 'runde' && x.titel === ANGEBOT.titel && x.t > Math.max(Z.ab || 0, Date.now() - 12 * 36e5)).at(-1)?.was || '', kapsel = was => V.zeit.merk({ art: 'runde', wer: 'du', haus: ANGEBOT.haus, titel: ANGEBOT.titel, was, von2: ANGEBOT.von, satz: was ? `${WORT[was]}. ${ANGEBOT[was]}` : 'Entscheidung zurückgenommen.' });
  const FOLGE = { sonst: n => `${n} schaut es sich an und meldet sich bei dir.` };

  /* ---------- Kleine Helfer ---------- */
  const ZAHL = ['Keine', 'Eine', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'], zahl = n => ZAHL[n] || String(n), klein = s => s[0].toLowerCase() + s.slice(1), hm = t => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const vor = id => { const n = (A.von(id)?.name || V.people[id]?.name || 'KIRA').split(' ')[0]; return n.length > id.length && n.toLowerCase().startsWith(id) ? n.slice(0, id.length) : n; }, glatt = t => String(t).toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\d ]/gu, ' ').replace(/\s+/g, ' ').trim();
  // Ein Buchstabe daneben gilt noch, Verhörer sind normal
  const fast = (a, b) => { a = glatt(a); b = glatt(b); if (a === b) return true; if (Math.abs(a.length - b.length) > 1 || b.length < 4) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i); };
  const wortDrin = (t, w) => { const l = glatt(t).split(' '); return l.some((x, i) => fast(x, w) || fast(x + (l[i + 1] || ''), w)); };

  /* ---------- Die Sachen und ihre Reihenfolge ---------- */
  const mitRueckfall = e => {
    const t = T[e.id] || V.briefings?.[e.id] ? { rang: 3, stufe: 'einzeln', wer: e.von, worum: '', frage: e.titel, wem: '', ganz: e.text, bis: '', ...T[e.id], ...V.briefings?.[e.id] } : null; if (t) return t; const gut = { passt: 'Ja. ', aendern: 'So nicht. ', weiter: e.an ? `Gib es an ${vor(e.an)}. ` : '' }[e.klug] || '';
    return { rang: e.risiko === 3 ? 7 : 3, stufe: e.risiko === 3 ? 'heikel' : 'einzeln', wer: e.von, worum: '', frage: e.titel, wem: '', ganz: e.text, stellen: e.risiko === 3 ? [['Beleg', null, 'Dazu finde ich nichts.']] : null, fehlt: 'Bei einer Sache fehlt der Beleg.', ohne: 'Ohne Beleg', bis: '', sonst: e.an, warten: e.aendern && e.klug !== 'aendern' ? e.aendern : '', rat: gut + (e.grund || '') };
  };
  const sache = e => ({ ...mitRueckfall(e), id: e.id, e });
  const kiKennung = l => `${l.wer}.${l.seit}`, kiSache = (k, i) => { const id = k.split('.')[0], l = A.lauf(id); if (l?.phase !== 'fragt' || !l.r.frag || kiKennung(l) !== k) return null; return { id: 'ki-' + k, ki: id, rang: 10 + i, stufe: 'einzeln', wer: id, worum: l.r.titel + '.', frage: l.r.frag.text, wem: '', ganz: A.wortlaut(l), kopf: 'Darum geht es', bis: '', warten: `${vor(id)} hält so lange an.`, rat: '', ja: l.r.frag.ja, nein: l.r.frag.nein }; };
  const alle = () => [...R.liste.map(sache), ...(R.tag === 0 && V.firmen.an === 'start' && !R.liste.some(e => e.id === ANGEBOT.id) ? [sache(ANGEBOT)] : []), ...Z.ki.map(kiSache).filter(Boolean)];
  const los = x => !x.e ? '' : x.e === ANGEBOT ? angebotLos() : R.los(x.e) || Z.los[x.id]?.was || '';
  const offen = () => alle().filter(x => !los(x) && !Z.los[x.id]).sort((a, b) => (b.id === Z.vorn) - (a.id === Z.vorn) || (Z.spaeter.indexOf(a.id) - Z.spaeter.indexOf(b.id)) || a.rang - b.rang);
  // Kleines wird zusammengefasst, außer es wurde aus dem Bündel genommen
  const fragen = () => { const r = [], b = []; for (const x of offen()) if (x.stufe === 'klein' && !Z.einzeln.includes(x.id)) { if (!b.length) r.push({ stufe: 'klein', id: 'buendel', l: b, wer: x.wer }); b.push(x); } else r.push(x.stufe === 'klein' ? { ...x, stufe: 'einzeln' } : x); return r.map(x => x.id === 'buendel' && x.l.length === 1 ? { ...x.l[0], stufe: 'einzeln' } : x); };
  const finde = id => alle().find(x => x.id === id), fehltBeleg = x => x.stufe === 'heikel' && (!x.wort || !x.stellen?.length || x.stellen.some(s => !s[1]));

  /* ---------- Die Stelle merken. S.briefing verwirft der Spielstand beim Laden, darum ein eigener Platz ---------- */
  const PLATZ = () => V.firmen.schluessel('kira-briefing-a');
  const leer = () => ({ firma: V.firmen.an, era: S.era, tag: R.tag, stelle: 'start', lage: 'steht', los: {}, log: [], spaeter: [], einzeln: [], seit: 0, bereit: null, ki: [], wort: '', vorn: '', ab: 0 });
  const merke = () => { S.briefingA = Z; try { localStorage.setItem(PLATZ(), JSON.stringify(Z)); } catch (e) { /* dann gilt es bis zum Schließen */ } };
  const hole = () => {
    let z = S.briefingA; if (z?.firma !== V.firmen.an) { z = null; try { z = JSON.parse(localStorage.getItem(PLATZ())); } catch (e) { /* nichts gemerkt */ } }
    const gut = z && z.firma === V.firmen.an && z.era === S.era && z.tag === R.tag && z.los && Array.isArray(z.log) && Array.isArray(z.spaeter) && Array.isArray(z.einzeln) && Array.isArray(z.ki);
    // Was hier als erledigt steht, in der Morgenrunde aber nicht: Einzelnes wurde anderswo zurückgeholt, alles zusammen heißt neuer Tag
    const war = gut ? R.liste.filter(e => z.los[e.id]?.was) : [], fort = war.filter(e => !R.los(e)); Z = gut && !(fort.length > 1 && fort.length === war.length) ? z : leer(); for (const e of fort) { delete Z.los[e.id]; Z.log = Z.log.filter(x => x.id !== e.id); }
    sammle();
  };
  // Fragen der KI-Kollegen: beim Ankommen alle, unterwegs nur die zu deinen eigenen Aufträgen
  const sammle = nurEigene => { for (const l of A.fragen()) if ((!nurEigene || l.vonDir) && !Z.ki.includes(kiKennung(l))) Z.ki.push(kiKennung(l)); };

  /* ---------- Sprechen und Zuhören. Eine Rede ersetzt die vorige, dazwischenreden geht immer ---------- */
  const warte = ms => new Promise(r => setTimeout(r, ms)), hoerbar = () => X.active;
  const taste = z => { if (!D) return; const hoert = z === 'hoert'; D.key.dataset.z = z; D.key.t.textContent = hoert ? 'Ich höre' : 'Reden'; D.key.setAttribute('aria-label', hoert ? 'Ich höre zu. Tippen, wenn du fertig bist' : z === 'spricht' ? 'KIRA unterbrechen und selbst reden' : X.canHear ? 'Mit KIRA reden' : 'KIRA etwas schreiben'); D.gross.textContent = hoert ? 'Ich höre zu' : z === 'spricht' ? 'Ich rede gerade' : X.canHear ? 'Tipp und rede' : 'Tipp und schreib'; D.w.dataset.z = z; };
  const still = () => { if (!D) return; D.red++; if (X.state === 'speak') X.hush(); if (eigene) { eigene = false; X.drop(); } taste('aus'); };
  // zeile(i): welcher Satz gerade gesprochen wird. Am Ende l.length, wenn alles zu hören war, sonst -1: Ohne Ton gilt nichts als vorgelesen
  const rede = async (l, zeile) => {
    if (!D || D.zu) return; const my = ++D.red, v = D.vorweg ? 1 : 0; if (eigene) { eigene = false; X.drop(); } l = [D.vorweg, ...l].filter(Boolean); D.vorweg = ''; D.live.textContent = l.join(' '); let laut = false;
    if (hoerbar()) { laut = true; taste('spricht'); for (let i = 0; i < l.length; i++) { zeile?.(laut ? i - v : -1); X.say([['kira', l[i]]]); const t0 = performance.now(); do await warte(80); while (D && my === D.red && X.state === 'speak' && performance.now() - t0 < 30000); if (!D || my !== D.red) return; if (performance.now() - t0 < 300) laut = false; } }
    zeile?.(laut ? l.length : -1); taste('aus'); hoere(my);
  };
  const darfHoeren = () => D && D.ohr && X.canHear && !D.zu && !schreibt() && Z.lage !== 'faehrt' && (D.gefragt || !['start', 'schluss', 'hinaus'].includes(D.phase)); // gefragt: Wer die Taste drückt, wird immer gehört
  const hoere = (my = D.red) => {
    if (!darfHoeren() || my !== D.red) return; const gut = X.hear(t => { if (D && eigene) sagtDu(t, true); }, (t, code) => {
      const mein = eigene; eigene = false; if (!D || !mein) return; taste('aus'); if (t) { D.stumm = 0; if (!schreibt()) feld(false); return versteh(t); }
      if (code) { D.ohr = false; if (code !== 'dismissed') { const kurz = /gesture|busy/.test(code); antwort(kurz ? 'Tipp auf „Reden“, dann höre ich dich.' : 'Ich höre dich gerade nicht. Du kannst es auch schreiben.', true); if (!kurz) feld(true, true); } return; }
      if (my !== D.red || D.phase === 'liegt') return; if (!D.stumm++) rede([D.blatt ? 'Sag: Fertig. Dann machen wir weiter.' : D.phase === 'lage' ? 'Stehst du, gehst du oder fährst du?' : 'Nimm dir Zeit. Sag Ja, Nein oder einen Namen.']); else D.ohr = false; // zweimal still: Dann wartet die Taste
    }); if (gut) { eigene = true; taste('hoert'); }
  };
  const tasteTipp = () => {
    if (D.phase === 'start') return beginne(true); V.sfx.start(); if (V.rede?.an) V.rede.aus(); if (eigene) return X.sent(); if (!X.canHear) return feld(!D.feldAuf); if (X.state === 'speak') X.hush(); D.red++; D.ohr = D.gefragt = true; D.stumm = 0; V.sfx.tap(); hoere(); D.gefragt = false; if (Z.lage === 'steht') feld(true, true); // wer im Büro lieber schreibt, tippt gleich darunter hinein
  };
  const sagtDu = t => { D.du.textContent = t ? `Du: ${t}` : ''; D.du.hidden = !t; };
  // mit(t, f): erst dieser Satz, dann das, was f zeichnet und sagt. laut: gesprochen genügt die kurze Fassung
  const mit = (t, f, laut = t) => { D.vorweg = laut; f(); if (D.vorweg) { D.vorweg = ''; } antwort(t, true); setTimeout(() => { if (D?.sagt.textContent === t) { antwort('', true); mehrDa(); } }, 7000); };
  const antwort = (t, stumm) => { D.sagt.textContent = t; D.sagt.hidden = !t; if (t && !stumm) rede([t]); };

  /* ---------- Was ein Satz bedeutet. Gesprochen und getippt laufen durch dieselbe Tür ---------- */
  // glatt() trennt nur mit Leerzeichen, darum hier eigene Wortgrenzen: \b kennt keine Umlaute
  const W = (...w) => new RegExp(`(?:^| )(?:${w.join('|')})(?= |$)`), JA = /^(?:(?:bitte|also|ach|dann|das|der|die|es|er|sie) )*(ja|jo|joa|jau|jup|jep|jawohl|passt|genau|richtig|stimmt|ok|okay|gut|gilt|klar|na klar|na gut|na los|gerne?|mach|machen wir|beide|alle|raus|hinaus|los|kann (so )?(los|raus|hinaus)|geht (klar|so|in ordnung|los|raus|hinaus)|in ordnung|einverstanden|meinetwegen|von mir aus)(?= |$)/, NEIN = W('nein', 'ne', 'nee', 'nö', 'nicht', 'auf keinen fall', 'kommt nicht in frage', 'zu teuer', 'lass das', 'lass es', 'falsch');
  const RATLOS = /weiss (ich |es |das )*nicht|versteh\w* .*nicht|kapier|keine ahnung|nicht (ganz )?(sicher|klar)|^(warum|wieso|weshalb|wozu)(?= |$)|was (meinst|rätst|würdest|sagst) du|dein rat|was heisst das|worum geht/, SPAETER = W('später', 'spaeter', 'nachher', 'nicht jetzt', 'jetzt nicht', 'noch nicht', '(?:bis |erst )?morgen', 'kann warten', 'hat zeit', 'nächste (?:frage|sache)', 'überspring\\w*');
  // Ein Ja braucht beides: ein Wort von hier und keinen Zweifel in A.jaNein (Verneinung, Gegenfrage, anderer Tag). Wörter aus der Frage selbst zählen nicht als Zweifel
  const FRAGT = /\?\s*$|^\s*(was|wer|wie|wo|woher|wann|warum|wieso|welche\w*|ist|hat|haben|sind|darf|kennt|(kann|soll|passt|stimmt|geht) (das|es|die|der|den|sie|er|alles|ich))(?![a-zäöüß])/i, ZWEIFEL = /^(nicht|kein\w*|nein|ohne|aber|erst|später|morgen)$/;
  const klarJa = (t, s) => { if (FRAGT.test(t)) return false; const da = new Set(glatt(`${s.worum} ${s.frage} ${s.ja || ''} beide alle gilt wir jo joa jau jup jep jawohl los`).split(' ').filter(w => !ZWEIFEL.test(w))); const l = glatt(t).split(' '), ist = (...w) => s.wort && fast(w.join(''), s.wort); return A.jaNein(`ja ${l.filter((w, i) => !da.has(w) && !ist(w) && !ist(w, l[i + 1]) && !ist(l[i - 1], w)).join(' ')}`) === true; }, gutWort = (t, s) => wortDrin(t, s.wort) && klarJa(t, s);
  const AUFTRAG = /^(bitte )?(schreib|such|räum|vergleich|ruf|verschieb|erinner|beantwort|rechne|find|trag|plan|erstell|bereite)\w* (?!.*(?<![a-zäöüß])(das|es|ihm|ihr|ihnen|anders)(?![a-zäöüß]))\S+ \S+/;
  const NAME = t => { const l = glatt(t).split(' '); return Object.keys(V.people).find(id => id !== 'kira' && l.includes(glatt(vor(id)))) || ''; }, STELLE = [['erste', 0], ['zweite', 1], ['dritte', 2], ['vierte', 3]];
  const versteh = (t, still2) => {
    if (!D) return false; const g = glatt(t), s = D.s, ph = D.phase, kurz = g.split(' ').length <= 6; if (!g) return false; sagtDu(t); Z.wort = t; merke();
    if (/^(halt|stopp?|warte|moment)\b/.test(g) || /\b(halt|stopp)$/.test(g)) return halt(), true;
    // Solange etwas bereitliegt, hält jedes Nein es an, auch „jetzt nicht“
    if (ph === 'liegt' && !/nicht warten/.test(g) && (NEIN.test(g) || W('doch', 'später', 'nachher', 'zurück\\w*', 'abbrechen', 'abbruch').test(g))) return halt(), true;
    if (/\b(fahre|fahr) (jetzt |gleich )?(los)?|ich fahre\b|^(ich )?(muss|bin) (jetzt |gleich |dann |mal )*(los|weg)$/.test(g)) return lage('faehrt'), true;
    if (/\bich gehe\b|zu fuss/.test(g)) return lage('geht'), true;
    if (/\bich (stehe|steh|bin da|sitze)\b|^(stehe|stehen)$/.test(g)) return lage('steht'), true;
    if (Z.lage === 'faehrt') return false;
    // Ein offenes Blatt hört mit: blättern, noch einmal, zu
    if (D.blatt) {
      const b = D.blatt.querySelector('.ba-band'), d = W('früher', 'zurück', 'davor').test(g) ? -1 : W('später', 'weiter', 'danach', 'nächste\\w*').test(g) ? 1 : 0; if (b && d) return rede([b.um(d)]), true;
      if (/noch ?(ein)?mal|wie bitte|\blies\b|vorlesen/.test(g) && D.blatt.sagen) return D.blatt.sagen(), true; if (JA.test(g) || NEIN.test(g) || W('zu', 'schliess\\w*', 'fertig', 'danke', 'weiter', 'wo war ich').test(g)) return V.sfx.tap(), sagtDu(''), zumachen(), wiederhole(), true;
      if (/(^| )(wer|was|wie|wo|woher|wieso|warum|zettel|nacht)( |$)/.test(g)) zumachen(true); else { if (still2) return false; rede(['Sag: Fertig. Dann machen wir weiter.']); return true; }
    }
    if (/\b(heute|letzte|diese) nacht\b|was war (los|heute)/.test(g)) return sagtDu(''), spiegel(), true;
    if (/noch ?(ein)?mal\b|wie bitte|wiederhol|wo (war ich|waren wir|sind wir)/.test(g)) return wiederhole(), true;
    if (/wer (fehlt|ist (heute )?(nicht da|krank))|fällt .*\baus\b|jemand (heute )?krank|sind alle da/.test(g)) { const l = V.status.menschen().filter(x => x.tut === 'weg').map(x => vor(x.id)); antwort(l.length ? `${l.join(' und ')} ${l.length > 1 ? 'sind' : 'ist'} gerade nicht da.` : 'Alle sind da.'); return true; }
    if (/was muss (heute|noch)|heute hinaus|heute raus/.test(g)) { const l = offen().filter(x => /heute|gleich/.test(x.bis)); antwort(l.length ? `Heute noch: ${l.slice(0, 3).map(x => x.worum.replace(/\.$/, '')).join(', ')}.` : 'Heute muss nichts mehr hinaus.'); return true; }
    if (/was wartet|wie viele|was ist offen/.test(g)) { const n = offen().length; antwort(n ? `${zahl(n)} ${n > 1 ? 'Fragen warten' : 'Frage wartet'} auf dich.` : 'Es wartet niemand mehr.'); return true; }
    if (/\bzettel\b/.test(g)) return sagtDu(''), zettel(true), true;
    if (ph === 'lage') { if (JA.test(g)) return lage('steht'), true; if (/\bgehe\b/.test(g)) return lage('geht'), true; }
    if (ph === 'pause') { if ((NEIN.test(g) || SPAETER.test(g))) return schluss(), true; if (/jetzt|weiter|los/.test(g) || JA.test(g)) return Z.seit = 0, naechste(), true; }
    if (frisch() && /^(doch|zurück)( |$)|rückgängig|zurück ?(holen|nehmen)|nimm .*zurück/.test(g)) return zurueckNehmen(), true;
    if (ph === 'frage' && s) {
      // „Lieber Freitag“ auf die Terminfrage eines KI-Kollegen ist ein Gegenvorschlag, er fragt mit dem neuen Tag noch einmal
      if (s.ki && A.gegen(s.ki, t)) return mit(A.lauf(s.ki).hinweis, () => { D.s = finde(s.id); zeichne('frage'); }), true;
      if (/\b(zeig|zeige|beweis|beleg|woher)\b|wo (hast du|steht) das/.test(g)) return kannZeigen(s) ? zeig() : antwort('Dazu finde ich nichts weiter.'), true;
      if (/was kostet|wie teuer|wie ?viel (kostet|geld|euro)/.test(g)) { const m = `${s.frage || ''} ${s.stufe === 'klein' ? s.l.map(x => x.ganz).join(' ') : s.ganz}`.match(/\d[\d.]* Euro( im (Jahr|Monat))?/); return antwort(m ? `Es geht um ${m[0]}.` : 'Einen Preis finde ich dazu nicht.'), true; }
      if (RATLOS.test(g)) { if (s.geheim) return antwort('Das lese ich nicht vor. Mein Rat steht auf dem Schirm.'), true; const l = s.stufe === 'klein' ? s.l : [s]; return antwort(l.some(x => x.rat) ? l.filter(x => x.rat).map(x => `Mein Rat${l.length > 1 ? ` zu ${x.wem}` : ''}: ${x.rat}`).join(' ') : s.warten || 'Dazu weiß ich nicht mehr.'), true; }
      if (/^weiter( lesen)?$/.test(g) && (D.lesen || !gelesen())) return weiterlesen(), hoere(), true;
      if (/\b(lies|vorlesen|lesen)\b/.test(g)) return vorlesen(), true;
      if (SPAETER.test(g) && !/guten morgen/.test(g) && kurz) return spaeter(), true;
      if (s.stufe === 'klein') { const i = STELLE.find(([w]) => g.includes(w))?.[1] ?? (/letzte/.test(g) ? s.l.length - 1 : -1); if (i >= 0 && s.l[i] && /nicht|raus|weg|ohne/.test(g)) return heraus(s.l[i].id), true; }
      if (s.stufe === 'heikel' && /nachfrag|frag nach|frag erst/.test(g) && fehltBeleg(s)) return nachfragen(t), true;
      const n = NAME(g); if (n && !(s.wort && wortDrin(g, s.wort))) { const an = s.e?.an || s.sonst; if (an === n && s.stufe !== 'klein') { if (D.namen === n) return weiter(t), true; D.namen = n; antwort(`An ${vor(n)}, richtig?`); return true; } antwort(an && s.stufe !== 'klein' ? `Das kann hier ${vor(an)}.` : 'Das musst du hier selbst sagen.'); return true; }
      if (JA.test(g) && W('aber', 'ausser', 'nur wenn', 'erst wenn').test(g)) { antwort('Ein Aber kann ich hier nicht eintragen. Sag Ja für genau diesen Text. Sonst sag Nein.'); return true; }
      if (NEIN.test(g)) { if (D.namen) { D.namen = ''; antwort('Gut. Ja oder Nein?'); return true; } return nein(t), true; }
      if (s.wort && gutWort(t, s)) return ja(t, true), true;
      if (JA.test(g) && !klarJa(t, s)) return antwort('Sag bitte nur Ja oder Nein.'), true;
      if (JA.test(g)) { if (D.namen) return weiter(t), true; return fehltBeleg(s) && !s.geheim ? nachfragen(t) : ja(t), true; }
    }
    if (ph === 'liegt' && /\b(jetzt|gleich|sofort|raus|hinaus|weiter|los|nächste\w*|nicht warten)\b/.test(g)) return gleich(), true;
    if (ph === 'liegt' && JA.test(g)) return antwort('Gut. Es geht von selbst hinaus.'), true;
    if (still2) return false;
    // Ein neuer Auftrag geht an die KI-Kollegen, die Frage bleibt stehen
    if (AUFTRAG.test(t.toLowerCase())) { const r = A.verstehe(t)[0], g2 = r && A.gib(r); if (g2) { V.sfx.ok(); antwort(`Gut, ${vor(g2.wer)} macht das.${ph === 'frage' ? ' Zurück zur Frage: Ja oder Nein?' : ''}`); return true; } }
    antwort(ph === 'frage' ? s?.wort ? `Sag ${s.wort}, wenn es hinaus soll. Sonst sag Nein.` : 'Das habe ich nicht verstanden. Meinst du Ja oder Nein?' : ph === 'lage' ? 'Stehst du, gehst du oder fährst du?' : ph === 'pause' ? 'Machen wir jetzt weiter oder später?' : ph === 'liegt' ? 'Es liegt bereit. Sag Halt, dann bleibt alles, wie es ist.' : 'Das habe ich nicht verstanden. Sag es bitte anders.'); return true;
  };

  /* ---------- Die Lage: stehen, gehen, fahren ---------- */
  const bild2 = d => () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = d; return s; };
  const bildchen = { rad: bild2('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.4"/><path d="M3.4 10.4c3 .4 4.600.6 6.200 1M20.600 10.400c-3 .4-4.600.6-6.200 1M12 14.400V21"/>'), zettel: bild2('<path d="M6 3.500h9L18.500 7v13.500H6zM9 11h6.500M9 15h6.500"/>'), steht: bild2('<circle cx="12" cy="4.800" r="2.200"/><path d="M12 9v6M9.500 20.500V9.800h5v10.700M7.500 14V9.800h9V14"/>'), geht: bild2('<circle cx="13" cy="4.300" r="2"/><path d="m12.500 8.500-1 5.500 3.500 2.500 1 4.500M11.500 14l-1.500 3.500-3 3M8 12.500l1.500-3 3-1 2 2.500 2.500 1"/>') };
  const lage = l => {
    if (!D) return; if (D.phase === 'start') D.phase = 'lage'; const vorher = Z.lage; Z.lage = l; zumachen(); feld(false); ansehen(); merke(); still(); if (l === 'faehrt') { V.sfx.tap(); D.fahrt.k.focus({ preventScroll: true }); return; }
    if (D.phase === 'lage' || D.phase === 'start') return naechste(); if (vorher === 'faehrt' || D.phase === 'stehen' || l === 'geht' && D.phase === 'frage' && D.s?.stufe === 'heikel') { if (D.phase === 'liegt') return zeichne('liegt'); return D.phase === 'schluss' ? zeichne('schluss') : D.phase === 'pause' ? zeichne('pause') : naechste(); } zeichne(D.phase);
  };
  const ansehen = () => { D.w.dataset.lage = Z.lage; body.dataset.ba = Z.lage; const f = Z.lage === 'faehrt'; D.fahrt.hidden = !f; D.innen.inert = f || !!D.blatt; D.unten.inert = f; fuss(); };
  // Links und rechts von KIRA je ein Knopf. Über einem Blatt heißt der linke „Schließen“, so liegt der Rückweg immer beim Daumen
  const taste3 = (b, z, t, f) => { b.hidden = !f; b.replaceChildren(z.nodeType ? z : ic(z), el('span', '', t)); b.onclick = f; };
  const fuss = () => {
    const ph = D.phase, geht = Z.lage === 'geht', art = D.blatt?.dataset.art; if (art) { taste3(D.links, 'close', 'Schließen', () => { V.sfx.tap(); zumachen(); wiederhole(); }); return taste3(D.rechts, bildchen.geht(), 'Ich gehe jetzt', art === 'zettel' && Z.lage === 'steht' && !['start', 'lage'].includes(ph) && (() => lage('geht'))); }
    taste3(D.links, geht ? bildchen.steht() : bildchen.rad(), geht ? 'Ich stehe' : 'Ich fahre', (geht || !['lage', 'schluss'].includes(ph)) && (() => lage(geht ? 'steht' : 'faehrt'))); // dieselben Worte stehen dort schon groß darüber
    taste3(D.rechts, bildchen.zettel(), 'Zettel', D.w.dataset.form !== 'breit' && (() => zettel(true)));
  };

  /* ---------- Der Ablauf ---------- */
  const beginne = ton => { if (!D || D.phase !== 'start') return; V.sfx.start(); if (ton) { S.set.voice = true; S.set.mute = false; V.sfx.mute(false); V.G.save(); U.voiceUi(); D.ohr = true; } else if (S.set.voice) { S.set.voice = false; X.hush(); V.G.save(); U.voiceUi(); } V.sfx.tap(); Z.stelle = 'lage'; zeichne('lage'); };
  const naechste = () => {
    if (!D) return; Z.bereit = null; D.namen = ''; antwort(''); sammle(true); D.gesamt = Math.max(D.gesamt, alle().length); const r = fragen(); if (!r.length) return schluss(); if (Z.seit >= NACH) return zeichne('pause'); const s = r.find(x => Z.lage !== 'geht' || x.stufe !== 'heikel'); D.s = s || null; if (s) Z.vorn = ids(s)[0]; zeichne(s ? 'frage' : 'stehen'); // vorn: Nach „Halt“, Neuladen oder einem Anruf steht wieder genau diese Sache da
  };
  const schluss = () => { Z.seit = 0; zeichne('schluss'); if (!offen().length) V.sfx.win(2); };
  const wiederhole = () => { if (!D || Z.lage === 'faehrt' || D.phase === 'start') return; antwort('', true); mehrDa(); zeichneWorte(); };

  const titel = l => l.map(x => (x.worum || x.frage).replace(/[.?]$/, '')).join(', '), ids = s => s.stufe === 'klein' ? s.l.map(x => x.id) : [s.id];
  const bereit = (was, t, an) => { const s = D.s; Z.bereit = { ids: ids(s), was, an: an || '', wort: t }; V.sfx.ok(); zeichne('liegt'); };
  const ja = (t, mitWort) => {
    const s = D.s; if (!s || D.phase !== 'frage') return; if (s.stufe === 'heikel' && fehltBeleg(s)) return antwort(s.geheim ? 'Dafür gibt es hier kein Ja.' : `${s.stellen.find(x => !x[1])?.[2] || 'Dazu finde ich nichts.'} Darum gibt es hier kein Ja.`);
    if (!gelesen()) { weiterlesen(); if (t && t !== s.ja) antwort('Da steht noch etwas. Lies es zuerst.'); return; } if (s.stufe === 'heikel' && !mitWort) return antwort(`Sag ${s.wort}, dann geht es hinaus. Oder sag: Später.`); bereit('passt', mitWort ? s.wort : t || WORT.passt);
  };
  const nein = t => { const s = D.s; if (!s || D.phase !== 'frage') return; V.sfx.tap(); D.phase = 'hinaus'; D.folge = fuehreAus(ids(s), 'aendern', t || WORT.aendern); merkZurueck(s, 'So nicht'); zeichne('hinaus'); };
  const weiter = t => { const s = D.s, an = s?.e?.an || s?.sonst; if (!an || D.phase !== 'frage') return; bereit('weiter', t || `An ${vor(an)}`, an); };
  const spaeter = () => { const s = D.s; if (!s) return; for (const id of ids(s)) { Z.spaeter = Z.spaeter.filter(x => x !== id); Z.spaeter.push(id); if (Z.vorn === id) Z.vorn = ''; } V.sfx.tap(); merke(); if (fragen().every(x => ids(x).every(i => Z.spaeter.includes(i)))) return schluss(); mit('', naechste, 'Gut, später.'); }; // laut gesagt, damit niemand ein Später für ein Nein hält
  const heraus = id => { if (D.s?.stufe !== 'klein') return; Z.einzeln.push(id); const rest = D.s.l.filter(y => y.id !== id).map(y => y.id); D.s = fragen().find(x => ids(x).some(i => rest.includes(i))); merke(); V.sfx.tap(); mit(`Die Nachricht an ${finde(id).wem} frage ich gleich einzeln.`, () => D.s ? zeichne('frage') : naechste()); };
  const nachfragen = t => { const s = D.s; if (!s) return; const f = s.stellen.find(x => !x[1])?.[0] || 'Beleg'; Z.los[s.id] = { wartet: f }; schreibe(s, t || 'Nachfragen', 'wartet', `Ich frage nach: ${f}.`); V.zeit.merk({ art: 'gespraech', wer: 'du', haus: s.e?.haus, titel: s.e?.titel || s.worum, satz: `Nachfragen: ${f}.` }); D.folge = `Es fehlt: ${f}. Bis dahin geht nichts hinaus.`; Z.seit++; V.sfx.tap(); merkZurueck(s, 'Nachfragen'); zeichne('hinaus'); };
  const halt = () => {
    if (!D) return; if (D.phase === 'liegt' && Z.bereit) { V.sfx.tap(); zumachen(true); Z.vorn = Z.bereit.ids[0]; Z.bereit = null; Z.log = Z.log.filter(x => x.stand !== 'bereit'); return mit('Es ist nichts passiert.', naechste); } still(); if (D.phase !== 'start') antwort('Gut, ich bin still. Ich warte auf dich.', true);
  };
  // Nach jedem Nein steht zehn Sekunden „Rückgängig“ da, auch wenn schon die nächste Frage kommt. Ein Ja hält man in dieser Zeit mit „Halt“ an
  const merkZurueck = (s, wort) => { D.undo = { ids: ids(s), t: `${s.stufe === 'klein' ? `${zahl(s.l.length)} kleine Sachen` : (s.geheim ? 'Etwas Vertrauliches' : s.worum || s.frage).replace(/[.?]$/, '')}: ${wort}`, bis: performance.now() + HALT * 1000 }; clearTimeout(D.undoUhr); D.undoUhr = setTimeout(() => D && (D.undo = null, eben()), HALT * 1000); }, frisch = () => D?.undo && performance.now() < D.undo.bis;
  const eben = () => { const da = frisch() && D.phase !== 'hinaus' && D.phase !== 'liegt'; D.eben.hidden = !da; if (da && D.eben.wer !== D.undo) { D.eben.wer = D.undo; D.eben.replaceChildren(el('span', '', D.undo.t), knopf('Rückgängig', 'ba-c', zurueckNehmen)); } mehrDa(); };
  const zurueckNehmen = () => { const u = D.undo; if (!u) return; D.undo = null; u.ids.forEach(holeZurueck); Z.seit = 0; Z.vorn = u.ids[0]; V.sfx.tap(); zumachen(); mit('Zurückgeholt. Es ist wieder offen.', naechste); };
  const schreibe = (s, wort, stand, folge) => { Z.log = Z.log.filter(x => x.id !== s.id); Z.log.unshift({ id: s.id, zeit: Date.now(), wer: s.wer, worum: s.geheim ? 'Etwas Vertrauliches.' : s.worum || s.frage, wort, stand, folge }); };
  // Hier wirkt es wirklich. Die Punkte dafür zählen, melden sich in dieser Ansicht aber nicht
  const fuehreAus = (l, was, wort, an) => {
    const folge = [], ton = V.sfx.coin; V.sfx.coin = () => { }; try {
      for (const id of l) { const s = finde(id); if (!s) continue; let f = ''; if (s.ki) { if (A.lauf(s.ki).pause) A.pause(s.ki, false); A.antworte(s.ki, was === 'passt'); f = was === 'passt' ? `${vor(s.ki)} macht weiter.` : `${vor(s.ki)} lässt es.`; } else if (s.e === ANGEBOT) { kapsel(was); f = ANGEBOT[was] || ''; } else { const r = R.entscheide(s.e, was); f = r?.folge || (was === 'weiter' ? FOLGE.sonst(vor(an)) : ''); } Z.los[id] = { was }; schreibe(s, wort, was === 'aendern' ? 'nein' : 'hinaus', f); if (f) folge.push(f); }
    } finally { V.sfx.coin = ton; } Z.seit++; merke(); return folge.join(' ');
  };
  const hinaus = () => { const b = Z.bereit; if (!b) return naechste(); Z.bereit = null; Z.log = Z.log.filter(x => x.stand !== 'bereit'); D.folge = fuehreAus(b.ids, b.was, b.wort, b.an); V.sfx.pop(); zeichne('hinaus'); };
  // Wer nicht warten will, sieht sofort die nächste Sache. Was geschah, steht darüber und auf dem Zettel
  const gleich = () => { const b = Z.bereit; if (!b || D.phase !== 'liegt') return; Z.bereit = null; Z.log = Z.log.filter(x => x.stand !== 'bereit'); const l = b.ids.map(finde).filter(Boolean), f = fuehreAus(b.ids, b.was, b.wort, b.an); V.sfx.pop(); mit(l[0]?.ki ? f : `Erledigt: ${titel(l)}.${l.length > 1 ? '' : ' ' + f}`.trim(), naechste, l[0]?.ki ? f : 'Erledigt.'); }; // mit Namen, sonst klingt es, als wäre schon die nächste Sache hinaus
  const holeZurueck = id => { const ki = id.startsWith('ki-') && id.slice(3).split('.')[0]; if (ki) A.nimmZurueck(ki, true); const s = finde(id), e = s?.e || R.liste.find(x => x.id === id); delete Z.los[id]; if (e === ANGEBOT) { if (los(s)) kapsel(''); } else if (e) R.zurueck(e); Z.log = Z.log.filter(x => x.id !== id); };
  const zurueckholen = id => { holeZurueck(id); D.undo = null; Z.seit = 0; Z.vorn = id; V.sfx.tap(); zumachen(); mit('Zurückgeholt. Es ist wieder offen.', naechste); };

  /* ---------- Gelesen? Ein Ja auf Kleines zählt erst, wenn jede Zeile auf dem Schirm war oder vorgelesen wurde ---------- */
  const gelesen = () => !D.zeilen.length || D.zeilen.every(z => z.da), weiterlesen = () => { // seitenweise: Das nächste Ungelesene rückt nach oben, zu Langes wandert Stück für Stück
    const z = D.zeilen.find(z => !z.da); if (!z) return D.lesen ? wortfeld() : undefined; antwort('', true); const l = D.lies.getBoundingClientRect(), q = z.getBoundingClientRect(); D.lies.scrollTop += q.height > l.height - 40 && q.top <= l.top + 6 ? Math.min(q.bottom - l.bottom + 36, l.height - 50) : q.top - l.top - 4;
  };
  // Sind alle Stellen einer heiklen Sache gelesen, kommt das Feld für das Wort. Nein bleibt links, Ja bleibt rechts, und wer gerade noch „Weiter lesen“ tippt, trifft kein Ja
  const wortfeld = () => {
    D.lesen = false; const s = D.s, f = el('form', 'ba-wort'), i = el('input'), lb = el('label'), k = knopf('Hinaus', 'btn ja'), jn = el('div', 'janein'), seh = () => k.classList.toggle('matt', !gutWort(i.value, s)); lb.append('Soll es hinaus? Sag oder schreib ', el('b', '', s.wort)); i.id = lb.htmlFor = 'ba-wort'; i.autocomplete = 'off'; i.autocapitalize = 'words'; i.maxLength = 40; i.enterKeyHint = 'done'; i.oninput = seh; seh(); k.type = 'submit';
    f.onsubmit = e => { e.preventDefault(); if (D.sperre > performance.now()) return; if (!gutWort(i.value, s)) { antwort(`Schreib „${s.wort}“. Erst dann geht es hinaus.`, true); return i.focus(); } i.blur(); ja(i.value.trim(), true); };
    jn.append(knopf('So nicht', 'btn alt nein', () => nein()), k); f.append(lb, i, jn); sperren(1000); tun([f]);
    // Das Feld braucht Platz. Die letzte Stelle und der Rat bleiben trotzdem zu sehen
    const u = D.lies.querySelector('.ba-rat') || D.reihen.at(-1); if (u) { const l = D.lies.getBoundingClientRect(), q = u.getBoundingClientRect(); if (q.bottom + 34 > l.bottom) D.lies.scrollTop += q.bottom + 34 - l.bottom; } mehrDa();
  };
  const knopfstand = () => {
    // Wer blättern musste, liest die letzte Seite in Ruhe zu Ende. Das Feld kommt dann erst auf „Weiter“
    if (D?.lesen && gelesen()) { if (D.lesen === true && D.lies.scrollTop < 4) return wortfeld(); D.lesen = 'ruht'; if (D.lesKnopf) D.lesKnopf.t.textContent = 'Weiter'; return; }
    if (!D?.jaKnopf) return; const g = gelesen(), war = D.jaKnopf.hasAttribute('data-lesen'); if (war && g) D.jaAb = performance.now() + 450; /* wer noch „Weiter lesen“ tippt, trifft kein Ja */ D.jaKnopf.toggleAttribute('data-lesen', !g); D.jaKnopf.t.textContent = g ? D.jaKnopf.wort : 'Weiter lesen'; };
  const beobachte = l => { for (const z of l) z.da = false; D.zeilen = l; };
  // Gesehen heißt: Das Ende der Zeile stand frei auf dem Schirm, nicht im ausgeblendeten Rand
  const gesehen = () => { const l = D.lies.getBoundingClientRect(), u = l.bottom + 2 - (D.lies.hasAttribute('data-mehr') ? 18 : 0); for (const z of D.zeilen) if (!z.da) { const q = z.getBoundingClientRect(); if (q.height && q.bottom <= u && q.bottom > l.top) z.da = true; } knopfstand(); };

  /* ---------- Zeichnen: das Armaturenbrett ---------- */
  const knopf = (t, c, f, i, unter, taste) => { const b = btn('', c, f), x = b.t = el('span', '', t); if (i) b.append(ic(i)); if (unter) { const w = el('span', 'ba-zwei'); w.append(x, el('small', '', unter)); b.append(w); } else b.append(x); if (taste) b.append(el('kbd', '', taste)); return b; };
  // Links hell Nein, rechts dunkel Ja, überall gleich (.janein). Wozu KIRA rät, das sagt der Knopf selbst
  const janein = (nein2, ja2) => { const w = el('div', 'janein'); w.append(nein2, ja2); return [w]; }, neinK = (t, f, r, unter) => knopf(t, `btn alt nein${r ? ' rat' : ''}`, f, '', r ? 'Mein Rat' : unter, 'N'), jaK = (t, f, r) => { const b = knopf(t, 'btn ja', () => { if (performance.now() > (D.jaAb || 0)) f(); }, 'check', r ? 'Mein Rat' : '', 'J'); b.wort = t; return b; };
  const fakt = (k, t) => { const w = el('div'); w.append(el('dt', '', k), el('dd', '', t)); return w; };
  const fakten = s => { const d = el('dl', 'ba-fakt'), an = s.sonst || s.e?.an; if (s.wem) d.append(fakt('An', s.wem)); d.append(fakt('Bis', s.bis || 'keine Frist genannt'), fakt('Kann auch', an ? vor(an) : 'Nur du')); if (s.warten) { d.append(fakt('Wenn du wartest', s.warten)); d.lastChild.className = 'ganz'; } return d; };
  const rat = s => { if (!s.rat) return null; const p = el('p', 'ba-rat'); p.append(el('b', '', 'Mein Rat: '), s.rat); return p; };
  const plan = s => s.e && s.e.stand !== 'da' ? el('span', 'ba-plan', 'In Macro geplant') : null;
  const kopf = (wer, worum, frage, mehr) => { const p = el('p', 'ba-wer'), h = el('h2', 'ba-h'); if (wer) p.append(el('span', '', wer)); if (mehr) p.append(mehr); if (worum) h.append(el('span', '', worum + ' ')); h.append(frage); h.tabIndex = -1; D.h = h; return wer || mehr ? [p, h] : [h]; };
  const zitat = (t, von) => { const q = el('blockquote', 'wortlaut'); if (von) q.append(el('small', '', von)); q.append(el('span', '', t)); return q; };
  const raet = s => !s.rat ? '' : /^Gib/.test(s.rat) ? 'an' : /^So nicht/.test(s.rat) ? 'nein' : 'ja', anK = (s, an) => knopf(`An ${vor(an)}`, `ba-c${raet(s) === 'an' ? ' rat' : ''}`, () => weiter(), '', raet(s) === 'an' ? 'Mein Rat' : ''), kannZeigen = s => !!(s.ki || s.stellen?.some(x => x[1]) || V.tours[s.e?.zeig]);
  const chips = l => D.chips.replaceChildren(...l.filter(Boolean)), tun = l => { D.tun.replaceChildren(...l.filter(Boolean)); D.tun.dataset.n = D.tun.children.length; };
  const grund = t => { D.lies.replaceChildren(...t.filter(Boolean)); D.lies.scrollTop = 0; };

  const wartend = l => { const o = el('ul', 'ba-wartet'); o.append(...l.slice(0, 4).map(x => { const li = el('li'); li.append(el('span', 'ba-n1', vor(x.wer)), ' ', x.worum.replace(/\.$/, '') || x.frage); return li; })); if (l.length > 4) o.append(el('li', '', `und ${klein(zahl(l.length - 4))} weitere`)); return o; };
  const BAU = {
    start() { const n = offen().length, da = Z.log.length; grund([...kopf('', 'Guten Morgen.', n === 0 ? 'Heute wartet niemand auf dich.' : n === 1 ? 'Eine Frage wartet auf dich.' : `${zahl(n)} Fragen warten auf dich.`), el('p', 'ba-text', da ? 'Tipp irgendwohin. Wir machen weiter, wo wir waren.' : 'Tipp irgendwohin. Ich frage, du sagst nur ein Wort.'), el('p', 'ba-klein', X.canHear ? 'Manche Browser schicken deine Stimme ins Internet, um sie zu verstehen. Tippen geht immer.' : 'Alles, was ich sage, steht auch da. Tippen geht immer.')]); chips([]); tun([knopf('Ohne Ton', 'ba-t neben', e => { e.stopPropagation(); beginne(false); }, 'mute'), knopf('Anfangen', 'ba-t haupt', e => { e.stopPropagation(); beginne(true); }, 'sound')]); },
    lage() { const l = el('div', 'ba-saetze'); D.satzZeilen = lageSaetze().map(t => el('p', '', t)); l.append(...D.satzZeilen); const h = kopf('', '', 'Stehst du gerade?'); grund([l, ...h]); chips([]); tun([knopf('Ich fahre', 'ba-t neben', () => lage('faehrt')), knopf('Ich gehe', 'ba-t neben', () => lage('geht')), knopf('Ich stehe', 'ba-t haupt', () => lage('steht'))]); },
    frage() {
      const s = D.s, an = s.e?.an || s.sonst; if (s.stufe === 'klein') {
        const l = el('ol', 'ba-buendel'), z = s.l.map((x, i) => { const li = el('li'), k = el('p', 'ba-an'); k.append(el('b', '', `An ${x.wem}`), knopf('Die nicht', 'ba-raus', () => heraus(x.id))); k.lastChild.setAttribute('aria-label', `Nachricht ${i + 1} an ${x.wem} herausnehmen`); li.append(k, el('p', 'ba-satz', x.ganz), el('p', 'ba-klein', `Bis ${x.bis}. ${x.warten}`)); li.rolle = li.children[1]; return li; }); l.append(...z);
        grund([...kopf(s.l.map(x => vor(x.wer)).filter((x, i, a) => a.indexOf(x) === i).join(' und '), `${zahl(s.l.length)} kleine Sachen.`, s.l.length === 2 ? 'Beide so?' : 'Alle so?'), l]); D.reihen = z; beobachte(z.map(li => li.rolle)); chips([knopf('Später', 'ba-c', spaeter)]); D.jaKnopf = jaK(s.l.length === 2 ? 'Beide so' : 'Alle so', () => ja()); tun(janein(neinK('So nicht', () => nein()), D.jaKnopf)); knopfstand(); return;
      }
      if (s.stufe === 'heikel') {
        const l = el('ul', 'ba-stellen'), z = s.stellen.map(([was, woher, wort]) => { const li = el('li', woher ? '' : 'fehlt'), t = el('span'); t.append(el('b', '', was), el('span', '', wort), el('small', '', woher ? `Gefunden: ${woher}` : 'Fehlt')); li.append(ic(woher ? 'check' : 'suche'), t); return li; }); l.append(...z); const kein = fehltBeleg(s);
        grund([...kopf(vor(s.wer), s.worum, s.frage, plan(s)), zitat(s.ganz, s.geheim ? 'Nur für dich, ich lese es nicht vor' : s.brief ? 'So würde es hinausgehen' : 'Das würde passieren'), l, rat(s), fakten(s)]); D.reihen = z; beobachte(kein ? [] : z);
        chips([an && anK(s, an), kannZeigen(s) && knopf('Zeig mir das', 'ba-c', zeig), !kein && knopf('Später', 'ba-c', spaeter)]);
        if (kein) return tun(janein(neinK('So nicht', () => nein(`So nicht. ${s.ohne || ''}`.trim()), raet(s) === 'nein', s.ohne), knopf('Nachfragen', 'btn ja', () => nachfragen()))); // KIRA fragt hier: „Soll ich nachfragen?“
        D.lesen = true; D.lesKnopf = knopf('Weiter lesen', 'btn ja', weiterlesen); tun(janein(neinK('So nicht', () => nein()), D.lesKnopf)); return;
      }
      const q = s.ganz && zitat(s.ganz, s.kopf || (s.brief ? 'Das geht hinaus' : s.wem ? 'Das passiert dann' : '')); grund([...kopf(vor(s.wer), s.worum, s.frage, plan(s)), q, rat(s), fakten(s)]); D.reihen = []; beobachte(q && Z.lage !== 'geht' ? [q] : []); const r = raet(s); chips([an && !s.ki && anK(s, an), Z.lage !== 'geht' && kannZeigen(s) && knopf('Zeig mir das', 'ba-c', zeig), knopf('Später', 'ba-c', spaeter)]);
      D.jaKnopf = jaK(s.ja || 'Passt', () => ja(s.ja), r === 'ja'); tun(janein(neinK(s.nein || 'So nicht', () => nein(s.nein), r === 'nein'), D.jaKnopf)); knopfstand();
    },
    liegt() {
      const b = Z.bereit, l = b.ids.map(finde).filter(Boolean), x = l[0]; D.rest = HALT; const u = el('p', 'ba-uhr'); D.balken = el('i'); D.sek = el('span', 'ba-sek', String(HALT)); D.sekWort = el('span', '', ' Sekunden'); u.append(D.sek, D.sekWort, `, dann geht es ${x?.ki ? 'weiter' : 'hinaus'}.`); const bk = el('div', 'ba-balken'); bk.append(D.balken);
      grund([...kopf(b.was === 'weiter' ? `Du gibst es an ${vor(b.an)}` : `Dein Wort: ${b.wort}`, '', 'Liegt bereit.', l.some(plan) && el('span', 'ba-plan', 'In Macro geplant')), u, bk, el('p', 'ba-text', 'Noch ist nichts passiert.'), ...l.map(s => b.was === 'weiter' ? zitat(s.ganz || s.frage, `An ${vor(b.an)}: ${s.worum}`) : zitat(s.ganz || s.frage, s.ki ? s.worum : `An ${s.wem}`))]);
      for (const s of l) schreibe(s, b.wort, 'bereit', 'Liegt bereit.'); chips([]); tun([knopf('Halt', 'ba-t halt', halt, 'hand'), knopf(x?.ki ? 'Gleich weiter' : 'Gleich hinaus', 'ba-t neben', gleich)]);
    },
    hinaus() { const x = Z.log[0], nein2 = x?.stand === 'nein', w = x?.stand === 'wartet'; grund([...kopf(x ? vor(x.wer) : '', '', w ? 'Ich frage nach.' : nein2 ? 'Gut, so nicht.' : x?.id.startsWith('ki-') ? 'Es geht weiter.' : 'Ist hinaus.'), el('p', 'ba-text', D.folge || ''), el('p', 'ba-klein', offen().length ? 'Gleich geht es von selbst weiter.' : 'Das war die letzte Sache.')]); chips([]); tun([(nein2 || w) && frisch() && knopf('Rückgängig', 'ba-t neben', zurueckNehmen), knopf('Weiter', 'ba-t neben', naechste)]); D.bis = performance.now() + (hoerbar() ? 1800 : 1600 + (D.folge || '').length * 45); },
    pause() { const n = offen().length; grund([...kopf('', n === 1 ? 'Eine Sache hat noch Zeit.' : `${zahl(n)} haben noch Zeit.`, 'Jetzt oder später?'), wartend(offen())]); chips([]); tun(janein(knopf('Später', 'btn alt nein', schluss), knopf('Jetzt', 'btn ja', () => { Z.seit = 0; naechste(); }))); },
    stehen() { const n = offen().length; grund([...kopf('', `${n === 1 ? 'Eine Sache' : zahl(n) + ' Sachen'} musst du sehen.`, 'Das zeige ich dir, wenn du stehst.'), wartend(offen())]); chips([]); tun([knopf('Ich stehe', 'ba-t haupt', () => lage('steht'))]); },
    schluss() {
      const n = offen().length, w = alle().filter(x => Z.los[x.id]?.wartet).length; grund([...kopf('', n ? `${n === 1 ? 'Eine Sache bleibt' : zahl(n) + ' Sachen bleiben'} offen.` : w ? `${w === 1 ? 'Eine Antwort fehlt' : zahl(w) + ' Antworten fehlen'} noch.` : 'Alle sind unterwegs.', 'Gute Fahrt.'), el('p', 'ba-text', n ? 'Ich frage dich, wenn du wiederkommst.' : 'Was du gesagt hast, steht auf dem Zettel.')]);
      chips([!n && R.fertig && knopf('Nächster Morgen', 'ba-c', neuerTag)]); tun([n && knopf('Doch jetzt', 'ba-t neben', () => { Z.seit = 0; Z.spaeter = []; naechste(); }), knopf('Ich fahre', 'ba-t haupt', () => lage('faehrt'))]);
    },
  };
  const neuerTag = () => { V.sfx.tap(); R.naechsterTag(); Z = leer(); Z.ab = Date.now(); merke(); D.gesamt = alle().length; lageAus(); zeichne('start'); };
  const lageSaetze = () => { const f = fertigeNacht().length, h = offen().find(x => x.stufe === 'heikel' && fehltBeleg(x)), n = offen().length; return ['Guten Morgen.', f ? `${zahl(f)} ${f === 1 ? 'Sache ist' : 'Dinge sind'} fertig geworden.` : 'Es war ruhig.', h?.fehlt ? h.geheim ? h.fehlt : `Eins hängt: ${h.fehlt}` : 'Nichts hängt.', n ? '' : 'Niemand wartet auf dich.'].filter(Boolean); }; // wie viele warten, stand gerade schon auf dem ersten Schirm
  // Was KIRA zu diesem Schirm sagt
  const zeichneWorte = () => {
    const s = D.s, ph = D.phase; if (ph === 'lage') return rede([...lageSaetze(), 'Stehst du gerade?'], i => D?.satzZeilen.forEach((z, j) => z.toggleAttribute('data-jetzt', i === j)));
    if (ph === 'frage' && s.stufe === 'klein') return vorlesen(); if (ph === 'frage') { const kein = s.stufe === 'heikel' && fehltBeleg(s); if (s.geheim) return rede(['Eins liegt in deiner Mappe.', 'Das lese ich nicht vor.']); const erst = [`${vor(s.wer)}.`, s.worum, s.frage].filter(Boolean).join(' '); if (s.stufe !== 'heikel') return rede([erst]); return kein ? rede([erst, s.stellen?.find(x => !x[1])?.[2] || 'Dazu finde ich nichts.', 'Soll ich nachfragen?']) : rede([erst, ...s.stellen.map(([was]) => `${was}, belegt.`), `Sag ${s.wort}, wenn es hinaus soll.`], leuchte); }
    if (ph === 'liegt') return rede([Z.bereit?.was === 'weiter' ? `${vor(Z.bereit.an)} weiß gleich Bescheid. In zehn Sekunden geht es hinaus.` : `Liegt bereit: ${titel((Z.bereit?.ids || []).map(finde).filter(Boolean))}. In zehn Sekunden geht es ${Z.bereit?.ids[0].startsWith('ki-') ? 'weiter' : 'hinaus'}.`]); if (ph === 'hinaus') return rede([D.h.textContent, D.folge]);
    if (ph === 'pause' || ph === 'schluss' || ph === 'stehen') return rede([D.h.textContent]);
  };
  // Satz i gehört zur Zeile i - 1: Sie leuchtet, solange sie gesprochen wird, und zählt danach als vorgelesen
  const leuchte = i => D?.reihen.forEach((li, j) => { const an = i === j + 1; if (an) li.scrollIntoView({ block: 'nearest' }); if (i > j + 1) (li.rolle || li).da = true; li.toggleAttribute('data-jetzt', an); knopfstand(); });
  const vorlesen = () => { const s = D.s; if (!s) return; if (s.geheim) return antwort('Das lese ich nicht vor. Es steht auf dem Schirm.'); if (s.stufe !== 'klein') return rede([s.ganz ? `Da steht: ${s.ganz}` : s.frage, s.stufe === 'heikel' ? s.wort && !fehltBeleg(s) ? `Sag ${s.wort}, wenn es hinaus soll.` : 'Soll ich nachfragen?' : 'Passt das so?']);
    const l = s.l; return rede([`${zahl(l.length)} kleine Sachen.`, ...l.map((x, i) => `${['Erstens', 'Zweitens', 'Drittens', 'Viertens'][i] || 'Dann'}, an ${x.wem}: ${x.ganz}`), l.length === 2 ? 'Beide so?' : 'Alle so?'], leuchte); };

  const sperren = ms => { D.nr++; D.sperre = performance.now() + ms; D.w.toggleAttribute('data-sperre', ms > 0); clearTimeout(D.auf2); D.auf2 = setTimeout(() => D?.w.removeAttribute('data-sperre'), ms); };
  const zeichne = ph => {
    if (!D) return; const drin = D.w.contains(document.activeElement) || document.activeElement === body; D.phase = ph; D.jaKnopf = D.lesKnopf = null; D.jaAb = 0; D.lesen = false; D.zeilen = []; D.w.dataset.phase = ph; D.w.dataset.stufe = ph === 'frage' ? D.s.stufe : ''; antwort('', true); if (ph !== 'hinaus' && ph !== 'liegt') sagtDu('');
    if (ph !== 'start') Z.stelle = ph === 'hinaus' ? 'frage' : ph; BAU[ph](); // eine Sekunde lang nimmt nichts einen Tipp an, der noch der vorigen Frage galt
    sperren(ph === 'start' ? 0 : ph === 'hinaus' ? 450 : 1000);
    merke(); szene(); zettelNeu(); fuss(); eben(); eng(); mehrDa(); if (drin && ph !== 'start' && !D.blatt) D.h?.focus({ preventScroll: true }); if (Z.lage !== 'faehrt') zeichneWorte();
  };

  /* ---------- Der Hof. Jedes Licht ist eine offene Sache, der Himmel wird heller, je weniger offen ist ---------- */
  const HOF = `<svg viewBox="0 0 1000 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="ba-h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fc4ee"/><stop offset=".62" stop-color="#dcecf6"/><stop offset="1" stop-color="#ffe9c4"/></linearGradient><linearGradient id="ba-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#aeb4bd"/><stop offset="1" stop-color="#878e99"/></linearGradient></defs>
    <path fill="url(#ba-h)" d="M0 0h1000v430H0z"/><path fill="#9db4c6" d="M0 372l90-34 120 26 130-48 150 40 140-30 170 36 200-30v110H0z"/><path fill="url(#ba-b)" d="M0 424h1000v216H0z"/>
    <path fill="#d9dde3" d="M560 214h440v222H560z"/><path fill="#b9c0ca" d="M544 190h456v28H544z"/><path fill="#8b94a1" d="M700 350h170v86H700z"/><path stroke="#76808e" stroke-width="3" d="M700 372h170M700 394h170M700 416h170"/><path fill="#7c8694" d="M600 350h56v86h-56z"/><g fill="#5d6a7c">@@</g>
    <path fill="#f4f5f7" d="M58 318q0-20 20-20h196q16 0 26 14l34 50q10 4 10 18v46q0 10-10 10H68q-10 0-10-10z"/><path fill="#ffae00" d="M58 388h286v12H58z"/><path fill="#6d8296" d="M262 312h14q8 0 13 8l26 42h-53z"/><g fill="#2c313a"><circle cx="118" cy="436" r="25"/><circle cx="282" cy="436" r="25"/></g><g fill="#9aa2ae"><circle cx="118" cy="436" r="10"/><circle cx="282" cy="436" r="10"/></g>
    <path stroke="#ffffff" stroke-opacity=".5" stroke-width="5" d="M380 640l66-190M620 640l-66-190"/></svg>`;
  const FENSTER = [582, 634, 686, 738, 790, 842, 894], lichter = c => FENSTER.map(x => `<rect class="${c}" x="${x}" y="298" width="34" height="36" rx="3"/>`).join('');
  const figur = id => {
    const f = el('div', 'ba-f'), s = el('i', 'ba-schein'), n = el('span', 'ba-name', vor(id)); f.dataset.platz = 'fern'; if (V.people[id]?.look && !A.von(id)) { const i = el('img'); i.alt = ''; i.draggable = false; i.decoding = 'async'; i.src = `img/leute/${id}-steht.webp`; f.bild = i; f.append(s, i, n); } else { const a = V.avatar.bau(id, { vor: 'robo' }); a.classList.add('ba-ki'); f.append(s, a, n); } return f;
  };
  const szene = () => {
    const r = offen(), p = []; for (const x of r) if (!p.includes(x.wer)) p.push(x.wer); let jetzt = D.phase === 'liegt' ? finde(Z.bereit?.ids[0])?.wer : D.phase === 'frage' ? D.s.wer : p[0]; const da = D.phase === 'hinaus' ? Object.keys(D.leute).filter(x => p.includes(x)) : [jetzt, ...p.filter(x => x !== jetzt)].filter(x => x && p.includes(x)).slice(0, 3), plaetze = ['vorn', 'links', 'rechts'];
    const rest = Math.max(0, r.length - da.length); D.fenster.forEach((f, i) => f.toggleAttribute('data-an', i < rest)); D.w.style.setProperty('--hell', String(D.gesamt ? Math.max(0, Math.min(1, 1 - r.length / D.gesamt)) : 1));
    // Wer sein Wort hat, winkt und geht. Sein Licht geht aus
    for (const [id, f] of Object.entries(D.leute)) if (!da.includes(id)) { delete D.leute[id]; if (p.includes(id)) { f.dataset.platz = 'fern'; setTimeout(() => f.remove(), 700); continue; } if (f.bild) { const j = new Image(); j.onload = () => { f.bild.src = j.src; }; j.src = `img/leute/${id}-winkt.webp`; } f.dataset.geht = ''; setTimeout(() => { f.dataset.platz = 'weg'; }, 1100); setTimeout(() => f.remove(), 2300); }
    if (D.phase === 'hinaus') for (const id of da) D.leute[id].removeAttribute('data-jetzt'); else da.forEach((id, i) => { let f = D.leute[id]; if (!f) { f = D.leute[id] = figur(id); D.hof.append(f); void f.offsetWidth; } f.dataset.platz = plaetze[i]; f.toggleAttribute('data-jetzt', i === 0 && ['frage', 'liegt'].includes(D.phase)); });
    D.bild.setAttribute('aria-label', r.length ? `Im Hof ${r.length === 1 ? 'wartet eine Sache' : `warten ${klein(zahl(r.length))} Sachen`}. Vorn steht ${vor(jetzt || p[0])}.` : 'Der Hof ist leer und hell.'); D.klebt.hidden = D.phase !== 'schluss' || !Z.log.length;
  };

  /* ---------- Der Zettel: Uhrzeit, wer, dein Wort, was daraus wurde ---------- */
  const STAND = { bereit: 'Liegt bereit', hinaus: 'Ist hinaus', nein: 'So nicht', wartet: 'Wartet auf Antwort' };
  const eintrag = (x, kurz) => { const li = el('li'), k = el('p', 'ba-zk'), t = el('time', '', hm(x.zeit)); li.dataset.stand = x.stand; k.append(t, el('span', 'ba-n1', vor(x.wer)), el('span', 'ba-st', STAND[x.stand])); li.append(k, el('p', 'ba-zw', `${x.worum} Du: „${x.wort}“`)); if (x.folge && x.stand !== 'bereit') li.append(el('p', 'ba-zf', x.folge)); if (!kurz) { const f = x.stand === 'bereit' ? halt : ['nein', 'wartet'].includes(x.stand) && !x.id.startsWith('ki-') ? () => zurueckholen(x.id) : null; if (f) li.append(knopf('Zurückholen', 'ba-c', () => { zettel(false); f(); }, '')); } return li; };
  const zettelInhalt = () => {
    const l = [], jetzt = D.phase === 'frage' && D.s; if (jetzt) { const j = el('div', 'ba-jetzt'); j.append(el('small', '', 'Darüber reden wir gerade'), el('span', 'ba-n1', jetzt.stufe === 'klein' ? `${zahl(jetzt.l.length)} kleine Sachen` : `${vor(jetzt.wer)}. ${jetzt.worum}`)); if (!D.du.hidden) j.append(el('p', '', D.du.textContent)); l.push(j); }
    if (Z.log.length) { const o = el('ol', 'ba-liste'); o.append(...Z.log.map(x => eintrag(x))); l.push(o); } else l.push(el('p', 'ba-text', 'Noch nichts entschieden. Jedes Wort von dir landet hier.')); const h = offen().filter(x => x.stufe === 'heikel' && x !== jetzt && x.id !== jetzt?.id); if (h.length && D.phase !== 'liegt') { const w = el('div', 'ba-sehen'); w.append(el('small', '', Z.lage === 'geht' ? 'Zeige ich dir, wenn du stehst' : 'Das musst du sehen'), ...h.map(x => { const p = el('p', '', `${vor(x.wer)}: ${x.worum}`); if (Z.lage === 'steht' && !['start', 'lage', 'hinaus'].includes(D.phase)) p.append(knopf('Ansehen', 'ba-c', () => { V.sfx.tap(); zumachen(true); Z.vorn = x.id; Z.seit = Math.min(Z.seit, NACH - 1); naechste(); })); return p; })); l.push(w); } return l;
  };
  const zettelNeu = () => { D.seite.replaceChildren(el('h2', '', 'Zettel'), ...zettelInhalt()); if (D.phase === 'schluss') D.klebt.replaceChildren(el('h3', '', 'Heute gesagt'), (() => { const o = el('ol', 'ba-liste'); o.append(...[...Z.log].reverse().map(x => eintrag(x, true))); return o; })()); };

  /* ---------- Blätter: Zettel, Rückspiegel, Beleg. Immer nur eins, „Schließen“ unten links, Escape und ein Tipp daneben schließen ---------- */
  const blatt = (art, titel, l) => { still(); zumachen(true); const w = el('section', 'ba-blatt'), k = el('header'), h = el('h2', '', titel), b = el('div', 'ba-bb'); w.dataset.art = art; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', titel); h.tabIndex = -1; k.append(h, el('p', 'ba-horcht', 'Ich höre dich. Sag „Fertig“.')); b.append(...l.filter(Boolean)); w.append(k, b); D.vorherFokus = document.activeElement; D.blatt = w; D.innen.inert = true; D.unten.before(w); fuss(); h.focus({ preventScroll: true }); return w; };
  const zumachen = still2 => { if (!D?.blatt) return false; D.schirm?.weg(); D.schirm = null; D.blatt.remove(); D.blatt = null; D.innen.inert = Z.lage === 'faehrt'; fuss(); D.sp.setAttribute('aria-expanded', 'false'); if (!still2 && D.vorherFokus?.isConnected) D.vorherFokus.focus({ preventScroll: true }); return true; };
  const zettel = an => { if (!an) return void zumachen(); V.sfx.tap(); const w = blatt('zettel', 'Zettel', zettelInhalt()); w.sagen = () => rede(Z.log.length ? Z.log.slice(0, 3).map(x => `${vor(x.wer)}. ${x.worum} Du: ${x.wort}. ${STAND[x.stand]}.`) : ['Auf dem Zettel steht noch nichts.']); if (D.ohr || hoerbar()) w.sagen(); };
  // Bilder mit Regler. l: [{ l: Lauf, kopf, text }]
  const band = (l, ab, art) => {
    let i = ab; const w = el('div', 'ba-band'), t = el('p', 'ba-bt'), s = el('p', 'ba-text'), r = el('input'); r.type = 'range'; r.min = 0; r.max = l.length - 1; r.value = ab; r.setAttribute('aria-label', art); D.schirm = A.schirm(V.kollegen[0].id, { quelle: () => l[i].l, name: false }); const neu = () => { t.textContent = l[i].kopf; s.textContent = l[i].text; r.setAttribute('aria-valuetext', `${l[i].kopf}. ${l[i].text}`); D.schirm?.neu(); }; r.oninput = () => { i = +r.value; neu(); }; const z = el('div', 'ba-regler'), um = d => () => { i = Math.max(0, Math.min(l.length - 1, i + d)); r.value = i; neu(); return l[i].text; }; w.um = d => um(d)();
    const a = knopf('Früher', 'ba-c', um(-1)), b = knopf('Später', 'ba-c', um(1)); if (/Schritt/.test(art)) { a.lastChild.textContent = 'Zurück'; b.lastChild.textContent = 'Weiter'; } z.append(a, r, b); w.append(t, D.schirm.el, s, z); w.neu = neu; neu(); return w;
  };
  const zeig = () => {
    const s = D.s; if (!s) return; V.sfx.tap(); if (s.ki) { const l = V.zeit.alle(x => x.wer === s.ki && x.fn).slice(-12).map(x => ({ l: V.zeit.lauf(x), kopf: `Aufnahme, ${hm(x.t)} Uhr${x.bsp ? ', Beispiel' : ''}`, text: x.satz })).filter(x => x.l); return void blatt('zeig', `Das hat ${vor(s.ki)} gemacht`, l.length ? [band(l, l.length - 1, 'Aufnahme')] : [el('p', 'ba-text', 'Dazu finde ich nichts.')]); }
    const w = V.tours[s.e.zeig], l = []; if (s.stellen?.some(x => x[1])) for (const [was, woher, wort] of s.stellen) if (woher) l.push(zitat(wort, `${was}. Gefunden: ${woher}`));
    if (w) { const n = w.steps.length, b = band(w.steps.map((x, i) => ({ l: { wer: V.kollegen[0].id, r: { id: '', fn: s.e.zeig, titel: s.e.titel, ich: [] }, schritt: i, von: n, phase: 'geht', satz: '', getippt: 999, log: [] }, kopf: `Beispiel, Schritt ${i + 1} von ${n}`, text: x.say })), 0, 'Schritt'); l.push(el('p', 'ba-text', 'So gehst du in Macro vor. Das ist ein Beispiel.'), b); }
    const b = blatt('zeig', s.geheim ? 'Etwas Vertrauliches' : s.worum || 'Dazu gefunden', l.length ? l : [el('p', 'ba-text', 'Dazu finde ich nichts.'), el('p', 'ba-klein', s.e.text)]); if (s.geheim) return;
    b.sagen = () => rede((s.stellen || []).filter(x => x[1]).map(([was, woher, wort]) => `${was}: ${wort.replace(/[„“]/g, '').replace(/\.$/, '')}. Gefunden: ${woher}.`).concat(w ? 'So gehst du in Macro vor.' : [])); if (D.ohr || hoerbar()) b.sagen();
  };
  // Rückspiegel: was seit gestern Abend geschah
  const NACHT = 14 * 36e5, seit = () => Date.now() - NACHT, fertigeNacht = () => V.zeit.alle(x => x.t > seit() && x.phase === 'fertig' && A.von(x.wer));
  const spiegel = () => {
    if (D.phase === 'start') return; V.sfx.tap(); const f = fertigeNacht(), n = V.zeit.alle(x => x.t > seit() && x.art === 'nein' && A.von(x.wer)), l = V.zeit.alle(x => x.t > seit() && x.fn && A.von(x.wer)).slice(-40).map(x => ({ x, l: V.zeit.lauf(x), kopf: `Aufnahme, ${hm(x.t)} Uhr, ${vor(x.wer)}${x.bsp ? '. Beispiel' : ''}`, text: x.satz || x.titel })).filter(x => x.l);
    const s = f.length ? [`${zahl(f.length)} ${f.length === 1 ? 'Sache ist' : 'Dinge sind'} fertig geworden.`, `Zuletzt ${vor(f.at(-1).wer)}: ${f.at(-1).titel}.`, n.length ? `Gestoppt wurde: ${n.at(-1).titel}.` : 'Gestoppt wurde nichts.'] : ['Es war ruhig.']; const t = el('div', 'ba-saetze'); t.append(...s.map(x => el('p', '', x)));
    const w = blatt('nacht', 'Heute Nacht', [t, l.length ? band(l, l.length - 1, 'Heute Nacht') : null, el('p', 'ba-klein', 'Hier schaust du nur zurück. Es wird nichts ausgeführt. Anrufe aus der Nacht sind geplant.')]); D.sp.setAttribute('aria-expanded', 'true'); w.sagen = () => rede(s); if (D.ohr || hoerbar()) w.sagen(); else D.live.textContent = s.join(' ');
  };

  /* ---------- Schreiben statt reden ---------- */
  // leise: Das Feld ist da, ohne dass die Tastatur aufspringt, wenn KIRA gerade nicht hören kann
  const feld = (an, leise) => { if (!D || D.feldAuf === an) return; D.feldAuf = an; D.f.hidden = !an; if (an) { if (!leise) V.sfx.tap(); D.in.placeholder = { lage: 'Ich stehe', pause: 'Jetzt oder später', liegt: 'Halt' }[D.phase] || 'Ja, Nein oder ein Name'; if (!leise) D.in.focus(); } else { D.in.value = ''; if (D.f.contains(document.activeElement)) D.key.focus({ preventScroll: true }); } pfeil(); eng(); mehrDa(); }, pfeil = () => { D.los2.hidden = !D.in.value.trim(); }, schreibt = () => D.feldAuf && (D.in.value || document.activeElement === D.in);

  /* ---------- Tasten am Computer: J, N, Escape, Leertaste halten ---------- */
  const taste2 = e => {
    if (!D || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || U.view || V.stage?.open || V.rede?.an || body.classList.contains('title') || document.querySelector('dialog[open],.ringm')) return; const im = e.target.closest?.('input,textarea,select,[contenteditable]'), auf = e.type === 'keyup';
    if (e.key === ' ' && D.halte && auf) { D.halte = false; e.preventDefault(); if (eigene) X.sent(); return; } if (auf) return;
    if (e.key === 'Escape') { if (D.blatt) { e.preventDefault(); zumachen(); wiederhole(); } else if (D.feldAuf) { e.preventDefault(); feld(false); } else if (D.phase !== 'start' && Z.lage !== 'faehrt') { e.preventDefault(); halt(); } return; }
    if (im || e.repeat || D.blatt || Z.lage === 'faehrt') return; const g = e.key.toLowerCase(); if (g === ' ' && !e.target.closest?.('button,a')) { e.preventDefault(); if (D.phase === 'start') return beginne(true); if (D.halte) return; D.halte = true; tasteTipp(); return; }
    if ((g === 'j' || g === 'n') && D.phase === 'frage') { e.preventDefault(); if (D.sperre > performance.now()) return; if (g === 'n') nein(); else if (performance.now() > (D.jaAb || 0)) ja(); }
  };

  /* ---------- Aufbau ---------- */
  // Passt nicht einmal der erste Text ganz auf den Schirm, weicht der Hof
  const eng = () => { D.w.removeAttribute('data-eng'); if (D.phase === 'frage' && D.w.dataset.form === 'hoch' && Z.lage === 'steht' && D.zeilen[0]?.getBoundingClientRect().bottom + D.lies.scrollTop > D.lies.getBoundingClientRect().bottom - 16) D.w.dataset.eng = ''; };
  const mehrDa = () => { if (!D) return; D.lies.toggleAttribute('data-mehr', D.lies.scrollTop + D.lies.clientHeight < D.lies.scrollHeight - 2); if (D.zeilen.length) gesehen(); };
  const form = () => { if (!D) return; const b = D.w.clientWidth, h = D.w.clientHeight; const f = b >= 900 && h >= 520 ? 'breit' : b > h && h < 520 ? 'quer' : 'hoch'; if (D.w.dataset.form !== f) { D.w.dataset.form = f; if (D.phase) fuss(); } eng(); mehrDa(); };
  const lageAus = () => { delete D.w.dataset.lage; ansehen(); };
  const abm = [];

  V.sicht.reg({
    id: 'briefing-a', gruppe: 'morgen', name: 'Vor der Abfahrt', satz: 'Hör zu, sag ein Wort, und wer auf dich wartet, kann los.', kennt: 'Autoradio', bild: 'img/sicht/briefing-a.webp', welt: false,
    start(h) {
      hole(); if (Z.stelle === 'lage') Z.stelle = 'start'; const w = el('div', 'ba'), innen = el('div', 'ba-innen'); D = { w, innen, nr: 0, red: 0, phase: '', leute: {}, zeilen: [], ohr: false, stumm: 0, sperre: 0, t: performance.now(), zu: body.classList.contains('title') };
      D.scheibe = el('div', 'ba-scheibe'); D.bild = el('div', 'ba-hof'); D.bild.setAttribute('role', 'img'); const tag = el('div', 'ba-tag'), reihe = el('div', 'ba-tag ba-fenster'); tag.innerHTML = HOF.replace('@@', lichter('')); reihe.innerHTML = `<svg viewBox="0 0 1000 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g fill="#ffd27a">${lichter('ba-fe')}</g></svg>`; D.fenster = [...reihe.querySelectorAll('.ba-fe')]; D.hof = el('div', 'ba-leute'); D.bild.append(tag, el('i', 'ba-rot'), el('i', 'ba-nacht'), reihe, D.hof); D.klebt = el('div', 'ba-klebt'); D.klebt.hidden = true; D.klebt.tabIndex = 0; D.klebt.setAttribute('aria-label', 'Zettel an der Scheibe');
      D.sp = btn('', 'ba-spiegel', spiegel); { const t = el('span'); t.append(el('span', '', 'Heute Nacht'), el('small', '', fertigeNacht().length ? `${fertigeNacht().length} fertig` : 'Es war ruhig')); D.sp.append(ic('moon'), t); D.sp.setAttribute('aria-expanded', 'false'); D.sp.setAttribute('aria-label', `Rückspiegel: Was war heute Nacht? ${t.lastChild.textContent}`); } D.scheibe.append(D.bild, el('i', 'ba-lenk'), D.klebt, D.sp);
      D.flaeche = el('div', 'ba-flaeche'); D.flaeche.setAttribute('aria-hidden', 'true'); D.flaeche.onclick = tasteTipp; D.gross = el('span'); D.flaeche.append(ic('mic'), D.gross); // im Gehen nimmt die ganze Fläche den Tipp an, der Knopf dafür bleibt KIRA
      D.pult = el('div', 'ba-pult'); D.lies = el('div', 'ba-lies'); D.lies.tabIndex = -1; D.lies.onscroll = mehrDa; D.du = el('p', 'ba-du'); D.sagt = el('p', 'ba-sagt'); D.du.hidden = D.sagt.hidden = true; D.chips = el('div', 'ba-chips'); D.tun = el('div', 'ba-tun'); D.unten = el('div', 'ba-unten'); const fz = el('div', 'fuss-kira'), wort = el('div', 'ba-gesagt'); D.eben = el('p', 'ba-eben'); D.eben.hidden = true;
      const roh = V.rede?.knopf?.({ text: 'Reden' }); D.key = roh ? roh.cloneNode(true) : btn('', 'rk'); D.key.onclick = tasteTipp; D.key.t = D.key.querySelector('.rk-t') || D.key.appendChild(el('span', 'rk-t')); // dieselbe Taste wie überall, das Gespräch dahinter führt diese Ansicht selbst
      D.links = btn('', 'fuss-b links', null); D.rechts = btn('', 'fuss-b rechts', null);
      D.f = el('form', 'ba-feld'); D.f.hidden = true; D.in = el('input'); D.in.id = 'ba-in'; D.in.autocomplete = 'off'; D.in.maxLength = 200; D.in.enterKeyHint = 'send'; D.in.setAttribute('aria-label', 'Schreib KIRA dein Wort'); D.los2 = btn('', 'ba-los', null); D.los2.type = 'submit'; D.los2.append(ic('pfeil')); D.los2.setAttribute('aria-label', 'Sagen'); D.in.oninput = () => pfeil(); D.in.onfocus = () => still(); D.f.append(D.in, D.los2); D.f.onsubmit = e => { e.preventDefault(); const t = D.in.value.trim(); if (!t) return; feld(false); D.ohr = false; versteh(t); /* wer schreibt, wird nicht ungefragt belauscht */ };
      // Was du in anderen Ansichten aufgetragen hast, steht erst am Schluss da. Vorher geht eine Frage nach der anderen
      const m = A.meins((id, l) => { if (l.phase !== 'fragt') return A.blatt(id); sammle(); Z.seit = 0; Z.vorn = 'ki-' + kiKennung(l); naechste(); }, { wenn: l => l.vonDir });
      wort.append(D.du, D.sagt, D.eben, m.el); fz.append(D.links, D.key, D.rechts); D.unten.append(D.f, fz); D.pult.append(D.lies, wort, D.chips, D.tun); D.sagt.setAttribute('aria-live', 'polite'); D.live = el('p', 'sr'); D.live.setAttribute('aria-live', 'polite'); D.seite = el('aside', 'ba-seite'); D.seite.setAttribute('aria-label', 'Zettel'); innen.append(D.scheibe, D.flaeche, D.pult, D.seite);
      D.fahrt = el('div', 'ba-fahrt'); D.fahrt.k = knopf('Ich stehe', 'ba-t haupt', () => { V.sfx.start(); V.sfx.tap(); lage('steht'); }); D.fahrt.append(el('p', '', 'Gute Fahrt. Ich bin still.'), D.fahrt.k); D.fahrt.hidden = true; w.append(innen, D.unten, D.fahrt, D.live);
      // Ein Tipp gilt nur für den Schirm, auf dem der Finger aufgesetzt hat
      w.addEventListener('pointerdown', () => { D.finger = D.nr; }, true); w.addEventListener('click', e => { D.tastatur = !e.detail; if (e.detail && D.finger !== D.nr || D.sperre > performance.now() && e.target.closest('.ba-tun,.ba-chips,.ba-eben')) { e.preventDefault(); e.stopPropagation(); return; } if (D.blatt && !e.target.closest('.ba-blatt,.ba-unten')) { V.sfx.tap(); zumachen(); return wiederhole(); } if (e.target.closest('button,input,label,.ba-blatt,.ba-unten,.ba-fahrt,.ba-klebt,.ba-flaeche')) return; if (D.phase === 'start') beginne(true); else if (X.state === 'speak') tasteTipp(); }, true);
      h.append(w); form(); D.ro = new ResizeObserver(form); D.ro.observe(w); D.ro.observe(D.lies); addEventListener('keydown', taste2); addEventListener('keyup', taste2); D.gesamt = Math.max(1, alle().length); taste('aus'); ansehen();
      const wo = Z.stelle; if (wo === 'start') zeichne('start'); else if (Z.bereit && finde(Z.bereit.ids[0])) { D.s = finde(Z.bereit.ids[0]); zeichne('liegt'); } else if (wo === 'schluss') zeichne('schluss'); else if (wo === 'pause' && offen().length) zeichne('pause'); else naechste();
      const RK = (worte, satz, beispiel) => abm.push(V.rede?.kann?.({ sicht: 'briefing-a', worte, satz: '', beispiel, was: satz, tun: m => { if (!D || Z.lage === 'faehrt' && !/stehe/.test(m[0]) || D.phase === 'start') return false; return versteh(m.input || m[0], true) ? D.sagt.textContent || D.h?.textContent || '' : false; } }) || (() => { })); RK(/^(ja|passt|nein|so nicht|später|die (erste|zweite|dritte|letzte) nicht|lies es vor|noch einmal|donautal)$/i, 'Antworten', 'Passt'); RK(/ich (fahre|gehe|stehe)( jetzt)?$/i, 'Lage', 'Ich fahre'); RK(/was war (heute|letzte) nacht/i, 'Nacht', 'Was war heute Nacht?');
      if (V.rede?.auf) abm.push(V.rede.auf((z, x) => { if (D?.phase === 'liegt' && /^(halt|stopp?)\b/i.test(x?.text || '')) halt(); }));
    },
    anfang() { if (!D) return; D.zu = false; if (D.phase === 'start') { if (S.set.voice) beginne(true); } else wiederhole(); },
    stopp() { if (!D) return; still(); clearTimeout(D.auf2); clearTimeout(D.undoUhr); D.schirm?.weg(); D.ro.disconnect(); removeEventListener('keydown', taste2); removeEventListener('keyup', taste2); abm.splice(0).forEach(f => f?.()); delete body.dataset.ba; merke(); D = null; },
    neu() { if (!D || ['liegt', 'hinaus', 'start'].includes(D.phase)) return; if (D.phase === 'frage' && D.s?.ki && !finde(D.s.id)) return naechste(); /* anderswo beantwortet */ szene(); },
    tick() {
      if (!D) return; const j = performance.now(), d = Math.min(1, (j - D.t) / 1000); D.t = j; const zu = !!(U.view || V.stage?.open || document.hidden || V.rede?.an || body.classList.contains('title'));
      if (zu !== D.zu) { D.zu = zu; if (zu) { D.red++; if (!V.rede?.an && X.state === 'speak' && !body.classList.contains('title')) X.hush(); if (eigene) { eigene = false; X.drop(); } taste('aus'); } else if (D.phase !== 'hinaus' && !D.blatt) { if (D.phase === 'liegt') D.rest = HALT; wiederhole(); } } if (zu || D.blatt || schreibt() || Z.lage === 'faehrt') return;
      if (D.phase === 'liegt') { D.rest -= d; const n = String(Math.max(0, Math.ceil(D.rest))); if (D.sek.textContent !== n) { D.sek.textContent = n; D.sekWort.textContent = n === '1' ? ' Sekunde' : ' Sekunden'; } D.balken.style.transform = `scaleX(${Math.max(0, D.rest / HALT)})`; if (D.rest <= 0) hinaus(); }
      else if (D.phase === 'hinaus' && j > D.bis && (X.state !== 'speak' && !eigene || j > D.bis + 9000)) naechste();
    },
  });
  // Wird dieselbe Sache anderswo entschieden, verschwindet sie auch hier. Eine laufende Frage dazu fällt weg
  V.G.on('entschieden', e => { if (!D || !e || D.phase !== 'frage') return; if (ids(D.s).some(id => id === e.id) && R.los(e)) setTimeout(() => D?.phase === 'frage' && naechste(), 0); });
}
