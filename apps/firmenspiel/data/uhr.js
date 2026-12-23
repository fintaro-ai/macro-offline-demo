// Personal & Planung: Kalender, Zeit, Routinen. Format siehe data/FORMAT.md, Funktionen siehe katalog/uhr.json.
V.add('uhr', [
  { id: 'uhr-calendar-events', name: 'Termine planen und Gäste einladen', status: 'da',
    line: 'Du trägst einen Termin ein, die Gäste sagen zu oder ab, und dein verbundener Kalender ist auf demselben Stand.',
    order: 'Der Termin ist ausgemacht, steht aber nirgends. Trägst du ihn ein und lädst die Gäste ein?',
    done: 'Eingetragen, eingeladen, abgeglichen. Jetzt muss nur noch jemand den Besprechungsraum aufräumen.',
    type: 'compose', data: {
      q: 'Baue den Termin: Vorstellungsgespräch, Dienstag um zehn, Bewerberin und David',
      slots: [
        { n: 'Titel', opts: ['Vorstellungsgespräch', 'Treffen wegen der Sache', 'Termin Kopie neu 3'], ok: 0 },
        { n: 'Zeit', opts: ['Dienstagnacht, 3 Uhr', 'Irgendwann bis Ostern', 'Dienstag, 10 bis 11 Uhr'], ok: 2 },
        { n: 'Gäste', opts: ['Alle 38 Leute samt Hausmeister', 'Bewerberin und David', 'Niemand, wird schon'], ok: 1 },
      ],
    } },

  { id: 'uhr-team-free-time', name: 'Zeit finden, die allen passt', status: 'da',
    line: 'Legt freigegebene Kalender und Urlaube übereinander und zeigt, wann alle Zeit haben, ganz ohne Rundmail.',
    order: 'Frau Schmidl will mit dir und Jonas reden. Findest du eine Zeit, die euch beiden passt?',
    done: 'Donnerstag um zehn passt allen. Das gab es zuletzt bei der Weihnachtsfeier.',
    type: 'slot', data: {
      q: 'Such die Lücke, in der keiner von euch dreien belegt ist',
      rule: '1 Stunde am Donnerstag, fertig bis 12 Uhr',
      days: ['Mi', 'Do', 'Fr'], from: 8, len: 1, want: [1, 8, 12],
      busy: [[0, 8, 12], [0, 14, 16], [1, 8, 10], [1, 11, 13], [1, 15, 16], [2, 8, 11], [2, 13, 14]],
    } },

  { id: 'uhr-time-timer', name: 'Arbeitszeit per Stoppuhr erfassen', status: 'da',
    line: 'Stoppt mit, wie lange eine Aufgabe dauert. Nachtragen geht auch, und je Person läuft nur eine Uhr.',
    order: 'Am Freitag weiß keiner mehr, was wie lange gedauert hat. Stoppst du diesmal gleich mit?',
    done: 'Die Zeit steht an der Aufgabe. Das Kleingedruckte war klein, aber viel.',
    type: 'time', data: {
      q: 'Stopp die Zeit für die Aufgabe „Vertrag prüfen“', act: 'Drücken', speed: 0.9,
      steps: ['Stoppuhr starten', 'Vertrag prüfen', 'Stoppuhr anhalten', 'Zeit steht an der Aufgabe'],
    } },

  { id: 'uhr-booking-links', name: 'Kunden buchen Termine selbst', status: 'da',
    line: 'Kunden suchen sich per Link selbst einen freien Termin. Pausen, Fragen und Tageslimit legst du vorher fest.',
    order: 'Vor der Messe wollen alle einen Termin bei dir. Sind drei Erstgespräche am Tag genug?',
    done: 'Vier Termine am Tag, dazwischen Luft. Den Link kannst du jetzt teilen.',
    type: 'route', data: {
      q: 'Teil deinen Tag ein, bevor du den Buchungslink verschickst', total: 8, unit: 'Stunden',
      lanes: [
        { n: 'Gästetermine', need: 4, tip: '4 Gäste, je 1 Stunde' },
        { n: 'Puffer', need: 2, tip: '4 Pausen, je 30 Minuten' },
        { n: 'Nicht buchbar', need: 2, tip: '2 Stunden nur für dich' },
      ],
    } },

  { id: 'uhr-day-list', name: 'Aufgaben für heute festlegen', status: 'da',
    line: 'Was du für heute auswählst, liegt griffbereit am Bildschirmrand, damit du nicht jedes Mal die ganze Liste liest.',
    order: 'Dein Zettel ist länger als dein Tag. Was davon muss wirklich heute sein?',
    done: 'Drei Aufgaben liegen griffbereit. Der Rest darf sich gedulden.',
    type: 'mark', data: {
      q: 'Leg die drei Aufgaben für heute in die Tagesliste', mode: 'gelb',
      text: 'Heute noch [[Urlaub freigeben]]. Die neue Kaffeemaschine hat Zeit bis Herbst. [[Angebot unterschreiben]] muss heute sein. Inventur erst im Winter. Auch heute: [[Sophie anrufen]].',
    } },

  { id: 'uhr-routines', name: 'Regelmäßiges läuft von allein', status: 'da',
    line: 'Startet Aufgaben von allein, zur festen Zeit, einmalig oder wenn etwas passiert. Auch als Vorlage zum Teilen.',
    order: 'Jeden Montag früh stellst du dieselbe Übersicht zusammen. Soll das ab jetzt von allein gehen?',
    done: 'Läuft ab jetzt jeden Montag. Auch wenn du noch im Stau stehst.',
    type: 'compose', data: {
      q: 'Stell ein: montags früh kommen offene Aufgaben in den Team-Chat',
      slots: [
        { n: 'Wann', opts: ['Wenn jemand daran denkt', 'Jeden Montag um 7 Uhr', 'Einmal, am 30. Februar'], ok: 1 },
        { n: 'Was', opts: ['Offene Aufgaben auflisten', 'Irgendwas erledigen', 'Einmal laut seufzen'], ok: 0 },
        { n: 'Wohin', opts: ['In die unterste Schublade', 'Auf einen Zettel am Drucker', 'Als Nachricht in den Team-Chat'], ok: 2 },
      ],
    } },

  { id: 'uhr-booking-manage', name: 'Termine verschieben oder absagen', status: 'da',
    line: 'Verschiebt gebuchte Termine oder sagt sie ab und hält danach fest, ob der Gast wirklich gekommen ist.',
    order: 'Eine Kundin kann doch nicht kommen. Verschiebst du den Termin, ohne lang herumzutelefonieren?',
    done: 'Verschoben, abgesagt, abgehakt. Der Kalender stimmt wieder.',
    type: 'sort', data: {
      q: 'Was ist bei jeder Buchung zu tun?', bins: ['Verschieben', 'Absagen', 'Anwesenheit'],
      cards: [
        ['Geht es auch am Donnerstag?', 0],
        ['Hat sich erledigt, bitte streichen', 1],
        ['Der Kunde aus Linz war pünktlich da', 2],
        ['Können wir eine Stunde später anfangen?', 0],
        ['Ich brauche den Termin nicht mehr', 1],
        ['Termin vorbei, niemand ist erschienen', 2],
      ],
    } },

  { id: 'uhr-time-reports', name: 'Arbeitsstunden zusammenrechnen', status: 'da',
    line: 'Rechnet Stunden nach Person, Aufgabe oder Tag zusammen und liefert sie als Tabelle für die Abrechnung.',
    order: 'Bevor die Rechnung zum Kunden geht: Wie viele Stunden haben wir wirklich gearbeitet?',
    done: 'Fünf Stunden, als Tabelle bereit für die Rechnung. Nachrechnen darfst du trotzdem.',
    type: 'calc', data: {
      q: 'Zähle nur die Stunden von Elif zusammen',
      head: ['Person', 'Aufgabe', 'Stunden'],
      rows: [['Elif', 'Workshop', '3'], ['David', 'Anbindung', '6'], ['Elif', 'Schulung', '2'], ['David', 'Workshop', '1']],
      label: 'Nur Elif', opts: ['=SUMME(C1:C4)', '=SUMMEWENN(A1:A4;"Elif";C1:C4)', '=MAX(C1:C4)'], ok: 1, result: '5',
    } },

  { id: 'uhr-teamstatus', name: 'Einstempeln und Status zeigen', status: 'bau',
    line: 'Ein Schalter für Beginn, Pause, ungestörtes Arbeiten und Ende. Das Team sieht es, überwacht wird niemand.',
    order: 'Dreimal am Tag fragt mich jemand, ob man dich stören darf. Stellst du deinen Status ein?',
    done: 'Alle sehen, ob du da bist. „Bist du da?“ muss niemand mehr schreiben.',
    type: 'link', data: {
      q: 'Verbinde jede Schalterstellung mit dem Status, den das Team sieht',
      pairs: [['Einstempeln', 'Ist da und erreichbar'], ['Fokus an', 'Bitte gerade nicht stören'], ['Pause', 'Kommt gleich wieder'], ['Ausstempeln', 'Hat Feierabend']],
    } },

  { id: 'uhr-calendar-call-layer', name: 'Anrufe im Kalender sehen', status: 'da',
    line: 'Zeigt deine geführten und verpassten Anrufe direkt im Kalender, nur zum Nachsehen, nicht zum Ändern.',
    order: 'Am Vormittag hat dich jemand nicht erreicht. Siehst du im Kalender nach, wer es war?',
    done: 'Es waren die Stadtwerke, um 10:15 Uhr. Ruf zurück, solange der Auftrag noch zu haben ist.',
    type: 'find', data: {
      q: 'Finde den verpassten Anruf vom Vormittag',
      chips: [['Anruf', 'c'], ['Termin', 't'], ['verpasst', 'p'], ['Vormittag', 'v'], ['Nachmittag', 'n']],
      items: [
        ['9:00 Termin Wochenplanung', 'tv'],
        ['9:30 Anruf mit Lukas', 'cv'],
        ['10:15 Anruf Stadtwerke, verpasst', 'cpv'],
        ['11:00 Termin beim Steuerberater', 'tv'],
        ['11:30 Anruf mit Anna', 'cv'],
        ['14:00 Anruf von Jonas, verpasst', 'cpn'],
        ['15:00 Termin Quartalsbericht', 'tn'],
        ['16:20 Anruf mit Sophie', 'cn'],
      ],
      target: 2,
    } },

  { id: 'uhr-planned-sessions', name: 'Zeit für eine Aufgabe freihalten', status: 'da',
    line: 'Hält Zeit für eine Aufgabe in deinem Kalender frei. Danach hakst du sie ab, und sie zählt als Arbeitszeit.',
    order: 'Das Jahresbudget plant sich nicht von selbst. Hältst du dir zwei Stunden dafür frei?',
    done: 'Freigehalten, gearbeitet, eingetragen. Das Jahresbudget hat keine Ausrede mehr.',
    type: 'order', data: {
      q: 'Halte dir Zeit frei und trag sie danach als Arbeitszeit ein',
      steps: ['Aufgabe „Jahresbudget“ auswählen', 'Zwei Stunden dafür freihalten', 'In dieser Zeit daran arbeiten', 'Als erledigt eintragen', 'Zwei Stunden stehen an der Aufgabe'],
    } },

  { id: 'uhr-kalender-caldav', name: 'Eigene Kalender verbinden', status: 'bau',
    line: 'Verbindet neben Google und Outlook auch Kalender vom eigenen Server, in beide Richtungen. Noch nicht für alle da.',
    order: 'Unser Urlaubskalender liegt auf dem Server im Haus. Verbindest du ihn mit deinem?',
    done: 'Ein Termin hier, derselbe Termin dort. Alle Kalender spielen mit.',
    type: 'draw', data: {
      q: 'Steck alle drei Kalender an Macro an, dann die Einladungen',
      nodes: [[20, 18, 'Google'], [80, 18, 'Outlook'], [20, 82, 'Firmenserver'], [50, 50, 'Macro'], [78, 82, 'Einladungen']],
      edges: [[0, 3], [1, 3], [2, 3], [3, 4]],
    } },

  { id: 'uhr-aufgaben-zeitbuchung', name: 'Zeit mit der KI bucht sich selbst', status: 'bau',
    line: 'Trägt die Zeit, die du mit der KI gearbeitet hast, bei der Aufgabe ein. Läuft die KI allein, zählt das nicht.',
    order: 'Dein KI-Kollege hat die ganze Nacht gearbeitet, du zwanzig Minuten. Was davon zählt?',
    done: 'Eingetragen ist nur Menschenzeit. Der KI-Kollege schreibt keine Überstunden auf.',
    type: 'judge', data: {
      q: 'Buche nur deine eigene Zeit, und nur auf die richtige Aufgabe', yes: 'Buchen', no: 'Verwerfen',
      cases: [
        { t: '20 Minuten auf „Angebot“', d: 'So lange hast du am Angebot gelesen und dem KI-Kollegen geantwortet.', ok: true, why: 'Das war deine aktive Zeit.' },
        { t: '8 Stunden auf „Angebot“', d: 'So lange hat der KI-Kollege nachts allein gearbeitet. Du hast geschlafen.', ok: false, why: 'Was die KI allein tut, ist nicht deine Zeit.' },
        { t: '15 Minuten auf „Messestand“', d: 'In dieser Zeit hast du nur am Newsletter gearbeitet.', ok: false, why: 'Deine Zeit, aber die falsche Aufgabe.' },
        { t: '10 Minuten auf „Newsletter“', d: 'Du hast den Newsletter mit dem KI-Kollegen besprochen und verbessert.', ok: true, why: 'Aktiv und auf der richtigen Aufgabe.' },
      ],
    } },

  { id: 'uhr-kalender-buchung', name: 'Freie Termine als Woche zeigen', status: 'plan',
    line: 'Auf deiner Buchungsseite sollen Kunden die ganze Woche sehen und einen freien Termin einfach anklicken.',
    order: 'Probierst du unsere Buchungsseite einmal als Kunde aus? Such dir etwas Freies.',
    done: 'Gebucht mit einem Klick statt mit sieben Mails.',
    type: 'slot', data: {
      q: 'Buche als Gast ein freies Zeitfenster in der Woche',
      rule: '2 Stunden am Freitag, fertig bis 13 Uhr',
      days: ['Mi', 'Do', 'Fr'], from: 9, len: 2, want: [2, 9, 13],
      busy: [[0, 9, 12], [0, 15, 17], [1, 11, 15], [2, 9, 10], [2, 12, 14]],
    } },

  { id: 'uhr-due-date-calendar', name: 'Fristen im Kalender setzen', status: 'plan',
    line: 'Wählst du im Kalender einen Tag, soll er von allein als Frist bei der Aufgabe stehen, ohne Abtippen.',
    order: 'Du hast vier Fristen im Kalender angeklickt. Schaust du, ob sie auch bei den Aufgaben stehen?',
    done: 'Vier Tage gewählt, vier Fristen gesetzt. Vergessen wird jetzt schwieriger.',
    type: 'memo', data: {
      q: 'Finde zu jedem Kalendertag die Frist an der Aufgabe',
      pairs: [['Tag: 4. Mai', 'fällig 04.05.'], ['Tag: 17. Mai', 'fällig 17.05.'], ['Tag: 9. Juni', 'fällig 09.06.'], ['Tag: 1. Juli', 'fällig 01.07.']],
    } },

  { id: 'uhr-focus-forecast', name: 'Ruhige Arbeitszeiten vorhersagen', status: 'bau',
    line: 'Soll aus deinen Zeiten ablesen, wann du meist Ruhe hast, nur für dich und mit Begründung. Bisher nur auf Papier.',
    order: 'Wann willst du am Stück nachdenken? Such dir Zeiten aus, ich halte sie frei.',
    done: 'Zwei ruhige Zeiten sind freigehalten. Nachdenken steht jetzt im Kalender.',
    type: 'judge', data: {
      q: 'Reserviere die Zeiten, in denen du meistens Ruhe hast', yes: 'Reservieren', no: 'Auslassen',
      cases: [
        { t: 'Dienstag, 8 bis 10 Uhr', d: 'In den letzten vier Wochen hat dich hier fast nie jemand gestört.', ok: true, why: 'Meistens ruhig, also gut zum Nachdenken.' },
        { t: 'Montag, 11 bis 13 Uhr', d: 'Hier kamen zuletzt jedes Mal Anrufe und Rückfragen dazwischen.', ok: false, why: 'Zu viele Störungen zum Nachdenken.' },
        { t: 'Freitag, 9 bis 11 Uhr', d: 'Hier hast du zuletzt immer lange ohne Unterbrechung gearbeitet.', ok: true, why: 'Das hat schon oft geklappt.' },
        { t: 'Donnerstag, 14 bis 16 Uhr', d: 'Hier sitzt du jede Woche mit allen in der Planungsrunde.', ok: false, why: 'Diese Zeit ist schon vergeben.' },
      ],
    } },

  { id: 'uhr-ablaeufe-rhythmus', name: 'Wiederkehrendes auf Zuruf starten', status: 'da',
    line: 'Was regelmäßig ansteht, meldet sich, wenn es fällig ist. Ein Satz von dir startet alle Schritte. Noch im Test.',
    order: 'Der Monatsbericht fällt uns immer erst am Letzten ein. Stößt du ihn diesmal rechtzeitig an?',
    done: 'Ein Satz von dir, und alles ist abgehakt. Nächsten Monat meldet sich der Bericht wieder.',
    type: 'order', data: {
      q: 'Arbeite den fälligen Ablauf in der richtigen Reihenfolge ab',
      steps: ['Du öffnest das Gespräch mit der KI', 'Hinweis: Monatsbericht ist fällig', 'Du sagst „Mach den Monatsbericht“', 'Alle Schritte werden abgehakt', 'Nächster Termin: in einem Monat'],
    } },

  { id: 'uhr-auto-join-workstart', name: 'Morgens gleich beim Team sein', status: 'plan',
    line: 'Wer mit der Arbeit beginnt, soll automatisch im Gesprächsraum des Teams landen, statt ihn erst zu suchen.',
    order: 'Morgens sucht jeder erst den richtigen Raum. Holst du alle herein, die gerade anfangen?',
    done: 'Eingestempelt und schon im Raum. Wer Pause macht, hat seine Ruhe.',
    type: 'catch', data: {
      q: 'Hol alle in den Teamraum, die gerade mit der Arbeit beginnen', need: 6,
      good: ['Jonas stempelt ein', 'David fängt an', 'Sophie legt los', 'Clara stempelt ein'],
      bad: ['Max macht Pause', 'Anna hat Urlaub', 'Paul geht heim'],
    } },

  { id: 'uhr-zeitbudget-slider', name: 'Der KI ein Zeitlimit setzen', status: 'idee',
    line: 'Per Regler könntest du sagen, wie lange ein KI-Kollege brauchen darf. Am Limit würde er alles bisher Fertige sichern.',
    order: 'KI-Kollege Turing sollte nur kurz etwas nachsehen. Das war am Dienstag. Setzt du eine Grenze?',
    done: 'Der KI-Kollege kennt sein Limit. Was bis dahin fertig ist, geht nicht verloren.',
    type: 'mix', data: {
      q: 'Stell geplante Zeit und Grenze ein, bevor der KI-Kollege loslegt',
      sliders: [
        { n: 'Geplante Zeit', lo: 30, hi: 50, start: 4, low: 'reicht für Hallo', high: 'viel zu gemütlich' },
        { n: 'Spätestens Schluss', lo: 58, hi: 76, start: 100, low: 'bricht zu früh ab', high: 'läuft bis Sonntag' },
      ],
    } },

  { id: 'uhr-kalender-aktivitaet', name: 'Den eigenen Arbeitstag nachsehen', status: 'idee',
    line: 'Der Kalender könnte dir zeigen, wann du an welchem Dokument oder welcher Aufgabe warst, nur zum Nachsehen.',
    order: 'Für die Stundenliste fehlt mir dein gestriger Vormittag. Siehst du nach, was um neun war?',
    done: 'Um neun waren es die Bewerbungen. Fleiß bestätigt, Erinnerung aufgefrischt.',
    type: 'hop', data: {
      q: 'Finde heraus, woran du gestern um 9 Uhr gearbeitet hast', root: 'Diese Woche',
      levels: [
        { opts: ['Heute', 'Gestern', 'Morgen'], ok: 1 },
        { opts: ['Vormittag', 'Nachmittag', 'Abend'], ok: 0 },
        { opts: ['8 Uhr: Dokument „Messeplan“', '11 Uhr: Dokument „Reisekosten“', '9 Uhr: Aufgabe „Bewerbungen lesen“'], ok: 2 },
      ],
    } },
]);
