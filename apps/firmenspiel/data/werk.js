// Projektleitung: Aufgaben und Projekte. Format siehe data/FORMAT.md
V.add('werk', [
  { id: 'werk-tasks', name: 'Aufgaben anlegen und abhaken', status: 'da',
    line: 'Hält fest, wer was bis wann macht, wie eilig es ist und wie weit ihr seid, damit nichts liegen bleibt.',
    order: 'Das Dach tropft, und jeder glaubt, ein anderer kümmert sich. Legst du eine Aufgabe an?',
    done: 'Der Drucker druckt, der Haken sitzt. Nur das Papierfach ist schon wieder leer.',
    type: 'order', data: {
      q: 'Bring die Aufgabe von der Idee bis zum Haken',
      steps: ['Aufgabe „Drucker streikt“ anlegen', 'Max als Zuständigen eintragen', 'Max setzt „In Arbeit“', 'Max repariert den Drucker', 'Max setzt „Erledigt“'],
    } },

  { id: 'werk-initiatives', name: 'Aufgaben zu Projekten bündeln', status: 'da',
    line: 'Fasst Aufgaben und Leute zu einem Projekt zusammen. Frist, Fortschritt und Absprachen stehen an einem Ort.',
    order: 'Die Ausschreibung Feldkirch liegt lose herum. Machst du ein eigenes Projekt daraus?',
    done: 'Zwei Projekte, zwei Fortschrittsbalken, kein Haufen mehr.',
    type: 'sort', data: {
      q: 'Leg jede Aufgabe in ihr Projekt',
      bins: ['Messe', 'Büroumbau'],
      cards: [
        ['Messestand buchen', 0],
        ['Trennwände im Großraum einbauen', 1],
        ['Eintrittskarten an Kunden schicken', 0],
        ['Elektriker für den zweiten Stock holen', 1],
        ['Schreibtische umstellen', 1],
        ['Vorführung für Standbesucher proben', 0],
      ],
    } },

  { id: 'werk-duplicate-detection', name: 'Doppelte Aufgaben vermeiden', status: 'da',
    line: 'Zeigt beim Anlegen ähnliche Aufgaben, die es schon gibt, damit niemand dieselbe Arbeit zweimal macht.',
    order: 'Du legst gern schnell Aufgaben an. Siehst du vorher nach, ob es sie schon gibt?',
    done: 'Nichts wird zweimal gemacht. Weiter geht es in der Aufgabe, die schon da war.',
    type: 'memo', data: {
      q: 'Finde Aufgaben, die dasselbe meinen',
      pairs: [
        ['Raum buchen', 'Raum reservieren'],
        ['Angebot prüfen', 'Offerte checken'],
        ['Toner kaufen', 'Toner besorgen'],
        ['Gäste einladen', 'Einladung senden'],
      ],
    } },

  { id: 'werk-agent-assignment', name: 'Arbeit an KI-Kollegen abgeben', status: 'da',
    line: 'Gibt eine Aufgabe an einen KI-Kollegen. Er bereitet vor, du prüfst, und jeder sieht, wer dran ist.',
    order: 'Auf deiner Liste steht eine dringende Risikobewertung. Soll Nova dir dabei helfen?',
    done: 'Jede Aufgabe hat genau einen KI-Kollegen, und alle arbeiten schon. Kaffee will keiner.',
    type: 'link', data: {
      q: 'Gib jeder Aufgabe genau einen KI-Kollegen',
      pairs: [
        ['Angebot ins Englische', 'KI für Übersetzung'],
        ['Belege zusammenrechnen', 'KI für Buchhaltung'],
        ['Fehler im Programm beheben', 'KI für Programmierung'],
        ['Mitbewerber vergleichen', 'KI für Recherche'],
      ],
    } },

  { id: 'werk-task-dependencies', name: 'Aufgaben, die aufeinander warten', status: 'da',
    line: 'Zeigt, welche Aufgabe auf eine andere wartet, und lässt sie erst abhaken, wenn die andere fertig ist.',
    order: 'Alle warten aufeinander, und nichts geht weiter. Was muss zuerst erledigt werden?',
    done: 'Nichts hängt mehr. Der Server läuft, und das erste Hindernis lag auf deinem Tisch.',
    type: 'order', data: {
      q: 'Räum die Hindernisse der Reihe nach weg',
      steps: ['Budget freigeben', 'KI-Server bestellen', 'Gelieferten Server einbauen', 'Eingebauten Server einrichten', 'Team arbeitet mit dem Server'],
    } },

  { id: 'werk-saved-views', name: 'Eigene Listen speichern', status: 'da',
    line: 'Speichert deine Auswahl von Aufgaben oder Mails unter einem Namen, zum schnellen Öffnen und zum Teilen.',
    order: 'Jeden Morgen suchst du deine offenen Aufgaben zusammen. Baust du dir eine feste Liste?',
    done: 'Links steht jetzt „Meine offenen“. Morgen früh reicht ein Klick, auch vor dem ersten Kaffee.',
    type: 'find', data: {
      q: 'Filter, bis nur deine offene Aufgabe übrig ist',
      chips: [['Aufgabe', 'a'], ['Mail', 'e'], ['meine', 'm'], ['offen', 'o'], ['erledigt', 'r']],
      items: [
        ['Drucker prüfen, von Max, offen', 'ao'],
        ['Mail vom Finanzamt, meine, offen', 'emo'],
        ['Bewerbung lesen, meine, erledigt', 'amr'],
        ['Angebot prüfen, meine, offen', 'amo'],
        ['Belege ablegen, von Anna, erledigt', 'ar'],
        ['Mail von Sophie, meine, erledigt', 'emr'],
        ['Messe planen, von Jonas, offen', 'ao'],
        ['Mail an Tobias, von Clara, offen', 'eo'],
      ],
      target: 3,
    } },

  { id: 'werk-templates', name: 'Vorlagen für Aufgaben und Projekte', status: 'da',
    line: 'Speichert Texte und erste Aufgaben als Muster, auch aus einem laufenden Projekt, damit ihr schneller startet.',
    order: 'Das lief gut und kommt nächstes Jahr wieder. Machst du eine Vorlage daraus?',
    done: 'Die Vorlage steht. Die nächste Messe startet mit einem Klick statt mit einem leeren Blatt.',
    type: 'mark', data: {
      q: 'Streich Personen und Termine, der Rest bleibt als Vorlage',
      mode: 'weg',
      text: 'Messe: [[Sophie]] bucht den Stand bis zum [[3. Mai]]. [[Jonas]] bestellt die Prospekte. Am [[12. Juni]] wird aufgebaut, danach wird vorgeführt.',
    } },

  { id: 'werk-task-standard', name: 'Klare Regeln für jede Aufgabe', status: 'da',
    line: 'Legt fest, was in jeder Aufgabe stehen muss, damit Menschen und KI-Kollegen wissen, was zu tun ist.',
    order: 'Hier steht „Ding machen, irgendwann“. Die Aufgabe ist von dir. Bringst du sie in Form?',
    done: 'Klarer Titel, echte Frist. Jetzt wissen Mensch und KI, was gemeint war.',
    type: 'mix', data: {
      q: 'Schieb Titel, Text und Frist auf den Team-Standard',
      sliders: [
        { n: 'Titel', lo: 40, hi: 60, start: 6, low: 'nur „Ding“', high: 'halber Roman' },
        { n: 'Beschreibung', lo: 50, hi: 72, start: 4, low: 'zu dünn', high: 'liest niemand' },
        { n: 'Frist', lo: 28, hi: 48, start: 95, low: 'war gestern', high: 'irgendwann' },
      ],
    } },

  { id: 'werk-aufgaben-home', name: 'Startseite: Was heute dran ist', status: 'plan',
    line: 'Soll auf der Startseite zeigen, was heute, diese Woche und später dran ist, damit du weißt, womit du anfängst.',
    order: 'Guten Morgen, es ist Montag. Was muss heute von deinem Tisch, und was hat noch Zeit?',
    done: 'Heute sind es nur zwei. Fang mit der ersten an, der Rest wartet brav.',
    type: 'sort', data: {
      q: 'Heute ist Montag. Sortier nach Fälligkeit',
      bins: ['Heute', 'Diese Woche', 'Später'],
      cards: [
        ['Fällig in zwei Stunden: Angebot freigeben', 0],
        ['Fällig nächsten Monat: Wartungsvertrag prüfen', 2],
        ['Fällig übermorgen: Kundentermin vorbereiten', 1],
        ['Fällig heute Abend: Urlaub freigeben', 0],
        ['Fällig in einem halben Jahr: Messestand buchen', 2],
        ['Fällig diesen Freitag: Quartalsbericht abgeben', 1],
      ],
    } },

  { id: 'werk-tasks-external', name: 'Aufgaben an Partner schicken', status: 'da',
    line: 'Gibt eine Aufgabe per E-Mail-Adresse auch an Leute außer Haus, damit sie nicht auf einem Zettel verloren geht.',
    order: 'Der Elektriker gehört nicht zum Team. Gibst du ihm die Aufgabe trotzdem?',
    done: 'Die Aufgabe ist beim Elektriker. Am Freitag kommt das Foto, hoffentlich mit Strom.',
    type: 'compose', data: {
      q: 'Schick die Aufgabe an den Elektriker',
      slots: [
        { n: 'An', opts: ['Alle im eigenen Team', 'Mailadresse des Elektrikers', 'Zettel an der Kaffeemaschine'], ok: 1 },
        { n: 'Aufgabe', opts: ['Mach mal was mit Strom', 'Du weißt schon', 'Zwei neue Steckdosen im Serverraum setzen'], ok: 2 },
        { n: 'Ergebnis', opts: ['Bis Freitag ein Foto der fertigen Steckdosen', 'Behalt es ruhig für dich', 'Lass dich überraschen, wir auch'], ok: 0 },
      ],
    } },

  { id: 'werk-inbox', name: 'Eingangskorb für alles Neue', status: 'da',
    line: 'Sammelt neue Dateien, Notizen und Daten unverändert an einem festen Platz, damit nichts verloren geht.',
    order: 'Auf deinem Tisch liegt Neues neben Altem. Legst du nur das Neue in den Eingangskorb?',
    done: 'Alles Neue liegt unverändert im Eingangskorb. Verloren ging nur die Unordnung.',
    type: 'catch', data: {
      q: 'Fang alles Neue für den Eingangskorb',
      good: ['Neue Notiz', 'Neue Datei', 'Neue Daten', 'Neuer Beleg'],
      bad: ['Schon abgelegt', 'Längst erledigt', 'Liegt im Archiv'],
      need: 6,
    } },

  { id: 'werk-queue', name: 'Angefangenes zuerst fertig machen', status: 'da',
    line: 'Merkt sich den Stand jeder Aufgabe auch nach einer Pause und bringt Angefangenes vor Neuem zur Prüfung.',
    order: 'Gestern war mittendrin der Strom weg. Schaust du mit mir, wie weit jede Aufgabe ist?',
    done: 'Nichts vergessen. Erst wird Angefangenes fertig, dann kommt Neues dran.',
    type: 'sort', data: {
      q: 'Leg jede Aufgabe an ihre Station',
      bins: ['Weiterführen', 'Zur Prüfung', 'Neu, wartet'],
      cards: [
        ['Preisliste ist halb fertig', 0],
        ['Bericht ist fertig, aber ungeprüft', 1],
        ['Eben eingetroffen, niemand hat begonnen', 2],
        ['Angefangen, steht bei Schritt 3 von 5', 0],
        ['Neue Idee, noch nicht begonnen', 2],
        ['Handbuch ist fertig, die Abnahme fehlt', 1],
      ],
    } },

  { id: 'werk-receipts', name: 'Belegen, dass etwas fertig ist', status: 'da',
    line: 'Hängt an fertige Arbeit einen Beleg mit Quellen, Tests und Grenzen, damit „fertig“ auch fertig heißt.',
    order: 'Alle rufen „fertig“. Gibst du deinen Stempel bitte nur, wo ein Beleg dranhängt?',
    done: 'Zwei Stempel vergeben, zwei Aufgaben freundlich zurückgeschickt.',
    type: 'judge', data: {
      q: 'Stemple nur, was wirklich belegt ist',
      yes: 'Stempeln', no: 'Zurück',
      cases: [
        { t: 'Suche repariert', d: '„Müsste jetzt gehen.“ Getestet hat es noch niemand.', ok: false, why: 'Ohne Test kein Stempel.' },
        { t: 'Preisliste erneuert', d: 'Quelle verlinkt, Tests bestanden, Grenze genannt: gilt nur für Mai.', ok: true, why: 'Quelle, Test und Grenze sind da.' },
        { t: 'Kundenliste eingelesen', d: 'Quelle genannt, alle Zeilen geprüft. Altkunden fehlen, und das steht dabei.', ok: true, why: 'Eine ehrlich genannte Grenze gehört in den Beleg.' },
        { t: 'Marktbericht geschrieben', d: 'Schöner Text. Woher die Zahlen kommen, steht nirgends.', ok: false, why: 'Ohne Quelle kein Beleg.' },
      ],
    } },

  { id: 'werk-pipelines', name: 'Nach einem Absturz weitermachen', status: 'da',
    line: 'Setzt beim Einlesen großer Datenmengen Lesezeichen und macht nach einem Abbruch genau dort weiter.',
    order: 'Wir lesen tausend Seiten Verträge ein, und im Serverraum wird gewerkelt. Sicherst du mit?',
    done: 'Abgestürzt und trotzdem fertig. Von vorn anfangen musste niemand.',
    type: 'time', data: {
      q: 'Tipp im richtigen Moment und sichere den Stand',
      act: 'Sichern',
      steps: ['Seite 300 ist gesichert', 'Seite 600 ist gesichert', 'Absturz, weiter ab 600', 'Seite 1000, fertig'],
      speed: 1,
    } },

  { id: 'werk-module-overview', name: 'Welcher Programmteil fertig ist', status: 'da',
    line: 'Zeigt je Programmteil, was fertig, offen, getestet und belegt ist. Eine Gesamtansicht ist noch geplant.',
    order: 'Du willst die neue Version freigeben. Bei wie vielen Teilen fehlt noch der Beleg?',
    done: 'Drei Teile brauchen noch einen Beleg. Jetzt weißt du, wo du klopfen musst.',
    type: 'calc', data: {
      q: 'Wähl die Formel, die fehlende Belege zählt',
      head: ['Teil', 'Stand', 'Beleg'],
      rows: [
        ['Kalender', 'fertig', 'da'],
        ['Suche', 'im Test', 'fehlt'],
        ['Mail', 'im Bau', 'fehlt'],
        ['Einsatzplan', 'im Test', 'fehlt'],
      ],
      label: 'Ohne Beleg',
      opts: ['=ZÄHLENWENN(C1:C4;"da")', '=SUMME(C1:C4)', '=ZÄHLENWENN(C1:C4;"fehlt")'],
      ok: 2,
      result: '3',
    } },

  { id: 'werk-task-board-timeline', name: 'Aufgaben im Zeitplan verschieben', status: 'da',
    line: 'Zeigt dieselben Aufgaben als Liste, Tafel oder Zeitplan mit Beginn und Frist, damit du jeden Stau früh siehst.',
    order: 'Dein Montag ist voll. Ziehst du „Preise prüfen“ bitte auf Mittwochvormittag?',
    done: 'Kein Stau mehr. Der Montag atmet auf, der Mittwoch ist vorbereitet.',
    type: 'slot', data: {
      q: 'Zieh die Aufgabe in eine freie Lücke',
      rule: '2 Stunden, Mittwoch zwischen 8 und 12 Uhr',
      days: ['Mo', 'Di', 'Mi'],
      from: 8,
      busy: [[0, 8, 12], [0, 13, 16], [1, 8, 10], [1, 14, 16], [2, 8, 9], [2, 11, 13]],
      len: 2,
      want: [2, 8, 12],
    } },

  { id: 'werk-aufgaben-releases', name: 'Was ins nächste Update kommt', status: 'plan',
    line: 'Soll Aufgaben zu einem Update bündeln, verschieben und als ausgeliefert markieren, wie Pakete im Versand.',
    order: 'Das Update für Mai geht heute raus. Entscheidest du, was mitkommt und was weiterrückt?',
    done: 'Mai ist ausgeliefert. Der Juni hat auch etwas, worauf er sich freuen kann.',
    type: 'route', data: {
      q: 'Verteil 10 Aufgaben auf die Updates',
      total: 10,
      unit: 'Aufgaben',
      lanes: [
        { n: 'Update Mai', need: 6, tip: '6 sind fertig' },
        { n: 'Update Juni', need: 3, tip: '3 sind noch offen' },
        { n: 'Ohne Update', need: 1, tip: '1 ist nur eine Idee' },
      ],
    } },

  { id: 'werk-ergebnisvertrag', name: 'Aufträge vorab klar festlegen', status: 'plan',
    line: 'Vor jedem Auftrag soll feststehen, was herauskommt, wer es macht, wie viel Aufwand es ist und wann Schluss ist.',
    order: 'Mit leeren Feldern fange ich nicht an. Füllst du den Auftrag bitte ganz aus?',
    done: 'Alle Felder gefüllt, Unterschrift drauf. Überraschungen sind nicht vorgesehen.',
    type: 'compose', data: {
      q: 'Füll den Auftrag so aus, dass man ihn unterschreiben kann',
      slots: [
        { n: 'Ergebnis', opts: ['Irgendwas mit Messe', 'Ein Standplan als PDF', 'Mal schauen, was passiert'], ok: 1 },
        { n: 'Bereich', opts: ['Nur der Ordner „Messe“', 'Überall, wo gerade Platz ist', 'Auch die Schubladen der Buchhaltung'], ok: 0 },
        { n: 'Ende', opts: ['Wenn keiner mehr hinschaut', 'Lieber nie', 'Fertig, wenn Sophie den Plan abnimmt'], ok: 2 },
      ],
    } },

  { id: 'werk-auftragskette', name: 'Vor dem Start alles prüfen', status: 'plan',
    line: 'Vor dem Start sollen Anmeldung, KI und Browser geprüft werden. Danach beginnt jeder Schritt von selbst.',
    order: 'Heute Nacht soll alles allein durchlaufen. Prüfst du vorher Anmeldung, KI und Browser?',
    done: 'Alles geprüft, alles durchgelaufen. Dabei sein musste niemand.',
    type: 'time', data: {
      q: 'Prüf jedes Glied der Kette im richtigen Moment',
      act: 'Prüfen',
      steps: ['Anmeldung gilt noch', 'KI antwortet', 'Browser ist bereit', 'Kette läuft von selbst'],
      speed: 1.1,
    } },

  { id: 'werk-aufgaben-baum', name: 'Große Aufgaben aufklappen', status: 'idee',
    line: 'Könnte große Aufgaben mit ihren Teilaufgaben zum Aufklappen zeigen, damit du findest, wo es klemmt.',
    order: 'Der Messeauftritt steht still. Klappst du die Aufgabe auf und suchst, was da klemmt?',
    done: 'Es war der Bildschirm. Bestellt, und der ganze Messeauftritt kommt wieder in Gang.',
    type: 'hop', data: {
      q: 'Klapp auf, bis du die Unteraufgabe findest, die alles aufhält',
      root: 'Messeauftritt',
      levels: [
        { opts: ['Prospekte: alles erledigt', 'Stand: hier klemmt etwas', 'Anreise: alles erledigt'], ok: 1 },
        { opts: ['Standwände: erledigt', 'Standlicht: erledigt', 'Standtechnik: hier klemmt etwas'], ok: 2 },
        { opts: ['Bildschirm bestellen: hält alles auf', 'Kabel einpacken: erledigt', 'Tablet einrichten: erledigt'], ok: 0 },
      ],
    } },

  { id: 'werk-roadmap-canvas', name: 'Zeitplan mit Etappen zeichnen', status: 'idee',
    line: 'Könnte Etappen als Zeitplan aufzeichnen und Aufgaben und Dokumente dranhängen, damit alle den Weg kennen.',
    order: 'Zeichnest du mir den Weg der neuen App auf, vom Entwurf bis zum Verkaufsstart?',
    done: 'Der Weg ist aufgezeichnet, und an jeder Etappe hängt, was dazugehört.',
    type: 'draw', data: {
      q: 'Verbinde Etappen, Aufgaben und Dokument nach Vorlage',
      nodes: [[16, 25, 'Entwurf'], [50, 25, 'Testphase'], [84, 25, 'Verkaufsstart'], [16, 75, 'Design machen'], [50, 75, 'Fehler beheben'], [84, 75, 'Preisliste']],
      edges: [[0, 1], [1, 2], [0, 3], [1, 4], [2, 5]],
    } },
]);
