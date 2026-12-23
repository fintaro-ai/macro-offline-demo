// Besprechungen: Calls und Meetings. Format siehe data/FORMAT.md, Funktionen siehe katalog/funk.json.
V.add('funk', [
  { id: 'funk-video-calls', name: 'Das ganze Team anrufen', status: 'da',
    line: 'Ruft aus dem Team-Chat alle auf einmal an, mit Ton und Bild, und regelt die Bildschärfe von selbst.',
    order: 'Rufst du bitte kurz den ganzen Vertrieb an? Sonst tippen wir noch bis Mittag.',
    done: 'Alle sind drin. Einer sucht noch sein Headset, wie immer.',
    type: 'time', data: {
      q: 'Starte den Anruf und tippe jedes Mal im richtigen Moment', act: 'Jetzt', speed: 0.9,
      steps: ['Im Chat auf Anrufen tippen', 'Es klingelt bei allen', 'Clara nimmt ab', 'Das Bild wird scharf'],
    } },

  { id: 'funk-mic-setup', name: 'Mikrofon einstellen und testen', status: 'da',
    line: 'Regelt Lautstärke, Rauschen und Echo und lässt dich in einer Zehn-Sekunden-Probe den Unterschied hören.',
    order: 'Du klingst wie aus dem Heizungskeller. Stellst du vor dem Kundentermin dein Mikro ein?',
    done: 'Zehn Sekunden Probe, und man hört dich. Der Heizungskeller behält sein Rauschen für sich.',
    type: 'mix', data: {
      q: 'Dreh alle Regler ins Grüne, bis die Stimme klar klingt',
      sliders: [
        { n: 'Lautstärke', lo: 55, hi: 75, start: 12, low: 'kaum zu hören', high: 'viel zu laut' },
        { n: 'Rauschfilter', lo: 42, hi: 64, start: 92, low: 'Lüfter brummt', high: 'schluckt Silben' },
        { n: 'Echo-Schutz', lo: 60, hi: 82, start: 20, low: 'hallt wie im Dom', high: 'klingt dumpf' },
      ],
    } },

  { id: 'funk-screen-share', name: 'Mehrere zeigen ihren Bildschirm', status: 'da',
    line: 'Mehrere zeigen zugleich ihren Bildschirm, und du stellst jeden so scharf, wie du ihn zum Lesen brauchst.',
    order: 'Drei zeigen gleichzeitig etwas, und Annas Tabelle ist unlesbar. Verteilst du die Schärfe?',
    done: 'Die Tabelle ist lesbar, das Foto stört nicht. Alle drei zeigen weiter.',
    type: 'route', data: {
      q: 'Gib jedem Bildschirm so viel Schärfe, wie er braucht', total: 7, unit: 'Stufen',
      lanes: [
        { n: 'Tabelle von Anna', need: 4, tip: 'winzige Schrift, 4 Stufen' },
        { n: 'Folien von Sophie', need: 2, tip: 'große Schrift, 2 reichen' },
        { n: 'Foto von Jonas', need: 1, tip: 'nur nebenbei, 1 genügt' },
      ],
    } },

  { id: 'funk-meeting-links', name: 'Gäste per Link einladen', status: 'da',
    line: 'Plant die Besprechung und lädt per Link ein, sodass Gäste nur ihren Namen brauchen und kein Konto.',
    order: 'Jan Petersen hat kein Konto bei uns. Lädst du ihn trotzdem zum Videogespräch ein?',
    done: 'Der Gast ist pünktlich da. Nur mit Namen, ganz ohne Konto.',
    type: 'compose', data: {
      q: 'Baue eine Einladung, mit der ein Gast sicher ankommt',
      slots: [
        { n: 'Termin', opts: ['Irgendwann nach dem Kaffee', 'Donnerstag, 14 bis 15 Uhr', 'Bald, versprochen'], ok: 1 },
        { n: 'Zugang', opts: ['Komm vorbei, du findest uns schon', 'Erst Konto anlegen, dann Formular faxen', 'Link öffnen, Namen eintippen, fertig'], ok: 2 },
        { n: 'Thema', opts: ['Angebot für die neue Einsatzplanung', 'Dies und das', 'Thema siehe Betreff, Betreff siehe Thema'], ok: 0 },
      ],
    } },

  { id: 'funk-call-recording', name: 'Aufnehmen, wenn alle Ja sagen', status: 'da',
    line: 'Nimmt die Besprechung auf, sobald alle zustimmen, und lässt sich bei heiklen Themen kurz anhalten.',
    order: 'Wir würden die Wochenrunde gern aufnehmen. Achtest du darauf, dass wirklich alle Ja sagen?',
    done: 'Aufgenommen ist nur, wozu alle Ja gesagt haben.',
    type: 'judge', data: {
      q: 'Darf die Aufnahme laufen? Es zählt das Ja von allen', yes: 'Aufnehmen', no: 'Stoppen',
      cases: [
        { t: 'Die Wochenrunde beginnt', d: 'Dabei sind nur Anna, David und du, und alle drei haben zugestimmt.', ok: true, why: 'Alle haben Ja gesagt.' },
        { t: 'Max kommt später dazu', d: 'Er ist jetzt in der Runde und hat noch nicht zugestimmt.', ok: false, why: 'Ohne sein Ja läuft keine Aufnahme.' },
        { t: 'Plötzlich geht es um Gehälter', d: 'Miriam bittet, diesen Teil nicht aufzunehmen.', ok: false, why: 'Heikle Stelle, also stoppen.' },
        { t: 'Die heikle Stelle ist vorbei', d: 'Alle sind einverstanden, dass die Aufnahme weiterläuft.', ok: true, why: 'Neu starten geht mittendrin.' },
      ],
    } },

  { id: 'funk-call-transcript', name: 'Besprechungen nachlesen', status: 'da',
    line: 'Schreibt mit, wer wann was gesagt hat, und fasst es zusammen, damit du jede Aussage wiederfindest.',
    order: 'Max hat in der Besprechung etwas zugesagt. Aber bis wann? Liest du es nach?',
    done: 'Anna, 10:44 Uhr, Donnerstag. Nicken allein hätte nicht gereicht.',
    type: 'find', data: {
      q: 'Finde den Termin, den Anna nach 10:30 Uhr genannt hat',
      chips: [['Anna', 'a'], ['Jonas', 'j'], ['vor 10:30', 'v'], ['nach 10:30', 'n'], ['mit Termin', 't']],
      items: [
        ['Anna 10:05: Guten Morgen', 'av'],
        ['Jonas 10:08: Freitag passt mir', 'jvt'],
        ['Anna 10:12: Montag ist Inventur', 'avt'],
        ['Jonas 10:15: Mein Ton ist weg', 'jv'],
        ['Jonas 10:33: Der Kaffee ist leer', 'jn'],
        ['Anna 10:38: Ich teile kurz', 'an'],
        ['Anna 10:44: Abgabe am Donnerstag', 'ant'],
        ['Jonas 10:47: Dienstag bin ich weg', 'jnt'],
      ],
      target: 6,
    } },

  { id: 'funk-open-room', name: 'Offene Tür zu festen Zeiten', status: 'da',
    line: 'Gibt dem Team einen Gesprächsraum in Macro mit festen Zeiten, in den jeder ohne Termin hereinschauen kann.',
    order: 'Mittwochs will das Team nachmittags bei dir reinschauen. Wann steht deine Tür offen?',
    done: 'Mittwochs steht die Tür offen. Anklopfen ist nicht nötig.',
    type: 'slot', data: {
      q: 'Lege die feste Zeit für den offenen Raum in die Woche',
      rule: '2 Stunden am Mittwoch, nicht vor 13 Uhr',
      days: ['Di', 'Mi', 'Do'], from: 9, len: 2, want: [1, 13, 17],
      busy: [[0, 9, 12], [0, 15, 16], [1, 9, 10], [1, 12, 14], [1, 16, 17], [2, 10, 13]],
    } },

  { id: 'funk-call-shortcuts', name: 'Mikro und Kamera per Taste', status: 'da',
    line: 'Legt Mikro, Kamera und mehr auf Tasten deiner Wahl, damit du im Gespräch nicht lange suchen musst.',
    order: 'Bis du den Mikro-Knopf findest, hat die Kaffeemaschine alles gesagt. Legst du Tasten fest?',
    done: 'Taste M, und die Kaffeemaschine ist stumm. Zumindest für die anderen.',
    type: 'link', data: {
      q: 'Lege jede Aktion auf die Taste mit ihrem Anfangsbuchstaben',
      pairs: [['Mikro stumm', 'Taste M'], ['Kamera aus', 'Taste K'], ['Bildschirm teilen', 'Taste B'], ['Auflegen', 'Taste A']],
    } },

  { id: 'funk-call-zoom', name: 'Kleine Schrift groß ansehen', status: 'da',
    line: 'Vergrößert einen gezeigten Bildschirm nur bei dir, damit du auch winzige Schrift lesen kannst.',
    order: 'David zeigt einen Fehler, aber die Schrift ist winzig. Kannst du lesen, was da steht?',
    done: 'Es fehlt nur eine Datei. David hat vom Vergrößern nichts gemerkt.',
    type: 'hop', data: {
      q: 'Zoom dich heran, bis du die Fehlermeldung lesen kannst', root: 'Davids Bildschirm',
      levels: [
        { opts: ['Hintergrundbild mit Bergen', 'Fenster mit rotem Rand', 'Uhr unten in der Ecke'], ok: 1 },
        { opts: ['Warnfeld in der Mitte', 'Leerer Rand links', 'Firmenlogo oben rechts'], ok: 0 },
        { opts: ['Knopf „Schließen“', 'Buntes Warndreieck', 'Winzige Textzeile'], ok: 2 },
        { opts: ['„Datei Dienstplan fehlt“', '„Alles gespeichert“', '„Schönen Feierabend“'], ok: 0 },
      ],
    } },

  { id: 'funk-calls-moderation', name: 'Andere höflich stummschalten', status: 'bau',
    line: 'Wer die Runde leitet, schaltet laute Mikros stumm. Wieder an gehen sie nur, wenn die Person Ja sagt.',
    order: 'Bei Tobias zu Hause wird gerade der Rasen gemäht. Löst du das bitte höflich?',
    done: 'Erst Ruhe, dann Bitte, dann Ja. Der Rasen ist auch fertig.',
    type: 'order', data: {
      q: 'Schalte Tobias stumm und hol ihn später zurück',
      steps: ['Bei Tobias dröhnt der Rasenmäher', 'Tobias stummschalten', 'Tobias bitten, wieder zu sprechen', 'Tobias sagt Ja', 'Das Mikro von Tobias geht an'],
    } },

  { id: 'funk-calls-bildschirm-grid', name: 'Alle Bildschirme auf einen Blick', status: 'bau',
    line: 'Stellt alle gezeigten Bildschirme gleich groß nebeneinander, und ein Klick macht einen davon groß.',
    order: 'Vier Bildschirme auf einmal. Siehst du nach, wer hier eigentlich was zeigt?',
    done: 'Einmal groß angesehen, wieder zurückgelegt. Alles an seinem Platz.',
    type: 'memo', data: {
      q: 'Finde zu jeder kleinen Vorschau das große Bild',
      pairs: [['Vertrag, klein', 'Vertrag, groß'], ['Tabelle, klein', 'Tabelle, groß'], ['Folie, klein', 'Folie, groß'], ['Dein Bild, klein', 'Dein Bild, groß']],
    } },

  { id: 'funk-calls-mikrofontest', name: 'Warnung, wenn man dich nicht hört', status: 'bau',
    line: 'Warnt dich bei stummem, totem oder verrauschtem Mikro und lässt dich testen, bevor du ins Leere redest.',
    order: 'Du sagst zum dritten Mal Hallo, und keiner reagiert. Findest du heraus, warum?',
    done: 'Jede Warnung nennt ihre Ursache. Jetzt hört man dich schon beim ersten Hallo.',
    type: 'sort', data: {
      q: 'Warum hört man dich nicht gut? Wähle die passende Warnung', bins: ['Stumm geschaltet', 'Kein Ton', 'Zu viel Lärm'],
      cards: [
        ['Das Mikro-Symbol ist durchgestrichen', 0],
        ['Das Kabel liegt neben dem Rechner', 1],
        ['Nebenan läuft der Staubsauger', 2],
        ['Die Stummtaste leuchtet rot', 0],
        ['Der Akku vom Headset ist leer', 1],
        ['Das Fenster zur Baustelle steht offen', 2],
      ],
    } },

  { id: 'funk-calls-rauschfilter', name: 'Störgeräusche ausblenden', status: 'bau',
    line: 'Entfernt Klappern und Brummen schon auf deinem Gerät, damit bei den anderen nur deine Stimme ankommt.',
    order: 'Deine Tastatur ist lauter als du. Nimmst du das Klappern bitte raus?',
    done: 'Übrig bleibt die Stimme. Das Klappern hört nur noch die Tastatur selbst.',
    type: 'mark', data: {
      q: 'Filtere alle Geräusche heraus, nur die Stimme bleibt', mode: 'weg',
      text: 'Guten Morgen, [[klapper]] das Angebot kommt [[brumm]] am Dienstag gegen zehn. [[Raschel]] Bitte den Preis [[piep]] noch prüfen.',
    } },

  { id: 'funk-calls-dauerraum', name: 'Immer offener Raum ohne Klingeln', status: 'bau',
    line: 'Ein immer offener Gesprächsraum zeigt, wer da ist, ohne je zu klingeln, doch die Knöpfe dafür fehlen noch.',
    order: 'Schaust du bitte, wer gerade im Raum sitzt? Aber ohne dass es bei allen klingelt.',
    done: 'Du siehst, wer da ist, und setzt dich leise dazu. Kein Klingeln.',
    type: 'catch', data: {
      q: 'Fang, wer im Raum sitzt, und lass jedes Klingeln vorbeiziehen', need: 6,
      good: ['Jonas sitzt drin', 'Anna sitzt drin', 'Lukas sitzt drin', 'Max setzt sich dazu'],
      bad: ['Ring, ring', 'Klingeln bei allen', 'Anruf für dich'],
    } },

  { id: 'funk-call-stack', name: 'Den wichtigsten Anruf annehmen', status: 'da',
    line: 'Zeigt mehrere Anrufe zugleich übereinander, damit du zuerst den annimmst, der wirklich eilt.',
    order: 'Drei Anrufe gleichzeitig, und du hast nur zwei Ohren. Welchen nimmst du an?',
    done: 'Der Besuch ist versorgt. Tobias und sein Klingelton laufen nicht davon.',
    type: 'judge', data: {
      q: 'Nimm nur den Anruf an, der wirklich eilt', yes: 'Annehmen', no: 'Ablehnen',
      cases: [
        { t: 'Jonas ruft an', d: 'Will wissen, wo ihr morgen zu Mittag esst.', ok: false, why: 'Das kann bis morgen warten.' },
        { t: 'Clara ruft an', d: 'Die Stadtwerke stehen am Empfang. Dein Termin mit ihnen beginnt genau jetzt.', ok: true, why: 'Das eilt wirklich.' },
        { t: 'Tobias ruft an', d: 'Möchte dir irgendwann seinen neuen Klingelton vorführen.', ok: false, why: 'Schön für ihn, aber nicht jetzt.' },
      ],
    } },

  { id: 'funk-call-chat', name: 'Chat zur Besprechung wiederfinden', status: 'da',
    line: 'Jede Besprechung hat ihren eigenen Chat, der mit allen Links und Fotos auch nach dem Auflegen bleibt.',
    order: 'Max und David brauchen mitten im Gespräch den Bauplan. Schickst du ihnen den Link?',
    done: 'Aufgelegt, aber nicht verloren. Der Link liegt noch im Chat.',
    type: 'find', data: {
      q: 'Finde den Link, den Sophie in der Runde am Montag geschickt hat',
      chips: [['Sophie', 's'], ['Link', 'l'], ['Foto', 'o'], ['Montag', 'm'], ['Freitag', 'r']],
      items: [
        ['Mo, Sophie: Bin kurz Tee holen', 'sm'],
        ['Mo, Max: Link zum Dienstplan', 'lm'],
        ['Fr, Sophie: Link zur Messe', 'slr'],
        ['Mo, Sophie: Link zum Vertrag', 'slm'],
        ['Fr, Max: Foto vom Serverraum', 'or'],
        ['Mo, Max: Foto von der Tafel', 'om'],
        ['Fr, Sophie: Foto vom Messestand', 'sor'],
        ['Fr, Max: Ton geht wieder', 'r'],
      ],
      target: 3,
    } },

  { id: 'funk-calls-tonregler', name: 'Leise Stimmen lauter drehen', status: 'plan',
    line: 'Soll jede Stimme einzeln lauter oder leiser stellen und dich auf Wunsch nur per Tastendruck hörbar machen.',
    order: 'Einer flüstert, einer trompetet. Stellst du jede Stimme bitte einzeln ein?',
    done: 'Alle klingen gleich laut. Recht haben deshalb noch nicht alle.',
    type: 'mix', data: {
      q: 'Stell jede Stimme einzeln auf angenehm',
      sliders: [
        { n: 'Felix', lo: 68, hi: 88, start: 22, low: 'flüstert noch', high: 'dröhnt im Ohr' },
        { n: 'Jonas', lo: 20, hi: 40, start: 96, low: 'nicht zu hören', high: 'wie eine Trompete' },
        { n: 'Miriam', lo: 46, hi: 66, start: 8, low: 'zu leise', high: 'zu laut' },
      ],
    } },

  { id: 'funk-calls-live-cursor', name: 'Auf fremdem Bildschirm mitzeigen', status: 'plan',
    line: 'Du sollst bei anderen auf dem Bildschirm etwas zeigen und nach deren Ja auch blättern und vergrößern können.',
    order: 'Du sagst seit fünf Minuten „weiter unten“. Fragst du Anna, ob du selbst blättern darfst?',
    done: 'Nach Annas Ja blätterst du selbst. So bleibt der Frieden im Team.',
    type: 'order', data: {
      q: 'Tippe die Reihenfolge: erst nur zeigen, dann selbst blättern',
      steps: ['Anna teilt ihren Bildschirm', 'Mit der Maus auf Zeile 12 zeigen', 'Fragen, ob du blättern darfst', 'Anna sagt Ja', 'Selbst zu Zeile 80 blättern'],
    } },

  { id: 'funk-calls-mini-fenster', name: 'Gespräch als kleines Fenster', status: 'bau',
    line: 'Lässt das Gespräch klein über deiner Arbeit schweben, im Browser schon gebaut, als PC-Programm noch nicht.',
    order: 'Du brauchst eine Zahl, aber das Gespräch läuft noch. Bekommst du beides hin?',
    done: 'Tabelle unten, Gespräch obendrauf. Verloren geht höchstens der Faden.',
    type: 'link', data: {
      q: 'Bediene das kleine Fenster: Was bewirkt was?',
      pairs: [['Mikro antippen', 'Du bist stumm'], ['Kamera antippen', 'Dein Bild ist aus'], ['Roten Hörer antippen', 'Du hast aufgelegt'], ['Fenster ziehen', 'Die Tabelle liegt frei']],
    } },

  { id: 'funk-calls-transkript-warnung', name: 'Warnung, wenn keiner mitschreibt', status: 'plan',
    line: 'Soll allen sofort zeigen, wenn die automatische Mitschrift ausfällt, damit nichts verloren geht.',
    order: 'Gestern haben wir eine Stunde geredet, und nichts wurde notiert. Achtest du heute darauf?',
    done: 'Zwei Sätze fehlen, keine Stunde. Die Mitschrift läuft wieder.',
    type: 'time', data: {
      q: 'Bring die Mitschrift zurück, bevor etwas verloren geht', act: 'Reagieren', speed: 1.1,
      steps: ['Alle sehen die Warnung', 'Alle machen kurz Pause', 'Mitschrift neu starten', 'Die Mitschrift läuft wieder'],
    } },

  { id: 'funk-calls-meeting-bot', name: 'Mitschrift aus Zoom und Teams', status: 'plan',
    line: 'Ein digitaler Helfer soll bei Meet, Teams und Zoom mitschreiben, wenn alle zustimmen, und alles nach Macro holen.',
    order: 'Der Kunde lädt in seine eigene Videorunde ein. Schickst du den Helfer zum Mitschreiben mit?',
    done: 'Der Helfer saß dabei, alle hatten zugestimmt, die Mitschrift liegt in Macro.',
    type: 'draw', data: {
      q: 'Schick den Helfer in die Videorunden und bring alles nach Macro',
      nodes: [[16, 16, 'Meet'], [50, 16, 'Teams'], [84, 16, 'Zoom'], [50, 50, 'Helfer'], [20, 84, 'Zustimmung'], [80, 84, 'Macro']],
      edges: [[0, 3], [1, 3], [2, 3], [3, 4], [4, 5]],
    } },

  { id: 'funk-call-settings-window', name: 'Im Gespräch das Mikro wechseln', status: 'plan',
    line: 'Ein Knopf soll im Gespräch die Einstellungen öffnen, damit du zum Beispiel das Mikro ohne Auflegen wechselst.',
    order: 'Alle hören deinen Laptop, nicht dein Headset. Wechselst du, ohne aufzulegen?',
    done: 'Headset an, Laptop-Mikro aus. Die anderen haben nichts davon gemerkt.',
    type: 'hop', data: {
      q: 'Wechsle mitten im Gespräch auf das Mikrofon am Headset', root: 'Laufendes Gespräch',
      levels: [
        { opts: ['Knopf „Einstellungen“', 'Knopf „Auflegen“', 'Knopf „Chat“'], ok: 0 },
        { opts: ['Kamera und Hintergrund', 'Ton und Mikrofon', 'Farben und Schrift'], ok: 1 },
        { opts: ['Lautsprecher auswählen', 'Klingelton auswählen', 'Mikrofon auswählen'], ok: 2 },
        { opts: ['Mikrofon im Laptop', 'Mikrofon am Headset', 'Mikrofon der Webcam'], ok: 1 },
      ],
    } },

  { id: 'funk-calls-begriffe', name: 'Firmenwörter richtig mitschreiben', status: 'plan',
    line: 'Eine Wortliste je Team soll dafür sorgen, dass Namen und Fachwörter in der Mitschrift richtig stehen.',
    order: 'In der Mitschrift wird aus „Second Brain“ ein „Zeckend Brain“. Legst du eine Wortliste an?',
    done: 'Drei Wörter stehen auf der Liste. Die Zecken sind raus.',
    type: 'memo', data: {
      q: 'Finde zu jedem Hörfehler das richtige Wort für die Liste',
      pairs: [['Zeckend Brain', 'Second Brain'], ['Mäckroh', 'Macro'], ['Käpstn Notiz', 'Kapsel-Notiz']],
    } },

  { id: 'funk-calls-freigabe-schutz', name: 'Bildschirm erst nach Ja zeigen', status: 'plan',
    line: 'Wer neu dazukommt, soll deinen Bildschirm erst nach deinem Ja sehen, einschaltbar je Gesprächsraum.',
    order: 'Du zeigst gleich Zahlen, und ständig kommt jemand in den Raum. Wer darf mitsehen?',
    done: 'Gesehen hat nur, wer sehen sollte. Die anderen sahen einen Vorhang.',
    type: 'judge', data: {
      q: 'Du zeigst deinen Bildschirm. Wer darf ihn sehen?', yes: 'Freigeben', no: 'Verdecken',
      cases: [
        { t: 'Anna betritt den Raum', d: 'Sie arbeitet am selben Quartalsbericht, und du willst sie dabeihaben.', ok: true, why: 'Du willst es ausdrücklich.' },
        { t: 'Ein Unbekannter betritt den Raum', d: 'Niemand kennt ihn, und auf Nachfrage schweigt er.', ok: false, why: 'Erst klären, wer das ist.' },
        { t: 'Ein Kunde kommt zu früh', d: 'Auf dem Bildschirm stehen noch Zahlen, die er nicht sehen soll.', ok: false, why: 'Erst umblättern, dann freigeben.' },
      ],
    } },

  { id: 'funk-calls-audio-export', name: 'Wichtige Stellen als Tondatei', status: 'plan',
    line: 'Soll einzelne Stellen einer Aufnahme als kleine Tondatei ausgeben, nur für Leute, die das dürfen.',
    order: 'Drei Stellen aus dem Kundengespräch sollen im Originalton ins Projekt. Wie lang wird das?',
    done: 'Sechs Minuten Originalton statt einer Stunde. Die Tondatei ist fertig.',
    type: 'calc', data: {
      q: 'Wie viele Minuten hat der Zusammenschnitt? Rechne Ende minus Anfang',
      head: ['Stelle', 'von Minute', 'bis Minute'],
      rows: [['Zusage', '2', '5'], ['Preis', '8', '10'], ['Termin', '14', '15']],
      label: 'Länge', opts: ['=SUMME(B1:B3)', '=MAX(C1:C3)', '=SUMME(C1:C3)-SUMME(B1:B3)'], ok: 2, result: '6',
    } },

  { id: 'funk-speaker-split', name: 'Zwei Stimmen an einem Mikro', status: 'plan',
    line: 'Soll in der Mitschrift auseinanderhalten, wer was sagt, auch wenn zwei sich ein Mikro teilen.',
    order: 'Zwei Leute, ein Mikro, und in der Mitschrift steht nur einer. Klärst du, wer was sagt?',
    done: 'Zwei Stimmen, zwei Namen. Die Festplatte gehört nicht mehr der Buchhaltung.',
    type: 'sort', data: {
      q: 'Ordne jeden Satz der richtigen Stimme zu', bins: ['Anna, Finanzen', 'Max, IT-Betrieb'],
      cards: [
        ['Zu dieser Rechnung fehlt der Beleg', 0],
        ['Im Serverraum ist es zu warm', 1],
        ['Am Freitag mache ich den Monatsabschluss', 0],
        ['Ich tausche heute die Festplatte', 1],
        ['Das Reisebudget ist fast aufgebraucht', 0],
        ['Nach dem Update starte ich alles neu', 1],
      ],
    } },

  { id: 'funk-background-audio', name: 'Musik teilen, Mail-Pling nicht', status: 'plan',
    line: 'Soll nur die Töne weitergeben, die du auswählst, etwa Musik, und alle anderen Geräusche draußen lassen.',
    order: 'Zur Firmenfeier soll Musik in die Videorunde. Lässt du dein Mail-Pling bitte draußen?',
    done: 'Alle hören die Musik. Das Mail-Pling hörst nur du, leider.',
    type: 'catch', data: {
      q: 'Lass nur die Töne aus der Musik-App in die Videorunde', need: 6,
      good: ['Geige', 'Trommel', 'Flöte', 'Refrain'],
      bad: ['Mail-Pling', 'Türklingel', 'Wecker'],
    } },

  { id: 'funk-call-net-loss', name: 'Merken, wenn die Leitung weg ist', status: 'plan',
    line: 'Bricht die Verbindung ab, sollen es beide Seiten nach wenigen Sekunden sehen, statt ins Leere zu reden.',
    order: 'Du hast gestern fünf Minuten ins Leere geredet. Gehen wir durch, wie es künftig läuft?',
    done: 'Ein Satz doppelt statt fünf Minuten umsonst.',
    type: 'order', data: {
      q: 'Was passiert beim Netzausfall? Tippe die Reihenfolge',
      steps: ['Das Netz fällt aus', 'Beide sehen den Hinweis', 'Du hörst auf zu reden', 'Die Verbindung steht wieder', 'Du wiederholst den letzten Satz'],
    } },

  { id: 'funk-calls-telefonie', name: 'Telefonate in Macro führen', status: 'plan',
    line: 'Telefonate sollen in Macro ankommen wie jede Besprechung, und hinaus wählst du nur mit Freigabe.',
    order: 'Unser Lieferant kennt nur Festnetz. Holst du ihn trotzdem in unsere Runde?',
    done: 'Festnetz trifft Macro. Der Lieferant hat gefragt, wo das Kabel ist.',
    type: 'time', data: {
      q: 'Nimm das Telefon ab und hol den Anrufer in die Runde in Macro', act: 'Verbinden', speed: 1.2,
      steps: ['Das Telefon klingelt', 'Du nimmst ab', 'Er kommt in die Runde', 'Alle in der Runde hören ihn'],
    } },

  { id: 'funk-call-live-feed', name: 'Andere KI live mitlesen lassen', status: 'plan',
    line: 'KI-Kollegen aus anderen Programmen sollen ein Gespräch live mitlesen und verpasste Minuten nachholen können.',
    order: 'Der KI-Kollege aus dem anderen Programm kam zu spät. Gibst du ihm den Anfang zum Nachlesen?',
    done: 'Der KI-Kollege liest live mit und kennt jetzt auch den Anfang.',
    type: 'draw', data: {
      q: 'Leg zwei Wege zum KI-Kollegen: live und als Rückblick',
      nodes: [[15, 50, 'Gespräch'], [44, 50, 'Mitschrift'], [62, 18, 'Live'], [62, 82, 'Rückblick'], [84, 50, 'KI-Kollege']],
      edges: [[0, 1], [1, 2], [1, 3], [2, 4], [3, 4]],
    } },

  { id: 'funk-calls-clips', name: 'Szene im Gespräch ausschneiden', status: 'idee',
    line: 'Ein KI-Kollege könnte mitten im Gespräch zurückspulen und eine Szene an die passende Aufgabe heften.',
    order: 'Vorhin ist die App abgestürzt, live vor dem Kunden. Schneidest du die Stelle heraus?',
    done: 'Zehn Sekunden Absturz hängen an der Aufgabe. Das Gespräch lief einfach weiter.',
    type: 'hop', data: {
      q: 'Spul zurück, schneide den Absturz aus und hefte ihn an die Aufgabe', root: 'Gespräch bis eben',
      levels: [
        { opts: ['Minute 0 bis 10: Begrüßung', 'Minute 10 bis 20: App-Vorführung', 'Minute 20 bis 30: Terminsuche'], ok: 1 },
        { opts: ['David meldet sich an', 'David sucht sein Ladekabel', 'David tippt, die App stürzt ab'], ok: 2 },
        { opts: ['Zehn Sekunden mit dem Absturz', 'Die ganze halbe Stunde', 'Nur die Kabelsuche'], ok: 0 },
        { opts: ['An die Reisekosten heften', 'In den Papierkorb legen', 'An die Aufgabe „Absturz“ heften'], ok: 2 },
      ],
    } },

  { id: 'funk-calls-kameraeffekte', name: 'Besser aussehen vor der Kamera', status: 'idee',
    line: 'Könnte Licht, Blickkontakt und Hintergrund verbessern, damit du im Video fast wie im Studio aussiehst.',
    order: 'Gleich ist Videotermin mit einer Bäckereikette. Stellst du vorher dein Kamerabild ein?',
    done: 'Reif fürs Fernsehen. Für die Bäckereikette reicht es allemal.',
    type: 'mix', data: {
      q: 'Stell das Kamerabild ein, bis es nach Studio aussieht',
      sliders: [
        { n: 'Licht', lo: 50, hi: 72, start: 10, low: 'dunkle Kammer', high: 'Flutlicht' },
        { n: 'Blick', lo: 38, hi: 58, start: 90, low: 'schaut zum Boden', high: 'schaut zur Decke' },
        { n: 'Hintergrund', lo: 64, hi: 86, start: 18, low: 'Kartons zu sehen', high: 'schneidet dich ab' },
      ],
    } },
]);
