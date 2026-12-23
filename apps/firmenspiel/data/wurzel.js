// Firmenwissen: das Second Brain. Ein Handgriff je Funktion aus katalog/wurzel.json. Es spricht Felix.
V.add('wurzel', [
  { id: 'wurzel-trampolin-navigation', name: 'Schritt für Schritt zur Antwort', status: 'da',
    line: 'Wie Schilder im Baumarkt: Die KI folgt kurzen Wegweisern zur Antwort, statt jedes Regal abzusuchen.',
    order: 'Clara ist neu und fragt, wie man bei uns Urlaub beantragt. Zeigst du ihr den kurzen Weg?',
    done: 'Drei Schritte bis zum Urlaubsantrag. Alles andere durfte weiterschlafen.',
    type: 'hop', data: {
      q: 'Spring zur Antwort: Wie beantrage ich Urlaub?',
      root: 'Firmenwissen',
      levels: [
        { opts: ['Wie das Team arbeitet', 'Welche Kunden wir haben', 'Welche Rechner im Serverraum stehen'], ok: 0 },
        { opts: ['Angebote schreiben', 'Abwesenheit regeln', 'Räume buchen'], ok: 1 },
        { opts: ['Homeoffice melden', 'Dienstreise melden', 'Urlaub beantragen'], ok: 2 },
      ],
    } },

  { id: 'wurzel-search-operators', name: 'Suche gezielt eingrenzen', status: 'da',
    line: 'Sucht in Mails, Dokumenten, Chats und Terminen. Kurze Zusätze wie „from:Sophie“ lassen nur Passendes übrig.',
    order: 'Donautal hat dich eingeladen, aber wo steckt die Mail? Suchst du sie heraus?',
    done: 'Eine Mail übrig, und zwar die richtige. Die alte darf im Archiv bleiben.',
    type: 'find', data: {
      q: 'Finde Sophies Mail zur Messe, ohne Archiv',
      chips: [['Mail', 'e'], ['von Sophie', 's'], ['zur Messe', 'm'], ['ohne Archiv', 'n'], ['Dokument', 'd']],
      items: [
        ['Mail von Tobias: Messe', 'emn'],
        ['Mail von Sophie: Parkplatz', 'esn'],
        ['Dokument von Sophie: Messe', 'dsmn'],
        ['Mail von Sophie: Messe', 'esmn'],
        ['Archiv, Mail von Sophie: Messe', 'esm'],
        ['Dokument von Tobias: Messe', 'dmn'],
        ['Termin von Sophie: Parkplatz', 'sn'],
        ['Chat von Tobias: Parkplatz', 'n'],
      ],
      target: 3,
    } },

  { id: 'wurzel-brain-sync', name: 'Neuestes Firmenwissen holen', status: 'da',
    line: 'Ein Befehl holt Änderungen und neue Bereiche zu dir und frischt die Übersichten auf. So liest du nichts Altes.',
    order: 'Anna hat gestern die Spesenregel geändert. Bei dir steht noch die alte. Holst du die neue?',
    done: 'Annas Eintrag ist da. Er war nie weg, nur noch nicht hier.',
    type: 'time', data: {
      q: 'Tippe im richtigen Moment, bis alles auf dem neuesten Stand ist',
      act: 'Abgleichen',
      steps: ['Gemeinsamer Stand geholt', 'Neuer Bereich gefunden', 'Übersichten neu gebaut'],
      speed: 0.9,
    } },

  { id: 'wurzel-schluessel-katalog', name: 'Per Nummer direkt zum Eintrag', status: 'da',
    line: 'Eine Projektnummer, eine Norm oder ein Fehlercode führt direkt zum passenden Eintrag, ohne langes Suchen.',
    order: 'Auf deinem Zettel stehen vier Nummern ohne Erklärung. Zeigst du mir, welche wohin führt?',
    done: 'Vier Nummern, vier Treffer. Das dicke Handbuch blieb zu.',
    type: 'link', data: {
      q: 'Verbinde jede Nummer mit dem richtigen Eintrag',
      pairs: [
        ['Fehlercode E-42', 'Lösung zu Fehler E-42'],
        ['Projektnummer 17', 'Akte von Projekt 17'],
        ['Norm N-9', 'Regeltext der Norm N-9'],
        ['Belegnummer 305', 'Beleg 305'],
      ],
    } },

  { id: 'wurzel-fundstellen', name: 'Den Weg zur Antwort merken', status: 'da',
    line: 'Merkt sich, wo eine Antwort steht und wo du vergeblich gesucht hast. Den Inhalt selbst speichert es nie.',
    order: 'Du hast die Kündigungsfrist fürs Büro gefunden. Speicherst du bitte nur den Weg dorthin?',
    done: 'Der Weg ist markiert. Die Sackgasse auch, die muss keiner mehr testen.',
    type: 'mark', data: {
      q: 'Streiche alles hinter „Inhalt“. Nur der Weg bleibt.',
      mode: 'weg',
      text: 'Weg zur Kündigungsfrist: Archiv, Ordner Büromiete, Vertrag. Sackgasse: Mailsuche. Inhalt: [[drei Monate]], [[schriftlich]].',
    } },

  { id: 'wurzel-lernpflicht', name: 'KI ans Aufschreiben erinnern', status: 'da',
    line: 'Hat die KI etwas recherchiert und nichts notiert, wird sie einmal angehalten. So geht Wissen nicht verloren.',
    order: 'Drei KI-Kollegen wollen Feierabend machen. Lässt du nur gehen, wer sein Wissen dalässt?',
    done: 'Alle durch, jeder mit Notiz oder Ausrede. Pardon, Begründung.',
    type: 'judge', data: {
      q: 'Halte an, wer geforscht und nichts notiert hat',
      yes: 'Durchlassen', no: 'Anhalten',
      cases: [
        { t: 'Kiwi will Feierabend machen', d: 'Zwei Stunden geforscht. Kein Eintrag im Firmenwissen, keine Begründung.', ok: false, why: 'Erst aufschreiben oder kurz begründen.' },
        { t: 'Byte hat den Fehler gefunden', d: 'Geforscht, und der neue Eintrag liegt schon im Firmenwissen.', ok: true, why: 'Das Wissen ist abgelegt.' },
        { t: 'Luma fand nichts Neues', d: 'Geforscht, kein Eintrag. Der Satz dazu: „Stand schon alles im Firmenwissen.“', ok: true, why: 'Ein Satz Begründung genügt.' },
      ],
    } },

  { id: 'wurzel-schichten-modell', name: 'Wissen nach Haltbarkeit ordnen', status: 'da',
    line: 'Fünf Schichten: unten Grundsätze, oben Tageszettel. Wichtiges stützt sich nie auf etwas Kurzlebiges.',
    order: 'Unser Firmenwissen ruht gerade auf einem Klebezettel. Was gehört stattdessen nach unten?',
    done: 'Unten liegt, was bleibt. Oben liegt, was morgen weg ist.',
    type: 'order', data: {
      q: 'Staple von unten nach oben, das Stabilste zuerst',
      steps: ['Grundsatz: gilt immer', 'Ablauf: gilt ein Jahr', 'Projekt: gilt drei Monate', 'Wochenplan: gilt sieben Tage', 'Zettel: gilt bis heute Abend'],
    } },

  { id: 'wurzel-semantisches-erinnern', name: 'In eigenen Worten suchen', status: 'da',
    line: 'Die Suche versteht auch, was du meinst, nicht nur das genaue Wort. Du bekommst nur die wenigen passenden Einträge.',
    order: 'Jemand tippt „Wie kriege ich frei?“ in die Suche. Fängst du ein, was damit gemeint ist?',
    done: 'Kein Wort war gleich, gemeint war dasselbe. Das Druckerpapier blieb draußen.',
    type: 'catch', data: {
      q: '„Wie kriege ich frei?“ Fang, was dazu passt',
      good: ['Urlaubsantrag', 'Resturlaub', 'Sonderurlaub', 'Brückentage'],
      bad: ['Druckerpapier', 'Parkplatz', 'Serverraum'],
      need: 6,
    } },

  { id: 'wurzel-fehlerbilder', name: 'Gelöste Pannen festhalten', status: 'da',
    line: 'Hält fest, was kaputt war, woran es lag, was geholfen hat und wie man es prüft. Für das nächste Mal.',
    order: 'Der Drucker druckt wieder leer, und nur du weißt, warum. Schreibst du es diesmal auf?',
    done: 'Beim nächsten Mal steht die Lösung schon da. Der Drucker leider auch.',
    type: 'compose', data: {
      q: 'Symptom: Der Drucker druckt leer. Füll die Karte aus.',
      slots: [
        { n: 'Ursache', opts: ['Er mag uns nicht', 'Die Patrone ist leer', 'Vermutlich Vollmond'], ok: 1 },
        { n: 'Lösung', opts: ['Ihm gut zureden', 'Das Büro wechseln', 'Patrone tauschen'], ok: 2 },
        { n: 'Prüfung', opts: ['Testseite drucken und ansehen', 'Wird schon passen', 'In zehn Jahren nachsehen'], ok: 0 },
      ],
    } },

  { id: 'wurzel-backlinks', name: 'Wo ein Eintrag überall vorkommt', status: 'da',
    line: 'Zeigt zu jedem Eintrag, welche anderen auf ihn verweisen. So vergisst du beim Ändern keine Stelle.',
    order: 'Du willst die Zahlungsfrist ändern. Schaust du vorher, wo sie überall drinsteckt?',
    done: 'Vier Stellen hängen daran. Gut, dass wir vorher gefragt haben.',
    type: 'draw', data: {
      q: 'Verbinde alles, was auf die Zahlungsfrist verweist',
      nodes: [[50, 50, 'Zahlungsfrist'], [18, 20, 'Angebot'], [82, 20, 'Rechnung'], [18, 80, 'Vertrag'], [82, 80, 'Mahnung']],
      edges: [[1, 0], [2, 0], [3, 0], [4, 0]],
    } },

  { id: 'wurzel-review-verfall', name: 'Vom alten zum gültigen Eintrag', status: 'da',
    line: 'Überholte Einträge werden nicht gelöscht, sondern zeigen auf die neue Fassung. So weiß jeder, was gilt.',
    order: 'Jemand hat noch mit der Preisliste vom Vorjahr gerechnet. Zeigst du, was heute gilt?',
    done: 'Das Alte bleibt liegen und zeigt höflich auf das Neue.',
    type: 'memo', data: {
      q: 'Finde zu jedem alten Eintrag den Nachfolger',
      pairs: [
        ['Handbuch alt', 'Handbuch neu'],
        ['Preise Vorjahr', 'Preise heute'],
        ['Organigramm 1', 'Organigramm 2'],
        ['Regel bis Mai', 'Regel ab Juni'],
      ],
    } },

  { id: 'wurzel-brain-check', name: 'Einträge vor dem Speichern prüfen', status: 'da',
    line: 'Prüft, ob Angaben fehlen, Nummern doppelt sind oder Verweise ins Leere führen. Mit Fehler wird nicht gespeichert.',
    order: 'Drei Einträge warten aufs Speichern. Prüfst du sie, bevor sie im Kundentermin auftauchen?',
    done: 'Zwei Fehler gestoppt, bevor sie jemand zitieren konnte.',
    type: 'judge', data: {
      q: 'Prüfe jeden Eintrag. Mit Fehler wird nicht gespeichert.',
      yes: 'Speichern', no: 'Blockieren',
      cases: [
        { t: 'Eintrag „Schlüsselliste“', d: 'Dieselbe Nummer trägt schon ein anderer Eintrag.', ok: false, why: 'Jede Nummer gibt es nur einmal.' },
        { t: 'Eintrag „Urlaub übertragen“', d: 'Alle Angaben da, Nummer einmalig, alle Verweise führen ans Ziel.', ok: true, why: 'Alles an seinem Platz.' },
        { t: 'Eintrag „Dienstwagen“', d: 'Ein Verweis zeigt auf einen Eintrag, den es nicht gibt.', ok: false, why: 'Der Verweis führt ins Leere.' },
      ],
    } },

  { id: 'wurzel-entscheidungs-ledger', name: 'Entscheidungen festhalten', status: 'da',
    line: 'Jede Entscheidung bekommt Nummer, Datum, Quelle und den Ort, an dem sie gilt. Später weiß jeder, woher sie kam.',
    order: 'Du hast entschieden, dass wir freitags um 14 Uhr schließen. Hältst du das ordentlich fest?',
    done: 'Nummer, Quelle, Ort. Im Herbst fragt keiner mehr, wer das erlaubt hat.',
    type: 'compose', data: {
      q: 'Freitags schließen wir um 14 Uhr. Trag es ein.',
      slots: [
        { n: 'Nummer und Datum', opts: ['E-12 vom 3. März', 'Irgendwann im Frühling', 'Die Sache mit dem Kuchen'], ok: 0 },
        { n: 'Quelle', opts: ['Hat wohl wer gesagt', 'Protokoll der Leitungsrunde vom 3. März', 'Bauchgefühl'], ok: 1 },
        { n: 'Wirkt in', opts: ['Überall und nirgends', 'Weiß Tobias bestimmt', 'Eintrag „Öffnungszeiten“'], ok: 2 },
      ],
    } },

  { id: 'wurzel-brain-faq', name: 'Kurze Antworten zum Nachschlagen', status: 'da',
    line: 'Erklärt rund ums Firmenwissen, wer was sieht, wie du Kollegen einlädst und wie alles aktuell bleibt.',
    order: 'Du hast dir etwas Persönliches notiert. Schaust du nach, ob das jetzt die ganze Firma liest?',
    done: 'Nur du. Die Antwort war kürzer als die Sorge.',
    type: 'hop', data: {
      q: 'Schlag nach: Wer sieht meine persönliche Notiz?',
      root: 'Häufige Fragen',
      levels: [
        { opts: ['Wer darf was?', 'Updates', 'Neuesten Stand holen'], ok: 0 },
        { opts: ['Wer darf löschen?', 'Wer darf ändern?', 'Wer sieht welche Notiz?'], ok: 2 },
        { opts: ['Team-Notiz: das ganze Team', 'Persönliche Notiz: nur du', 'Öffentliche Notiz: alle'], ok: 1 },
      ],
    } },

  { id: 'wurzel-brain-setup-link', name: 'Firmenwissen per Link einrichten', status: 'da',
    line: 'Du gibst der KI einen Link, und sie richtet das Firmenwissen auf deinem Rechner ein. Du beantwortest nur Fragen.',
    order: 'Auf deinem neuen Laptop fehlt noch unser Firmenwissen. Hier ist der Link. Gibst du ihn der KI?',
    done: 'Eingerichtet. Die Arbeit hatte die KI, du hast nur geantwortet.',
    type: 'order', data: {
      q: 'Richte das Firmenwissen ein, vom Link bis zur ersten Notiz',
      steps: ['Link kopieren', 'Link der KI geben', 'Fragen der KI beantworten', 'KI richtet es wie gewünscht ein', 'Erste Notiz hineinlegen'],
    } },

  { id: 'wurzel-brain-doctor', name: 'Selbsttest bei Störungen', status: 'da',
    line: 'Wie das Auslesen in der Autowerkstatt: Ein Befehl prüft die Einrichtung und sagt dir, was nicht stimmt.',
    order: 'Seit dem Serverumzug findest du im Firmenwissen nichts mehr. Behebst du, was der Test meldet?',
    done: 'Drei Befunde, drei Lösungen. Einen Termin hat dafür niemand gebraucht.',
    type: 'link', data: {
      q: 'Verbinde jeden Befund mit der passenden Lösung',
      pairs: [
        ['Ablageort stimmt nicht', 'Richtigen Ort eintragen'],
        ['Hilfsprogramm fehlt', 'Hilfsprogramm nachrüsten'],
        ['Installation abgebrochen', 'Installation fortsetzen'],
      ],
    } },

  { id: 'wurzel-brain-update-hint', name: 'Hinweis auf veraltete Programme', status: 'da',
    line: 'Meldet gleich beim Start, wenn die Programme hinter dem Firmenwissen veraltet sind. Dann holst du die neuen.',
    order: 'Guten Morgen. Beim Start kommt ein Hinweis: Manches ist veraltet. Holst du erst das Update?',
    done: 'Neue Fassung geholt. Der Arbeitstag darf jetzt anfangen.',
    type: 'catch', data: {
      q: 'Fang beim Start alles, was veraltet ist',
      good: ['Grundgerüst veraltet', 'Suche veraltet', 'Prüfung veraltet'],
      bad: ['Abgleich aktuell', 'Vorlagen aktuell', 'Selbsttest aktuell'],
      need: 5,
    } },

  { id: 'wurzel-significance-router', name: 'Wichtiges vom Rest trennen', status: 'bau',
    line: 'Soll alles Eingehende sortieren: Beschluss, Aufgabe, Fakt, Widerspruch, unwichtig oder erst zu prüfen.',
    order: 'Heute kam viel rein, das meiste war „Haha“. Trennst du Beschlüsse und Aufgaben vom Rest?',
    done: 'Beschlüsse und Aufgaben liegen richtig. Das „Haha“ durfte gehen.',
    type: 'sort', data: {
      q: 'Drei der sechs Fächer: Leg jede Nachricht ins richtige',
      bins: ['Entscheidung', 'Aufgabe', 'Unwichtig'],
      cards: [
        ['Lukas soll bis Freitag das Angebot prüfen', 1],
        ['„Haha, genau“', 2],
        ['Beschlossen: Wir nehmen den kleinen Messestand', 0],
        ['Newsletter: Zehn Tipps für bessere Newsletter', 2],
        ['Clara, bitte Toner bestellen', 1],
        ['Entschieden: Montags keine Besprechungen', 0],
      ],
    } },

  { id: 'wurzel-archiv-anbindung', name: 'Mit eigener Anmeldung ins Archiv', status: 'bau',
    line: 'Das Archiv soll sich mit deiner eigenen Anmeldung durchsuchen lassen. Das Firmenwissen zeigt nur den Weg hin.',
    order: 'Das Gesellschafterprotokoll liegt im Archiv, und dort darfst nur du hinein. Holst du es?',
    done: 'Gefunden, mit deiner eigenen Anmeldung. Das Firmenwissen hat nur den Weg gezeigt.',
    type: 'order', data: {
      q: 'Hol das Protokoll aus dem Archiv',
      steps: ['Im Firmenwissen den Weg nachlesen', 'Mit eigener Anmeldung ins Archiv', 'Im Archiv nach Protokoll suchen', 'Gefundenes Protokoll öffnen'],
    } },

  { id: 'wurzel-embeddings-index', name: 'Texte mit gleichem Sinn finden', status: 'bau',
    line: 'Soll Texte mit gleichem Sinn zusammenbringen, auch bei anderen Wörtern. Die Berechnung dafür fehlt noch.',
    order: 'Jonas schreibt Feierabend, Miriam schreibt Arbeitsschluss. Sagst du, was zusammengehört?',
    done: 'Andere Wörter, gleicher Sinn. Jetzt liegen sie nebeneinander.',
    type: 'memo', data: {
      q: 'Finde Texte, die dasselbe meinen',
      pairs: [
        ['Feierabend', 'Arbeitsschluss'],
        ['Papierstau', 'Drucker klemmt'],
        ['Konto leer', 'Kein Geld da'],
        ['Termin abgesagt', 'Treffen entfällt'],
      ],
    } },

  { id: 'wurzel-delta-ingest', name: 'Nur Geändertes neu einlesen', status: 'bau',
    line: 'Soll beim Einlesen nur neue oder geänderte Seiten verarbeiten und prüfen, ob etwas fehlt. Das spart Arbeit.',
    order: 'Acht Seiten sind neu, der Rest ist schon bekannt. Gibst du nur die neuen zum Einlesen frei?',
    done: 'Acht gelesen, 124 in Ruhe gelassen. Keine fehlt.',
    type: 'route', data: {
      q: 'Lies nur die neuen Seiten ein. Wie viele sind es je Quelle?',
      total: 8, unit: 'Seiten',
      lanes: [
        { n: 'Handbuch', need: 4, tip: '4 von 90 Seiten neu' },
        { n: 'Betriebsordnung', need: 1, tip: '1 von 30 Seiten neu' },
        { n: 'Preisliste', need: 3, tip: '3 von 12 Seiten neu' },
      ],
    } },

  { id: 'wurzel-quelle-claim-home-view', name: 'Belegtes von Behauptetem trennen', status: 'bau',
    line: 'Original, Behauptung, geprüfter Eintrag und Übersicht sollen getrennt bleiben, damit Gerede nicht als Wissen gilt.',
    order: 'Jonas sagt, der Rabatt gilt bis Mai. Ist das schon Wissen oder nur Jonas?',
    done: 'Nur Jonas. Ohne Beleg bleibt es eine Behauptung.',
    type: 'link', data: {
      q: 'Verbinde jede Karte mit ihrer Rolle',
      pairs: [
        ['Unterschriebener Vertrag', 'Quelle: das Original'],
        ['„Gilt bis Mai“, sagt Jonas', 'Behauptung: ohne Beleg'],
        ['Geprüfter Eintrag', 'Wissen: anerkannt'],
        ['Automatische Liste', 'Übersicht: daraus erstellt'],
      ],
    } },

  { id: 'wurzel-wissen-brain', name: 'Eigenes Wissen je Team und Person', status: 'plan',
    line: 'Jedes Team und jede Person soll einen eigenen Wissensspeicher bekommen, mit öffentlichem und persönlichem Teil.',
    order: 'In deinen Notizen steht Öffentliches neben Privatem. Trennst du das, bevor das Team mitliest?',
    done: 'Das Team findet die Checkliste. Dein Bankgespräch findet es nicht.',
    type: 'sort', data: {
      q: 'Leg jede Notiz in den richtigen Teil',
      bins: ['Öffentlich', 'Persönlich'],
      cards: [
        ['Checkliste für den ersten Arbeitstag', 0],
        ['Mein Spickzettel fürs Bankgespräch', 1],
        ['So bucht ihr den Besprechungsraum', 0],
        ['Notiz an mich: öfter Nein sagen', 1],
        ['Mein Entwurf, noch niemandem zeigen', 1],
        ['Telefondienst für alle, ganze Woche', 0],
      ],
    } },

  { id: 'wurzel-wissen-ingest', name: 'Andere Ablagen mit durchsuchen', status: 'plan',
    line: 'Ein Anschluss soll auch andere Ablagen durchsuchbar machen. Jeder soll nur sehen, was er darf, samt Quelle.',
    order: 'Dateien hier, Mails da, Anleitungen dort. Verbindest du alle drei mit dem Firmenwissen?',
    done: 'Ein Anschluss für alle. Und jede Antwort sagt, wo sie steht.',
    type: 'draw', data: {
      q: 'Verbinde alle Quellen über den Anschluss mit dem Firmenwissen',
      nodes: [[18, 18, 'Dateien'], [18, 50, 'Mails'], [18, 82, 'Anleitungen'], [50, 50, 'Anschluss'], [82, 50, 'Firmenwissen'], [82, 82, 'Fundstelle']],
      edges: [[0, 3], [1, 3], [2, 3], [3, 4], [4, 5]],
    } },

  { id: 'wurzel-quelle-selbst-anbinden', name: 'Eigene Ordner selbst anschließen', status: 'plan',
    line: 'Ordner und andere Quellen sollst du selbst hinzufügen, ändern und entfernen können, ohne auf Hilfe zu warten.',
    order: 'Unsere Wartungsverträge sollen ins Firmenwissen. Schließt du den Ordner an, ganz ohne Anruf?',
    done: 'Niemand angerufen, und die Verträge sind trotzdem auffindbar.',
    type: 'compose', data: {
      q: 'Füll die Felder aus und schließ die Wartungsverträge an',
      slots: [
        { n: 'Name der Quelle', opts: ['Zeug', 'Wartungsverträge', 'asdf'], ok: 1 },
        { n: 'Wo liegt sie?', opts: ['Ordner „Wartungsverträge“ in der Ablage', 'Irgendwo links', 'Im Schrank hinter dem Drucker'], ok: 0 },
        { n: 'Was passiert?', opts: ['Ordner löschen', 'Alles ausdrucken', 'Quelle hinzufügen'], ok: 2 },
      ],
    } },

  { id: 'wurzel-widerspruch-klaeren', name: 'Widersprüche klären', status: 'plan',
    line: 'Sagen zwei Quellen Verschiedenes, sollen sie nebeneinander stehen und markiert werden. Klären muss es ein Mensch.',
    order: 'Ein Kunde stand um 19 Uhr vor verschlossener Tür. Wo widersprechen sich unsere Angaben?',
    done: 'Markiert. Wer recht hat, klärt jetzt ein Mensch mit Uhr.',
    type: 'mark', data: {
      q: 'Markiere, wo sich die zwei Quellen widersprechen',
      mode: 'gelb',
      text: 'Quelle A: Der Empfang ist im Erdgeschoss und schließt um [[18 Uhr]]. Quelle B: Der Empfang ist im Erdgeschoss und schließt um [[20 Uhr]].',
    } },

  { id: 'wurzel-wissens-freigabe', name: 'Neues Wissen täglich freigeben', status: 'plan',
    line: 'Ein KI-Kollege soll täglich neue Themen vorschlagen. Auffindbar werden sie erst, wenn ein Mensch sie freigibt.',
    order: 'Unser KI-Kollege Turing schlägt vier neue Themen vor. Gibst du nur die brauchbaren frei?',
    done: 'Zwei Themen sind jetzt auffindbar. Der Flurfunk bleibt auf dem Flur.',
    type: 'judge', data: {
      q: 'Was darf heute ins Firmenwissen? Gib frei oder lehne ab.',
      yes: 'Freigeben', no: 'Ablehnen',
      cases: [
        { t: 'Thema: Angebote richtig ablegen', d: 'Sophie hat den Ablauf geprüft, die Quelle ist verlinkt.', ok: true, why: 'Geprüft und belegt.' },
        { t: 'Thema: Wer mit wem Streit hat', d: 'Im Flur aufgeschnappt, persönlich, ohne Quelle.', ok: false, why: 'Tratsch ist kein Wissen.' },
        { t: 'Thema: Zugang zum Serverraum', d: 'Der Türcode steht offen mit im Text.', ok: false, why: 'Zugangscodes gehören nicht ins Firmenwissen.' },
        { t: 'Thema: Neue Reiseregel', d: 'Beschluss liegt bei, die Regel gilt ab sofort für alle.', ok: true, why: 'Belegt und für alle nützlich.' },
      ],
    } },

  { id: 'wurzel-brain-submit-bot', name: 'Notizen automatisch einsortieren', status: 'plan',
    line: 'Du sollst Notizen mit einem Befehl einreichen können. Nach bestandener Prüfung werden sie von selbst einsortiert.',
    order: 'Deine Notiz zur Preisrunde fehlt dem Team. Reichst du sie ein? Den Rest macht das Programm.',
    done: 'Geprüft und einsortiert. Das Programm wollte nicht mal ein Danke.',
    type: 'time', data: {
      q: 'Reich die Notiz ein und tippe, wenn es grün wird',
      act: 'Weiter',
      steps: ['Notiz ist eingereicht', 'Liste der Rechte liegt bei', 'Prüfungen sind grün', 'Notiz ist einsortiert'],
      speed: 1.1,
    } },

  { id: 'wurzel-suche-mit-zitat', name: 'Zitate mit dem Original abgleichen', status: 'plan',
    line: 'Suchtreffer sollen zeigen, ob das Original noch genauso dasteht, geändert wurde oder nicht erreichbar ist.',
    order: 'Dein Quartalsbericht zitiert sechs Quellen. Prüfst du, ob das dort heute noch so steht?',
    done: 'Jeder Beleg sagt jetzt selbst, wie frisch er ist.',
    type: 'sort', data: {
      q: 'Gib jedem Zitat den ehrlichen Stempel',
      bins: ['Exakt', 'Geändert', 'Nicht verfügbar'],
      cards: [
        ['Wort für Wort wie im Original', 0],
        ['Zitat sagt 3 Tage, Original sagt jetzt 5', 1],
        ['Das Original wurde gelöscht', 2],
        ['Original wurde gestern umgeschrieben', 1],
        ['Zitat und Original sagen beide 3 Tage', 0],
        ['Das Original lässt sich nicht öffnen', 2],
      ],
    } },

  { id: 'wurzel-rule-growth', name: 'Aus Wiederholung wird eine Regel', status: 'plan',
    line: 'Wiederholt sich etwas, etwa derselbe Fehler, soll daraus eine neue Regel fürs Firmenwissen werden.',
    order: 'Schon wieder eine Frist vergessen. Ist das noch Pech, oder beschließt du eine Regel?',
    done: 'Dreimal ist ein Muster. Neue Regel: Frist immer zuerst eintragen.',
    type: 'calc', data: {
      q: 'Zähl, wie oft „Frist“ vorkommt. Ab drei wird daraus eine Regel.',
      head: ['Woche', 'Vergessen'],
      rows: [['1', 'Frist'], ['2', 'Beleg'], ['3', 'Frist'], ['4', 'Frist']],
      label: 'Frist vergessen',
      opts: ['=ZÄHLENWENN(B1:B4;"Frist")', '=SUMME(A1:A4)', '=MAX(A1:A4)'],
      ok: 0, result: '3',
    } },

  { id: 'wurzel-offboarding-wissen', name: 'Wissen vor dem Abschied sichern', status: 'plan',
    line: 'Was jemand beim Abschiedsgespräch erzählt, soll nach einer Freigabe ins Firmenwissen kommen, statt mitzugehen.',
    order: 'Am Mittwoch geht der Kollege, der als Einziger die Telefonanlage versteht. Sprichst du mit ihm?',
    done: 'Gespräch steht. Die Telefonanlage bleibt auch nach Mittwoch verständlich.',
    type: 'slot', data: {
      q: 'Plane das Abschiedsgespräch, bevor der Kollege geht',
      rule: '2 Stunden, Dienstag zwischen 8 und 12 Uhr',
      days: ['Mo', 'Di', 'Mi'], from: 8,
      busy: [[0, 8, 11], [0, 14, 16], [1, 8, 9], [1, 11, 14], [2, 8, 10], [2, 12, 14]],
      len: 2, want: [1, 8, 12],
    } },

  { id: 'wurzel-brain-autofix', name: 'Übersichten automatisch reparieren', status: 'idee',
    line: 'Stimmt eine Übersicht nicht mehr, könnte die Prüfung sie selbst richtigstellen, statt es nur zu melden.',
    order: 'In der Übersicht sind drei Schilder verrutscht. Rückst du sie gerade? Noch geht das von Hand.',
    done: 'Alles hängt gerade. Irgendwann könnte die Prüfung das allein.',
    type: 'mix', data: {
      q: 'Schieb die verrutschten Schilder wieder an ihren Platz',
      sliders: [
        { n: 'Schild Urlaub', lo: 40, hi: 58, start: 6, low: 'zu weit links', high: 'zu weit rechts' },
        { n: 'Schild Rechnung', lo: 64, hi: 82, start: 20, low: 'zu weit links', high: 'zu weit rechts' },
        { n: 'Schild Messe', lo: 18, hi: 36, start: 90, low: 'zu weit links', high: 'zu weit rechts' },
      ],
    } },

  { id: 'wurzel-multimodal-notes', name: 'Bilder und Sprachmemos finden', status: 'idee',
    line: 'Bilder und gesprochene Notizen könnten sich genauso leicht finden lassen wie getippter Text.',
    order: 'Die undichte Kaffeemaschine hast du nur ins Handy gesprochen. Findest du dein Memo wieder?',
    done: 'Gefunden, obwohl nie jemand ein Wort getippt hat.',
    type: 'find', data: {
      q: 'Finde das Memo über die undichte Kaffeemaschine',
      chips: [['Memo', 'm'], ['Bild', 'b'], ['Text', 't'], ['Kaffeemaschine', 'k'], ['undicht', 'u']],
      items: [
        ['Bild: Kaffeemaschine, geputzt', 'bk'],
        ['Memo: Dachfenster ist undicht', 'mu'],
        ['Text: Kaffeemaschine ist undicht', 'tku'],
        ['Memo: Kaffeemaschine entkalkt', 'mk'],
        ['Bild: Kaffeemaschine ist undicht', 'bku'],
        ['Memo: Kaffeemaschine ist undicht', 'mku'],
        ['Text: Parkplatzordnung', 't'],
        ['Memo: Geburtstagslied für Clara', 'm'],
      ],
      target: 5,
    } },
]);
