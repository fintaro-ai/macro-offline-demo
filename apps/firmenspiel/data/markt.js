// Vertrieb (Sophie): Kunden, Daten, Pipeline. Die Einträge markt-finance-* zeigt das Spiel bei den Finanzen (Anna), siehe V.move in firma.js.
V.add('markt', [
  { id: 'markt-databases', name: 'Listen und Tabellen führen', status: 'da',
    line: 'Führt Listen sauber in Spalten, verknüpft sie und zeigt sie auch als Karten, damit nichts durcheinandergerät.',
    order: 'Alpen-IT hat den Datenschutzvertrag geschickt. Hakst du das in der Lieferantenliste ab?',
    done: 'Jeder Wert hat seine Spalte. Jetzt kann man sogar danach sortieren.',
    type: 'link', data: {
      q: 'Gib jedem Wert die passende Spalte',
      pairs: [
        ['14. Mai', 'Spalte Datum'],
        ['12,50 Euro', 'Spalte Betrag'],
        ['Ja oder nein', 'Spalte Häkchen'],
        ['Gehört zu den Stadtwerken', 'Spalte Zugehörigkeit'],
      ] } },

  { id: 'markt-forms', name: 'Antworten per Formular sammeln', status: 'da',
    line: 'Leute antworten über einen Link, auf Wunsch ohne Anmeldung, und alles steht fertig in einer Tabelle.',
    order: 'Wer kommt zur Weihnachtsfeier, und wer isst was? Füllst du kurz unser Formular aus?',
    done: 'Alle Antworten stehen in einer Tabelle. Neunundzwanzigmal Schnitzel, einmal „egal“.',
    type: 'order', data: {
      q: 'Bring das Formular vom Entwurf bis zur Auswertung',
      steps: ['Fragen anlegen', 'Link verschicken', 'Gäste füllen das Formular aus', 'Antworten landen in der Tabelle', 'Antworten auswerten'] } },

  { id: 'markt-crm-records', name: 'Alles zu einem Kunden finden', status: 'da',
    line: 'Die Kundenliste füllt sich aus Mails oder alten Listen und hält Nummern, Webadressen und Notizen beisammen.',
    order: 'Eine Bäckerei wartet auf deine Antwort. Suchst du sie in unserer Kundenliste heraus?',
    done: 'Bäckerei Krume gefunden, Nummer ergänzt, letzter Stand notiert.',
    type: 'find', data: {
      q: 'Finde die Bäckerei im Norden, deren Frage noch offen ist',
      chips: [['Bäckerei', 'b'], ['Hotel', 'h'], ['Nord', 'n'], ['Süd', 's'], ['Frage offen', 'o']],
      items: [
        ['Bäckerei Teig, Süd, Frage offen', 'bso'],
        ['Hotel Sonne, Nord, Frage offen', 'hno'],
        ['Bäckerei Krume, Nord, Frage offen', 'bno'],
        ['Bäckerei Mohn, Nord, geklärt', 'bn'],
        ['Hotel Krone, Süd, geklärt', 'hs'],
        ['Bäckerei Laib, Süd, geklärt', 'bs'],
        ['Hotel Post, Nord, geklärt', 'hn'],
        ['Hotel Linde, Süd, Frage offen', 'hso'],
      ],
      target: 2 } },

  { id: 'markt-crm-pipelines', name: 'Verkaufschancen im Blick behalten', status: 'da',
    line: 'Jede Verkaufschance rückt als Karte Stufe für Stufe weiter, mit Summe und Angaben, die nicht fehlen dürfen.',
    order: 'Ein schöner Auftrag kommt nicht weiter, weil noch Angaben fehlen. Trägst du sie ein?',
    done: 'Nichts fehlt mehr, der Auftrag ist eine Stufe näher. Und niemand musste dich danach fragen.',
    type: 'compose', data: {
      q: 'Füll die Pflichtfelder aus, dann geht es eine Stufe weiter',
      slots: [
        { n: 'Betrag', opts: ['ordentlich viel', '12.000 Euro', 'klären wir beim Kaffee'], ok: 1 },
        { n: 'Ansprechpartner', opts: ['Frau Moser, Leiterin Einkauf', 'irgendwer im dritten Stock', 'steht bestimmt irgendwo'], ok: 0 },
        { n: 'Nächster Schritt', opts: ['abwarten', 'auf ein Zeichen hoffen', 'Angebot am 4. Mai senden'], ok: 2 },
      ] } },

  { id: 'markt-crm-merge', name: 'Doppelte Kunden zusammenführen', status: 'da',
    line: 'Macht aus doppelten Firmen oder Personen einen Eintrag, mit Vorschau vorab, denn zurück geht es nicht mehr.',
    order: 'Bäckerei Krume steht doppelt in der Liste und bekommt zwei Weihnachtskarten. Räumst du das auf?',
    done: 'Aus acht Einträgen wurden vier. Das bleibt so, darum gab es vorher die Vorschau.',
    type: 'memo', data: {
      q: 'Finde die doppelten Einträge und führ sie zusammen',
      pairs: [
        ['Stadtwerke Süd', 'Stadtwerke-Süd'],
        ['Glas & Rahmen', 'Glas und Rahmen'],
        ['Bäckerei Krume', 'Baeckerei Krume'],
        ['Moser, Einkauf', 'Einkauf: Moser'],
      ] } },

  { id: 'markt-crm-buchung-kontakt', name: 'Kundentermine auf einen Blick', status: 'bau',
    line: 'Öffnest du einen Kunden, siehst du gleich, wann er bei wem einen Termin gebucht hat und wie der Stand ist.',
    order: 'Olof hat sich selbst einen Termin gebucht. Siehst du nach, was Macro daraus gemacht hat?',
    done: 'Termin gesehen, Anruf geplant. Herr Ebner wundert sich, wie gut du vorbereitet bist.',
    type: 'slot', data: {
      q: 'Plane den Anruf nach Herrn Ebners Termin am Dienstag um 10',
      rule: '1 Stunde, Dienstag zwischen 13 und 16 Uhr',
      days: ['Mo', 'Di', 'Mi'], from: 8,
      busy: [[0, 9, 11], [1, 10, 11], [1, 13, 14], [2, 8, 12]],
      len: 1, want: [1, 13, 16] } },

  { id: 'markt-crm-deal-projekt', name: 'Aus dem Auftrag wird ein Projekt', status: 'plan',
    line: 'Eine Verkaufschance soll feste Stufen durchlaufen und nach der Zusage gleich zum Projekt werden, ohne Abtippen.',
    order: 'Eine Bäckereikette will unsere Einsatzplanung. Begleitest du den Auftrag bis zum Projekt?',
    done: 'Zusage da und gleich als Projekt angelegt. Abtippen musste niemand etwas.',
    type: 'time', data: {
      q: 'Zieh den Auftrag Stufe für Stufe bis zum Projekt',
      act: 'Weiterziehen',
      steps: ['Die Anfrage ist da', 'Das Angebot ist raus', 'Der Kunde hat zugesagt', 'Das Projekt ist gestartet'],
      speed: 1.1 } },

  { id: 'markt-crm-prognose', name: 'KI schätzt, ob der Kunde kauft', status: 'idee',
    line: 'Eine KI könnte schätzen, ob aus einem Angebot ein Auftrag wird, und dir ihre Gründe zur Prüfung vorlegen.',
    order: 'Die KI hat vier Angebote eingeschätzt. Entscheidest du, welchen Prognosen wir glauben?',
    done: 'Zwei Prognosen haben gute Gründe, zwei hatten nur gute Laune.',
    type: 'judge', data: {
      q: 'Prüf die Gründe und nimm nur belegte Prognosen an',
      yes: 'Annehmen', no: 'Verwerfen',
      cases: [
        { t: 'Auftrag ganz sicher', d: 'Grund: Das Logo des Kunden hat eine nette Farbe.', ok: false, why: 'Nett ist kein Beleg.' },
        { t: 'Auftrag wahrscheinlich', d: 'Budget schriftlich bestätigt, der Termin zum Unterschreiben steht.', ok: true, why: 'Die Gründe tragen die Prognose.' },
        { t: 'Auftrag unwahrscheinlich', d: 'Der Kunde hat schriftlich abgesagt und woanders gekauft.', ok: true, why: 'Auch schlechte Nachrichten können gut belegt sein.' },
        { t: 'Auftrag noch diese Woche', d: 'Keine Gründe angegeben, nur: „Vertrau mir einfach.“', ok: false, why: 'Ohne Gründe keine Prognose.' },
      ] } },

  { id: 'markt-finance-bank-lines', name: 'Kontoauszug auf Lücken prüfen', status: 'bau',
    line: 'Geht die Buchungen eines Quartals durch und markiert, wo ein Beleg fehlt. Bisher nur als Probeversion.',
    order: 'Hier ist der Kontoauszug vom Quartal. Siehst du nach, welche Belege von dir noch fehlen?',
    done: 'Drei Lücken gefunden: Bahnfahrt, Hotel und Parkhaus. Der Rest ist belegt.',
    type: 'mark', data: {
      q: 'Markiere jede Buchung, zu der kein Beleg da ist',
      mode: 'gelb',
      text: 'Miete: Beleg da. [[Bahnfahrt]]: kein Beleg. Strom: Beleg da. [[Hotel]]: kein Beleg. Toner: Beleg da. [[Parkhaus]]: kein Beleg.' } },

  { id: 'markt-finance-receipt-sources', name: 'Belege einsammeln', status: 'bau',
    line: 'Holt Belege aus Postfächern und den Online-Portalen der Lieferanten an eine Stelle, damit niemand suchen muss.',
    order: 'Bei einem Lieferanten fehlt noch deine Freigabe. Dürfen wir seine Belege abholen?',
    done: 'Ein Stapel, alle Belege. Den Witz aus dem Postfach erzählt Jonas trotzdem.',
    type: 'catch', data: {
      q: 'Fang alle Belege aus Postfach und Portal',
      good: ['Postfach: Rechnung', 'Portal: Rechnung', 'Portal: Quittung', 'Postfach: Kassenbon'],
      bad: ['Postfach: Werbung', 'Portal: Umfrage', 'Postfach: Witz'],
      need: 7 } },

  { id: 'markt-finance-questions', name: 'Rückfragen der Buchhaltung klären', status: 'bau',
    line: 'Macht aus offenen Fragen der Buchhaltung Aufgaben für die zuständige Person, damit nichts liegen bleibt.',
    order: 'Zu einer Zahlung fehlt noch der Beleg. Machst du eine Aufgabe daraus, statt allen nachzulaufen?',
    done: 'Lukas hat eine klare Aufgabe, und die Buchhaltung bekommt ihren Beleg.',
    type: 'compose', data: {
      q: 'Lukas hat getankt, der Beleg fehlt. Mach daraus eine Aufgabe',
      slots: [
        { n: 'Aufgabe', opts: ['Irgendwas mit Tanken', 'Tankbeleg vom Mai hochladen', 'Fragen, wie es Lukas so geht'], ok: 1 },
        { n: 'Zuständig', opts: ['Alle, also keiner', 'Der Tankwart', 'Lukas, er war tanken'], ok: 2 },
        { n: 'Fertig, wenn', opts: ['der Beleg an der Buchung hängt', 'niemand mehr nachfragt', 'der Tank wieder leer ist'], ok: 0 },
      ] } },

  { id: 'markt-finance-quarter-pack', name: 'Unterlagen für die Steuerberatung', status: 'bau',
    line: 'Prüft alle Belege eines Quartals vor und packt sie samt Liste in eine Datei, fertig für die Steuerberatung.',
    order: 'Das Quartal muss zur Steuerberatung. Schließt du es ab, auch wenn noch vier Punkte offen sind?',
    done: 'Geprüft, gepackt, übergeben. Nachreichen muss niemand mehr etwas.',
    type: 'order', data: {
      q: 'Pack das Paket erst, wenn die Vorprüfung sauber ist',
      steps: ['Belege zusammenlegen', 'Vorprüfung findet eine Lücke', 'Fehlenden Beleg nachlegen', 'Vorprüfung ist sauber', 'Paket packen und übergeben'] } },

  { id: 'markt-finance-dashboard', name: 'Offene Punkte im Quartal', status: 'da',
    line: 'Zeigt, wo im Quartal noch Belege, Freigaben oder Antworten fehlen, bevor die Steuerberatung danach fragt.',
    order: 'Im Quartal klemmt es an neun Stellen. Teilst du ein, wer sich um welche Lücke kümmert?',
    done: 'Um jede Lücke kümmert sich jemand. Das Quartal sieht wieder rund aus.',
    type: 'route', data: {
      q: 'Schick für jede Lücke im Quartal einen Helfer los',
      total: 9, unit: 'Helfern',
      lanes: [
        { n: 'Belege', need: 4, tip: 'vier Belege fehlen' },
        { n: 'Freigaben', need: 2, tip: 'zwei Freigaben fehlen' },
        { n: 'Antworten', need: 3, tip: 'drei Antworten fehlen' },
      ] } },

  { id: 'markt-gastzugang', name: 'Kunden ohne Anmeldung einlassen', status: 'plan',
    line: 'Kunden sollen freigegebene Dokumente über einen sicheren Link öffnen, der nur einmal gilt, ohne Registrierung.',
    order: 'Unsere Kunden sollen ihr Angebot lesen, aber nicht gleich alles. Wen lässt du herein?',
    done: 'Die Richtigen waren drin, der Rest blieb draußen. Ein Konto brauchte niemand.',
    type: 'judge', data: {
      q: 'Prüf die Einmal-Links und lass nur passende Gäste ein',
      yes: 'Einlassen', no: 'Abweisen',
      cases: [
        { t: 'Frau Moser öffnet ihr Angebot', d: 'Neuer Link, erster Klick, das Angebot ist für sie freigegeben.', ok: true, why: 'Frischer Link, richtiges Dokument.' },
        { t: 'Jemand klickt denselben Link noch einmal', d: 'Der Einmal-Link wurde heute früh schon eingelöst.', ok: false, why: 'Einmal heißt einmal.' },
        { t: 'Herr Ebner möchte in die Kundenliste', d: 'Sein Link gilt nur für den Zeitplan.', ok: false, why: 'Der Link öffnet nur, was freigegeben ist.' },
        { t: 'Frau Pichler hat kein Konto', d: 'Ihr Link ist neu und gilt für den Zeitplan. Genau den will sie lesen.', ok: true, why: 'Ein Gast braucht kein Konto, nur den Link.' },
      ] } },

  { id: 'markt-guided-onboarding', name: 'Erste Schritte für neue Kunden', status: 'plan',
    line: 'Neue Kunden sollen durch die App geführt werden und nur die Bausteine bekommen, die zu ihnen passen.',
    order: 'Herr Lang ist neuer Kunde und vergisst offene Angebote. Zeigst du ihm den passenden Baustein?',
    done: 'Herrn Langs erster Baustein ist offen. Der Rest kommt, wenn er ihn braucht.',
    type: 'hop', data: {
      q: 'Herr Lang vergisst offene Angebote. Führ ihn zum passenden Baustein',
      root: 'Hallo, Herr Lang',
      levels: [
        { opts: ['Ich brauche Hilfe mit Texten', 'Ich brauche Hilfe mit Terminen', 'Ich brauche Hilfe mit Kunden'], ok: 2 },
        { opts: ['Offene Angebote im Blick behalten', 'Kunden nach Sternzeichen sortieren', 'Visitenkarten schöner falten'], ok: 0 },
        { opts: ['Baustein „Umfragen“ freischalten', 'Baustein „Angebote“ freischalten', 'Baustein „Diktat“ freischalten'], ok: 1 },
      ] } },

  { id: 'markt-referral-link', name: 'Weiterempfehlen per Link', status: 'da',
    line: 'Jeder bekommt einen eigenen Link, mit dem er Bekannte und Geschäftspartner einladen kann.',
    order: 'Ida von Nordlicht Energie würde sich Macro gern ansehen. Lädst du sie ein?',
    done: 'Zwei kamen über deinen Link, Herr Lang über den von Frau Moser. So spricht es sich herum.',
    type: 'draw', data: {
      q: 'Zeichne nach, wer über wessen Link gekommen ist',
      nodes: [[16, 20, 'Du'], [48, 20, 'Dein Link'], [80, 20, 'Frau Moser'], [80, 76, 'Mosers Link'], [46, 76, 'Herr Lang'], [16, 76, 'Herr Ebner']],
      edges: [[0, 1], [1, 2], [1, 5], [2, 3], [3, 4]] } },

  { id: 'markt-white-label', name: 'Macro mit eurem Namen und Logo', status: 'da',
    line: 'Name, Logo und Farben von Macro lassen sich ändern, damit alles nach deiner eigenen Firma aussieht.',
    order: 'Überall soll unser Name stehen, und zwar in unserem Blau. Stellst du das ein?',
    done: 'Name, Logo und Blau sitzen. Jetzt sieht alles nach Alpenblick aus.',
    type: 'mix', data: {
      q: 'Stell das Firmenschild ein, bis alles passt',
      sliders: [
        { n: 'Größe des Logos', lo: 44, hi: 62, start: 8, low: 'Briefmarke', high: 'Plakatwand' },
        { n: 'Tiefe des Blaus', lo: 64, hi: 82, start: 20, low: 'Nebel', high: 'Tintenfass' },
        { n: 'Schrift im Namen', lo: 28, hi: 46, start: 90, low: 'nur mit Lupe', high: 'schreit laut' },
      ] } },

  { id: 'markt-imports', name: 'Aus anderen Programmen umziehen', status: 'da',
    line: 'Holt Inhalte aus Notion, Linear, Jira oder Slack herüber und führt Buch, damit nichts doppelt ankommt.',
    order: 'Unsere alten Gespräche lagen in Slack. Siehst du nach, ob sie gut angekommen sind?',
    done: 'Das Gute ist da, und zwar einmal. „asdf test test“ durfte zurückbleiben.',
    type: 'sort', data: {
      q: 'Prüf die Vorschläge für den Import und leg sie ins richtige Fach',
      bins: ['Übernehmen', 'Schon da', 'Ablehnen'],
      cards: [
        ['Notion: aktuelles Handbuch, noch nicht geholt', 0],
        ['Slack: leerer Testkanal', 2],
        ['Jira: Aufgabe, laut Protokoll schon importiert', 1],
        ['Linear: offene Aufgabe, noch nicht geholt', 0],
        ['Jira: Karte „asdf test test“', 2],
        ['Notion: Seite, gestern schon importiert', 1],
      ] } },

  { id: 'markt-usage-signals', name: 'Stellen finden, an denen es hakt', status: 'bau',
    line: 'Zählt mit Zustimmung und ohne mitzulesen, wo Leute vergeblich klicken, damit man es repariert. Noch nicht im Einsatz.',
    order: 'Im Anfrageformular klicken alle wie wild, und nichts passiert. Was reparieren wir zuerst?',
    done: '21 Klicks auf das Feld „Datum“. Jetzt wissen wir, was repariert wird.',
    type: 'calc', data: {
      q: 'Hol den höchsten Wert: Wo klicken alle vergeblich?',
      head: ['Stelle', 'Klicks'],
      rows: [['Knopf Senden', '4'], ['Feld Datum', '21'], ['Knopf Zurück', '3'], ['Feld Name', '2']],
      label: 'Meiste Klicks',
      opts: ['=MIN(B1:B4)', '=MAX(B1:B4)', '=SUMME(B1:B4)'], ok: 1, result: '21' } },

  { id: 'markt-help-center', name: 'Prüfen, ob alles eingerichtet ist', status: 'plan',
    line: 'Ein Hilfebereich soll selbst nachsehen, was bei dir noch nicht eingerichtet ist, und es dir zeigen.',
    order: 'Bei dir leuchten vier Punkte rot, und gleich ist Kundentermin. Behebst du sie noch?',
    done: 'Alles grün. Und niemand hat gefragt, wer es war.',
    type: 'link', data: {
      q: 'Die Selbstprüfung meldet Rot. Behebe jeden Punkt',
      pairs: [
        ['Mikrofon ist gesperrt', 'Zugriff erlauben'],
        ['Kalender fehlt', 'Kalender verbinden'],
        ['Postfach ist abgemeldet', 'Neu anmelden'],
        ['Profilbild fehlt', 'Foto hochladen'],
      ] } },
]);
