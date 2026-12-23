// Marketing & Dokumente: Texte, Tabellen, Folien. Es spricht Katharina.
V.add('schreib', [
  { id: 'schreib-documents', name: 'Gemeinsam an Texten schreiben', status: 'da',
    line: 'Lässt alle live am selben Text schreiben, mit Links zu Leuten, Aufgaben, Terminen und anderen Dokumenten.',
    order: 'In deiner Notiz fehlt, wen man fragen kann. Verlinkst du Sophie und das Angebot?',
    done: 'Ein Tipp auf den Verweis, und man ist dort. Sophie weiß jetzt auch, dass sie sich kümmert.',
    type: 'link', data: {
      q: 'Verbinde jede Textstelle mit dem passenden Verweis',
      pairs: [
        ['„Sophie kümmert sich“', 'Person: Sophie'],
        ['„Raum noch buchen“', 'Aufgabe: Raum buchen'],
        ['„Treffen am Dienstag“', 'Termin: Dienstag, 10 Uhr'],
        ['„Preise siehe Liste“', 'Dokument: Preisliste'],
      ] } },

  { id: 'schreib-drive-folders', name: 'Dateien ordnen und teilen', status: 'da',
    line: 'Sammelt Dokumente, Dateien und Chats in Ordnern, die du filtern, sortieren und als Ganzes teilen kannst.',
    order: 'Deine Dateien liegen herum wie Zettel auf dem Schreibtisch. Legst du einen Ordner an?',
    done: 'Drei Ordner, einmal geteilt. Auch das Foto der Kaffeemaschine hat jetzt seinen Platz.',
    type: 'sort', data: {
      q: 'Leg jede Datei in den passenden Ordner',
      bins: ['Rechnungen', 'Fotos', 'Protokolle'],
      cards: [
        ['Messestand, bitte zahlen.pdf', 0],
        ['Teamfoto vom Betriebsausflug.jpg', 1],
        ['Protokoll der Quartalsrunde.docx', 2],
        ['Die neue Kaffeemaschine.jpg', 1],
        ['Druckerwartung, Betrag offen.pdf', 0],
        ['Wer beim Treffen was gesagt hat.docx', 2],
      ] } },

  { id: 'schreib-ai-editing', name: 'Text von der KI ändern lassen', status: 'da',
    line: 'Ändert deinen Text direkt im Dokument, wenn du in normalen Worten sagst, was anders werden soll.',
    order: 'Der Absatz gefällt mir noch nicht. Sagst du der KI, was sie daran ändern soll?',
    done: 'Der Absatz hat drei Sätze, die Zahlen stimmen noch. Gegengelesen ist er auch.',
    type: 'compose', data: {
      q: 'Sag der KI genau, was sie ändern soll',
      slots: [
        { n: 'Wo?', opts: ['Irgendwo da oben', 'Im zweiten Absatz', 'Such dir was aus'], ok: 1 },
        { n: 'Was ändern?', opts: ['Auf drei kurze Sätze kürzen', 'Mach mal schöner', 'Mehr Synergie, bitte'], ok: 0 },
        { n: 'Was bleibt?', opts: ['Egal, Hauptsache neu', 'Überrasch mich', 'Namen und Zahlen bleiben gleich'], ok: 2 },
      ] } },

  { id: 'schreib-doc-comments', name: 'Fragen direkt an den Text hängen', status: 'da',
    line: 'Hängt Fragen und Anmerkungen genau an die passende Textstelle, und was geklärt ist, hakst du ab.',
    order: 'Gilt die Mindestgröße für unser Logo überall? Frag mich genau dort, wo es im Text steht.',
    done: 'Alle vier Fragen sind geklärt und abgehakt. Felix weiß es jetzt auch.',
    type: 'memo', data: {
      q: 'Finde zu jeder Textstelle den Kommentar, der daran hängt',
      pairs: [
        ['Messe im Mai', 'An welchem Tag?'],
        ['400 Prospekte', 'Reichen 40?'],
        ['Felix moderiert', 'Weiß er das?'],
        ['Ort: Halle 3', 'Wo parken wir?'],
      ] } },

  { id: 'schreib-spreadsheets', name: 'Tabellen, die selbst mitrechnen', status: 'da',
    line: 'Rechnet in Tabellen mit Formeln wie in Excel und zeigt dir gleich, was wäre, wenn sich eine Zahl ändert.',
    order: 'Die Zahlen haben sich noch einmal geändert. Rechnest du nach, bevor du zusagst?',
    done: '6600 statt 6000 Euro. Andere Annahme, andere Zahl, gleiche Tabelle.',
    type: 'calc', data: {
      q: 'Was wäre, wenn alles zusammen 10 % teurer wird? Wähle die Formel',
      head: ['Posten', 'Euro'],
      rows: [['Standfläche', '2000'], ['Standbau', '3000'], ['Anreise', '1000']],
      label: 'Neue Summe',
      opts: ['=SUMME(B1:B3)-10', '=MAX(B1:B3)*1,1', '=SUMME(B1:B3)*1,1'],
      ok: 2, result: '6600' } },

  { id: 'schreib-pdf-search', name: 'PDFs durchsuchen und markieren', status: 'da',
    line: 'Findet Wörter in langen PDFs, du markierst die wichtigen Stellen, und die KI zitiert daraus.',
    order: 'Wie lange sind unsere Kunden gebunden? Findest du die Stelle im PDF?',
    done: 'Drei Stellen leuchten gelb, und die KI zitiert sie mit Seite 12 als Beleg.',
    type: 'mark', data: {
      q: 'Markiere als Beleg: Tag, Uhrzeit und Ort der Abgabe',
      mode: 'gelb',
      text: 'Seite 12: Die Angebote sind am [[Freitag]] bis [[12 Uhr]] im [[Einkaufsbüro]] abzugeben. Was später kommt, wird freundlich begrüßt und nicht gelesen.' } },

  { id: 'schreib-presentations', name: 'Präsentationen im Browser bauen', status: 'da',
    line: 'Erstellt PowerPoint-Folien direkt im Browser, und am Handy schiebst du alles mit dem Finger zurecht.',
    order: 'Deine Präsentation ist gleich dran. Rückst du vorher noch alles an seinen Platz?',
    done: 'Titel, Bild und Text sitzen. Auch die letzte Reihe kann mitlesen.',
    type: 'mix', data: {
      q: 'Schieb die Folie zurecht, bis alles sitzt',
      sliders: [
        { n: 'Titelgröße', lo: 45, hi: 65, start: 95, low: 'flüstert', high: 'schreit' },
        { n: 'Bildbreite', lo: 58, hi: 78, start: 8, low: 'Briefmarke', high: 'ragt hinaus' },
        { n: 'Textmenge', lo: 15, hi: 35, start: 90, low: 'leere Folie', high: 'ganzer Roman' },
      ] } },

  { id: 'schreib-doc-versions', name: 'Alte Fassungen zurückholen', status: 'da',
    line: 'Zeigt, wie ein Dokument früher aussah, und macht aus jeder alten Fassung auf Wunsch eine Kopie.',
    order: 'Da fehlt etwas, das neulich noch drinstand. Suchst du die alte Fassung heraus?',
    done: 'Die Fassung mit den Preisen liegt als Kopie bereit. Die aktuelle blieb unberührt.',
    type: 'find', data: {
      q: 'Finde im Verlauf: von Sophie, Montag, mit Preisen',
      chips: [['von Sophie', 's'], ['von Lukas', 'l'], ['Montag', 'm'], ['Dienstag', 'd'], ['mit Preisen', 'p']],
      items: [
        ['Fassung 1: Lukas, Mo, ohne Preise', 'lm'],
        ['Fassung 2: Sophie, Mo, ohne Preise', 'sm'],
        ['Fassung 3: Lukas, Mo, mit Preisen', 'lmp'],
        ['Fassung 4: Sophie, Mo, mit Preisen', 'smp'],
        ['Fassung 5: Sophie, Di, mit Preisen', 'sdp'],
        ['Fassung 6: Lukas, Di, mit Preisen', 'ldp'],
        ['Fassung 7: Lukas, Di, ohne Preise', 'ld'],
        ['Fassung 8: Sophie, Di, ohne Preise', 'sd'],
      ], target: 3 } },

  { id: 'schreib-word-editor', name: 'Word-Dateien bearbeiten', status: 'da',
    line: 'Öffnet hochgeladene Word-Dateien direkt in Macro, zum Ändern und Kommentieren ohne zweites Programm.',
    order: 'Das kam als Word-Datei, und so kann es nicht raus. Besserst du es gleich hier aus?',
    done: 'Vertrag geändert, kein anderes Programm geöffnet. Klingt jetzt fast wie ein Vertrag.',
    type: 'mark', data: {
      q: 'Streiche die drei Füllwörter in der Word-Datei',
      mode: 'weg',
      text: 'Wartungsvertrag.docx: Der Drucker wird [[halt]] jeden Monat geprüft und [[irgendwie]] danach abgerechnet. Der Toner ist [[sozusagen]] inbegriffen.' } },

  { id: 'schreib-canvas', name: 'Gemeinsam auf einer Tafel zeichnen', status: 'da',
    line: 'Macht Abläufe sichtbar, auf einer gemeinsamen Tafel für Kästen, Text und Pfeile, an der auch die KI zeichnet.',
    order: 'Nina Roth kommt neu in mein Team. Zeichnest du sie ins Organigramm ein?',
    done: 'Jetzt sieht es jeder: Nach der Auswertung geht es zurück zum Entwurf, wie immer.',
    type: 'draw', data: {
      q: 'Zeichne den Ablauf von der Idee bis zur Auswertung',
      nodes: [[16, 22, 'Idee'], [50, 22, 'Entwurf'], [84, 22, 'Freigabe'], [84, 76, 'Kampagne'], [50, 76, 'Auswertung']],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]] } },

  { id: 'schreib-trash-restore', name: 'Gelöschtes zurückholen', status: 'da',
    line: 'Holt Gelöschtes aus dem Papierkorb zurück, solange die Frist läuft. Danach ist es endgültig weg.',
    order: 'Da liegt etwas Wichtiges im Papierkorb. Holst du es heraus, bevor er geleert wird?',
    done: 'Der Quartalsbericht ist gerettet. Um 12 schluckte der Papierkorb nur noch alte Speisepläne.',
    type: 'slot', data: {
      q: 'Leg das Wiederherstellen vor den Ablauf der Frist',
      rule: '1 Stunde, Dienstag vor 12 Uhr',
      days: ['Mo', 'Di', 'Mi'], from: 8,
      busy: [[0, 8, 16], [1, 8, 10], [1, 13, 14], [2, 8, 12]],
      len: 1, want: [1, 8, 12] } },

  { id: 'schreib-doc-approvals', name: 'Über einen Text abstimmen', status: 'da',
    line: 'Zählt jede Stimme nur für genau eine Fassung des Textes, und nach der Frist steht das Ergebnis fest.',
    order: 'Alle haben über den Slogan abgestimmt, nur nicht alle über denselben. Was zählt?',
    done: 'Eins zu eins, zwei Stimmen zählen nicht. Das steht jetzt fest, auch wenn Jonas noch wirbt.',
    type: 'judge', data: {
      q: 'Es geht um Fassung 3, Frist war Freitag. Zählt die Stimme?',
      yes: 'Zählt', no: 'Zählt nicht',
      cases: [
        { t: 'Sophie sagt Ja', d: 'Abgegeben am Donnerstag, für Fassung 3.', ok: true, why: 'Richtige Fassung, rechtzeitig.' },
        { t: 'Lukas sagt Ja', d: 'Abgegeben am Montag, für Fassung 2. Danach wurde der Text geändert.', ok: false, why: 'Veraltet. Das Ja galt einem anderen Text.' },
        { t: 'Anna sagt Nein', d: 'Abgegeben am Mittwoch, für Fassung 3.', ok: true, why: 'Auch ein Nein ist eine gültige Stimme.' },
        { t: 'Jonas sagt Ja', d: 'Abgegeben am Samstag, für Fassung 3.', ok: false, why: 'Nach der Frist steht das Ergebnis fest.' },
      ] } },

  { id: 'schreib-mermaid-diagrams', name: 'Aus Text wird ein Schaubild', status: 'da',
    line: 'Macht aus ein paar getippten Zeilen ein Schaubild, und auch KI-Kollegen können so für dich zeichnen.',
    order: 'Du tippst lieber, als du zeichnest. Machst du aus unserem Auftragsablauf ein Schaubild?',
    done: 'Drei Zeilen Text, vier Kästen, drei Pfeile. Niemand musste ein Lineal suchen.',
    type: 'compose', data: {
      q: 'Schreib den Ablauf: erst Anfrage, dann Angebot, Auftrag, Rechnung',
      slots: [
        { n: 'Zeile 1', opts: ['Anfrage --> Angebot', 'Rechnung --> Anfrage', 'Umsatz, Umsatz, Umsatz'], ok: 0 },
        { n: 'Zeile 2', opts: ['Auftrag --> Anfrage', 'Sieht schon gut aus', 'Angebot --> Auftrag'], ok: 2 },
        { n: 'Zeile 3', opts: ['Alle zufrieden', 'Auftrag --> Rechnung', 'Rechnung --> Angebot'], ok: 1 },
      ] } },

  { id: 'schreib-artifacts', name: 'Eigene Webseiten veröffentlichen', status: 'da',
    line: 'Stellt fertige Seiten, Entwürfe und Berichte online und hebt jede Version auf, falls die alte besser war.',
    order: 'Die Seite hat eine neue Fassung, aber ist sie besser? Wenn nicht, hol die erste zurück.',
    done: 'Version 1 ist wieder online, Version 2 bleibt im Verlauf und übt noch.',
    type: 'time', data: {
      q: 'Tippe im richtigen Moment: zeigen, erneuern, zurückholen',
      act: 'Schalten',
      steps: ['Version 1 ist online', 'Das Team schaut drauf', 'Version 2 ist online', 'Version 1 ist zurück'],
      speed: 1 } },

  { id: 'schreib-tags-properties', name: 'Etiketten zum Wiederfinden', status: 'da',
    line: 'Klebt Etiketten und eigene Angaben an fast jeden Eintrag, damit du ihn später leicht wiederfindest.',
    order: 'Hier geht ständig etwas unter, neulich eine Notiz. Hilfst du mir mit den Etiketten?',
    done: 'Die Vorführung war es. Gefunden über drei Etiketten, ganz ohne Stöbern.',
    type: 'find', data: {
      q: 'Finde den Eintrag mit #messe, #kunde und #dringend',
      chips: [['#messe', 'm'], ['#kunde', 'k'], ['#dringend', 'd'], ['#büro', 'b'], ['#idee', 'i']],
      items: [
        ['Stand bestellen #messe #dringend', 'md'],
        ['Einladung Linz #messe #kunde', 'mk'],
        ['Glücksrad #messe #idee', 'mi'],
        ['Angebot Graz #kunde #dringend', 'kd'],
        ['Kaffee kaufen #büro #dringend', 'bd'],
        ['Vorführung #messe #kunde #dringend', 'mkd'],
        ['Drucker warten #büro', 'b'],
        ['Kundenbeirat #kunde #idee', 'ki'],
      ], target: 5 } },

  { id: 'schreib-live-queries', name: 'Zahlen, die sich selbst erneuern', status: 'da',
    line: 'Zählt für dich nach und zeigt im Dokument immer den aktuellen Stand, als Zahl, Tabelle oder Diagramm.',
    order: 'Das zählst du jede Woche von Hand. Baust du uns ein Diagramm, das selbst mitzählt?',
    done: 'Die Balken stehen im Dokument und halten sich selbst aktuell. Der längste gehört dir.',
    type: 'hop', data: {
      q: 'Zeig offene Aufgaben je Person als Balken',
      root: 'Frage an die Daten',
      levels: [
        { opts: ['Mails', 'Aufgaben', 'Termine'], ok: 1 },
        { opts: ['nur erledigte Aufgaben', 'nur gelöschte Aufgaben', 'nur offene Aufgaben'], ok: 2 },
        { opts: ['gezählt je Person', 'gezählt je Monat', 'gezählt nach Gefühl'], ok: 0 },
        { opts: ['als Fließtext', 'als Balkendiagramm', 'als einzelne Zahl'], ok: 1 },
      ] } },

  { id: 'schreib-image-generation', name: 'Bilder von der KI malen lassen', status: 'da',
    line: 'Macht aus deiner Beschreibung ein Bild, das du bearbeiten und gleich in Nachrichten setzen kannst.',
    order: 'Deine Einladung zum Kundentag braucht ein Bild: dein Schreibtisch, gemalt. Beschreibst du es?',
    done: 'Der Schreibtisch ziert die Einladung. So aufgeräumt war er noch nie.',
    type: 'compose', data: {
      q: 'Beschreib das Bild so genau, dass man es malen kann',
      slots: [
        { n: 'Motiv', opts: ['Was Schönes', 'Irgendwas mit Büro', 'Ein Schreibtisch am Fenster in der Morgensonne'], ok: 2 },
        { n: 'Stil', opts: ['Nicht hässlich', 'Aquarell in ruhigen Farben', 'Kunst halt'], ok: 1 },
        { n: 'Format', opts: ['Querformat für die Einladung', 'Rund, aber eckig', 'Groß, nur kleiner'], ok: 0 },
      ] } },

  { id: 'schreib-zip-folder-upload', name: 'Ganze Ordner auf einmal hochladen', status: 'da',
    line: 'Lädt ganze Ordner und gepackte ZIP-Dateien in einem Zug hoch, statt jede Datei einzeln.',
    order: 'Die Agentur hat die ganze Messe in eine ZIP-Datei gepackt. Lädst du sie zu uns hoch?',
    done: 'Alles da, jeder Ordner an seinem Platz. Die Kostenliste leider auch.',
    type: 'draw', data: {
      q: 'Bau die Ordner aus der ZIP-Datei bei uns wieder auf',
      nodes: [[50, 16, 'messe.zip'], [18, 50, 'Fotos'], [68, 50, 'Listen'], [18, 84, 'stand.jpg'], [50, 84, 'gäste.xlsx'], [86, 84, 'kosten.xlsx']],
      edges: [[0, 1], [0, 2], [1, 3], [2, 4], [2, 5]] } },

  { id: 'schreib-design-files', name: 'In Grafikdateien hineinschauen', status: 'da',
    line: 'Zeigt, was in Figma-, Illustrator- und Photoshop-Dateien steckt, etwa Texte, Farben und einzelne Ebenen.',
    order: 'Die Agentur hat eine Photoshop-Datei geschickt. Schaust du nach Texten und Farben?',
    done: 'Texte und Farben sind heraus. Die leeren Ebenen dürfen weiter leer sein.',
    type: 'catch', data: {
      q: 'Fang Texte und Farben, lass leere Ebenen ziehen',
      good: ['Text: „Willkommen“', 'Farbe: Himmelblau', 'Text: „Anmelden“', 'Farbe: Signalrot'],
      bad: ['Ebene 12, leer', 'Leere Ebene', 'Ebene 47, leer'],
      need: 6 } },

  { id: 'schreib-wissen-live-ansichten', name: 'Eine Übersicht, überall dieselbe', status: 'bau',
    line: 'Deine Übersicht soll in Chat, Dokument und auf der Tafel gleich aussehen. Ein Baukasten dafür ist geplant.',
    order: 'Du willst die wichtigsten Zahlen jeden Morgen sehen. Stellst du dir die Übersicht zusammen?',
    done: 'Kurve, Liste und Zahl passen genau nebeneinander. Speichern, teilen, zurücklehnen.',
    type: 'route', data: {
      q: 'Verteile 12 Spalten Breite auf die Bausteine',
      total: 12, unit: 'Spalten',
      lanes: [
        { n: 'Verlaufskurve', need: 6, tip: 'die halbe Breite' },
        { n: 'Aufgabenliste', need: 4, tip: 'ein Drittel der Breite' },
        { n: 'Eine Zahl', need: 2, tip: 'zwei Spalten genügen' },
      ] } },

  { id: 'schreib-dokument-signatur', name: 'PDF mit ID Austria unterschreiben', status: 'bau',
    line: 'Ein PDF sollst du direkt in Macro prüfen und mit ID Austria unterschreiben können, auch am Handy.',
    order: 'Der Agenturvertrag braucht deine Unterschrift, und du sitzt im Zug. Machst du es am Handy?',
    done: 'Geprüft, unterschrieben, abgelegt. Der Drucker hat nichts davon mitbekommen.',
    type: 'order', data: {
      q: 'Tippe die Schritte zur Unterschrift in die richtige Reihenfolge',
      steps: ['PDF in Macro öffnen', 'Inhalt in Ruhe prüfen', 'Auf „Unterschreiben“ tippen', 'Mit ID Austria bestätigen', 'Unterschriebenes PDF ablegen'] } },

  { id: 'schreib-agent-mockup-canvas', name: 'KI zeigt Varianten vor dem Umbau', status: 'idee',
    line: 'Ein KI-Kollege könnte vor jeder Änderung am Aussehen Varianten mit Bild zeigen, und du gibst eine frei.',
    order: 'Drei Varianten für den neuen Knopf hängen an der Tafel. Welche gibst du zum Bau frei?',
    done: 'Variante B geht zum Bau. A und C bleiben an der Tafel, als Mahnung.',
    type: 'judge', data: {
      q: 'Der Knopf soll am Handy groß und lesbar sein. Wird das gebaut?',
      yes: 'Zum Bau', no: 'Zurück',
      cases: [
        { t: 'Variante A', d: 'Screenshot am Handy: Knopf winzig, hellgraue Schrift auf Weiß.', ok: false, why: 'Weder groß noch lesbar.' },
        { t: 'Variante B', d: 'Screenshot am Handy: Knopf über die ganze Breite, dunkle Schrift auf Hell.', ok: true, why: 'Groß, lesbar, mit Bild belegt.' },
        { t: 'Variante C', d: 'Kein Screenshot, nur der Satz „Sieht super aus“.', ok: false, why: 'Ohne Bild keine Freigabe.' },
      ] } },
]);
