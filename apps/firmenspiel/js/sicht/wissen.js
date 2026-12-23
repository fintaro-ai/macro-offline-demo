// „Firmengedächtnis“: alles, was die Firma weiß, als leuchtendes Netz. Man fragt und sieht, woher die Antwort kommt.
// Die KI-Kollegen sind Lichter, die zu den Punkten wandern, die sie gerade lesen, und beim Fertigwerden einen neuen Punkt anlegen.
{
  const U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, ruhig = matchMedia('(prefers-reduced-motion:reduce)'), dunkel = matchMedia('(prefers-color-scheme:dark)'), btn = (t, c, f) => { const b = el('button', c, t); b.onclick = f; return b; };

  /* ---------- Inhalt: alles belegt in den Beispieldaten von Macro (Mails, Mitschriften, Ordner, Aufgaben) ---------- */
  // Wolken: Kennbuchstabe → Name, Bereich in Macro, Platz auf breitem und auf hohem Schirm (-1 bis 1)
  const WOLKEN = { m: ['Mails', 'post', -.47, -.62, -.5, -.6], t: ['Termine', 'uhr', .47, -.62, .5, -.6], g: ['Gespräche', 'funk', -.8, .1, -.56, .2], k: ['Kunden', 'markt', 0, .02, 0, -.13], a: ['Aufgaben', 'werk', .8, .1, .56, .2], p: ['Menschen', 'halle', -.42, .72, -.36, .82], d: ['Dokumente', 'schreib', .42, .72, .42, .78] };
  // Punkte: Kennung (Buchstabe = Wolke, @ = anderer Bereich) | Titel | Art | ein Satz | hängt zusammen mit
  const PUNKTE = `k-donautal|Donautal Logistik|Kunde in Regensburg|Will im März mit 120 Fahrzeugen starten.|
k-feldkirch|Stadtwerke Feldkirch|Ausschreibung läuft|Unsere Unterlagen sind zu 80 Prozent fertig.|
k-kaltenbach|Brauerei Kaltenbach|Kunde|Arbeitet schon mit uns. Die Verlängerung ist vorbereitet.|
k-steinbauer|Bäckerei Steinbauer|Kunde in Linz|Will alle Filialen umstellen.|
k-nordlicht|Nordlicht Energie|Interessent in Hamburg|Wir kennen uns von der Messe in Hamburg.|
k-hofmann|Hofmann Maschinenbau|Interessent in Stuttgart|Braucht ein Portal für die Wartung, mit 70 Nutzern.|
k-bergwerk|Bergwerk Outdoor|Interessent in Innsbruck|Will uns in vier Filialen testen.|
k-wachau|Wachau Weinlogistik|Interessent|Die Firma von Frau Schmidl.|
k-sued|Rechenzentrum Süd|Partner in Nürnberg|Hier liegen unsere Daten.|
p-lena|Lena Hofer|Das bist du|Bei dir laufen viele Fäden zusammen.|
p-max|Max Gruber|Leitung IT-Betrieb|Schreibt den technischen Teil für Feldkirch.|
p-sophie|Sophie Wagner|Leitung Vertrieb|Betreut Donautal und bald das Büro in München.|k-donautal p-lena
p-jonas|Jonas Berger|Leitung Team und Kommunikation|Begleitet die Bäckerei Steinbauer beim Umstieg.|k-steinbauer
p-anna|Anna Steiner|Leitung Buchhaltung|Sitzt jeden Montag mit im Jour fixe.|
p-aigner@markt|Theresa Aigner|Brauerei Kaltenbach|Braucht eine neue Rechnung, sonst kann sie nicht zahlen.|k-kaltenbach
p-ebner@markt|Markus Ebner|Leiter Fuhrpark bei Donautal|Hat zum Videogespräch eingeladen.|k-donautal
p-reiter@markt|Claudia Reiter|Einkauf bei Donautal|Möchte mit einem Kunden reden, der uns schon kennt.|k-donautal
p-steinbauer@markt|Monika Steinbauer|Bäckerei Steinbauer|Wartet auf unser Angebot.|k-steinbauer
p-schmidl@markt|Barbara Schmidl|Wachau Weinlogistik|Möchte mit dir und Jonas reden.|k-wachau p-jonas
m-aigner|45 oder 52 Lizenzen?|Mail von Theresa Aigner|Auf der Rechnung stehen 45 Lizenzen, es sind aber 52. Auch die Bestellnummer fehlt.|p-aigner k-kaltenbach
m-einladung|Einladung von Donautal|Mail von Markus Ebner|Er lädt zum Videogespräch über unser Angebot ein.|p-ebner k-donautal
m-angebot|Rückfragen zum Angebot|Mail von Claudia Reiter|Sie wünscht sich einen Vertrag über drei Jahre.|p-reiter k-donautal
m-feldkirch|Unterlagen und Fristen|Mail der Stadtwerke Feldkirch|Das Leistungsverzeichnis hängt an der Mail.|k-feldkirch
m-nordlicht|Kontakt von der Messe|Mail von Nordlicht Energie|Sie schlagen einen Termin vor und haben zwei Fragen.|k-nordlicht
m-bergwerk|Probelauf für vier Filialen|Mail von Thomas Praxmarer|Er hat noch zwei Fragen zur Technik.|k-bergwerk
m-steinbauer|Umstieg für alle Filialen|Mail von Monika Steinbauer|Sie bittet um eine Schulung am Mittwoch um 14 Uhr.|p-steinbauer k-steinbauer p-jonas
m-weber|Fragen zum Datenschutz|Mail von Dr. Helga Weber|Wir haben ihr geschrieben, wo die Daten liegen.|k-sued
m-lukas|Zusage von Lukas|Mail von Lukas Mayer|Er hat eine Einladung angenommen. Mehr steht nicht drin.|p-lena
m-messe|Rundmails der Messe|Digital Business Wien|Kommen immer wieder und stören.|m-lukas
g-jour|Jour fixe Geschäftsführung|Besprechung am Montag|Max sagt bei Minute 30, wann das Datenschutzkonzept kommt.|p-max p-lena p-sophie p-anna k-feldkirch
g-donautal|Kundentermin Donautal|Gespräch, 47 Minuten|Der Probebetrieb in Regensburg ist zugesagt.|k-donautal p-ebner k-sued
g-chat@halle|Chat zu Donautal|Nachrichten im Team|Frau Reiter fragt nach einer Referenz. Jonas kümmert sich.|k-donautal p-jonas p-reiter k-kaltenbach
g-steinbauer|Anruf mit Frau Steinbauer|Anruf, 6 Minuten|Sie will ab Februar umstellen. Das Angebot ist bis Freitag versprochen.|p-steinbauer k-steinbauer
g-aigner|Anruf mit Frau Aigner|Anruf, 4 Minuten|Die Schulung rückt um eine Woche nach hinten.|p-aigner k-kaltenbach
g-kaltenbach|Anruf mit Herrn Kaltenbach|Anruf, 5 Minuten|Die Tablets für die Fahrer sind angekommen.|k-kaltenbach
g-petersen|Anruf mit Nordlicht|Anruf, 8 Minuten|Herr Petersen prüft gerade unser Angebot.|k-nordlicht
g-muenchen|Rückruf nach München|Anruf, 3 Minuten|Vorführung am Donnerstag um 10 Uhr vereinbart.|p-lena
d-agb|AGB 2027|Vertrag, 2 Seiten|Hier stehen Laufzeit, Kündigung und wo die Daten liegen.|k-sued
d-notiz|Notizen zu Donautal|Dokument|Die nächsten Schritte nach dem Gespräch mit Herrn Ebner.|g-donautal p-ebner
d-angebot|Angebot für Donautal|Dritte Fassung|120 Lizenzen für 36 Monate. Sophie hat es verschickt.|k-donautal p-sophie m-angebot
d-ordner|Ordner Feldkirch|Gemeinsamer Ordner|Hier sammelt das Team alles für die Ausschreibung.|k-feldkirch m-feldkirch
d-bieter|Bieterfragen Feldkirch|Tabelle|Fragen und Antworten zur Ausschreibung.|d-ordner
d-rechnung|Rechnung 2026-1187|PDF an Brauerei Kaltenbach|Mit 45 Lizenzen und ohne Bestellnummer.|m-aigner k-kaltenbach
d-kalk|Preiskalkulation|Tabelle|Rechnet den Vertrag nach Anzahl der Nutzer.|d-angebot
t-jour|Jour fixe|Jeden Montag, 9:30 Uhr|Die feste Runde der Geschäftsführung.|g-jour p-lena
t-donautal|Videogespräch Donautal|Einladung, noch offen|Es geht um Standorte und Preise.|m-einladung k-donautal
t-schmidl|Erstgespräch Frau Schmidl|Montag, halb zehn|Sie kann am Montag nicht und hat Mittwoch vorgeschlagen.|p-schmidl k-wachau
t-jonas|Urlaub von Jonas|30. Dezember|An diesem Tag ist Jonas nicht da.|p-jonas
t-schulung|Schulung Kaltenbach|Dienstag|Zwei neue Leute sind auch dabei.|g-aigner k-kaltenbach
t-nordlicht|Vorführung für Nordlicht|Neuer Vorschlag|Herr Petersen möchte eine andere Zeit.|m-nordlicht k-nordlicht
t-workshop|Workshop bei Hofmann|In Stuttgart|Wir zeigen das Portal mit den Daten von Hofmann.|k-hofmann p-sophie
a-angebot|Angebot für Donautal|Dringend, Sophie und du|Steht ganz oben auf der Liste.|d-angebot p-sophie
a-feldkirch|Ausschreibung Feldkirch|Dringend, Sophie und du|Das Datenschutzkonzept fehlt noch.|k-feldkirch p-sophie g-jour
a-eigen|Eigenerklärung Feldkirch|Aufgabe von Sophie|Hier fehlt noch deine Unterschrift.|a-feldkirch g-jour
a-hosting|Rechenzentrum prüfen|Aufgabe von Max|Er prüft das Angebot bis Freitag.|p-max k-sued
a-tablets|Tablets einrichten|Für Brauerei Kaltenbach|Die Geräte sollen bis Ende der Woche fertig sein.|g-kaltenbach
a-muenchen|Büro München|Einzug am 1. März|Sophie übernimmt die Leitung.|p-sophie g-jour`;
  // Auftrag → Punkte, die er Schritt für Schritt wirklich benutzt | Wolke, Titel, Art, Satz des neuen Punkts | womit er verbunden ist
  const AUFTRAG = Object.fromEntries(`antwort|m-aigner m-aigner d-rechnung p-aigner|m|Antwort an Frau Aigner|Mail von Luma|Die Rechnung kommt neu, mit 52 Lizenzen und ihrer Bestellnummer.|m-aigner p-aigner d-rechnung
angebot|m-einladung m-angebot d-angebot p-ebner|m|Entwurf an Donautal|Von Luma, wartet auf dich|Preis, Zeitplan und Termin stehen drin. Hinaus geht nichts von selbst.|m-einladung d-angebot p-ebner
post|m-bergwerk m-lukas m-messe m-messe|m|Posteingang geordnet|Notiz von Luma|Der Probelauf für die vier Filialen hat einen Stern, die Rundmails sind gesperrt.|m-bergwerk m-lukas m-messe
nachfassen|m-nordlicht m-nordlicht k-nordlicht m-nordlicht|t|Erinnerung an Nordlicht|In drei Tagen|Kommt keine Antwort, liegt die Mail wieder oben.|m-nordlicht k-nordlicht
ablage|m-feldkirch d-ordner d-ordner d-ordner d-bieter|d|Leistungsverzeichnis|PDF aus der Mail|Liegt jetzt im Ordner, den alle kennen.|m-feldkirch d-ordner
zusage|g-jour g-jour p-max|g|Max liefert bis Mittwoch|Notiz von Echo|Das Datenschutzkonzept kommt bis Mittwoch. Max hat es bei Minute 30 gesagt.|g-jour p-max a-feldkirch
kundentermin|g-aigner g-donautal|g|Regensburg ab März|Notiz von Echo|Der Probebetrieb für Donautal ist zugesagt.|g-donautal k-donautal p-ebner
freiezeit|t-jonas p-jonas p-schmidl p-schmidl|t|Gespräch zu dritt|Donnerstag, 7. Januar, 16 Uhr|Frau Schmidl, Jonas und du. Steht bei allen im Kalender.|p-schmidl p-jonas p-lena
verschieben|t-schmidl t-schmidl p-schmidl t-schmidl|t|Frau Schmidl, neue Zeit|Mittwoch, elf Uhr|Kiwi hat den Termin verschoben. Niemand musste anrufen.|t-schmidl p-schmidl k-wachau
merken|g-chat p-reiter k-kaltenbach|a|Referenz für Frau Reiter|Aufgabe von Kiwi|Führt zurück zur Nachricht im Chat.|g-chat p-reiter k-kaltenbach
aufgabe|a a a a a|a|Dach über dem Lager|Aufgabe, erledigt|Das Dach ist dicht. Das ganze Team sieht es.|p-lena
rueckblick|a-angebot p-sophie p-max|d|Rückblick auf die Woche|Bericht von Nova|Wer woran war, in einer Minute gelesen.|a-angebot p-sophie p-max
vergleich|d-angebot k-hofmann|d|Angebote im Vergleich|Dokument von Nova|Donautal, Feldkirch und Hofmann nebeneinander. Empfehlung: Donautal zuerst.|d-angebot k-feldkirch k-hofmann
frist|d-agb d-agb|d|Frist: drei Monate|Notiz von Byte|12 Monate Laufzeit, drei Monate Kündigungsfrist.|d-agb
rechnen|d-kalk d-kalk d-kalk|d|Kalkulation, 200 Nutzer|Tabelle von Byte|Der neue Vertragswert rechnet ab jetzt mit.|d-kalk
absatz|d-notiz d-notiz p-sophie d-notiz|d|Wer macht was|Ergänzt von Byte|Sophie macht das Angebot fertig, Max plant die Abnahme, du bestätigst den Termin.|d-notiz p-sophie p-max
mailsuche|k-donautal m-angebot m-einladung|m|Fundstelle Einladung|Notiz von Byte|Die Einladung von Donautal ist gefunden und noch offen.|m-einladung t-donautal
kundenakte|k-steinbauer k-steinbauer g-steinbauer k-steinbauer|k|Telefonat eingetragen|Eintrag von Echo|Frau Steinbauer will das Upgrade und wartet auf den Preis.|k-steinbauer g-steinbauer p-steinbauer`.split('\n').map(z => { const [id, weg, w, t, art, s, v] = z.split('|'); return [id, { weg: weg.split(' '), neu: [`${w}-neu-${id}`, t, art, s, v] }]; }));
  const bild = p => p.w === 'p' ? 'team' : p.haus || WOLKEN[p.w][1], n = id => AUFTRAG[id].neu[0];
  // Fragen: f Frage, kurz für das Beispiel (höchstens 28 Zeichen), s Muster (alle müssen passen, das erste ist das Thema), a Antwort, q Quellen: Punkt, Beleg, dazu Bild aus dem Klickweg und Stelle darin (links, oben, Breite, Höhe als Anteil; ohne Bild bleibt die Quelle eine Zeile zum Lesen), dann = Auftrag und Satz dazu.
  // neu: gilt, sobald dieser Auftrag erledigt ist. So wird das Gedächtnis wirklich klüger.
  const FRAGEN = [
    { f: 'Was wurde Donautal zugesagt?', s: [/donautal|regensburg|ebner/, /zugesag|zusage|versproch|vereinbar|ausgemacht|probe|start/], a: 'Der Probebetrieb in Regensburg ab März. Donautal startet mit 120 Fahrzeugen.', q: [['g-donautal', 'Regensburg ab März ist zugesagt', 'funk-neu-kundenanrufe-3 .449 .746 .33 .081'], ['g-chat', 'Sophie schreibt: Start in Regensburg im März', 'halle-neu-aufgabe-1 .44 .13 .52 .115'], ['d-angebot', '120 Lizenzen für 36 Monate', 'halle-neu-aufgabe-1 .44 .715 .54 .115']], dann: ['angebot', 'Soll Luma die Antwort an Donautal vorbereiten?'] },
    { f: 'Wer wartet auf Antwort?', s: [/\bwer\b.*(wart|antwort)|wem.*antwort|(offen|unbeantwort).*(mail|antwort)|(mail|antwort).*offen/], a: 'Drei Leute. Frau Aigner wegen der Rechnung, Frau Steinbauer wegen des Preises und Herr Praxmarer wegen der Technik.', q: [['m-aigner', '52 statt 45 Lizenzen, bitte ausbessern', 'post-mail-drafts-ai-2 .44 .225 .52 .08'], ['g-steinbauer', 'Angebot bis Freitag versprochen'], ['m-bergwerk', 'Zwei Fragen vor dem Probelauf', 'post-neu-mail-aufgabe-1 .445 .52 .515 .14']], dann: ['antwort', 'Soll Luma mit Frau Aigner anfangen?'],
      neu: ['antwort', 'Noch zwei Leute. Frau Steinbauer wegen des Preises und Herr Praxmarer wegen der Technik. Frau Aigner hat ihre Antwort schon.', [['g-steinbauer', 'Angebot bis Freitag versprochen'], ['m-bergwerk', 'Zwei Fragen vor dem Probelauf', 'post-neu-mail-aufgabe-1 .445 .52 .515 .14'], [n('antwort'), 'Ging nach deinem Ja hinaus', 'post-mail-drafts-ai-5 .44 .295 .54 .075']], ['kundenakte', 'Soll Echo das Telefonat mit der Bäckerei festhalten?']] },
    { f: 'Wie lang ist die Kündigungsfrist?', kurz: 'Welche Kündigungsfrist gilt?', s: [/kündig|laufzeit|(lang|läuft|lauf).*vertr|vertr.*(lang|läuft|lauf)/], a: 'Drei Monate zum Ende der Laufzeit. Ein Vertrag läuft mindestens 12 Monate.', q: [['d-agb', '§ 3: Frist von drei Monaten zum Laufzeitende', 'schreib-pdf-search-3 .3 .21 .61 .065'], ['m-angebot', 'Donautal wünscht sich lieber drei Jahre']], dann: ['frist', 'Soll Byte dir die Stelle im Vertrag zeigen?'] },
    { f: 'Wann liefert Max das Datenschutzkonzept?', kurz: 'Wann liefert Max?', s: [/\bmax\b|gruber|datenschutzkonzept/, /wann|liefer|konzept|zugesag|fertig|gesagt/], a: 'Bis Mittwoch. Max hat es am Montag in der Besprechung gesagt, bei Minute 30.', q: [['g-jour', 'Max: „Das schaffe ich bis Mittwoch.“', 'funk-call-transcript-4 .445 .477 .54 .11'], ['a-feldkirch', 'Für Feldkirch fehlt nur noch dieses Konzept von ihm', 'funk-call-transcript-2 .445 .65 .46 .035']], dann: ['zusage', 'Soll Echo die Stelle heraussuchen und festhalten?'] },
    { f: 'Was fehlt noch für Feldkirch?', kurz: 'Was fehlt für Feldkirch?', s: [/feldkirch|ausschreibung/, /fehl|offen|brauch|noch|stand|weit/], a: 'Zwei Dinge: das Datenschutzkonzept von Max und deine Unterschrift auf der Eigenerklärung.', q: [['g-jour', 'Beides kam am Montag zur Sprache', 'funk-call-transcript-4 .445 .477 .54 .22'], ['a-eigen', 'Sophie legt sie dir zur Unterschrift hin', 'funk-call-transcript-2 .445 .825 .36 .035'], ['d-ordner', 'Hier liegt, was schon da ist', 'post-mail-attachment-doc-5 .43 .18 .555 .24']], dann: ['ablage', 'Soll Byte den Anhang aus der Mail dazulegen?'] },
    { f: 'Was braucht Frau Reiter?', s: [/reiter|referenz/], a: 'Sie möchte mit einem Kunden reden, der uns schon kennt: mit der Brauerei Kaltenbach. Jonas fragt dort nach.', q: [['g-chat', 'Jonas: „Ich frage Herrn Kaltenbach.“', 'halle-neu-aufgabe-1 .44 .515 .54 .12'], ['p-reiter', 'Arbeitet im Einkauf bei Donautal', 'halle-neu-macro-fragen-3 .222 .47 .35 .13'], ['k-kaltenbach', 'Die Verlängerung ist vorbereitet', 'kraft-agent-laeufe-5 .235 .36 .32 .036']], dann: ['merken', 'Soll Kiwi daraus eine Aufgabe machen?'] },
    { f: 'Wann treffe ich Frau Schmidl?', kurz: 'Wann kommt Frau Schmidl?', s: [/schmidl/, /wann|treff|termin|uhr/], a: 'Am Montag um halb zehn. Sie kann da aber nicht und hat Mittwoch vorgeschlagen.', q: [['t-schmidl', 'Erstgespräch, 30 Minuten', 'uhr-booking-manage-2 .29 .302 .42 .285'], ['p-schmidl', 'Bittet um Mittwoch']], dann: ['verschieben', 'Soll Kiwi den Termin verschieben?'],
      neu: ['verschieben', 'Am Mittwoch um elf. Kiwi hat den Termin schon verschoben.', [[n('verschieben'), 'Neue Zeit ist bestätigt', 'uhr-booking-manage-5 .29 .285 .42 .285'], ['t-schmidl', 'Ursprünglich Montag, halb zehn', 'uhr-booking-manage-2 .29 .302 .42 .285']], ['freiezeit', 'Soll Kiwi auch eine Zeit mit Jonas dazu finden?']] },
    { f: 'Was will die Bäckerei Steinbauer?', kurz: 'Was will die Bäckerei?', s: [/steinbauer|bäckerei/], a: 'Ab Februar sollen alle Filialen umsteigen. Frau Steinbauer wartet auf unser Angebot, bis Freitag.', q: [['g-steinbauer', 'Angebot bis Freitag versprochen'], ['m-steinbauer', 'Schulung am Mittwoch um 14 Uhr gewünscht']], dann: ['kundenakte', 'Soll Echo das Telefonat in die Kundenakte eintragen?'] },
    { f: 'Wo liegen unsere Daten?', s: [/\bdaten\b|rechenzentrum|server/, /\bwo\b|lieg|land|sicher/], a: 'In Deutschland, im Rechenzentrum Süd in Nürnberg.', q: [['d-agb', '§ 6: gespeichert in Deutschland', 'schreib-pdf-search-3 .3 .685 .61 .065'], ['g-donautal', 'Donautal hat danach gefragt', 'funk-neu-kundenanrufe-3 .449 .827 .525 .081'], ['m-weber', 'So steht es auch in unserer Antwort']], dann: ['angebot', 'Donautal hat danach gefragt. Soll Luma die Antwort vorbereiten?'] },
    { f: 'Was ist diese Woche passiert?', kurz: 'Was war diese Woche los?', s: [/woche/, /passiert|fertig|\blos\b|geschafft|neu|gab/], a: 'Die Unterlagen für Feldkirch sind zu 80 Prozent fertig. Die Verlängerung mit der Brauerei Kaltenbach ist vorbereitet. Bergwerk Outdoor ist neu dabei.', q: [['k-feldkirch', 'Unterlagen zu 80 Prozent fertig', 'kraft-agent-laeufe-5 .235 .07 .405 .037'], ['k-kaltenbach', 'Verlängerung vorbereitet', 'kraft-agent-laeufe-5 .235 .36 .32 .036'], ['k-bergwerk', 'Neu, will in vier Filialen testen', 'post-neu-mail-aufgabe-1 .435 .08 .48 .055']], dann: ['rueckblick', 'Soll Nova den ganzen Rückblick schreiben?'] },
  ];
  const IST_FRAGE = /^\s*(was|wer|wem|wen|wann|wo|wie|welch|woher|warum|wieso|hat|haben|ist|sind|gibt|braucht|weißt)\b|\?\s*$/i;

  /* ---------- Netz ---------- */
  const N = [], K = [], punkt = id => N.find(x => x.id === id), da = id => !!punkt(n(id));
  const dazu = (kennung, t, art, s, v, neu) => { const [id, haus] = kennung.split('@'), x = { id, w: id[0], t, art, s, haus: haus || WOLKEN[id[0]][1], v: new Set(), ph: N.length * 2.399, neu, x: 0, y: 0, gr: 1, hell: 0, schild: 0, br: {} }; N.push(x); for (const y of v.split(' ').filter(Boolean)) verbinde(x, punkt(y)); return x; };
  const verbinde = (x, y) => { if (!y || x.v.has(y)) return; x.v.add(y); y.v.add(x); K.push({ a: x, b: y, z: 1 }); };
  { const z = PUNKTE.split('\n').map(x => x.split('|')); for (const [id, t, art, s] of z) dazu(id, t, art, s, ''); for (const [id, , , , v] of z) for (const y of v.split(' ').filter(Boolean)) verbinde(punkt(id.split('@')[0]), punkt(y)); }
  // Einen erledigten Auftrag ins Gedächtnis übernehmen. Rückgabe: der Punkt und ob er neu ist
  const merke = id => { const a = AUFTRAG[id]; if (!a) return null; const alt = punkt(a.neu[0]); if (alt) return { p: alt }; const p = dazu(...a.neu, true); if (D) platz(p); return { p, neu: true }; };
  // Kürzester Weg über echte Verbindungen, damit das Licht nie quer durch die Luft springt
  const weg = (a, b) => { const von = new Map([[a, null]]), offen = [a]; while (offen.length) { const x = offen.shift(); if (x === b) break; for (const y of x.v) if (!von.has(y) && (y === b || y.id !== 'p-lena')) { von.set(y, x); offen.push(y); } } if (!von.has(b)) return [b]; const l = []; for (let x = b; x && x !== a; x = von.get(x)) l.unshift(x); return l; };

  let D = null, ab = [], seh = null, umb = null, karte = null, licht = {}, frei = { l: 0, t: 0, w: 1, h: 1 }, ruhe = { w: 1, h: 1 }, cam = { x: 0, y: 0, z: 1, mx: 0, my: 0 }, soll = { x: 0, y: 0, z: 1 }, flug = null, spur = [], blick = null, wach = true, blende = false, alt = 0, handy = false, knapp = false, zeit = 0, acc = 0, dim = 0, malen = true, FA = {}, uhr = 0, folgt = '', echt = null, lauf = 0, wartet = null; const gefragt = new Set(), sterne = Array.from({ length: 80 }, (_, i) => [(i * .61803) % 1, (i * .7548777) % 1, .5 + (i * .37) % 1, i]);
  const neuLauf = () => { wartet?.(''); wartet = null; return ++lauf; }, kurz = id => A.von(id).name, sage = t => { V.avatar.redet('nova', V.S.set.voice); V.voice.say([['nova', t]]); };

  /* ---------- Anordnung ---------- */
  const mitte = w => { const c = WOLKEN[w], h = D.hoch; return [c[h ? 4 : 2] * ruhe.w / 2, c[h ? 5 : 3] * ruhe.h / 2]; };
  const lege = () => { // Punkte in ihre Wolken legen, dann sanft auseinanderschieben
    D.hoch = ruhe.h > ruhe.w * .92; D.eng = Math.max(25, Math.min(62, Math.sqrt(ruhe.w * ruhe.h / N.length) * (D.hoch ? .62 : .5)));
    for (const w in WOLKEN) { const [cx, cy] = mitte(w), breit = D.hoch ? 1 : 1.5; N.filter(x => x.w === w).sort((a, b) => b.v.size - a.v.size).forEach((x, i) => { const r = D.eng * .62 * weite(w) * Math.sqrt(i + .3), g = i * 2.4 + w.charCodeAt(0); x.x = cx + Math.cos(g) * r * breit; x.y = cy + Math.sin(g) * r; }); }
    for (let i = 0; i < 170; i++) schieb(N, i < 120 ? .02 : 0); for (const w in WOLKEN) rand(w);
  };
  const weite = w => w === 'k' ? D.hoch ? 1.25 : 1.5 : 1;
  const schieb = (l, zug) => {
    for (const a of l) { for (const b of N) { if (a === b) continue; const dx = a.x - b.x || .1, dy = a.y - b.y || .1, e = Math.hypot(dx, dy), m = a.w === b.w ? D.eng * weite(a.w) : D.eng * 1.35; if (e < m) { const k = (m - e) / e * .32; a.x += dx * k; a.y += dy * k; } } const [cx, cy] = mitte(a.w); a.x += (cx - a.x) * zug; a.y += (cy - a.y) * zug * 1.5; for (const b of a.v) if (b.w !== a.w) { a.x += (b.x - a.x) * zug * .03; a.y += (b.y - a.y) * zug * .03; } a.x = Math.max(-ruhe.w / 2 + 22, Math.min(ruhe.w / 2 - 22, a.x)); a.y = Math.max(-ruhe.h / 2 + 34, Math.min(ruhe.h / 2 - 14, a.y)); }
  };
  const rand = w => { const l = N.filter(x => x.w === w), xs = l.map(x => x.x), ys = l.map(x => x.y); D.wo[w].mx = (Math.min(...xs) + Math.max(...xs)) / 2; D.wo[w].my = (Math.min(...ys) + Math.max(...ys)) / 2; D.wo[w].r = Math.max(60, Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2); D.wo[w].oben = Math.min(...ys); };
  const platz = p => { const [cx, cy] = mitte(p.w), i = N.filter(x => x.w === p.w).length, g = i * 2.4; p.x = cx + Math.cos(g) * D.eng * 1.6; p.y = cy + Math.sin(g) * D.eng * 1.3; for (let k = 0; k < 90; k++) schieb([p], k < 60 ? .02 : 0); rand(p.w); };
  const ort = p => { const a = ruhig.matches ? 0 : handy ? 2.6 : 4; return [p.x + Math.sin(zeit * .42 + p.ph) * a, p.y + Math.cos(zeit * .35 + p.ph * 1.7) * a]; };
  const auf = (x, y) => [cam.mx + (x - cam.x) * cam.z, cam.my + (y - cam.y) * cam.z];

  // Freie Fläche ausmessen: zwischen Kopf, Fußleiste und offener Karte
  const masse = neu => {
    if (!D) return; const h = D.w.getBoundingClientRect(); if (!h.width) return; handy = h.width < 700; knapp = handy || h.height < 480; const kopf = D.top = Math.max(D.kopf.getBoundingClientRect().bottom, h.height < 480 ? 0 : document.getElementById('b-voice')?.getBoundingClientRect().bottom || 0) - h.top, fuss = h.bottom - D.unten.getBoundingClientRect().top; D.w.style.setProperty('--fuss', fuss + 'px');
    const tippt = document.activeElement === D.in && D.b === h.width && h.height < D.h; // die Bildschirmtastatur soll das Netz nicht umwerfen
    if (neu || !tippt && (D.b !== h.width || D.h !== h.height)) { D.b = h.width; D.h = h.height; D.dpr = Math.min(devicePixelRatio || 1, 2); for (const [x, f] of [['tief', .2], ['cv', D.dpr], ['ob', D.dpr]]) { D[x].width = D.b * f; D[x].height = D.h * f; } ruhe = { w: D.b - (handy ? 8 : 60), h: Math.max(180, D.h - kopf - (karte ? 200 : fuss) - (handy ? 50 : 56)) }; for (const w in WOLKEN) D.wo[w].hw = 0; lege(); }
    const r = karte && !handy ? D.b - D.karte.offsetLeft - (D.karte.classList.contains('gross') ? D.karte.offsetWidth / 2 : 0) : 0, u = karte && handy ? D.h - D.karte.offsetTop : fuss; frei = { x: (D.b - r) / 2, y: (kopf + D.h - u) / 2, w: D.b - r, h: Math.max(120, D.h - u - kopf) }; ziel(); malen = true;
  };
  // Wohin die Sicht schaut: auf die hervorgehobenen Punkte oder auf das ganze Netz
  const ziel = () => {
    const l = blick?.l; if (!l?.length) { const z = Math.min(1, frei.w / D.b, Math.max(.62, frei.h / (ruhe.h + 20))); soll = { x: 0, y: karte ? (handy ? -14 : -4) : 14, z }; return; }
    const xs = l.map(p => p.x), ys = l.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), z = Math.min((frei.w - (handy ? 130 : 220)) / Math.max(1, x1 - x0), (frei.h - (frei.h < 150 ? 46 : handy ? frei.h < 260 ? 60 : 90 : 150)) / Math.max(1, y1 - y0), blick.z || 1.9); soll = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + (handy ? 6 : 10) / z, z: Math.max(frei.h < 130 ? .26 : handy || frei.h < 150 ? .34 : .6, z) };
  };
  const schau = (l, o = {}) => { blick = l ? { l, ...o, set: new Set(o.hell || l) } : null; zeile(); };

  /* ---------- Malen ---------- */
  const farben = () => { const p = D.probe, f = x => { p.style.color = `var(--wi-${x})`; return getComputedStyle(p).color; }; D.lp = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lupe')) || 1; for (const x of N) x.br = {}; for (const id in licht) licht[id].bb = 0; FA = { linie: f('linie'), text: f('text'), saum: f('saum'), stern: f('stern'), gold: f('goldt'), nacht: f('nacht') !== 'rgb(255, 255, 255)' }; for (const w in WOLKEN) FA[w] = f(w); FA.schein = {}; malen = true; };
  // Weiche Scheine einmal vorzeichnen, dann nur noch kopieren
  const schein = f => FA.schein[f] ||= (() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 128; const g = x.createRadialGradient(64, 64, 0, 64, 64, 64), m = f.match(/[\d.]+/g) || [0, 0, 0], a = v => `rgba(${m[0]},${m[1]},${m[2]},${v})`; g.addColorStop(0, a(.95)); g.addColorStop(.18, a(.5)); g.addColorStop(.45, a(.16)); g.addColorStop(1, a(0)); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c; })();
  const hof = (c, f, x, y, r, a) => { if (a <= .01) return; c.globalAlpha = Math.min(1, a); c.drawImage(schein(f), x - r, y - r, r * 2, r * 2); };
  const rgb = h => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`;
  const bogen = (c, a, b, z = 1, s = 1) => { const mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * .09 * s, my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * .09 * s; c.moveTo(a[0], a[1]); if (z >= 1) return c.quadraticCurveTo(mx, my, b[0], b[1]); c.quadraticCurveTo(a[0] + (mx - a[0]) * z, a[1] + (my - a[1]) * z, ...aufBogen(a, b, z, s)); };
  const aufBogen = (a, b, t, s = 1) => { const mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * .09 * s, my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * .09 * s, u = 1 - t; return [u * u * a[0] + 2 * u * t * mx + t * t * b[0], u * u * a[1] + 2 * u * t * my + t * t * b[1]]; };
  const weich = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

  // Wo ein Licht wartet, das gerade nichts zu tun hat: Nova oben in der Mitte, die anderen am Rand ihrer Wolke
  const daheim = L => { if (L.id === 'nova') return [0, -ruhe.h * (D.hoch ? .4 : .36)]; if (L.ort) { const o = D.wo[L.ort]; return [o.mx, o.my + o.r * .4]; } const o = D.wo[L.heim]; return [o.mx + (o.mx < 0 ? -1 : 1) * (handy ? 20 : o.r + 30), o.my]; };

  const bewege = d => {
    const k = 1 - Math.exp(-d * 3.4), k2 = 1 - Math.exp(-d * 7); if (!D.ruht) zeit += Math.min(d, .1); cam.x += (soll.x - cam.x) * k; cam.y += (soll.y - cam.y) * k; cam.z += (soll.z - cam.z) * k; cam.mx += (frei.x - cam.mx) * k; cam.my += (frei.y - cam.my) * k;
    const eng = blick && blick.nur, dz = echt ? .93 : eng ? .8 : 0; wach = !!flug || Math.abs(soll.x - cam.x) + Math.abs(soll.y - cam.y) > .4 || Math.abs(soll.z - cam.z) > .002 || Math.abs(frei.x - cam.mx) + Math.abs(frei.y - cam.my) > .4 || Math.abs(dz - dim) > .01; dim += (dz - dim) * k2; for (const p of N) { const w = blick?.set.has(p) || p === D.hover || p === D.wahl ? 1 : 0; if (Math.abs(w - p.hell) > .02 || p.gr < 1 || p.welle > 0) wach = true; p.hell += (w - p.hell) * k2; if (p.gr < 1) p.gr = Math.min(1, p.gr + d / .9); if (p.welle > 0) p.welle = Math.max(0, p.welle - d / 2.6); } for (const e of K) if (e.z < 1) wach = true, e.z = Math.min(1, e.z + d / 1.3);
    if (flug) { // KIRAs goldener Funke läuft den Weg ab, Punkt für Punkt. Nach der Uhr, damit niemand auf einem langsamen Gerät warten muss
      const jetzt = performance.now(); flug.t += Math.min(.5, (jetzt - (flug.da || jetzt)) / 1000) / flug.je; flug.da = jetzt; while (flug && flug.t >= 1) { flug.t -= 1; flug.i++; const p = flug.l[flug.i]; if (p) { blick.set.add(p); p.welle = 1; if (flug.q.includes(p)) { V.sfx.tap(); D.sucht.lastChild.textContent = `Ich lese: ${p.t}`; } blick.l = [p]; ziel(); } if (flug.i >= flug.l.length - 1) { const f = flug.fertig; flug = null; f(); } }
    }
    for (const id in licht) { const L = licht[id], z = L.ziel ? ort(L.ziel) : daheim(L); if (L.u < 1) L.u = Math.min(1, L.u + d / 1.25); const t = weich(L.u), qx = (L.vx + z[0]) / 2 - (z[1] - L.vy) * .16, qy = (L.vy + z[1]) / 2 + (z[0] - L.vx) * .16, u = 1 - t; L.x = u * u * L.vx + 2 * u * t * qx + t * t * z[0]; L.y = u * u * L.vy + 2 * u * t * qy + t * t * z[1]; }
    if (folgt && licht[folgt] && blick) { blick.l = [licht[folgt]]; ziel(); soll.x *= .85; soll.y *= .85; }
  };

  const male = () => { if (wach || blende || malen || zeit - alt > .12 || zeit < alt) { alt = zeit; netz(); } lichter(); };
  const netz = () => {
    const c = D.cvx, dk = FA.nacht, sp = ruhig.matches ? 1 : 0, u = D.tiefx; c.setTransform(D.dpr, 0, 0, D.dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, D.b, D.h); u.setTransform(.2, 0, 0, .2, 0, 0); u.clearRect(0, 0, D.b, D.h);
    for (const w in WOLKEN) { const o = D.wo[w], [x, y] = auf(o.mx, o.my), r = o.r * 2.1 * cam.z; if (!dk) hof(u, 'rgb(255, 255, 255)', x, y, r * 1.2, .95); hof(u, FA[w], x, y, r, (dk ? .3 : .34) * (1 - dim * .55)); }
    c.fillStyle = FA.stern; for (const [x, y, g, i] of sterne) { c.globalAlpha = (dk ? .5 : .85) * (sp ? .7 : .45 + .4 * Math.sin(zeit * .7 + i)); const r = (dk ? .8 : 1.5) * g, sx = ((x * D.b - cam.x * .12 * g) % D.b + D.b) % D.b, sy = ((y * D.h - cam.y * .12 * g) % D.h + D.h) % D.h; c.beginPath(); c.arc(sx, sy, r, 0, 7); c.fill(); }
    // Verbindungen: an den Punkten kräftig, in der Mitte zart. Je Farbe ein Zug, das ist schnell. Danach die hellen
    const pos = new Map(N.map(p => [p, auf(...ort(p))])), zug = {}, in_ = (f, a) => (zug[f + a] ||= { p: new Path2D(), f, a }).p; c.lineCap = 'butt'; for (const e of K) { if (e.z < 1) continue; const q = pos.get(e.a), v = pos.get(e.b); if (e.a.w === e.b.w) bogen(in_(FA[e.a.w], .5), q, v); else { bogen(in_(FA.linie, dk ? .17 : .16), q, v); for (const [z, a] of [[.12, .4], [.24, .22], [.38, .13]]) { bogen(in_(FA[e.a.w], a), q, v, z); bogen(in_(FA[e.b.w], a), v, q, z, -1); } } } c.lineWidth = 1.3; for (const k in zug) { c.strokeStyle = zug[k].f; c.globalAlpha = zug[k].a * (1 - dim * .72); c.stroke(zug[k].p); } c.lineCap = 'round';
    for (const e of K) { const h = blick && !blick.weg ? Math.min(e.a.hell, e.b.hell) : D.hover && (e.a === D.hover || e.b === D.hover) ? D.hover.hell : 0; if (h > .05 && !echt || e.z < 1) { c.globalAlpha = e.z < 1 ? .95 : h * .8; c.strokeStyle = e.z < 1 ? FA.gold : FA.linie; c.lineWidth = e.z < 1 ? 2.4 : 1.8; c.beginPath(); bogen(c, pos.get(e.a), pos.get(e.b), e.z); c.stroke(); } }
    // Wo ein KI-Kollege schon war: sein Weg in seiner Farbe
    if (!echt) for (const id in licht) { const L = licht[id]; if (L.war.length < 2) continue; c.strokeStyle = L.farbe; c.globalAlpha = .75 * (1 - dim * (folgt === id ? 0 : .85)); c.lineWidth = 2; c.beginPath(); for (let i = 1; i < L.war.length; i++) bogen(c, pos.get(L.war[i - 1]), pos.get(L.war[i])); c.stroke(); }
    if (blick?.weg) { const l = blick.weg, bis = flug ? flug.i : l.length - 1; c.strokeStyle = FA.gold; for (const [b, a] of [[7, .22], [2.6, 1]]) { c.lineWidth = b; c.globalAlpha = a; c.beginPath(); for (let i = 1; i <= bis; i++) bogen(c, pos.get(l[i - 1]), pos.get(l[i])); if (flug && l[bis + 1]) bogen(c, pos.get(l[bis]), pos.get(l[bis + 1]), weich(Math.max(0, flug.t))); c.stroke(); }
      if (flug) { const q = l[bis + 1] ? aufBogen(pos.get(l[bis]), pos.get(l[bis + 1]), weich(Math.max(0, flug.t))) : pos.get(l[bis]); spur.push([(q[0] - cam.mx) / cam.z + cam.x, (q[1] - cam.my) / cam.z + cam.y]); if (spur.length > 9) spur.shift(); spur.forEach((s, i) => hof(c, FA.gold, ...auf(...s), 6 + i * 2.6, i / 12)); hof(c, 'rgb(255, 255, 255)', ...q, 12, 1); } }
    // Punkte
    const add = dk ? 'lighter' : 'source-over'; c.globalCompositeOperation = add; for (const p of N) { const q = pos.get(p), g = gross(p), l = 1 - dim * (1 - p.hell); if (q[0] < -80 || q[0] > D.b + 80 || q[1] < -80 || q[1] > D.h + 80) continue; hof(c, p.neu ? FA.gold : FA[p.w], ...q, g * (4.2 + p.hell * 2), (dk ? .62 : .5) * l * (sp ? 1 : .86 + .14 * Math.sin(zeit * 1.1 + p.ph))); } c.globalCompositeOperation = 'source-over';
    for (const p of N) { const q = pos.get(p), g = gross(p), l = 1 - dim * (1 - p.hell) * .86; c.globalAlpha = l; c.fillStyle = FA[p.w]; c.beginPath(); c.arc(...q, g, 0, 7); c.fill(); c.globalAlpha = l * (dk ? .85 : .55); c.fillStyle = '#fff'; c.beginPath(); c.arc(q[0] - g * .22, q[1] - g * .25, g * .42, 0, 7); c.fill(); if (p.neu) { c.globalAlpha = l; c.strokeStyle = FA.gold; c.lineWidth = 2; c.beginPath(); c.arc(...q, g + 3.5, 0, 7); c.stroke(); } if (p.welle > 0) for (const v of [0, .22]) { const w = 1 - p.welle - v; if (w < 0) continue; c.globalAlpha = (1 - w) * .8; c.strokeStyle = FA.gold; c.lineWidth = 2; c.beginPath(); c.arc(...q, g + w * 46, 0, 7); c.stroke(); } }
    if (echt) for (const p of echt) { const q = p.q = auf(...ort(p)), g = 6.5; hof(c, FA.gold, ...q, 26, .7); c.globalAlpha = 1; c.fillStyle = FA.gold; c.save(); c.translate(...q); c.rotate(.785); c.fillRect(-g, -g, g * 2, g * 2); c.fillStyle = '#fff'; c.fillRect(-g * .45, -g * .45, g * .9, g * .9); c.restore(); }
    schilder(c, pos);
  };
  const gross = p => (handy ? 4.2 : 5.6) * (.82 + Math.min(.9, p.v.size * .085)) * (.8 + cam.z * .2) * (1 + p.hell * .35) * (p.gr < 1 ? weich(p.gr) * (1 + Math.sin(p.gr * 3.14) * .8) : 1);

  // Die Lichter der KI-Kollegen sind echte Elemente. Hier bekommen sie Platz, Schein und den Strom der gelesenen Punkte
  const an = L => L.u < 1 ? 0 : 1;
  const breit = o => (o.hw ||= o.b.firstChild.offsetWidth / 2) || 50; // halbe Breite eines Gebietsnamens
  const lichter = () => {
    const c = D.obx, sp = ruhig.matches ? 1 : 0, wg = blick?.weg; c.setTransform(D.dpr, 0, 0, D.dpr, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, D.b, D.h); c.lineCap = 'round';
    if (!sp && !flug && wg?.length > 1) { const s = (zeit * .55) % (wg.length - 1), i = s | 0; hof(c, FA.gold, ...aufBogen(auf(...ort(wg[i])), auf(...ort(wg[i + 1])), s - i), 14, .9); }
    const r = handy ? 30 : 40, l = Object.values(licht).map((L, i) => { const [x, y] = auf(L.x, L.y), w = i * 1.2566 - 1.2 + (sp ? 0 : Math.sin(zeit * .3 + i) * .22), an = L.ziel ? weich(L.u) : .25; return { L, i, x, y, px: x + Math.cos(w) * r * an, py: y + Math.sin(w) * r * an }; });
    for (const { L } of l) if (!L.bb) { const e = L.text.parentNode; L.bb = e.offsetWidth; L.hh = e.offsetHeight; }
    for (const a of l) { let s = 0; for (const w in WOLKEN) { const o = D.wo[w], m = !o.weg && o.s?.match(/-?[\d.]+/g); if (!m || Math.abs(a.px - m[0]) > Math.max(handy ? 66 : 80, a.L.bb / 2 + 54)) continue; const v = m[1] - a.py, h = knapp || a.L.b.dataset.st === 'idle' ? 58 : 90; if (v > -40 && v < h) s = v > h / 2 - 20 + (a.L.schub < 0 ? -10 : 10) ? v - h : v + 40; } a.L.schub += (s * an(a.L) - a.L.schub) * (ruhig.matches ? 1 : .1); a.py += a.L.schub; }
    const schildchen = Object.values(D.wo).filter(o => !o.weg && o.s).map(o => [...o.s.match(/-?[\d.]+/g).slice(0, 2).map(Number), breit(o)]), o0 = frei.y - frei.h / 2 + 30, u0 = frei.y + frei.h / 2 - (handy ? 28 : 34), my = handy ? 68 : 96; // Abstand halten, damit jeder Name lesbar bleibt
    for (let n = 0; n < 20; n++) for (const a of l) { for (const b of l) { if (a === b) continue; const dx = a.px - b.px || a.i - b.i, dy = a.py - b.py || .5, mx = Math.max(54, (a.L.bb + b.L.bb) / 2 + 8), e = ((dx / mx) ** 4 + (dy / my) ** 4) ** .25; if (e < 1) { const k = (1 - e) / Math.max(e, .15) * .4; a.px += dx * k; a.py += dy * k; } } const h = Math.max(30, a.L.bb / 2 + 8); a.px = Math.max(h, Math.min(D.b - h, a.px)); a.py = Math.max(o0, Math.min(u0 - a.L.hh, a.py)); }
    // Zuletzt haben die Namen Vorrang: Jedes Licht samt Schild rückt auf dem kürzesten Weg von Gebietsnamen und anderen Lichtern weg, weich und ohne Hin und Her
    for (const a of l) { a.bx = a.px; a.by = a.py; a.hb = Math.max(26, a.L.bb / 2) + 3; }
    const halt = a => { a.px = Math.max(a.hb + 3, Math.min(D.b - a.hb - 3, a.px)); a.py = Math.max(o0, Math.min(u0 - a.L.hh, a.py)); };
    for (let n = 0; n < 24; n++) for (const a of l) {
      for (const b of l) { if (a.i >= b.i) continue; const dx = a.px - b.px || .1, dy = a.py - b.py || .1, ox = a.hb + b.hb - Math.abs(dx), oy = 56 + a.L.hh - Math.abs(dy); if (ox <= 0 || oy <= 0) continue; if (ox < oy) { a.px += Math.sign(dx) * ox * .3; b.px -= Math.sign(dx) * ox * .3; } else { a.py += Math.sign(dy) * oy * .3; b.py -= Math.sign(dy) * oy * .3; } halt(b); }
      for (const m of schildchen) { const dx = a.px - m[0], ox = a.hb + m[2] - Math.abs(dx), auf = a.py + 32 + a.L.hh - (m[1] - 12), ab = m[1] + 12 - (a.py - 27); if (ox <= 0 || auf <= 0 || ab <= 0) continue; const hoch = a.py - auf > o0 && (auf + (a.L.ry > 2 ? 24 : 0) < ab + (a.L.ry < -2 ? 24 : 0) || a.py + ab > u0 - a.L.hh); if (ox < Math.min(auf, ab)) a.px += (Math.sign(dx) || 1) * ox * .5; else a.py += (hoch ? -auf : ab) * .5; } halt(a);
    }
    // Liegt ein Finger auf der Fläche, bleibt jedes Licht an seinem Ort, auch wenn sein Kollege weiterarbeitet. Danach gleitet es dorthin, wo es sein soll
    for (const a of l) { const { L } = a; if (D.ruht) L.fest ||= [(L.px - cam.mx) / cam.z + cam.x, (L.py - cam.my) / cam.z + cam.y]; else if (L.fest) { const [x, y] = auf(...L.fest); L.rx = x - a.bx; L.ry = y - a.by; L.fest = null; } }
    for (const a of l) { const { L } = a, t = ruhig.matches || !L.da ? 1 : 1 - Math.exp((L.zt - zeit) * 7); L.da = true; L.zt = zeit; a.px = a.bx + (L.rx += (a.px - a.bx - L.rx) * t); a.py = a.by + (L.ry += (a.py - a.by - L.ry) * t); if (L.fest) [a.px, a.py] = auf(...L.fest); }
    const ruht = !!(echt || blick?.nur && !folgt || handy && karte && !blick); for (const a of l) {
      const { L } = a, st = L.b.dataset.st, still = blick?.licht !== L.id && !!(ruht || folgt && folgt !== L.id); if (!still) { hof(c, L.farbe, a.px, a.py, handy ? 46 : 70, .6); if (st === 'fragt') for (const v of [0, .5]) { const w = sp ? .4 : (zeit * .8 + v) % 1; c.globalAlpha = (1 - w) * .9; c.strokeStyle = FA.gold; c.lineWidth = 2.5; c.beginPath(); c.arc(a.px, a.py, 22 + w * 30, 0, 7); c.stroke(); }
        if (L.ziel && L.u > .8) { c.strokeStyle = L.farbe; c.globalAlpha = .55; c.lineWidth = 1.5; c.beginPath(); c.moveTo(a.px, a.py); c.lineTo(a.x, a.y); c.stroke(); c.globalAlpha = .9; c.lineWidth = 2; c.beginPath(); c.arc(a.x, a.y, gross(L.ziel) + 5, 0, 7); c.stroke(); if (st === 'arbeitet' && !sp) for (let i = 0; i < 3; i++) { let t = (zeit * .9 + i / 3) % 1; if (L.schreibt) t = 1 - t; hof(c, L.farbe, a.x + (a.px - a.x) * t, a.y + (a.py - a.y) * t, 7, .95); } } }
      if (L.still !== still) { L.still = still; L.b.classList.toggle('still', still); } const s = `translate(${a.px.toFixed(1)}px,${a.py.toFixed(1)}px)`; if (s !== L.s) L.b.style.transform = L.s = s; a.L.px = a.px; a.L.py = a.py; }
    for (const w in WOLKEN) { const o = D.wo[w], [x, y] = auf(o.mx, o.oben), s = `translate(${Math.max(breit(o), Math.min(D.b - breit(o), x)).toFixed(1)}px,${(y - 15 - 10 * cam.z).toFixed(1)}px)`, weg = y - 40 - 10 * cam.z < D.top - 16 || !echt && !!(knapp && (karte || frei.h < 170 * D.lp) || blick?.nur && (handy || y < o0 + 24 || ![...blick.set].some(p => p.w === w))); if (s !== o.s) o.b.style.transform = o.s = s; if (weg !== o.weg) { o.weg = weg; o.b.classList.toggle('weg', weg); } }
  };

  // Schilder: das Wichtigste zuerst, was sich überdeckt, bleibt weg. Was schon zu sehen ist, hat Vorrang, sonst flackert es
  const schilder = (c, pos) => {
    const voll = [], hatPlatz = (x, y, w, h, p) => y > D.top && !voll.some(v => v[4] !== p && x < v[0] + v[2] && x + w > v[0] && y < v[1] + v[3] && y + h > v[1]), nummer = blick?.nr || [], an = new Set(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    if (!blick?.nur && !echt) for (const id in licht) { const L = licht[id], b = L.bb || 60; voll.push([L.px - 26, L.py - 26, 52, 52], [L.px - b / 2 - 2, L.py + (handy ? 20 : 25), b + 4, (L.hh || 24) + 4]); } for (const w in WOLKEN) { const o = D.wo[w], m = !o.weg && o.s?.match(/-?[\d.]+/g); if (m) voll.push([m[0] - 50, m[1] - 18, 100, 34]); }
    for (const p of nummer) if (blick.set.has(p)) { const [x, y] = pos.get(p); voll.push([x - 12, y - 12, 24, 24, p]); }
    const alle = (echt || N).map(p => { const h = p === D.hover || p === D.wahl, q = blick?.set.has(p) ? nummer.indexOf(p) : -1; return [p, q >= 0 ? 9 : h ? 8 : p.welle > 0 ? 7 : blick?.set.has(p) && !folgt ? 6 : p.neu ? 3 : p.w === 'k' ? 2 + p.v.size / 30 : 1]; }).filter(([p, r]) => echt ? cam.z > 1.3 || r > 7 : r >= 6 || !(blick?.nur) && (cam.z > 1.35 || !knapp && r >= 2 || cam.z > .8 && r > 2.1)).filter(([, r]) => !karte || frei.h > 150 || r === 8).sort((a, b) => b[1] - a[1] + (b[0].schild > .5) * .6 - (a[0].schild > .5) * .6);
    const unten = frei.y + frei.h / 2 - 12; let viel = 0; // am Handy höchstens vier Nachbarn mit Namen, alle stehen in der Karte
    for (const [p, r] of alle) { const f = r >= 6 ? `600 ${15 * D.lp}px ${D.f}` : `500 ${15 * D.lp}px ${D.f}`; p.br[f] ||= (c.font = f, c.measureText(kuerze(p.t)).width); const w = p.br[f], [x0, y0] = echt ? p.q : pos.get(p), i = p.schild > .5 ? 3 : -3, g = gross(p) + 13 + (nummer.includes(p) ? 5 : 0), b = x0 < frei.w ? frei.w : D.b;
      // Wichtige Namen weichen aus: unter den Punkt, darüber, rechts, links. Die gefundene Seite bleibt, solange der Name zu sehen ist
      const seite = n => { const dx = [0, 0, 1, -1][n] * (w / 2 + g), x = Math.max(w / 2 + 8, Math.min(b - w / 2 - 8, x0 + dx)), y = y0 + [g, -g, 0, 0][n]; return { n, x, y, ok: y < unten && (n < 2 || Math.abs(x - x0 - dx) < 4) && (!n || y > frei.y - frei.h / 2 + 12) && hatPlatz(x - w / 2 - 4 + i, y - 10 + i, w + 8 - i * 2, 20 - i * 2, p) }; };
      let o = seite(p.schild > .05 && p.seite || 0); if (!o.ok && r >= 6) o = [0, 1, 2, 3].map(seite).find(o => o.ok) || (r > 8 ? seite(0) : o); if (!o.ok && r < 9 || handy && r === 6 && !nummer.length && ++viel > 4) continue; const { x, y } = o; p.seite = o.n; voll.push([x - w / 2 - 4, y - 10, w + 8, 20]); an.add(p); p.ort = [x, y, f]; }
    blende = false; for (const p of echt || N) { if (Math.abs((an.has(p) ? 1 : 0) - p.schild) > .04) blende = true; p.schild += ((an.has(p) ? 1 : 0) - p.schild) * (ruhig.matches ? 1 : .22); if (p.schild < .03 || !p.ort) continue; const [x, y, f] = p.ort; c.font = f; c.globalAlpha = p.schild; c.lineWidth = 4; c.strokeStyle = FA.saum; c.strokeText(kuerze(p.t), x, y); c.fillStyle = FA.text; c.fillText(kuerze(p.t), x, y); }
    nummer.forEach((p, i) => { if (!blick.set.has(p)) return; const [x, y] = pos.get(p); c.globalAlpha = 1; c.fillStyle = '#ffae00'; c.beginPath(); c.arc(x, y, 12, 0, 7); c.fill(); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke(); c.fillStyle = '#231500'; c.font = `700 15px ${D.f}`; c.fillText(i + 1, x, y + .5); });
  };
  const kuerze = t => t.length > 30 ? t.slice(0, 28).trimEnd() + ' …' : t;

  /* ---------- KI-Kollegen: Lichter, Leiste, Fragen ---------- */
  const schild = (L, t) => { if (L.text.textContent !== t) { L.text.textContent = t; L.bb = 0; } };
  const los = (L, z) => { L.vx = L.x; L.vy = L.y; L.u = 0; L.ziel = z; };
  const schick = l => { const L = licht[l.wer], w = AUFTRAG[l.r.id]?.weg; if (!L || !w) return; const kn = w[Math.min(l.schritt, w.length - 1)], z = punkt(kn) || null, vor = L.ort, s = V.tours[l.r.fn].steps[l.schritt]; L.schreibt = s?.do === 'type' && l.phase === 'tut'; if (L.nr !== l.nr) { L.nr = l.nr; L.war = []; } L.ort = z ? '' : kn; if (z && L.war.at(-1) !== z) L.war.push(z); if (L.ziel !== z || L.ort !== vor) los(L, z); schild(L, l.phase === 'fragt' ? 'wartet auf dich' : L.schreibt ? 'schreibt gerade' : z ? `liest: ${z.t}` : 'legt etwas Neues an'); };
  const heim = id => { const L = licht[id]; L.nr = 0; L.war = []; schild(L, 'hat gerade Zeit'); if (L.ziel || L.ort) { L.ort = ''; los(L, null); } };
  const team = () => { for (const k of V.kollegen) { const st = A.stand(k.id), L = licht[k.id], b = D.k[k.id]; if (L.b.dataset.st !== st) L.bb = 0; L.b.dataset.st = b.dataset.st = st; b.setAttribute('aria-pressed', karte?.art === 'kollege' && karte.id === k.id); b.setAttribute('aria-label', `${k.name}: ${{ fragt: 'wartet auf dein Ja', fertig: 'fertig', pause: 'angehalten', idle: 'hat Zeit' }[st] || A.lauf(k.id)?.r.titel || ''}`); } };
  // Fragt ein KI-Kollege wegen deines Auftrags, geht seine Karte auf, dort steht alles. Bei allen anderen Fragen reicht die Zeile „Kiwi wartet auf dein Ja“
  const fragen = () => { const l = A.fragen().find(l => l.vonDir); if (l && !karte && !flug && document.activeElement !== D.in) zeigKollege(l.wer); };
  // Über dem Feld steht immer nur eine Zeile: Suche, Neues oder Beispiele. Links neben KIRA geht es zurück
  const zeile = () => { D.chips.hidden = !!karte || !D.sucht.hidden || !D.neu.hidden; D.links.hidden = !(karte ? handy : blick || D.weit) || !!flug; D.links.lastChild.textContent = karte ? 'Schließen' : 'Alles zeigen'; D.links.firstChild.replaceWith(ic(karte ? 'close' : 'suche')); masse(); };
  const melde = (t, f) => { if (karte || flug) return; D.neu.replaceChildren(ic('spark'), el('span', '', t)); D.neu.onclick = f; D.neu.hidden = false; zeile(); clearTimeout(uhr); uhr = setTimeout(() => { if (D) { D.neu.hidden = true; zeile(); } }, 9000); };
  const lerne = l => { // fertig: ein neuer Punkt entsteht und verbindet sich
    const L = licht[l.wer]; if (l.ohne) { schild(L, 'hat aufgehört'); return; } const r = merke(l.r.id); if (!r) return; const { p, neu } = r; if (neu) { p.gr = .01; for (const e of K) if (e.a === p || e.b === p) e.z = .01; } p.welle = 1; L.war.push(p); L.ort = ''; los(L, p); schild(L, `neu: ${p.t}`); melde(`${neu ? 'Neu' : 'Aufgefrischt'}: ${p.t}`, () => { V.sfx.tap(); zeigPunkt(p); }); V.sfx.pop();
  };

  /* ---------- Karten: Antwort, Punkt, KI-Kollege, eigenes Macro ---------- */
  const oeffne = (art, id, name, bauen) => {
    if (karte?.art === 'echt' && art !== 'echt') echt = null; karte?.schirm?.weg(); karte?.seh?.disconnect(); neuLauf(); const war = karte; karte = { art, id }; const x = btn('', 'wi-x', () => { V.sfx.tap(); zu(); }), b = el('div', 'wi-kb'); x.append(ic('close')); x.setAttribute('aria-label', 'Schließen'); D.karte.className = 'wi-karte ' + (art === 'echt' ? 'eigen' : art); D.karte.dataset.frage = ''; D.karte.removeAttribute('data-gut'); D.karte.setAttribute('aria-label', name); D.karte.replaceChildren(x, b); bauen(b); D.karte.hidden = false; if (!war || war.id !== id) D.karte.scrollTop = 0; D.w.classList.add('offen'); D.w.classList.remove('gross'); D.neu.hidden = true; team(); if (!war || war.art !== art || war.id !== id) { D.karte.style.animation = 'none'; void D.karte.offsetWidth; D.karte.style.animation = ''; } feldText(); D.warten.neu(); zeile();
  };
  const zu = () => { D.weit = false; if (!karte) return schau(null); const drin = D.karte.contains(document.activeElement); karte.schirm?.weg(); karte.seh?.disconnect(); karte = null; echt = null; folgt = ''; flug = null; neuLauf(); D.wahl = null; D.karte.hidden = true; D.karte.replaceChildren(); D.w.classList.remove('offen', 'gross'); team(); schau(null); feldText(); D.warten.neu(); if (drin) D.netz.focus({ preventScroll: true }); };
  const feldText = () => { D.in.placeholder = karte?.art === 'kollege' ? `Was soll ${kurz(karte.id)} tun?` : 'Frag deine Firma etwas'; D.in.setAttribute('aria-label', D.in.placeholder); };
  const marke = (p, g) => { const i = el('span', 'wi-m' + (g ? ' gross' : '')); i.style.setProperty('--c', `var(--wi-${p.w})`); i.append(ic(bild(p))); return i; };
  const inMacro = (haus, c = 'btn alt') => btn('In Macro ansehen', c, () => { V.sfx.tap(); V.stage.frei(haus); });

  // Aus jeder Karte geht ein Auftrag hervor. Ist er schon erledigt oder in Arbeit, steht das da
  const angebot = (id, satz) => {
    const r = A.rezept(id), w = el('div', 'wi-soll'), t = el('div'), mal = eben => { const lf = A.alle().find(l => l.r.id === id && l.phase !== 'fertig'), dran = lf || A.schlange().some(x => x.r.id === id), wer = lf?.wer || r.wer, k = el('div', 'wi-sk'); t.replaceChildren();
      if (dran) { t.append(el('b', '', lf ? eben ? `${kurz(wer)} legt los.` : `${kurz(wer)} ist schon dabei.` : `${kurz(wer)} macht das gleich danach.`)); k.append(btn('Zuschauen', 'btn alt', () => { V.sfx.tap(); zeigKollege(wer); })); } else if (da(id)) { t.append(el('b', '', `${kurz(wer)} hat das schon erledigt.`)); k.append(btn('Ansehen', 'btn alt', () => { V.sfx.tap(); zeigPunkt(punkt(n(id))); })); } else { t.append(el('b', '', satz)); k.append(btn(`Ja, ${kurz(r.wer)} soll das machen`, 'btn', () => { V.sfx.start(); V.sfx.ok(); A.gib(id); if (blick) blick.licht = (A.alle().find(l => l.r.id === id) || r).wer; mal(true); })); } t.append(k); };
    mal(); karte.mal = mal; w.append(V.avatar.bau(r.wer, { vor: 'licht', stand: 'idle' }), t); return w;
  };

  // laut: das Netz liest selbst vor. Kommt die Frage über die KIRA-Taste, spricht KIRA. Rückgabe: die Antwort, sobald sie dasteht
  const frag = (f, text, laut = true) => {
    V.sfx.start(); gefragt.add(f); const neu = f.neu && da(f.neu[0]) ? f.neu : null, a = neu ? neu[1] : f.a, ql = neu ? neu[2] : f.q, q = ql.map(x => punkt(x[0])), dann = neu ? neu[3] : f.dann; if (karte) zu(); folgt = ''; const l = [q[0]]; for (let i = 1; i < q.length; i++) l.push(...weg(l.at(-1), q[i])); D.sucht.hidden = false; D.sucht.lastChild.textContent = `Ich lese: ${q[0].t}`; D.neu.hidden = true; D.in.value = text || f.f;
    schau([q[0]], { weg: l, nr: q, nur: true, hell: [q[0]], z: handy ? 1.8 : 1.5 }); q[0].welle = 1; const nr = neuLauf(), bald = new Promise(ja => { wartet = ja; }), fertig = () => { if (!D || nr !== lauf) return; const ja = wartet; wartet = null; D.sucht.hidden = true; malChips(); D.in.value = ''; for (const p of l) blick.set.add(p); blick.l = l; blick.z = 1.7; antwort(f, a, ql, dann, laut); blick.weg = l; ja?.(a); };
    if (ruhig.matches) { fertig(); return bald; } spur = []; flug = { l, q, i: -1, t: .1, je: Math.min(.62, 3.1 / l.length), fertig }; blick.weg = [q[0], ...l.slice(1)]; flug.i = 0; flug.t = -.6; zeile();
    if (l.length < 2) { flug = null; setTimeout(fertig, 900); } return bald;
  };
  const antwort = (f, a, ql, dann, laut) => {
    V.sfx.ok(); const b0 = blick; oeffne('antwort', f.f, 'Antwort', b => {
      const t = el('p', 'wi-a', a.replace(/(\d) (?=\p{L})/gu, '$1\u00a0')), o = el('ol', 'wi-q'); t.setAttribute('aria-live', 'polite'); b.append(el('p', 'wi-kick', f.f), t, el('h3', '', 'Woher ich das weiß'), o);
      ql.forEach(([id, beleg, stelle], i) => { const p = punkt(id), li = el('li'), k = stelle ? btn('', 'wi-qz', () => { V.sfx.tap(); zeigBeleg(p, beleg, stelle); }) : el('div', 'wi-qz'), x = el('span', 'wi-qt'); x.append(el('b', '', p.t), el('small', '', beleg)); k.append(el('i', 'wi-nr', i + 1), x); if (stelle) { k.append(ic('pfeil')); k.setAttribute('aria-label', `Quelle ${i + 1}: ${p.t}. ${beleg}. Stelle ansehen`); } k.onpointerenter = k.onfocus = () => { D.wahl = p; p.welle = .9; malen = true; }; k.onpointerleave = k.onblur = () => { if (D) D.wahl = null; malen = true; }; li.append(k); o.append(li); }); b.append(angebot(...dann));
    }); blick = b0; ziel(); if (laut) sage(a);
  };
  // Eine Quelle öffnet dasselbe Blatt wie ein Ergebnis (A.ergebnis): das Bild aus Macro, die genannte Stelle umrandet
  const zeigBeleg = (p, beleg, stelle) => {
    const [bild, ...m] = stelle.split(' '), [x, y, b, h] = m.map(Number);
    U.open('ergebnis', '#ffae00', k => {
      const r = el('div', 'eg-b'), im = el('img'), t = el('div', 'wi-stelle'), ring = el('i'); im.alt = `Macro: ${beleg}`; r.tabIndex = 0; r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Bildschirm, lässt sich schieben'); Object.assign(ring.style, { left: x * 100 + '%', top: y * 100 + '%', width: b * 100 + '%', height: h * 100 + '%' }); t.append(im, ring); r.append(t); k.append(el('p', 'eg-s', beleg), el('h3', '', 'So steht es in Macro'), r);
      V.bild(bild).then(u => { if (!u) return r.remove(); im.onload = () => { const w = im.clientWidth, o = im.clientHeight; r.scrollLeft = Math.min(x * w - 14, (x + b / 2) * w - r.clientWidth / 2); /* passt die Stelle nicht ganz hinein, zählt ihr Anfang */ r.scrollTop = (y + h / 2) * o - r.clientHeight / 2; }; im.src = u; });
    }, { title: p.t, sub: p.art, foot: f => f.append(btn('In Macro weiterarbeiten', 'btn alt', () => { U.close(); V.stage.frei(p.haus); })) });
  };
  const nichts = (t, text, r) => { const w = t.toLowerCase(), l = [...FRAGEN].sort((a, b) => b.s[0].test(w) - a.s[0].test(w) || gefragt.has(a) - gefragt.has(b)).slice(0, 3); schau(null); oeffne('nichts', t, 'Keine Antwort', b => { const c = el('div', 'wi-liste'); b.append(el('p', 'wi-kick', t), el('p', 'wi-a', 'Dazu steht nichts im Gedächtnis.'), el('p', 'wi-s', text || 'Ich rate nicht. Das hier kann ich dir sicher sagen:')); for (const f of l) c.append(btn(f.f, 'chip', () => frag(f))); b.append(c); if (r) b.append(angebot(r.id, `Oder meinst du das: ${r.titel}?`)); }); sage('Dazu steht nichts im Gedächtnis.'); };

  const zeigPunkt = p => {
    folgt = ''; D.wahl = p; const nb = [...p.v]; oeffne('punkt', p.id, p.t, b => {
      const k = el('div', 'wi-kopfz'), x = el('div'), v = el('div', 'wi-verb'), m = el('div', 'wi-kn'); x.append(el('h2', '', p.t), el('p', '', p.art)); k.append(marke(p, 1), x); b.append(k, el('p', 'wi-s', p.s)); if (nb.length) { b.append(el('h3', '', 'Hängt zusammen mit'), v); for (const y of nb.sort((a, c) => c.v.size - a.v.size).slice(0, 7)) { const z = btn('', 'wi-v', () => { V.sfx.tap(); zeigPunkt(y); }); z.append(marke(y), el('span', '', y.t)); v.append(z); } }
      const r = !p.neu && V.auftraege.find(r => V.tours[r.fn] && AUFTRAG[r.id]?.weg[0] === p.id); if (r) b.append(angebot(r.id, `${kurz(r.wer)} kann das: ${r.titel}`)); m.append(inMacro(p.haus)); b.append(m);
    }); schau([p, ...nb], { nur: true, z: 1.8 });
  };
  const zeigKollege = (id, text, ich) => {
    folgt = id; D.wahl = null; blick = { l: [licht[id]], z: 1.45, nur: true, set: new Set(licht[id].war) }; const b0 = blick; if (karte?.art === 'kollege' && karte.id === id && !text) return kollegeNeu(); oeffne('kollege', id, kurz(id), b => {
      const k = el('div', 'wi-kopfz'), x = el('div'), kn = el('div', 'wi-kn'), g = btn('', 'wi-schirm', () => { V.sfx.tap(); const an = D.karte.classList.toggle('gross'); D.w.classList.toggle('gross', an); g.setAttribute('aria-label', an ? 'Kleiner zeigen' : `Bildschirm von ${kurz(id)} groß ansehen`); schirm(); masse(); }), E = karte; g.setAttribute('aria-label', `Bildschirm von ${kurz(id)} groß ansehen`); E.fk = A.frage(id); E.fk.el.hidden = !E.fk.art; E.macht = el('p'); x.append(el('h2', '', kurz(id)), E.macht); k.append(V.avatar.bau(id, { vor: 'licht' }), x); E.seh = new MutationObserver(() => kollegeNeu()); E.seh.observe(E.fk.el, { attributes: true, attributeFilter: ['data-art', 'hidden'] });
      const lupe = { lupe: true, name: false }, schirm = () => { lupe.lupe = handy || !D.karte.classList.contains('gross') || 1; E.schirm.neu(); }; E.schirm = A.schirm(id, lupe); g.append(E.schirm.el, ic('screen')); E.g = g; E.titel = el('h3'); E.satz = el('p', 'wi-s'); E.satz.setAttribute('aria-live', 'polite'); E.punkte = el('div', 'wi-punkte'); E.pause = btn('', 'btn alt', () => { V.sfx.tap(); A.pause(id); }); E.selbst = btn('Selbst machen', 'btn alt', () => A.uebernimm(id)); E.gut = [btn('Fertig', 'btn alt', () => { V.sfx.tap(); A.raeum(id); }), btn('Ergebnis ansehen', 'btn', () => { V.sfx.tap(); A.ergebnis(id); })]; kn.append(E.pause, E.selbst, ...E.gut); E.kn = kn; const zl = el('div', 'wi-zl'); zl.append(E.punkte, ...(V.zeit?.knopf ? [V.zeit.knopf({ filter: id, klasse: 'wi-zeit' })] : [])); E.liste = el('div', 'wi-liste');
      b.append(k, E.fk.el); if (ich) b.append(el('p', 'wi-ich', ich)); if (text) { const p = el('p', 'wi-sagt', text); p.setAttribute('aria-live', 'polite'); b.append(p); } b.append(g, E.titel, E.satz, zl, kn, E.liste);
    }); blick = b0; kollegeNeu(); masse();
  };
  const kollegeNeu = () => {
    const E = karte; if (E?.art !== 'kollege') return; const id = E.id, l = A.lauf(id), st = A.stand(id), k = A.von(id), fr = E.fk.art; D.karte.dataset.frage = fr; E.macht.textContent = fr === 'fragt' ? 'fragt dich' : k.macht; if (blick) blick.set = new Set(licht[id].war); E.g.hidden = !l; E.titel.textContent = l ? l.r.titel : `${k.name} hat gerade Zeit`; E.satz.textContent = l ? l.satz : k.satz; E.punkte.replaceChildren(...(l ? Array.from({ length: l.von }, (_, i) => el('i', i < l.schritt ? 'da' : i === l.schritt && st !== 'fertig' ? 'jetzt' : '')) : [])); const gut = st === 'fertig' && !l.ohne; E.kn.hidden = !l || st === 'fertig' && !gut; E.pause.hidden = E.selbst.hidden = gut; for (const b of E.gut) b.hidden = !gut; D.karte.toggleAttribute('data-gut', gut && !fr); E.pause.textContent = l?.pause ? 'Weitermachen' : 'Anhalten';
    const zeig = (!l || st === 'fertig') && !fr; if (E.liste.dataset.an !== String(zeig)) { E.liste.dataset.an = zeig; E.liste.replaceChildren(...(zeig ? [el('h3', '', `Das kann ${k.name} gleich machen`), ...A.vorschlaege(id).map(r => btn(r.bitte, 'chip', () => { V.sfx.start(); V.sfx.ok(); const g = A.gib(r, id); if (g) zeigKollege(id); }))] : [])); }
  };

  // Eigene Daten: erst nach dem Tipp, nur zum Ansehen, nichts davon wird gespeichert
  const ausMacro = async () => {
    V.sfx.start(); V.sfx.tap(); const gr = { post: ['m', 'Mails'], funk: ['g', 'Gespräche'], halle: ['g', 'Chats'], schreib: ['d', 'Dokumente'], uhr: ['t', 'Termine'], werk: ['a', 'Aufgaben'] }; folgt = ''; D.wahl = null; schau(null); echt = []; let st, li; oeffne('echt', 'echt', 'Aus deinem Macro', b => { st = el('p', 'wi-s', 'Ich schaue in dein Macro …'); st.setAttribute('role', 'status'); li = el('div', 'wi-echtl'); b.append(el('span', 'wi-echtm', 'Deine echten Daten'), el('h2', '', 'Aus deinem Macro'), st, li, el('p', 'wi-klein', 'Nur gelesen und nur hier zu sehen. Beim Schließen ist alles wieder weg.')); }); const nr = lauf; let fehler = '';
    for (const haus in gr) { if (!V.echt.kann(haus)) continue; st.textContent = `Ich lese: ${gr[haus][1]} …`; let l; try { l = await V.echt.liste(haus); } catch (e) { fehler = V.echt.wort(e); if (e?.code !== 'programm') break; continue; } if (!D || nr !== lauf || !echt) return; if (!l.length) continue;
      const [w, name] = gr[haus], [cx, cy] = mitte(w), u = el('ul'); l.forEach(x => { const i = echt.filter(y => y.w === w).length, g = i * 2.4 + 1, r = D.eng * .8 * Math.sqrt(i + .4), p = { id: 'echt', w, t: x.t, x: Math.max(24 - ruhe.w / 2, Math.min(ruhe.w / 2 - 24, cx + Math.cos(g) * r * (D.hoch ? 1 : 1.5))), y: cy + Math.sin(g) * r, ph: i * 2.4, v: new Set(), hell: 0, gr: 1, schild: 0, br: {}, haus }; echt.push(p); const z = el('li'), a = el(x.u ? 'a' : 'span', x.neu ? 'neu' : '', x.t); if (x.u) { a.href = x.u; a.target = '_blank'; a.rel = 'noopener'; } a.onpointerenter = a.onfocus = () => { D.wahl = p; }; a.onpointerleave = a.onblur = () => { if (D) D.wahl = null; }; z.append(a); if (x.s) z.append(el('small', '', x.s)); u.append(z); p.li = z; }); li.append(el('h3', '', name), u); malen = true; masse(); }
    if (!D || nr !== lauf) return; st.textContent = echt.length ? `Das weiß deine Firma schon.${fehler ? ' ' + fehler : ''}` : fehler || 'In deinem Macro ist gerade nichts da.'; if (fehler) st.after(btn('Noch einmal versuchen', 'btn alt', () => { zu(); ausMacro(); }));
  };

  /* ---------- Sprechen und Tippen ---------- */
  const finde = t => { const w = t.toLowerCase(); return FRAGEN.find(f => f.s.every(m => m.test(w))); };
  const senden = async t => {
    t = t.trim(); if (!t) return D.in.focus(); if (matchMedia('(pointer:coarse)').matches) D.in.blur(); const w = t.toLowerCase(), f = finde(t), fragt = IST_FRAGE.test(t), r0 = A.verstehe(t)[0], treu = r0 && (!fragt || (w.match(/[a-zäöüß]{4,}/g) || []).filter(x => r0.worte.split(' ').includes(x)).length > 1), hier = karte?.art === 'kollege' && A.lauf(karte.id)?.phase === 'fragt';
    // Ja und Nein gelten nur für eine Frage, die gerade zu lesen ist. Sonst kommt sie erst auf den Schirm
    if (A.jaNein(t) !== null && !hier && !f && !r0) { const o = A.fragen()[0]; if (o) { D.in.value = ''; return zeigKollege(o.wer); } }
    if (f && (fragt || !r0)) return frag(f, t); D.in.value = ''; if (r0 && !treu) return nichts(t, '', r0);
    const id = karte?.art === 'kollege' ? karte.id : 'nova'; if (hier) { const r = await A.sag(id, t); if (r.auftrag && r.wer !== id) U.toast(r.text); return; } // die Erwiderung steht in der Karte, die Frage bleibt
    D.sucht.lastChild.textContent = 'Einen Moment …'; D.sucht.hidden = false; zeile(); const r = await A.sag(id, t); if (!D) return; D.sucht.hidden = true; zeile();
    if (r.auftrag) { V.sfx.ok(); zeigKollege(r.wer, r.text, t); sage(r.text); } else if (r.vorschlaege) nichts(t); else if (fragt && id === 'nova' && V.talk?.sample) nichts(t, r.text); else { zeigKollege(id, r.text, t); sage(r.text); }
  };
  // Dieselben Fragen gelten für die KIRA-Taste (js/rede.js). Ein Auftrag bleibt ein Auftrag, auch wenn ein Name aus einer Frage darin vorkommt
  const SAETZE = FRAGEN.map(f => ({ sicht: 'wissen', beispiel: f.f, worte: new RegExp('^' + f.s.map(m => `(?=[^]*(?:${m.source.replaceAll('.*', '[^]*')}))`).join(''), 'i'), satz: () => D?.karte.querySelector('.wi-a')?.textContent || '',
    tun: m => { if (!IST_FRAGE.test(m.input) && A.verstehe(m.input)[0]) return false; if (V.stage.open) V.stage.close(); return frag(f, '', false).then(a => a && D ? D.karte.querySelector('.wi-a') : ''); } }));
  const malChips = () => { const l = [...FRAGEN].sort((a, b) => gefragt.has(a) - gefragt.has(b)).slice(0, 3); D.chips.replaceChildren(...l.map(f => btn(f.kurz || f.f, 'chip', () => frag(f)))); D.chips.scrollLeft = 0; };

  /* ---------- Zeigen, tippen, ziehen ---------- */
  const treffer = (x, y, weit) => { let b = null, d = weit; for (const p of echt || N) { const q = echt ? p.q : auf(...ort(p)); if (!q) continue; const e = Math.hypot(q[0] - x, q[1] - y); if (e < d) { d = e; b = p; } } return b; };
  const tippe = (x, y) => { const p = treffer(x, y, 30); if (p?.li) { p.li.scrollIntoView({ block: 'nearest' }); p.li.querySelector('a')?.focus({ preventScroll: true }); D.wahl = p; return; } if (echt) return; V.sfx.tap(); if (p) return zeigPunkt(p); if (karte || blick) return zu(); };
  const zeigWolke = w => { V.sfx.tap(); if (karte) zu(); const l = N.filter(p => p.w === w); schau(l, { z: handy ? 2.2 : 2 }); };
  const hand = c => {
    let g = null; const xy = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.onpointerdown = e => { const [x, y] = xy(e); g = { x, y, sx: soll.x, sy: soll.y, weit: false }; }; c.onpointerleave = () => { if (D?.hover) { D.hover = null; malen = true; } };
    c.onpointermove = e => { const [x, y] = xy(e); if (!g) { if (e.pointerType !== 'mouse') return; const p = flug ? null : treffer(x, y, 24); if (p !== D.hover) { D.hover = p; c.style.cursor = p ? 'pointer' : ''; malen = true; } return; } if (!g.weit && Math.hypot(x - g.x, y - g.y) < 9) return; g.weit = true; c.setPointerCapture?.(e.pointerId); if (flug || folgt) return; const w = ruhe.w * .6, h = ruhe.h * .6; soll.x = Math.max(-w, Math.min(w, g.sx - (x - g.x) / cam.z)); soll.y = Math.max(-h, Math.min(h, g.sy - (y - g.y) / cam.z)); if (!karte && !D.weit) { D.weit = true; zeile(); } malen = true; };
    c.onpointerup = e => { const w = g; g = null; if (w && !w.weit && !flug) tippe(...xy(e)); }; c.onpointercancel = () => { g = null; };
    c.addEventListener('wheel', e => { e.preventDefault(); if (flug || folgt) return; const [x, y] = xy(e), z = Math.max(.7, Math.min(2.6, soll.z * Math.exp(-e.deltaY * .0015))), wx = (x - cam.mx) / cam.z + cam.x, wy = (y - cam.my) / cam.z + cam.y; soll = { z, x: wx - (x - cam.mx) / z, y: wy - (y - cam.my) / z }; if (z < 1.02 && !karte) { soll = { x: 0, y: 0, z: 1 }; if (D.weit) { D.weit = false; zeile(); } } else if (!karte && !D.weit) { D.weit = true; zeile(); } malen = true; }, { passive: false });
  };
  const tasten = e => { if (e.key === 'Escape' && (karte || blick)) { e.stopPropagation(); return zu(); } if (e.target !== D.netz) return; const v = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (v) { e.preventDefault(); const i = N.indexOf(D.wahl); D.wahl = N[(i + v + N.length) % N.length]; D.lies.textContent = `${D.wahl.t}, ${D.wahl.art}`; malen = true; } else if ((e.key === 'Enter' || e.key === ' ') && D.wahl) { e.preventDefault(); zeigPunkt(D.wahl); D.karte.focus({ preventScroll: true }); } };

  V.sicht.reg({
    id: 'wissen', gruppe: 'ki', name: 'Firmengedächtnis', satz: 'Frag deine Firma etwas und sieh, woher die Antwort kommt.', bild: 'img/sicht/wissen.webp', welt: false,
    start(h) {
      const w = el('div', 'wi'); D = { w, k: {}, wo: {}, f: getComputedStyle(document.body).fontFamily, hover: null, wahl: null }; karte = blick = flug = echt = null; folgt = ''; dim = 0; licht = {};
      D.netz = el('div', 'wi-netz'); D.netz.tabIndex = 0; D.netz.setAttribute('role', 'application'); D.netz.setAttribute('aria-label', 'Das Netz deiner Firma. Mit den Pfeiltasten gehst du von Punkt zu Punkt, mit Eingabe öffnest du ihn.'); // Drei Ebenen, damit auch ein schwaches Handy mitkommt: weiche Scheine (winzig, wird vergrößert), das Netz (in Ruhe acht Bilder je Sekunde), die Lichter
      for (const x of ['tief', 'cv', 'ob']) { D[x] = el('canvas'); D[x].setAttribute('aria-hidden', 'true'); D[x + 'x'] = D[x].getContext('2d'); D.netz.append(D[x]); } hand(D.ob); /* Liegt ein Finger auf der Fläche, stehen die Lichter still: Was man antippen will, läuft nicht weg */ const ruht = e => { if (D && (e.pointerType !== 'mouse' || !e.type.endsWith('down'))) D.ruht = e.type.endsWith('down'); }; for (const x of ['pointerdown', 'pointerup', 'pointercancel']) D.netz.addEventListener(x, ruht, true);
      for (const x in WOLKEN) { const b = btn('', 'wi-w', () => zeigWolke(x)); b.style.setProperty('--c', `var(--wi-${x})`); const i = el('span'); i.append(ic(bild({ w: x })), WOLKEN[x][0]); b.append(i); b.setAttribute('aria-label', `${WOLKEN[x][0]} näher ansehen`); D.wo[x] = { b, mx: 0, my: 0, r: 80, oben: 0 }; D.netz.append(b); }
      for (const k of V.kollegen) { const b = btn('', 'wi-l', () => { V.sfx.tap(); zeigKollege(k.id); }), t = el('span', 'wi-lt'), z = el('small'); t.append(el('b', '', k.name), z); b.append(V.avatar.bau(k.id, { vor: 'licht' }), t); b.style.setProperty('--k', k.farbe); b.setAttribute('aria-label', `${k.name} zuschauen`); D.netz.append(b); licht[k.id] = { id: k.id, b, text: z, farbe: rgb(k.farbe), heim: { nova: 'k', luma: 'm', echo: 'g', kiwi: 't', byte: 'd' }[k.id] || 'k', x: 0, y: 0, vx: 0, vy: 0, u: 1, ziel: null, ort: '', schub: 0, rx: 0, ry: 0, war: [], px: 0, py: 0, bb: 0, hh: 0 }; }
      D.kopf = el('header', 'wi-kopf'); D.kopf.append(el('h1', '', 'Firmengedächtnis'), el('p', '', 'Jeder Punkt ist Wissen.'));
      const f = el('form', 'wi-f'), go = el('button', 'wi-los'), fuss = el('div', 'fuss-kira'), fb = (c, i, t, tun) => { const b = btn('', 'fuss-b ' + c, () => { V.sfx.tap(); tun(); }); b.append(ic(i), el('span', '', t)); b.hidden = true; return b; };
      D.in = el('input'); D.in.id = 'wi-in'; D.in.type = 'text'; D.in.autocomplete = 'off'; D.in.maxLength = 300; D.in.enterKeyHint = 'send'; go.type = 'submit'; go.append(ic('pfeil')); go.setAttribute('aria-label', 'Fragen'); f.append(D.in, go); f.onsubmit = e => { e.preventDefault(); V.sfx.start(); senden(D.in.value); };
      D.warten = A.wartet(() => karte?.art === 'kollege' ? karte.id : '', id => zeigKollege(id)); D.neu = btn('', 'wi-neu', null); D.neu.setAttribute('aria-live', 'polite'); D.neu.hidden = true; D.chips = el('div', 'reihe wi-chips'); D.sucht = el('p', 'wi-sucht'); D.sucht.setAttribute('role', 'status'); D.sucht.hidden = true; D.sucht.append(el('i'), el('span'));
      D.links = fb('links', 'suche', 'Alles zeigen', () => zu()); D.echt = fb('rechts', 'screen', 'Mein Macro', ausMacro); D.echt.hidden = !V.echt.da; fuss.append(D.links, V.rede.knopf({ text: 'Reden' }), D.echt); D.unten = el('div', 'wi-unten'); const t = el('nav', 'wi-team'); t.setAttribute('aria-label', 'KI-Kollegen'); for (const k of V.kollegen) { const b = btn('', 'wi-tk', () => { V.sfx.tap(); if (karte?.art !== 'kollege' || karte.id !== k.id) zeigKollege(k.id); }); b.style.setProperty('--k', k.farbe); b.append(V.avatar.bau(k.id, { vor: 'robo' }), el('b', '', k.name)); D.k[k.id] = b; t.append(b); } /* am Handy trifft der Daumen sie hier, ohne ein wanderndes Licht zu suchen */ D.unten.append(D.warten.el, D.neu, D.sucht, D.chips, f, t, fuss);
      D.karte = el('section', 'wi-karte'); D.karte.tabIndex = -1; D.karte.hidden = true; D.probe = el('i', 'wi-probe'); D.lies = el('p', 'sr'); D.lies.setAttribute('aria-live', 'polite'); w.append(D.netz, D.kopf, D.unten, D.karte, D.probe, D.lies); w.onkeydown = tasten; h.append(w); feldText(); malChips(); farben(); for (const r of [...A.ergebnisse().map(x => x.id), ...A.alle().filter(l => l.phase === 'fertig' && !l.ohne).map(l => l.r.id)]) merke(r); masse(true); Object.assign(cam, { x: 0, y: 0, z: ruhig.matches ? 1 : .82, mx: frei.x, my: frei.y });
      ab = [...SAETZE.map(x => V.rede?.kann?.(x)), A.auf((was, l) => { if (!D || was === 'tipp') return; malen = true; A.avatare(); team(); if (l && was !== 'fertig' && was !== 'schlange' && l.phase !== 'fertig') schick(l); if (was === 'fertig') { if (l) lerne(l); for (const k of V.kollegen) if (!A.lauf(k.id)) heim(k.id); } if (was === 'frage') V.sfx.pop(); if (was === 'frage') fragen(); if (karte?.art === 'kollege') kollegeNeu(); if (was === 'fertig') karte?.mal?.(); })];
      if (!A.alle().length) { A.gib('antwort', 0, false); A.gib('freiezeit', 0, false); A.gib('zusage', 0, false); }
      for (const k of V.kollegen) { const l = A.lauf(k.id), L = licht[k.id]; if (l && l.phase !== 'fertig') { const wg = AUFTRAG[l.r.id].weg; schick(l); L.war = [...new Set(wg.slice(0, l.schritt + 1).map(punkt).filter(Boolean))]; } else heim(k.id); const o = L.ziel ? [L.ziel.x, L.ziel.y] : daheim(L); Object.assign(L, { x: o[0], y: o[1], vx: 0, vy: 0, u: ruhig.matches ? 1 : 0 }); if (l) L.vx = L.vy = 0; } team(); fragen();
      seh = new ResizeObserver(() => masse()); for (const x of [w, D.kopf, D.unten, D.karte]) seh.observe(x); umb = new MutationObserver(farben); umb.observe(document.documentElement, { attributes: true, attributeFilter: ['data-thema', 'data-theme', 'data-schrift'] }); dunkel.addEventListener('change', farben); document.fonts?.ready.then(() => { if (D) farben(); });
    },
    stopp() { for (const f of ab) f?.(); ab = []; seh?.disconnect(); umb?.disconnect(); dunkel.removeEventListener('change', farben); clearTimeout(uhr); karte?.schirm?.weg(); karte?.seh?.disconnect(); karte = null; echt = null; flug = null; folgt = ''; blick = null; neuLauf(); D = null; V.voice.hush(); },
    neu() { if (D?.echt) D.echt.hidden = !V.echt.da; },
    tick() { if (!D || V.stage.open) return; const j = performance.now() / 1000, s = Math.min(.4, j - acc); if (s < .031) return; acc = j; // eigene Uhr: höchstens 30 Bilder je Sekunde, und auf langsamen Geräten kommt die Sicht trotzdem zügig an
      if (ruhig.matches && !malen) return; bewege(ruhig.matches ? 9 : s); male(); malen = false; },
    anfang(neu) { if (neu) V.voice.say([['nova', 'Das ist das Gedächtnis deiner Firma. Frag etwas, und ich zeige dir, woher die Antwort kommt.']]); },
  });
}
