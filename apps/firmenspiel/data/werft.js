// Entwicklung: Apps, Anbindungen, Code. Es spricht David. Ein Handgriff je Funktion aus katalog/werft.json.
V.add('werft', [
  { id: 'werft-connected-apps', name: 'Programme mit der KI verbinden', status: 'da',
    line: 'Die KI schaut selbst in Programmen nach, etwa in Notion für Notizen, GitHub für Code oder in euren eigenen.',
    order: 'Unser KI-Kollege kommt noch nicht an DATEV und GitHub. Verbindest du ihn mit beiden?',
    done: 'Der KI-Kollege kommt an alle vier Programme und schaut jetzt selbst nach, statt zu fragen.',
    type: 'draw', data: {
      q: 'Verbinde den KI-Kollegen mit allen vier Programmen',
      nodes: [[50, 18, 'KI-Kollege'], [16, 48, 'GitHub'], [84, 48, 'Notion'], [30, 82, 'Linear'], [70, 82, 'Eigener Dienst']],
      edges: [[0, 1], [0, 2], [0, 3], [0, 4]],
    } },

  { id: 'werft-github-prs', name: 'Änderungen am Programm verfolgen', status: 'da',
    line: 'An der Aufgabe siehst du, ob eine Änderung am Programm geprüft ist und was die Kollegen dazu sagen.',
    order: 'Mehrere Änderungen am Programm sind fertig gemeldet. Schaust du, welche geprüft ist?',
    done: 'Eine kommt ins Update, zwei warten noch. So steht es auch an der Aufgabe.',
    type: 'judge', data: {
      q: 'Schau genau hin: Ist hier alles grün?',
      yes: 'Alles grün', no: 'Noch nicht',
      cases: [
        { t: 'Änderung: Urlaubsantrag repariert', d: 'Alle Prüfungen grün. Max hat gegengelesen: „Passt so.“', ok: true, why: 'Geprüft und abgenickt.' },
        { t: 'Änderung: Export für Dienstpläne', d: 'Eine Prüfung ist rot, gegengelesen hat noch niemand.', ok: false, why: 'Rot heißt: erst reparieren.' },
        { t: 'Änderung: Schnellere Startseite', d: 'Prüfungen grün, aber Elif verlangt beim Gegenlesen noch eine Änderung.', ok: false, why: 'Erst den Wunsch von Elif klären.' },
      ],
    } },

  { id: 'werft-bots-webhooks', name: 'Programme melden sich im Chat', status: 'da',
    line: 'Eigene Programme schreiben selbst in den Chat oder in Tabellen und reagieren, sobald etwas passiert.',
    order: 'Unser Prüfprogramm warnt vor Risiken, nur hört es keiner. Gibst du ihm einen Gruppenchat?',
    done: 'Die Warnung kommt von selbst und unter eigenem Namen. Das Konto von Max blieb unbenutzt.',
    type: 'compose', data: {
      q: 'Lass das Programm die Warnung in den Chat schreiben',
      slots: [
        { n: 'Absender', opts: ['Programm „Serverraum“', 'Unbekannt', 'Konto von Max, merkt er nicht'], ok: 0 },
        { n: 'Zugang', opts: ['Passwort vom Klebezettel', 'Eigener Schlüssel nur fürs Programm', 'Nett an der Tür klopfen'], ok: 1 },
        { n: 'Meldung', opts: ['Hallo Welt', 'Es ist was', 'Serverraum hat 31 Grad, Klimaanlage prüfen'], ok: 2 },
      ],
    } },

  { id: 'werft-coding-sessions', name: 'KI programmiert, du prüfst', status: 'da',
    line: 'Die KI arbeitet direkt am Programmcode, zeigt dir ihre Änderungen und reicht sie passend zur Aufgabe ein.',
    order: 'Die KI soll unsere Preisseite umbauen. Gibst du ihr den Auftrag und prüfst mit?',
    done: 'Gebaut, geprüft, eingereicht. Du hast nur hingesehen, aber gründlich.',
    type: 'order', data: {
      q: 'Führ die Arbeit vom ersten Gespräch bis zum Einreichen',
      steps: ['Gespräch mit der KI starten', 'Ihr sagen, was sich ändern soll', 'KI ändert den Programmcode', 'Ihre Änderungen prüfen', 'Geprüftes einreichen'],
    } },

  { id: 'werft-brain-integration', name: 'KI ans Firmenwissen anschließen', status: 'da',
    line: 'Verbindet das Firmenwissen mit Macro, damit die KI dort nachschlägt, statt zu raten.',
    order: 'Die KI kennt unsere Regeln nicht und rät einfach. Gibst du ihr Zugriff auf das Firmenwissen?',
    done: 'Sie rät nicht mehr, sie schlägt nach. Und sagt dazu, wo es steht.',
    type: 'time', data: {
      q: 'Tippe im richtigen Moment und schließ das Firmenwissen an',
      act: 'Verbinden',
      steps: ['Firmenwissen ist ausgewählt', 'Zugriff ist erlaubt', 'KI schlägt nach', 'Antwort kommt mit Quelle'],
      speed: 1,
    } },

  { id: 'werft-task-short-id', name: 'Kurze Nummer für jede Aufgabe', status: 'da',
    line: 'Jede Aufgabe hat eine kurze Nummer, an der man erkennt, welche Änderung am Programm zu ihr gehört.',
    order: 'Welche Änderung gehört zu welcher Aufgabe? Schau auf die Nummer, dann fragst du nie wieder.',
    done: 'Gleiche Nummer, Aufgabe gefunden. Keine Änderung streunt mehr herum.',
    type: 'memo', data: {
      q: 'Finde zu jeder Aufgabe die Änderung mit ihrer Nummer',
      pairs: [
        ['AS-12 Login', 'Änderung as-12'],
        ['AS-27 Export', 'Änderung as-27'],
        ['AS-41 Urlaub', 'Änderung as-41'],
        ['AS-58 Suche', 'Änderung as-58'],
      ],
    } },

  { id: 'werft-desktop-app', name: 'Macro als Programm am Computer', status: 'da',
    line: 'Macro läuft im eigenen Fenster statt im Browser, samt Dateien. Auf neuem Stand ist nur die Linux-Fassung.',
    order: 'Du hast 40 Browserfenster offen. Holst du dir Macro als eigenes Programm?',
    done: 'Eigenes Fenster, Bericht offen. Die 40 anderen hat niemand vermisst.',
    type: 'hop', data: {
      q: 'Öffne den Quartalsbericht ohne Browser',
      root: 'Rechner',
      levels: [
        { opts: ['Browser', 'Macro', 'Papierkorb'], ok: 1 },
        { opts: ['Dateien', 'Kalender', 'Videoanrufe'], ok: 0 },
        { opts: ['Ordner Urlaubsfotos', 'Ordner Rechnungen', 'Ordner Quartalsberichte'], ok: 2 },
      ],
    } },

  { id: 'werft-appearance', name: 'Eigene Symbole, Farben und Bilder', status: 'da',
    line: 'Gib Einträgen Symbol und Farbe, Gruppenchats und Profilen ein Bild, damit man sie auf einen Blick findet.',
    order: 'Unsere Prüfliste findet im Ernstfall keiner. Gibst du ihr ein Bild, das auffällt?',
    done: 'Orange mit Warndreieck. Den findet man sogar vor dem ersten Kaffee.',
    type: 'compose', data: {
      q: 'Gib dem Chat „Störung“ ein klares Gesicht',
      slots: [
        { n: 'Symbol', opts: ['Fragezeichen', 'Kaffeetasse', 'Warndreieck'], ok: 2 },
        { n: 'Farbe', opts: ['Leuchtendes Orange', 'Grau auf Grau', 'Fast durchsichtig'], ok: 0 },
        { n: 'Bild', opts: ['Ein Daumen vor der Linse', 'Foto vom Serverraum', 'Leere Wand bei Nacht'], ok: 1 },
      ],
    } },

  { id: 'werft-offline-demo', name: 'Macro ohne Internet vorführen', status: 'da',
    line: 'Eine einzige Datei zeigt, wie Macro aussieht, ganz ohne Internet und Anmeldung, etwa beim Kunden.',
    order: 'Dein Kundentermin ist im Keller, ohne Internet. Was brauchst du für die Vorführung wirklich?',
    done: 'Eine Datei, ein Laptop, fertig. Nach dem WLAN-Passwort musste niemand fragen.',
    type: 'mark', data: {
      q: 'Ohne Netz, Server und Login: Streiche, was die Vorführung nicht braucht.',
      mode: 'weg',
      text: 'Packliste für den Kundentermin: Demo-Datei, Laptop, [[Internet]], Ladekabel, [[Server]], [[Anmeldung]], Visitenkarten.',
    } },

  { id: 'werft-android-app', name: 'Macro auf dem Android-Handy', status: 'bau',
    line: 'Eine App bringt Macro aufs Android-Handy. Gebaut ist sie, nur wie sie zu allen kommt, ist noch offen.',
    order: 'Testest du unterwegs die Handy-App? Wichtige Nachrichten sollen dich auch im Zug erreichen.',
    done: 'Aus dem Zug geantwortet. Der Rest darf warten, bis du wieder im Büro bist.',
    type: 'catch', data: {
      q: 'Fang unterwegs die Nachrichten, nicht den Rest',
      good: ['Nachricht von Anna', 'Frage von Lukas', 'Antwort von Elif', 'Erwähnung von Max'],
      bad: ['Newsletter', 'Gewinnspiel', 'Werbung'],
      need: 6,
    } },

  { id: 'werft-saved-programs', name: 'Bewährte KI-Abläufe weitergeben', status: 'bau',
    line: 'Was die KI einmal gut gelöst hat, sollen andere als geprüftes und benotetes Werkzeug nutzen können.',
    order: 'Der KI-Ablauf für Reisebelege hat sich bewährt. Prüfst du die Note, bevor ihn alle bekommen?',
    done: 'Gespeichert, vier Sterne im Schnitt. Anna gibt grundsätzlich zwei.',
    type: 'calc', data: {
      q: 'Berechne den Schnitt der Sterne fürs Werkzeug',
      head: ['Getestet von', 'Sterne'],
      rows: [['Tobias', '5'], ['Lukas', '4'], ['Sophie', '5'], ['Anna', '2']],
      label: 'Durchschnitt',
      opts: ['=SUMME(B1:B4)', '=MAX(B1:B4)', '=MITTELWERT(B1:B4)'],
      ok: 2, result: '4',
    } },

  { id: 'werft-synclogin-domain', name: 'Anmelden und Werkzeuge sind da', status: 'bau',
    line: 'Wer sich mit der Firmenmail anmeldet, bekommt die digitalen Werkzeuge seiner Firma. Noch nicht für alle da.',
    order: 'Vier Firmen, vier E-Mail-Adressen. Zeigst du mir, welcher Werkzeugkoffer wem gehört?',
    done: 'Richtige Adresse, richtiger Koffer. Einrichten musste das niemand von Hand.',
    type: 'link', data: {
      q: 'Gib jeder Anmeldung den Werkzeugkoffer ihrer Firma',
      pairs: [
        ['anna@alpenblick', 'Koffer von Alpenblick'],
        ['info@stadtwerke', 'Koffer der Stadtwerke'],
        ['post@baeckerei', 'Koffer der Bäckerei'],
        ['team@steuerbuero', 'Koffer vom Steuerbüro'],
      ],
    } },

  { id: 'werft-ui-language', name: 'Macro auf Deutsch', status: 'bau',
    line: 'Jeder wählt seine Sprache selbst, und was übersetzt ist, erscheint auf Deutsch. Noch im Test.',
    order: 'Settings, Inbox, Save: Dem Team wäre Deutsch lieber. Stellst du Macro um?',
    done: 'Alle Knöpfe sprechen Deutsch. Meeting heißt im Haus trotzdem weiter Meeting.',
    type: 'memo', data: {
      q: 'Finde zu jedem Knopf die deutsche Fassung',
      pairs: [
        ['Settings', 'Einstellungen'],
        ['Inbox', 'Posteingang'],
        ['Search', 'Suche'],
        ['Save', 'Speichern'],
      ],
    } },

  { id: 'werft-oberflaeche-theme', name: 'Andere Farben per Schalter', status: 'da',
    line: 'In den Einstellungen wählst du fertige Farben aus, und trotzdem bleibt alles dort, wo du es kennst.',
    order: 'Katharina will neue Farben, Anna sorgt sich um ihre Dateien. Prüfst du, was sich ändert?',
    done: 'Neue Farben, und alles ist noch da. Zurück geht es mit demselben Schalter.',
    type: 'sort', data: {
      q: 'Was bekommt eine neue Farbe, und was bleibt gleich?',
      bins: ['Neue Farbe', 'Bleibt gleich'],
      cards: [
        ['Hintergrund', 0],
        ['Wortlaut deiner Nachrichten', 1],
        ['Knöpfe', 0],
        ['Frist deiner Aufgabe', 1],
        ['Menüleiste', 0],
        ['Anzahl deiner Dateien', 1],
      ],
    } },

  { id: 'werft-mobile-ios-app', name: 'Macro als App fürs iPhone', status: 'plan',
    line: 'Team und Testkunden sollen eine iPhone-App über TestFlight laden können, Apples Weg für Test-Apps.',
    order: 'Die App soll auf zwei iPhones im Team und auf das vom Testkunden. Gibst du den Weg frei?',
    done: 'Alle drei iPhones haben die App. Der Testkunde testet schon, wie der Name sagt.',
    type: 'draw', data: {
      q: 'Zeichne den Weg der App auf die drei iPhones',
      nodes: [[16, 50, 'iPhone-App'], [50, 50, 'TestFlight'], [84, 18, 'Elif'], [84, 50, 'Tobias'], [84, 82, 'Testkunde']],
      edges: [[0, 1], [1, 2], [1, 3], [1, 4]],
    } },

  { id: 'werft-marketplace', name: 'Zusätze ansehen und einbauen', status: 'plan',
    line: 'Wie in einem App-Laden sollst du Zusätze, Vorlagen und Anbindungen erst ansehen und dann einbauen können.',
    order: 'Wir brauchen einen Zusatz für den Kalender. Nimm bitte einen, den man vorher ansehen kann.',
    done: 'Erst angesehen, dann eingebaut. So hätten wir auch den Drucker kaufen sollen.',
    type: 'find', data: {
      q: 'Finde den Zusatz für den Kalender mit Vorschau',
      chips: [['Zusatz', 'p'], ['Vorlage', 'v'], ['Anbindung', 'k'], ['Kalender', 'c'], ['mit Vorschau', 's']],
      items: [
        ['Vorlage Kalender, mit Vorschau', 'vcs'],
        ['Zusatz Reisekosten, mit Vorschau', 'ps'],
        ['Zusatz Kalender, nur Name', 'pc'],
        ['Anbindung Kalender, mit Vorschau', 'kcs'],
        ['Vorlage Angebot, nur Name', 'v'],
        ['Anbindung Notizen, mit Vorschau', 'ks'],
        ['Zusatz Kalender, mit Vorschau', 'pcs'],
        ['Zusatz Umfrage, nur Name', 'p'],
      ],
      target: 6,
    } },

  { id: 'werft-live-edit-preview', name: 'Änderungen erst allein ansehen', status: 'plan',
    line: 'Baust du eine Ansicht um, sollst zuerst nur du das sehen, bis die Änderung freigegeben ist.',
    order: 'Dir ist die Kundenliste zu luftig. Magst du sie umbauen, ohne dass gleich alle zusehen?',
    done: 'Sitzt. Die anderen sehen es erst, wenn du es freigibst.',
    type: 'mix', data: {
      q: 'Mach die Liste kompakter, nur in deiner Vorschau',
      sliders: [
        { n: 'Zeilenabstand', lo: 24, hi: 42, start: 90, low: 'zu gequetscht', high: 'zu luftig' },
        { n: 'Schriftgröße', lo: 44, hi: 60, start: 86, low: 'zu klein', high: 'zu groß' },
        { n: 'Seitenrand', lo: 14, hi: 32, start: 72, low: 'klebt am Rand', high: 'verschenkt Platz' },
      ],
    } },

  { id: 'werft-url-state', name: 'Deine Ansicht als Link schicken', status: 'plan',
    line: 'Farben, Einstellungen und Ansicht sollen im Link stecken, damit andere genau dasselbe sehen wie du.',
    order: 'Anna soll sehen, was du siehst: dunkel, als Pinnwand, nur Offenes. Schickst du ihr den Link?',
    done: 'Anna öffnet den Link und sieht dasselbe, ganz ohne Beschreibung am Telefon.',
    type: 'compose', data: {
      q: 'Bau den Link: dunkel, als Pinnwand, nur Offenes',
      slots: [
        { n: 'Farbe', opts: ['farbe=hell', 'farbe=dunkel', 'farbe=egal'], ok: 1 },
        { n: 'Ansicht', opts: ['ansicht=liste', 'ansicht=aquarell', 'ansicht=pinnwand'], ok: 2 },
        { n: 'Filter', opts: ['filter=offen', 'filter=erledigt', 'filter=kaffee'], ok: 0 },
      ],
    } },

  { id: 'werft-tab-bar', name: 'Offenes als Reiter nebeneinander', status: 'plan',
    line: 'Mehrere offene Einträge sollen auch im Browser als Reiter nebeneinander liegen, wie in einem Ordner.',
    order: 'Angebot, Zeitplan und den Chat mit Sophie suchst du ständig. Legst du sie als Reiter ab?',
    done: 'Drei Reiter nebeneinander, ein Tipp zum Wechseln. Der Speiseplan bleibt zu.',
    type: 'catch', data: {
      q: 'Fang Angebot, Zeitplan und Chat für deine Reiter',
      good: ['Angebot', 'Zeitplan', 'Chat mit Sophie'],
      bad: ['Speiseplan', 'Alte Umfrage', 'Wetterbericht'],
      need: 6,
    } },

  { id: 'werft-aufgaben-github-sync', name: 'Aufgaben auf gleichem Stand halten', status: 'plan',
    line: 'Deine Aufgaben und die Liste der Programmierer auf GitHub sollen sich gegenseitig aktuell halten.',
    order: 'Bei uns in der Entwicklung ist es erledigt, bei dir steht es noch offen. Gleichst du das ab?',
    done: 'Beide Seiten sagen dasselbe. Das ist seltener, als man denkt.',
    type: 'link', data: {
      q: 'Gib jeder Aufgabe den Stand aus der Liste auf GitHub',
      pairs: [
        ['GitHub: neu und offen', 'Aufgabe noch offen'],
        ['GitHub: in Arbeit', 'Aufgabe läuft'],
        ['GitHub: geschlossen', 'Aufgabe erledigt'],
      ],
    } },

  { id: 'werft-windows-app', name: 'Macro unter Windows installieren', status: 'plan',
    line: 'Ein eigenes Installationspaket soll Macro als Programm auf deinen Windows-Rechner bringen.',
    order: 'Clara bekommt einen neuen Windows-Rechner. In welcher Reihenfolge richten wir ihn ein?',
    done: 'Läuft im eigenen Fenster. Clara konnte schon am ersten Tag arbeiten.',
    type: 'order', data: {
      q: 'Bring Macro auf den neuen Rechner',
      steps: ['Paket herunterladen', 'Paket installieren', 'App zum ersten Mal starten', 'In der App anmelden', 'Mit Macro arbeiten'],
    } },

  { id: 'werft-desktop-auto-update', name: 'Updates, die von selbst kommen', status: 'plan',
    line: 'Das Programm am Computer soll sich auf Mac, Linux und Windows sicher selbst auf den neuesten Stand bringen.',
    order: 'Wann passt dir am Mittwoch ein Update? Bitte nicht, während du beim Kunden vorführst.',
    done: 'Neustart in der Mittagspause, danach ging es an derselben Stelle weiter.',
    type: 'slot', data: {
      q: 'Leg Update und Neustart in eine freie Stunde',
      rule: '1 Stunde, Mittwoch zwischen 11 und 14 Uhr',
      days: ['Di', 'Mi', 'Do'], from: 9,
      busy: [[0, 9, 12], [0, 13, 16], [1, 9, 12], [1, 13, 16], [2, 9, 11], [2, 12, 17]],
      len: 1, want: [1, 11, 14],
    } },

  { id: 'werft-lite-version', name: 'Kleine Fassung, schnell startklar', status: 'plan',
    line: 'Eine kleinere Fassung von Macro soll schneller startklar sein. Was hineinkommt, ist noch offen.',
    order: 'Die kleine Fassung hat Platz für neun Fächer. Entscheidest du, was hineinkommt?',
    done: 'Neun Fächer, alle belegt. Der Rest bleibt in der großen Fassung.',
    type: 'route', data: {
      q: 'Nur ein Beispiel: Verteile die neun Fächer der kleinen Fassung',
      total: 9, unit: 'Fächern',
      lanes: [
        { n: 'Aufgaben', need: 3, tip: 'braucht drei Fächer' },
        { n: 'Nachrichten', need: 4, tip: 'sperrig, füllt vier' },
        { n: 'Kalender', need: 2, tip: 'passt in zwei' },
      ],
    } },

  { id: 'werft-installer-onboarding', name: 'Vorschläge schon beim Einrichten', status: 'plan',
    line: 'Beim Einrichten soll es passende KI-Anleitungen zu deinem Ziel geben und verständliche Fragen nach Rechten.',
    order: 'Die KI soll deine Rechnungen sortieren und fragt, was sie dafür darf. Was erlaubst du ihr?',
    done: 'Eingerichtet, und zwei Dinge sind erlaubt. Das Mikrofon bleibt aus.',
    type: 'judge', data: {
      q: 'Ziel: Rechnungen sortieren. Erlaub nur das Nötige.',
      yes: 'Erlauben', no: 'Ablehnen',
      cases: [
        { t: 'Die KI will das Mikrofon benutzen', d: 'Zum Sortieren von Rechnungen wird es nicht gebraucht.', ok: false, why: 'Rechnungen reden selten.' },
        { t: 'Die KI will den Ordner Rechnungen lesen', d: 'Ohne diesen Ordner gibt es nichts zu sortieren.', ok: true, why: 'Nötig fürs Ziel.' },
        { t: 'Die KI will Unterordner anlegen', d: 'Dort legt sie die Rechnungen nach Monat ab.', ok: true, why: 'Sortieren braucht Fächer.' },
        { t: 'Die KI will alle Kontakte lesen', d: 'Hat mit dem Ziel nichts zu tun.', ok: false, why: 'Nicht nötig, also nein.' },
      ],
    } },
]);
