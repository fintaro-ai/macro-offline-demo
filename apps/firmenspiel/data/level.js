// Level: acht Welten mit echten Lagen aus dem Arbeitsalltag, alles erfunden. Nur Inhalte, gerechnet wird in js/level.js.
// Ein Level: wer dich braucht, die Lage, ein Ziel in einem Satz, Handgriffe und am Ende der Nutzen im echten Betrieb.
// Ein Handgriff ist entweder ein Klickweg { fn, satz } aus V.tours oder eine Entscheidung { frage, von, opts: [[Antwort, gut, Folge], …] }.
// Mit ki kann ein KI-Kollege den Klickweg übernehmen. Vor Schritt ki.bei (sonst vor dem letzten) legt er vor, was er tun will (beleg).
// gut: false heißt, dass im Vorschlag ein Fehler steckt. Man erkennt ihn immer an der Lage. neu ist sein Satz, wenn er es berichtigt hat.
// pruefung: mehrere Leute wollen gleichzeitig etwas. Erst wählen, womit es geht (fn oder statt), dann erledigen. Hinweise gibt es keine.
// gaben sind sichtbare Dinge ab einer Zahl von Sternen der Welt. Sie sperren nie etwas, ohne Sterne geht alles genauso.
V.levelwelten = [
  { id: 'start', name: 'Erster Tag', satz: 'Ankommen, mitreden und fragen, was du wissen willst.', ort: 'Am Eingang', farbe: '#e08a1e', wer: 'clara',
    gaben: [
      { ab: 4, art: 'kollege', was: 'nova', name: 'Nova wartet am Eingang', satz: 'Du hast ihr Arbeit gegeben. Ab jetzt steht sie auf deiner Karte.' },
      { ab: 9, art: 'farbe', was: 'warm', name: 'Farben „Warm“', satz: 'Dein Platz, deine Farben. Probier sie aus.' },
      { ab: 15, art: 'zimmer', was: 'empfang', moebel: 'pflanzen', name: 'Pflanzen für den Empfang', satz: 'Clara freut sich. Sie stehen auch im Büro.' }],
    einstufung: [
      { frage: 'Das Sommerfest wird geplant. Wo reden alle mit, die es angeht?', opts: [['In einem eigenen Gruppenchat', true], ['In einer Mail an alle', false], ['Am Telefon, einer nach dem anderen', false]] },
      { frage: 'Du warst zwei Tage weg. Wie erfährst du am schnellsten, was los war?', opts: [['Alle Chats von oben lesen', false], ['Die KI um einen Rückblick bitten', true], ['Bis zur nächsten Besprechung warten', false]] },
      { frage: 'Ein Chat piept ständig, du willst aber drinbleiben. Was tust du?', opts: [['Den Chat verlassen', false], ['Den Chat stummschalten', true], ['Das Programm schließen', false]] }],
    level: [
      { id: 'start-1', titel: 'Guten Morgen', wer: 'jonas', lage: 'Es ist dein erster Morgen. Jonas hat dir im Chat geschrieben, und du warst ein paar Tage nicht da.', ziel: 'Antworte Jonas und hol dir den Stand der Woche.',
        tun: [
          { fn: 'halle-threads-reactions', satz: 'Jonas direkt antworten' },
          { fn: 'halle-activity-recap', satz: 'Nachlesen, was los war', ki: { bei: 1, beleg: ['Ich lese die Woche nach und fasse sie zusammen.', 'Ich lese nur. Ich ändere nichts.'], frage: 'Darf ich für dich nachlesen?', ja: 'Ja, lies nach', nein: 'Lieber nicht', gut: true, warum: 'Nova liest nur und ändert nichts. Da kannst du ruhig Ja sagen.' } }],
        nutzen: 'Wer zurückkommt, ist in einer Minute wieder dabei und muss niemanden aufhalten.' },
      { id: 'start-2', titel: 'Alles an seinem Platz', wer: 'clara', lage: 'Links im Programm liegen viele Chats durcheinander. Drei davon brauchst du jeden Tag. Und Macro selbst geht zwischen vielen offenen Seiten unter.', ziel: 'Räum auf, damit du morgens nichts mehr suchst.',
        tun: [
          { fn: 'halle-favorites-pins', satz: 'Wichtige Chats oben festmachen' },
          { fn: 'werft-desktop-app', satz: 'Macro als eigenes Fenster holen' },
          { fn: 'halle-smart-tags', satz: 'Lose Chats einsortieren', ki: { beleg: ['Vier lose Chats kommen in passende Ordner.', 'Gelöscht wird nichts.'], frage: 'Soll ich die vier Chats verschieben?', ja: 'Ja, verschieben', nein: 'Lieber nicht', gut: true, warum: 'Es geht nichts verloren. Die Chats liegen nur woanders.' } }],
        nutzen: 'Zwei Minuten Aufräumen sparen dir jeden Morgen das Suchen.' },
      { id: 'start-3', titel: 'Fest und Ausflug', wer: 'katharina', lage: 'Das Sommerfest und der Betriebsausflug stehen an. Alle reden durcheinander. Beim Ausflug soll das ganze Team mitstimmen.', ziel: 'Gib dem Fest einen Ort und lass das Team abstimmen.',
        tun: [
          { fn: 'halle-channels', satz: 'Einen Chat fürs Sommerfest anlegen' },
          { fn: 'halle-polls', satz: 'Das Team abstimmen lassen', ki: { bei: 2, beleg: ['Frage: Boot oder Sauna?', 'Abstimmen darf: nur die Geschäftsführung'], frage: 'Soll die Umfrage so hinaus?', ja: 'Ja, abschicken', nein: 'Nein, ändern', gut: false, warum: 'Das ganze Team soll mitstimmen, nicht nur die Geschäftsführung.', neu: 'Danke, das war mein Fehler. Jetzt stimmt das ganze Team ab.' } }],
        nutzen: 'Eine Umfrage ersetzt zwanzig Einzelgespräche am Gang.' },
      { id: 'start-4', titel: 'Frag einfach', wer: 'jonas', lage: 'Herr Ebner von Donautal ruft gleich an. Du weißt nicht, wie es um sein Angebot steht.', ziel: 'Sei in zwei Minuten im Bild, ohne jemanden zu stören.',
        tun: [
          { fn: 'halle-ai-chat', satz: 'Die KI nach dem Angebot fragen' },
          { fn: 'halle-neu-macro-fragen', satz: 'Den langen Chat zusammenfassen', ki: { beleg: ['Ich lese den Chat zum Kunden Donautal.', 'Du bekommst nur, was noch offen ist.'], frage: 'Soll ich es kurz machen?', ja: 'Ja, kurz bitte', nein: 'Lieber nicht', gut: true, warum: 'Vor einem Anruf hilft dir das Kurze. Den ganzen Chat kannst du später lesen.' } },
          { frage: 'Die KI nennt dir eine Zahl. Was tust du, bevor du sie Herrn Ebner sagst?', von: 'jonas', opts: [['Auf die Quelle klicken und kurz nachsehen', true, 'Genau. Die Quelle steht gleich daneben.'], ['Die Zahl einfach weitersagen', false, 'Meist stimmt sie. Bei Kunden lohnt sich trotzdem ein Blick auf die Quelle.'], ['Die Zahl lieber verschweigen', false, 'Schade drum. Mit einem Blick auf die Quelle kannst du sie sicher nennen.']] }],
        nutzen: 'Du gehst vorbereitet ins Gespräch und hast niemanden aus der Arbeit geholt.' },
      { id: 'start-5', titel: 'Es piept überall', wer: 'clara', lage: 'Die Kaffeeküche schreibt im Minutentakt. Dazwischen steht eine wichtige Bitte: Frau Reiter braucht eine Referenz.', ziel: 'Schaff Ruhe, ohne das Wichtige zu verlieren.',
        tun: [
          { fn: 'halle-mute-snooze', satz: 'Die Kaffeeküche stummschalten' },
          { fn: 'halle-notifications-ping', satz: 'Hinweise abhaken' },
          { fn: 'halle-neu-aufgabe', satz: 'Die Bitte von Frau Reiter sichern', ki: { bei: 1, beleg: ['Neue Aufgabe: Kaffeeküche antworten', 'Zuständig: du'], frage: 'Soll ich diese Aufgabe anlegen?', ja: 'Ja, anlegen', nein: 'Nein, ändern', gut: false, warum: 'Wichtig ist die Referenz für Frau Reiter, nicht die Kaffeeküche.', neu: 'Stimmt. Jetzt heißt die Aufgabe: Referenz für Frau Reiter.' } }],
        nutzen: 'Du arbeitest in Ruhe, und die Kundin wird trotzdem nicht vergessen.' },
      { id: 'start-6', titel: 'Eine Überraschung', wer: 'miriam', lage: 'Am Freitag gibt es Kuchen für Anna. Anna darf davon nichts merken. Miriam soll es wissen.', ziel: 'Schreib nur Miriam und erledige gleich zwei offene Antworten.',
        tun: [
          { fn: 'halle-direct-messages', satz: 'Miriam einweihen', ki: { bei: 1, beleg: ['An: Anna Steiner', 'Text: Am Freitag gibt es Kuchen für Anna.'], frage: 'Darf die Nachricht hinaus?', ja: 'Ja, abschicken', nein: 'Nein, ändern', gut: false, warum: 'Die Nachricht wäre bei Anna gelandet. Dann ist die Überraschung weg.', neu: 'Gut, dass du geschaut hast. Die Nachricht ging nur an Miriam.' } },
          { fn: 'halle-neu-threads', satz: 'Bei der Laufgruppe zusagen' },
          { fn: 'halle-snippets', satz: 'Die Anfahrt als Textbaustein speichern' }],
        nutzen: 'Vor dem Abschicken kurz auf den Empfänger schauen. Das ist die beste Gewohnheit, die du haben kannst.' },
      { id: 'start-7', titel: 'So, wie du es magst', wer: 'max', lage: 'Du arbeitest gern abends, und Englisch ist dir zu mühsam. Die Notizen zu Donautal willst du auch unterwegs lesen.', ziel: 'Stell Macro auf dich ein und nimm es mit.',
        tun: [
          { fn: 'werft-ui-language', satz: 'Die Sprache auf Deutsch stellen' },
          { fn: 'werft-neu-dunkelmodus', satz: 'Den Bildschirm dunkel stellen' },
          { fn: 'wurzel-neu-schnellsuche', satz: 'Die Notizen zu Donautal finden', ki: { beleg: ['Gefunden: Notizen Call Donautal', 'Art: ein Dokument'], frage: 'Soll ich dieses Dokument öffnen?', ja: 'Ja, öffnen', nein: 'Lieber nicht', gut: true, warum: 'Du hast die Notizen gesucht, und genau die hat Byte gefunden.' } },
          { fn: 'werft-android-app', satz: 'Macro aufs Handy holen' }],
        nutzen: 'Wer sich im Programm wohlfühlt, nutzt es auch. Das gilt für das ganze Team.' },
      { id: 'start-p', pruefung: true, titel: 'Drei Leute auf einmal', wer: 'clara', lage: 'Du hast dich kaum gesetzt. Drei Leute wollen gleichzeitig etwas von dir.', ziel: 'Hilf allen dreien. Die Reihenfolge bestimmst du.',
        tun: [
          { wer: 'katharina', bitte: 'Alle fragen mich zum Sommerfest, und nichts bleibt beisammen. Gibt es dafür einen Ort?', fn: 'halle-channels', statt: ['halle-direct-messages', 'halle-mute-snooze'], satz: 'Katharina: ein Ort fürs Fest' },
          { wer: 'jonas', bitte: 'Frau Reiter braucht die Referenz. Im Chat geht das unter, bitte sorg dafür, dass es nicht vergessen wird.', fn: 'halle-neu-aufgabe', statt: ['halle-polls', 'halle-favorites-pins'], satz: 'Jonas: die Referenz sichern', ki: { bei: 1, beleg: ['Neue Aufgabe: Referenz für Frau Reiter', 'Mit Link zurück zum Chat'], frage: 'Soll ich diese Aufgabe anlegen?', ja: 'Ja, anlegen', nein: 'Lieber nicht', gut: true, warum: 'Name und Inhalt stimmen. Genau das wollte Jonas.' } },
          { wer: 'miriam', bitte: 'Kannst du mir kurz etwas zu Annas Kuchen schreiben? Aber so, dass es sonst keiner sieht.', fn: 'halle-direct-messages', statt: ['halle-channels', 'halle-threads-reactions'], satz: 'Miriam: privat schreiben' }],
        nutzen: 'Drei Anliegen, drei Wege, und keiner musste warten. Das ist der ganze Trick.' }] },

  { id: 'post', name: 'Post im Griff', satz: 'Mails lesen, beantworten und nichts mehr vergessen.', ort: 'Bei der Poststelle', farbe: '#d9542b', wer: 'tobias',
    gaben: [
      { ab: 4, art: 'kollege', was: 'luma', name: 'Luma sortiert deine Post', satz: 'Sie sitzt jetzt an der Poststelle auf deiner Karte.' },
      { ab: 9, art: 'ansicht', was: 'satz', name: 'Ansicht „Ein Satz genügt“', satz: 'Wer Mails abgeben kann, braucht oft nur noch einen Satz.' },
      { ab: 14, art: 'zimmer', was: 'post', moebel: 'licht', name: 'Warmes Licht für den Kundenservice', satz: 'Tobias hat es sich verdient. Es leuchtet auch im Büro.' }],
    einstufung: [
      { frage: 'Ein Kunde hat noch nicht geantwortet. Wie bleibst du dran?', opts: [['Zettel an den Bildschirm kleben', false], ['Die Mail in ein paar Tagen wieder vorlegen lassen', true], ['Jeden Tag im Postfach nachsehen', false]] },
      { frage: 'Die KI hat eine Antwort vorbereitet. Wann geht sie hinaus?', opts: [['Sofort von selbst', false], ['Erst nach deinem Ja', true], ['Immer am Abend', false]] },
      { frage: 'Du suchst eine Mail von Donautal. Was grenzt die Suche auf Mails ein?', opts: [['type:email dazuschreiben', true], ['Das Wort zweimal schreiben', false], ['Alles in Großbuchstaben tippen', false]] }],
    level: [
      { id: 'post-1', titel: 'Zwei Fächer, ein Blick', wer: 'tobias', lage: 'Du springst zwischen zwei Postfächern hin und her. Dazwischen verstopfen die Rundmails einer Messe alles.', ziel: 'Hol beide Postfächer zusammen und lass aufräumen.',
        tun: [
          { fn: 'post-mailboxes', satz: 'Das zweite Postfach dazuholen' },
          { fn: 'post-mail-triage', satz: 'Den Posteingang aufräumen', ki: { bei: 3, beleg: ['Lisa und Thomas haben einen Stern.', 'Sperren: Messe Digital Business, dort kommen nur Rundmails.'], frage: 'Soll ich diesen Absender sperren?', ja: 'Absender sperren', nein: 'Nicht sperren', gut: true, warum: 'Von der Messe kommen nur Rundmails. Da geht dir nichts verloren.' } }],
        nutzen: 'Ein Posteingang statt zwei. Und oben liegt, was wirklich zählt.' },
      { id: 'post-2', titel: 'Die falsche Rechnung', wer: 'tobias', lage: 'Frau Aigner hat eine falsche Rechnung bekommen. Richtig sind 52 Lizenzen, nicht 45. Anna aus der Buchhaltung muss sie ändern.', ziel: 'Beruhige die Kundin und bring die Rechnung zu Anna.',
        tun: [
          { frage: 'Frau Aigner ist verärgert. Was ist dein erster Schritt?', von: 'tobias', opts: [['Kurz antworten: Wir kümmern uns heute darum', true, 'Genau. Wer schnell hört, dass sich jemand kümmert, ist schon halb beruhigt.'], ['Erst melden, wenn alles fertig ist', false, 'Bis dahin denkt sie, ihre Mail ist verloren. Zwei Sätze vorab wirken Wunder.'], ['Um eine ausführliche Begründung bitten', false, 'Ihre Mail sagt schon alles. Noch mehr Arbeit macht sie nur ärgerlicher.']] },
          { fn: 'post-mail-drafts-ai', satz: 'Frau Aigner antworten', ki: { bei: 2, beleg: ['An: Theresa Aigner', 'Text: Die Rechnung kommt heute neu, mit 45 Lizenzen.'], frage: 'Darf die Antwort hinaus?', ja: 'Ja, abschicken', nein: 'Nein, ändern', gut: false, warum: 'Richtig sind 52 Lizenzen. Mit 45 wäre sie gleich noch einmal falsch.', neu: 'Danke. Jetzt steht 52 in der Antwort, und sie ist hinausgegangen.' } },
          { fn: 'post-mail-forward', satz: 'Die Rechnung an Anna weiterleiten' }],
        nutzen: 'Eine Zahl prüfen dauert drei Sekunden. Eine zweite falsche Rechnung kostet einen Kunden.' },
      { id: 'post-3', titel: 'Nichts vergessen', wer: 'sophie', lage: 'Nordlicht hat zwei Fragen, die klärst du in Ruhe. Ein Kunde will etwas zum Kassensystem wissen. Und deine Mail an Frau Aigner soll erst nächste Woche hinaus.', ziel: 'Sorg dafür, dass nichts davon liegen bleibt.',
        tun: [
          { fn: 'post-mail-followup', satz: 'Nordlicht wieder vorlegen lassen', ki: { bei: 2, beleg: ['Wieder vorlegen: in drei Tagen', 'Nur, wenn bis dahin keiner antwortet'], frage: 'Passt die Erinnerung so?', ja: 'Ja, passt', nein: 'Lieber nicht', gut: true, warum: 'Antwortet vorher jemand, stört dich die Erinnerung nicht.' } },
          { fn: 'post-neu-mail-aufgabe', satz: 'Aus der Kundenfrage eine Aufgabe machen' },
          { fn: 'post-mail-schedule', satz: 'Die Mail an Frau Aigner später senden' }],
        nutzen: 'Dein Kopf muss nichts mehr merken. Das Programm meldet sich von selbst.' },
      { id: 'post-4', titel: 'Wo steckt sie bloß?', wer: 'felix', lage: 'Donautal hat zum Videogespräch eingeladen. Außerdem liegt das Leistungsverzeichnis der Stadtwerke noch in einer Mail, wo es keiner findet.', ziel: 'Finde die Einladung und leg den Anhang richtig ab.',
        tun: [
          { fn: 'wurzel-search-operators', satz: 'Die Einladung von Donautal finden' },
          { fn: 'post-mail-attachment-doc', satz: 'Das Leistungsverzeichnis ablegen', ki: { bei: 2, beleg: ['Datei: Leistungsverzeichnis der Stadtwerke', 'Ordner: Privat'], frage: 'Soll ich es dort ablegen?', ja: 'Ja, ablegen', nein: 'Nein, anderer Ordner', gut: false, warum: 'In deinem privaten Ordner findet es wieder keiner. Es gehört zu den Stadtwerken.', neu: 'Stimmt. Es liegt jetzt bei den Stadtwerken, dort findet es jeder.' } }],
        nutzen: 'Was am richtigen Platz liegt, muss dich keiner mehr fragen.' },
      { id: 'post-5', titel: 'Der Kunde am Handy', wer: 'sophie', lage: 'Herr Praxmarer fragt auf WhatsApp, wann der Probelauf startet: am 11. Jänner. In seiner Mail stehen noch zwei Fragen zur Technik. Die kann nur David beantworten.', ziel: 'Antworte ihm und hol David dazu, ohne das Programm zu wechseln.',
        tun: [
          { fn: 'post-whatsapp-chats', satz: 'Herrn Praxmarer auf WhatsApp antworten', ki: { bei: 2, beleg: ['An: Thomas Praxmarer', 'Text: Wir starten den Probelauf am 1. Jänner.'], frage: 'Darf die Nachricht hinaus?', ja: 'Ja, abschicken', nein: 'Nein, ändern', gut: false, warum: 'Start ist am 11. Jänner. Am 1. Jänner steht er vor verschlossener Tür.', neu: 'Gut aufgepasst. Jetzt steht der 11. Jänner in der Nachricht.' } },
          { fn: 'post-neu-mail-teilen', satz: 'David die Mail mit den Fragen zeigen' }],
        nutzen: 'Der Kunde bleibt auf seinem Weg. Und dein privates Handy bleibt privat.' },
      { id: 'post-6', titel: 'Zehn Minuten Zeit', wer: 'tobias', lage: 'Du hast zehn Minuten bis zum nächsten Termin. Die KI hat schon einiges vorbereitet. Jan Petersen vom Messestand soll sich selbst einen Termin aussuchen.', ziel: 'Entscheide schnell, was hinausgeht.',
        tun: [
          { fn: 'post-draft-review', satz: 'Vorschläge der KI durchgehen' },
          { fn: 'post-focus-inbox', satz: 'Nur das Dringende ansehen' },
          { fn: 'post-mail-outreach', satz: 'Jan Petersen einladen', ki: { bei: 3, beleg: ['An: Jan Petersen', 'Mit Link: Erstgespräch, 30 Minuten'], frage: 'Darf die Einladung hinaus?', ja: 'Ja, abschicken', nein: 'Lieber nicht', gut: true, warum: 'Name und Link passen. Den Termin sucht er sich selbst aus.' } }],
        nutzen: 'Die KI macht die Vorarbeit, du sagst Ja oder Nein. So reichen zehn Minuten.' },
      { id: 'post-p', pruefung: true, titel: 'Montag, halb neun', wer: 'tobias', lage: 'Das Wochenende ist vorbei, und das Postfach ist voll. Drei Dinge brennen.', ziel: 'Bring alle drei auf den Weg.',
        tun: [
          { wer: 'tobias', bitte: 'Frau Aigner wartet seit Freitag auf eine Antwort. Es geht um 52 Lizenzen.', fn: 'post-mail-drafts-ai', statt: ['post-mail-triage', 'post-mail-schedule'], satz: 'Frau Aigner: antworten', ki: { bei: 2, beleg: ['An: Theresa Aigner', 'Text: Die Rechnung kommt heute neu, mit 52 Lizenzen.'], frage: 'Darf die Antwort hinaus?', ja: 'Ja, abschicken', nein: 'Nein, ändern', gut: true, warum: 'Name und Zahl stimmen. Mehr will die Kundin gar nicht.' } },
          { wer: 'anna', bitte: 'Die Rechnung hängt bei dir in einer Mail. Ich brauche sie samt Anhang.', fn: 'post-mail-forward', statt: ['post-mail-followup', 'post-mail-attachment-doc'], satz: 'Anna: Mail weiterleiten' },
          { wer: 'david', bitte: 'Der Kunde fragt nach dem Kassensystem. Mach daraus bitte etwas, das ich abhaken kann.', fn: 'post-neu-mail-aufgabe', statt: ['post-mail-schedule', 'post-mailboxes'], satz: 'David: etwas zum Abhaken' }],
        nutzen: 'Um neun ist der Kopf frei. So darf jeder Montag anfangen.' }] },

  { id: 'kunde', name: 'Rund um Kunden', satz: 'Anfragen, Termine und Zusagen, bis zur Unterschrift.', ort: 'Am Marktplatz', farbe: '#c2456b', wer: 'sophie',
    gaben: [
      { ab: 4, art: 'kollege', was: 'echo', name: 'Echo hört am Marktplatz zu', satz: 'Er weiß, was mit Kunden besprochen wurde.' },
      { ab: 8, art: 'ansicht', was: 'anruf', name: 'Ansicht „Im Gespräch“', satz: 'Rede mit deinem KI-Team wie im Videoanruf.' },
      { ab: 13, art: 'zimmer', was: 'markt', moebel: 'kaffee', name: 'Kaffeemaschine für den Vertrieb', satz: 'Für die Kundschaft nur das Beste. Sie steht auch im Büro.' }],
    einstufung: [
      { frage: 'Eine Kundin ruft an, und Sophie ist im Urlaub. Wo siehst du, was besprochen war?', opts: [['In der Kundenakte', true], ['Im Kalender von Sophie', false], ['Gar nicht, ich rufe Sophie an', false]] },
      { frage: 'Wie macht ein Kunde einen Termin aus, ohne dass jemand telefoniert?', opts: [['Er bucht über einen Link eine freie Zeit', true], ['Er schreibt drei Vorschläge per Mail', false], ['Er kommt einfach vorbei', false]] },
      { frage: 'Ein Gast ohne Konto soll zum Videogespräch kommen. Was braucht er?', opts: [['Ein Konto in deiner Firma', false], ['Nur den Link aus der Einladung', true], ['Ein Programm von der IT', false]] }],
    level: [
      { id: 'kunde-1', titel: 'Die Bäckerei wartet', wer: 'sophie', lage: 'Sophie hat Frau Steinbauer von der Bäckerei erreicht. Sie will mehr und wartet auf den Preis, bis Freitag. Auch bei einer neuen Anfrage lief das Gespräch gut.', ziel: 'Halt das Telefonat fest und bring die neue Anfrage weiter.',
        tun: [
          { fn: 'markt-crm-records', satz: 'Das Telefonat in die Akte schreiben', ki: { bei: 2, beleg: ['Akte: Bäckerei Steinbauer', 'Notiz: Sophie hat Frau Steinbauer erreicht. Sie wartet auf den Preis, bis Freitag.'], frage: 'Soll ich das so eintragen?', ja: 'Ja, eintragen', nein: 'Nein, ändern', gut: true, warum: 'Firma, Name und Frist stimmen. Genau das muss in die Akte.' } },
          { fn: 'markt-crm-pipelines', satz: 'Die neue Anfrage eine Spalte weiter schieben' }],
        nutzen: 'Ruft die Kundin an, weiß jeder Bescheid. Auch wenn Sophie am See sitzt.' },
      { id: 'kunde-2', titel: 'Was war ausgemacht?', wer: 'elif', lage: 'Donautal sagt, ihr hättet etwas versprochen. Keiner weiß es genau. Herr Ebner möchte dazu deinen Vortrag nachlesen.', ziel: 'Finde die Zusage und gib dem Kunden den Vortrag.',
        tun: [
          { fn: 'funk-neu-kundenanrufe', satz: 'Das Gespräch mit Donautal finden', ki: { bei: 1, beleg: ['Zugesagt: Rabatt von 20 Prozent', 'Quelle: keine gefunden'], frage: 'Soll ich dem Kunden das so bestätigen?', ja: 'Ja, bestätigen', nein: 'Nein, erst die Quelle', gut: false, warum: 'Ohne Quelle ist es nur geraten. Erst nachsehen, dann zusagen.', neu: 'Ich habe nachgesehen. Zugesagt ist der Probebetrieb in Regensburg ab März, kein Rabatt.' } },
          { fn: 'tor-sharing', satz: 'Den Vortrag per Link teilen' }],
        nutzen: 'Wer nachlesen kann, was gesagt wurde, muss nie wieder streiten, wer recht hat.' },
      { id: 'kunde-3', titel: 'Termine ohne Telefon', wer: 'miriam', lage: 'Frau Schmidl kann am Montag nicht. Sie hat Mittwoch um elf vorgeschlagen. Und mehr als drei Erstgespräche am Tag schaffst du nicht.', ziel: 'Lass Termine laufen, ohne zu telefonieren.',
        tun: [
          { fn: 'uhr-booking-manage', satz: 'Den Termin von Frau Schmidl verschieben', ki: { bei: 2, beleg: ['Kundin: Frau Schmidl', 'Neue Zeit: Montag um elf'], frage: 'Soll ich diese Zeit bestätigen?', ja: 'Ja, bestätigen', nein: 'Nein, anderer Tag', gut: false, warum: 'Am Montag kann sie ja gerade nicht. Vorgeschlagen hat sie Mittwoch.', neu: 'Natürlich, Mittwoch um elf. Das ist jetzt bestätigt.' } },
          { fn: 'uhr-booking-links', satz: 'Höchstens drei Buchungen am Tag erlauben' },
          { fn: 'markt-crm-buchung-kontakt', satz: 'Nachsehen, wer gebucht hat' }],
        nutzen: 'Kunden suchen sich die Zeit selbst aus. Du bekommst nur, was du schaffst.' },
      { id: 'kunde-4', titel: 'Das erste Gespräch', wer: 'elif', lage: 'Jan Petersen von Nordlicht hat kein Konto bei euch. Frau Schmidl will dich und Jonas gemeinsam sprechen. Jonas ist bis Neujahr im Urlaub.', ziel: 'Bring alle an einen Tisch.',
        tun: [
          { fn: 'funk-meeting-links', satz: 'Jan zum Videogespräch einladen' },
          { fn: 'uhr-team-free-time', satz: 'Eine Zeit mit Frau Schmidl und Jonas finden', ki: { bei: 3, beleg: ['Donnerstag, 7. Januar, 16 Uhr', 'Da haben du und Jonas frei.'], frage: 'Soll ich den Termin eintragen?', ja: 'Ja, eintragen', nein: 'Lieber nicht', gut: true, warum: 'Im Januar ist Jonas wieder da. Um 16 Uhr könnt ihr beide.' } }],
        nutzen: 'Keine Rundmail mit fünf Vorschlägen. Der Termin steht nach einer Minute.' },
      { id: 'kunde-5', titel: 'Unterschreiben ohne Drucker', wer: 'sophie', lage: 'Markus Ebner von Donautal hat unterschrieben, jetzt fehlst nur noch du. Er wartet außerdem auf eine Antwort zu den Preisen. Die willst du vorher selbst lesen.', ziel: 'Mach den Auftrag fertig.',
        tun: [
          { frage: 'Vor dem Unterschreiben: Was schaust du dir auf jeden Fall an?', von: 'paul', opts: [['Preis, Laufzeit und Kündigungsfrist', true, 'Genau diese drei. Der Rest ist meistens Beiwerk.'], ['Nur das Logo des Kunden', false, 'Hübsch, sagt aber wenig. Preis, Laufzeit und Frist entscheiden.'], ['Nichts, der Kunde hat ja schon unterschrieben', false, 'Seine Unterschrift bindet auch dich. Schau auf Preis, Laufzeit und Frist.']] },
          { fn: 'markt-neu-vertrag', satz: 'Den Vertrag unterschreiben' },
          { fn: 'post-neu-macro-fragen', satz: 'Eine Antwort mit Preisen vorbereiten', ki: { bei: 2, beleg: ['An: Donautal, mit Preis, Zeitplan und Termin', 'Bleibt als Entwurf liegen, bis du ihn abschickst'], frage: 'Soll ich den Entwurf schreiben?', ja: 'Ja, schreib ihn', nein: 'Lieber nicht', gut: true, warum: 'Es ist nur ein Entwurf. Du liest ihn, bevor er hinausgeht.' } }],
        nutzen: 'Vom Ja des Kunden bis zum fertigen Vertrag vergehen Minuten statt Tage.' },
      { id: 'kunde-p', pruefung: true, titel: 'Die Woche nach der Messe', wer: 'sophie', lage: 'Der Messestand war ein Erfolg. Jetzt melden sich alle gleichzeitig.', ziel: 'Kümmere dich um alle, bevor das Interesse abkühlt.',
        tun: [
          { wer: 'sophie', bitte: 'Ich habe Frau Steinbauer am Telefon gehabt. Das muss jeder sehen, der sie das nächste Mal spricht.', fn: 'markt-crm-records', statt: ['markt-crm-pipelines', 'uhr-booking-links'], satz: 'Sophie: das Telefonat festhalten', ki: { bei: 2, beleg: ['Akte: Hotel Seeblick', 'Notiz: Frau Steinbauer wartet auf den Preis'], frage: 'Soll ich das so eintragen?', ja: 'Ja, eintragen', nein: 'Nein, ändern', gut: false, warum: 'Frau Steinbauer gehört zur Bäckerei. In der falschen Akte findet es keiner.', neu: 'Danke. Die Notiz steht jetzt bei der Bäckerei Steinbauer.' } },
          { wer: 'elif', bitte: 'Jan Petersen möchte uns per Video kennenlernen. Er hat kein Konto bei uns.', fn: 'funk-meeting-links', statt: ['tor-sharing', 'markt-neu-vertrag'], satz: 'Elif: Gast zum Gespräch einladen' },
          { wer: 'paul', bitte: 'Donautal hat unterschrieben. Ohne deinen Namen geht der Auftrag nicht los.', fn: 'markt-neu-vertrag', statt: ['funk-neu-kundenanrufe', 'uhr-booking-manage'], satz: 'Paul: unterschreiben' }],
        nutzen: 'Wer nach der Messe schnell ist, gewinnt. Du warst schnell.' }] },

  { id: 'plan', name: 'Termine und Aufgaben', satz: 'Wer macht was, bis wann, und wer ruft wen an.', ort: 'Am Uhrturm', farbe: '#7a4fb0', wer: 'lukas',
    gaben: [
      { ab: 4, art: 'kollege', was: 'kiwi', name: 'Kiwi hält den Uhrturm am Laufen', satz: 'Termine und Aufgaben sind bei ihr gut aufgehoben.' },
      { ab: 10, art: 'ansicht', was: 'tafel', name: 'Ansicht „Pinnwand“', satz: 'Jede Arbeit ist ein Zettel. Du siehst, wer daran sitzt.' },
      { ab: 16, art: 'zimmer', was: 'werk', moebel: 'tische', name: 'Bessere Schreibtische für die Projektleitung', satz: 'Lukas steht jetzt auch einmal auf. Sie stehen auch im Büro.' }],
    einstufung: [
      { frage: 'Eine Aufgabe kann erst starten, wenn eine andere fertig ist. Was machst du?', opts: [['Beide verbinden, dann sieht jeder, worauf gewartet wird', true], ['Eine rote Mail schreiben', false], ['Die zweite Aufgabe wieder löschen', false]] },
      { frage: 'Nächsten Mittwoch hast du frei. Wie erfährt es das Team?', opts: [['Ich sage es jedem einzeln', false], ['Ich trage mich im Kalender als abwesend ein', true], ['Ich hänge einen Zettel an die Tür', false]] },
      { frage: 'Wie weißt du am Freitag, wie lange eine Arbeit gedauert hat?', opts: [['Ich schätze', false], ['Ich lasse die Stoppuhr an der Aufgabe laufen', true], ['Ich frage die Kollegen', false]] }],
    level: [
      { id: 'plan-1', titel: 'Das Dach tropft', wer: 'lukas', lage: 'Über dem Lager tropft es herein. Außerdem sollen Risiken bewertet werden. Lukas glaubt, dafür gibt es schon eine Aufgabe.', ziel: 'Leg an, was fehlt, und nichts doppelt.',
        tun: [
          { fn: 'werk-tasks', satz: 'Die Aufgabe fürs Dach anlegen und abhaken' },
          { fn: 'werk-duplicate-detection', satz: 'Prüfen, ob es die Aufgabe schon gibt', ki: { bei: 1, beleg: ['Gefunden: Risiken bewerten', 'Ich nehme die vorhandene Aufgabe.'], frage: 'Soll ich die alte Aufgabe öffnen, statt eine neue anzulegen?', ja: 'Ja, die alte nehmen', nein: 'Lieber nicht', gut: true, warum: 'Lukas hatte recht. Eine Aufgabe reicht, sonst arbeiten zwei am Gleichen.' } }],
        nutzen: 'Was als Aufgabe dasteht, muss sich keiner merken. Und keiner macht es doppelt.' },
      { id: 'plan-2', titel: 'Der freie Mittwoch', wer: 'miriam', lage: 'Du planst mit Sophie den Besuch bei Donautal. Freitags willst du keine Kundentermine mehr. Und am Mittwoch hast du Urlaub.', ziel: 'Bring deinen Kalender in Ordnung.',
        tun: [
          { fn: 'uhr-calendar-events', satz: 'Den Termin mit Sophie eintragen' },
          { fn: 'uhr-neu-arbeitszeiten', satz: 'Den Freitag für Buchungen sperren' },
          { fn: 'uhr-neu-abwesend', satz: 'Deinen Urlaub eintragen', ki: { bei: 2, beleg: ['Mittwoch, ganzer Tag', 'Grund: krank'], frage: 'Soll ich das so eintragen?', ja: 'Ja, eintragen', nein: 'Nein, ändern', gut: false, warum: 'Du hast Urlaub und bist nicht krank. Was im Kalender steht, lesen alle.', neu: 'Entschuldige. Jetzt steht dort Urlaub.' } }],
        nutzen: 'Ein ehrlicher Kalender erspart dir die Hälfte aller Rückfragen.' },
      { id: 'plan-3', titel: 'Erst das eine, dann das andere', wer: 'felix', lage: 'Das neue Büro in München steht still, weil der Mietvertrag noch in Prüfung ist. Der Vertrag ist aber längst geprüft. Und die Ausschreibung Feldkirch hat noch keinen festen Platz.', ziel: 'Mach den Weg frei und schaff Ordnung.',
        tun: [
          { fn: 'werk-task-dependencies', satz: 'Den Mietvertrag abhaken' },
          { fn: 'werk-initiatives', satz: 'Ein Projekt für Feldkirch anlegen', ki: { bei: 3, beleg: ['Neues Projekt: Ausschreibung Feldkirch', 'Dazu kommt die Aufgabe „Stadtwerke Feldkirch“'], frage: 'Gehört die Aufgabe zu diesem Projekt?', ja: 'Ja, passt', nein: 'Lieber nicht', gut: true, warum: 'Beides gehört zu Feldkirch. Jetzt liegt es beisammen.' } },
          { frage: 'Zwei Aufgaben sind heute fällig, du schaffst nur eine. Welche zuerst?', von: 'lukas', opts: [['Die, auf die andere warten', true, 'Genau. Danach können gleich mehrere weiterarbeiten.'], ['Die leichtere', false, 'Das fühlt sich gut an. Aber drei Leute stehen dann weiter still.'], ['Die, die zuerst eingetragen wurde', false, 'Das Alter sagt wenig. Schau lieber, wer darauf wartet.']] }],
        nutzen: 'Eine erledigte Aufgabe kann drei Leute wieder arbeiten lassen.' },
      { id: 'plan-4', titel: 'Jeden Morgen das Gleiche', wer: 'katharina', lage: 'Jeden Morgen suchst du deine Aufgaben zusammen. Für jedes Fest plant ihr von vorn. Und zur Weihnachtsfeier fehlt noch deine Antwort.', ziel: 'Richte es einmal ein, dann nie wieder.',
        tun: [
          { fn: 'werk-saved-views', satz: 'Deine Liste für den Morgen speichern' },
          { fn: 'markt-forms', satz: 'Beim Formular zur Feier mitmachen' },
          { fn: 'werk-templates', satz: 'Eine Vorlage für Feste anlegen', ki: { bei: 3, beleg: ['Name: Fest vorbereiten', 'Aufgabe: Bühne, Strom und Essen klären'], frage: 'Soll ich die Vorlage speichern?', ja: 'Ja, speichern', nein: 'Lieber nicht', gut: true, warum: 'Der Name ist klar, und das Wichtigste steht drin.' } }],
        nutzen: 'Einmal fünf Minuten einrichten, danach jeden Tag fünf Minuten sparen.' },
      { id: 'plan-5', titel: 'Wer hat das gesagt?', wer: 'max', lage: 'Sophie hat vergeblich angerufen. Max hat gestern einen Tag zugesagt, den keiner aufgeschrieben hat. Und der Bauplan fehlt ihm auch noch.', ziel: 'Ruf Sophie zurück, finde die Zusage und schick den Bauplan.',
        tun: [
          { fn: 'funk-neu-rueckruf', satz: 'Sophie zurückrufen' },
          { fn: 'funk-call-transcript', satz: 'Nachlesen, was Max zugesagt hat', ki: { bei: 1, beleg: ['Max liefert irgendwann im Januar.', 'Quelle: keine, das ist geschätzt'], frage: 'Reicht dir das so?', ja: 'Ja, reicht', nein: 'Nein, genau nachlesen', gut: false, warum: 'Geschätzt hilft keinem. In der Mitschrift steht der genaue Tag.', neu: 'Hier ist die Stelle, Minute 30: Max liefert bis Mittwoch.' } },
          { fn: 'funk-call-chat', satz: 'Den Bauplan im Gespräch schicken' }],
        nutzen: 'Zusagen gehen nicht mehr verloren, auch wenn keiner mitschreibt.' },
      { id: 'plan-6', titel: 'Kurz zusammenreden', wer: 'elif', lage: 'Der Vertrieb braucht eine schnelle Antwort. Deine Tastatur klappert, und mitten im Gespräch fehlt dir eine Zahl. Gleichzeitig reden Max und David über die Landkarte.', ziel: 'Klär es im Gespräch und verpass das andere nicht.',
        tun: [
          { fn: 'funk-video-calls', satz: 'Den Vertrieb anrufen' },
          { fn: 'funk-calls-rauschfilter', satz: 'Das Klappern ausblenden' },
          { fn: 'funk-calls-mini-fenster', satz: 'Im Gespräch eine Zahl nachsehen' },
          { fn: 'funk-neu-mitlesen', satz: 'Beim anderen Gespräch mitlesen', ki: { bei: 1, beleg: ['Gespräch: Max und David, offen fürs Team', 'Ich lese nur mit und unterbreche niemanden.'], frage: 'Soll ich mitlesen und dir berichten?', ja: 'Ja, lies mit', nein: 'Lieber nicht', gut: true, warum: 'Das Gespräch ist fürs Team offen. So bist du an zwei Orten zugleich.' } }],
        nutzen: 'Reden geht oft schneller als tippen. Und was nebenan passiert, liest du nach.' },
      { id: 'plan-7', titel: 'Wie lange hat das gedauert?', wer: 'anna', lage: 'Anna schreibt die Rechnung für das Projekt „Release 4.3“. Sie braucht deine Stunden, nicht deine Schätzung.', ziel: 'Miss deine Zeit und gib Anna die Zahlen.',
        tun: [
          { fn: 'uhr-time-timer', satz: 'Die Stoppuhr benutzen' },
          { fn: 'uhr-time-reports', satz: 'Die Stunden zusammenrechnen', ki: { bei: 2, beleg: ['Projekt: Release 4.3', 'Stunden: von Lena Hofer, das bist du'], frage: 'Soll ich diese Stunden für Anna nehmen?', ja: 'Ja, die passen', nein: 'Nein, andere', gut: true, warum: 'Projekt und Name stimmen. Anna braucht genau diese Stunden.' } }],
        nutzen: 'Die Rechnung stimmt, und keiner streitet über Stunden.' },
      { id: 'plan-p', pruefung: true, titel: 'Freitag, kurz vor drei', wer: 'lukas', lage: 'Alle wollen ins Wochenende. Vorher fallen jedem noch Dinge ein.', ziel: 'Mach alles fertig, dann ist auch bei dir Schluss.',
        tun: [
          { wer: 'felix', bitte: 'Ich darf die Rechner für München nicht bestellen. Da hängt noch etwas anderes davor.', fn: 'werk-task-dependencies', statt: ['werk-saved-views', 'uhr-calendar-events'], satz: 'Felix: den Weg frei machen' },
          { wer: 'katharina', bitte: 'Das nächste Fest kommt bestimmt. Ich will nicht wieder von vorn planen.', fn: 'werk-templates', statt: ['werk-tasks', 'uhr-time-timer'], satz: 'Katharina: nie wieder von vorn', ki: { bei: 3, beleg: ['Name: Neue Vorlage 7', 'Aufgabe: Bühne, Strom und Essen klären'], frage: 'Soll ich die Vorlage so speichern?', ja: 'Ja, speichern', nein: 'Nein, besserer Name', gut: false, warum: 'Unter „Neue Vorlage 7“ findet sie nächstes Jahr keiner wieder.', neu: 'Besser so: Sie heißt jetzt „Fest vorbereiten“.' } },
          { wer: 'sophie', bitte: 'Ich habe vorhin angerufen, und du warst nicht da. Meld dich bitte kurz.', fn: 'funk-neu-rueckruf', statt: ['funk-call-chat', 'uhr-neu-abwesend'], satz: 'Sophie: zurückrufen' }],
        nutzen: 'Am Montag wartet nichts Altes. So fühlt sich ein Wochenende gleich länger an.' }] },

  { id: 'wissen', name: 'Dateien und Wissen', satz: 'Finden, schreiben, rechnen und nichts mehr verlieren.', ort: 'In der Bibliothek', farbe: '#4f8a2c', wer: 'felix',
    gaben: [
      { ab: 4, art: 'kollege', was: 'byte', name: 'Byte hütet die Bibliothek', satz: 'Er findet, was andere längst aufgegeben haben.' },
      { ab: 10, art: 'ansicht', was: 'wissen', name: 'Ansicht „Firmengedächtnis“', satz: 'Frag deine Firma etwas und sieh, woher die Antwort kommt.' },
      { ab: 15, art: 'farbe', was: 'garten', name: 'Farben „Garten“', satz: 'Ruhiges Grün, passend zur Bibliothek.' }],
    einstufung: [
      { frage: 'Jemand hat ein Dokument überschrieben. Was tust du?', opts: [['Neu schreiben', false], ['Im Verlauf die frühere Fassung holen', true], ['Den Schuldigen suchen', false]] },
      { frage: 'Du suchst ein PDF von Sophie, weißt aber den Ordner nicht. Wie findest du es?', opts: [['Nach Person und Art der Datei filtern', true], ['Alle Ordner der Reihe nach öffnen', false], ['Sophie bitten, es neu zu schicken', false]] },
      { frage: 'Die KI hat einen Absatz umgeschrieben. Was fehlt noch?', opts: [['Nichts, fertig', false], ['Du liest ihn einmal gegen', true], ['Ein zweites Programm', false]] }],
    level: [
      { id: 'wissen-1', titel: 'Wo liegt das bloß?', wer: 'katharina', lage: 'Die Pressemitteilung ist verschwunden. Im Papierkorb liegt noch einiges andere, das dort bleiben soll. Und Sophie hat dir ein PDF hingelegt, nur wo?', ziel: 'Hol beides wieder hervor.',
        tun: [
          { fn: 'schreib-neu-dateifilter', satz: 'Das PDF von Sophie finden' },
          { fn: 'schreib-trash-restore', satz: 'Die Pressemitteilung zurückholen', ki: { bei: 1, beleg: ['Zurückholen: alles aus dem Papierkorb'], frage: 'Soll ich alles zurückholen?', ja: 'Ja, alles', nein: 'Nein, nur die eine', gut: false, warum: 'Nur die Pressemitteilung fehlt. Der Rest liegt mit Absicht dort.', neu: 'Verstanden. Nur die Pressemitteilung liegt wieder an ihrem Platz.' } }],
        nutzen: 'Gelöscht heißt nicht verloren. Das nimmt allen die Angst vor dem falschen Klick.' },
      { id: 'wissen-2', titel: 'Ein Ordner fürs neue Jahr', wer: 'miriam', lage: 'Das Personal plant 2027. Alles liegt lose herum. Eine Notiz zu einem Kunden ist wichtig und soll nicht untergehen.', ziel: 'Schaff einen Platz und kleb Etiketten auf.',
        tun: [
          { fn: 'schreib-drive-folders', satz: 'Den Ordner „Personal 2027“ anlegen' },
          { fn: 'schreib-tags-properties', satz: 'Die Notiz mit Etiketten versehen', ki: { bei: 3, beleg: ['Erstes Etikett: Kunde', 'Zweites Etikett: Wichtig'], frage: 'Passen diese Etiketten?', ja: 'Ja, passen', nein: 'Lieber nicht', gut: true, warum: 'Es geht um einen Kunden, und es ist wichtig. Beides stimmt.' } }],
        nutzen: 'Wer kurz sortiert, sucht nie wieder lange.' },
      { id: 'wissen-3', titel: 'Zu zweit an einem Text', wer: 'felix', lage: 'Die Gesprächsnotiz ist fertig, nur steht nirgends, wer was macht. Rückfragen beantwortet Sophie.', ziel: 'Mach aus der Notiz etwas, womit alle arbeiten können.',
        tun: [
          { fn: 'schreib-documents', satz: 'Sophie und das Angebot verlinken' },
          { fn: 'schreib-ai-editing', satz: 'Ergänzen lassen, wer was macht', ki: { bei: 2, beleg: ['Ich ergänze die nächsten Schritte, jeder mit Namen.', 'Den übrigen Text lasse ich, wie er ist.'], frage: 'Soll ich das so ändern?', ja: 'Ja, ändern', nein: 'Lieber nicht', gut: true, warum: 'Genau das hat gefehlt, und der Rest bleibt stehen.' } },
          { frage: 'Die KI hat den Absatz geschrieben. Wer steht dafür gerade?', von: 'katharina', opts: [['Du, darum liest du ihn einmal gegen', true, 'So ist es. Die KI schreibt vor, der Mensch steht dafür gerade.'], ['Die KI', false, 'Die KI hilft. Unterschreiben wirst aber du.'], ['Keiner, es ist ja nur eine Notiz', false, 'Aus Notizen werden schnell Zusagen. Ein kurzer Blick lohnt sich.']] }],
        nutzen: 'Eine Notiz mit Namen wird erledigt. Eine ohne Namen wird vergessen.' },
      { id: 'wissen-4', titel: 'Früher war es besser', wer: 'katharina', lage: 'In der Liste fehlt plötzlich ein Ziel. In der alten Fassung stand es noch. Die neue Fassung soll trotzdem niemand verlieren. Und zum Logo hast du noch eine Frage.', ziel: 'Hol das Alte zurück, ohne das Neue zu löschen.',
        tun: [
          { fn: 'schreib-doc-versions', satz: 'Die alte Fassung holen', ki: { bei: 3, beleg: ['Fassung von vor 20 Stunden', 'Sie kommt als Kopie daneben. Die neue bleibt.'], frage: 'Soll ich die Kopie anlegen?', ja: 'Ja, anlegen', nein: 'Lieber nicht', gut: true, warum: 'So sind beide Fassungen da, und keiner verliert etwas.' } },
          { fn: 'schreib-artifacts', satz: 'Die bessere Übersicht wiederherstellen' },
          { fn: 'schreib-doc-comments', satz: 'Die Frage zum Logo direkt am Text stellen' }],
        nutzen: 'Alle dürfen mutig ändern, weil jeder Schritt zurück möglich ist.' },
      { id: 'wissen-5', titel: 'Zahlen und Kleingedrucktes', wer: 'sophie', lage: 'Der Kunde will 200 statt 150 Nutzer. Und er fragt, wie lange er kündigen kann. Im Vertrag steht „Monat“ siebenmal, auch beim Preis. Miriam will wissen, wie viele Bewerbungen da sind.', ziel: 'Gib dem Kunden Zahl und Frist, und Miriam den Überblick.',
        tun: [
          { fn: 'schreib-spreadsheets', satz: 'Mit 200 Nutzern rechnen' },
          { fn: 'schreib-pdf-search', satz: 'Die Kündigungsfrist finden', ki: { bei: 1, beleg: ['Erster Treffer für „Monat“: der Preis je Monat'], frage: 'Ist das die Kündigungsfrist?', ja: 'Ja, das ist sie', nein: 'Nein, such weiter', gut: false, warum: 'Der erste Treffer ist nur der Preis. Die Frist steht weiter unten.', neu: 'Gefunden: 12 Monate Laufzeit, drei Monate Kündigungsfrist.' } },
          { fn: 'schreib-live-queries', satz: 'Die Bewerbungen als Balken ansehen' }],
        nutzen: 'Der Kunde bekommt seine Antwort noch im Gespräch.' },
      { id: 'wissen-6', titel: 'Der große Auftritt', wer: 'katharina', lage: 'Morgen kommt der Beirat. Deine Bitte steht auf der letzten Folie. Das Angebot soll bis 28. Februar gelten, nicht mehr bis 31. Januar. Und am Messebanner ist der Text zu lang.', ziel: 'Bring Vortrag, Angebot und Banner auf den letzten Stand.',
        tun: [
          { fn: 'schreib-presentations', satz: 'Die Bitte nach vorne holen' },
          { fn: 'schreib-word-editor', satz: 'Das Datum im Angebot ändern', ki: { bei: 2, beleg: ['Alt: 31.01.2027', 'Neu: 30.06.2027'], frage: 'Soll ich das überall ersetzen?', ja: 'Ja, ersetzen', nein: 'Nein, anderes Datum', gut: false, warum: 'Das Angebot gilt bis 28. Februar. Bis Juni wären die Preise viel zu lange fest.', neu: 'Geändert. Jetzt steht überall der 28.02.2027.' } },
          { fn: 'schreib-design-files', satz: 'Den Knopf am Messebanner kürzen' }],
        nutzen: 'Ein falsches Datum im Angebot kostet echtes Geld. Ein Blick kostet nichts.' },
      { id: 'wissen-7', titel: 'Alles an einer Wand', wer: 'miriam', lage: 'Nina Roth fängt im Marketing an, und keiner weiß, zu wem sie gehört. Die Verkaufszahlen willst du jeden Morgen auf der Startseite sehen. Und die Prüfliste übersieht jeder.', ziel: 'Mach sichtbar, was alle wissen sollen.',
        tun: [
          { fn: 'schreib-canvas', satz: 'Nina ins Organigramm zeichnen' },
          { fn: 'schreib-wissen-live-ansichten', satz: 'Die Verkaufszahlen auf die Startseite holen', ki: { bei: 1, beleg: ['Übersicht: laufende Verkäufe', 'Kommt auf: deine Startseite'], frage: 'Soll ich sie dort ablegen?', ja: 'Ja, ablegen', nein: 'Lieber nicht', gut: true, warum: 'Genau dort wolltest du sie sehen. Für andere ändert sich nichts.' } },
          { fn: 'werft-appearance', satz: 'Der Prüfliste ein auffälliges Bild geben' }],
        nutzen: 'Was jeder sieht, muss keiner mehr erklären.' },
      { id: 'wissen-p', pruefung: true, titel: 'Der Beirat kommt in einer Stunde', wer: 'katharina', lage: 'In einer Stunde sitzt der Beirat am Tisch. Drei Sachen fehlen noch.', ziel: 'Mach alles bereit, bevor es klopft.',
        tun: [
          { wer: 'katharina', bitte: 'Die Pressemitteilung ist weg! Ich habe sie bestimmt gelöscht.', fn: 'schreib-trash-restore', statt: ['schreib-tags-properties', 'schreib-canvas'], satz: 'Katharina: Gelöschtes zurückholen' },
          { wer: 'sophie', bitte: 'Der Beirat fragt sicher nach der Kündigungsfrist. Die steht irgendwo in einem langen PDF.', fn: 'schreib-pdf-search', statt: ['schreib-documents', 'schreib-drive-folders'], satz: 'Sophie: die Frist finden', ki: { bei: 1, beleg: ['Erster Treffer: der Preis je Monat', 'Es gibt noch sechs weitere Treffer.'], frage: 'Soll ich weitersuchen?', ja: 'Ja, such weiter', nein: 'Nein, das reicht', gut: true, warum: 'Der Preis ist nicht die Frist. Weitersuchen war richtig.' } },
          { wer: 'felix', bitte: 'Deine Bitte an den Beirat steht auf der letzten Folie. Bis dahin schläft einer.', fn: 'schreib-presentations', statt: ['schreib-design-files', 'schreib-spreadsheets'], satz: 'Felix: die Folie nach vorne' }],
        nutzen: 'Du warst vor dem Beirat fertig. Das merkt man einem Betrieb an.' }] },

  { id: 'ki', name: 'KI-Kollegen führen', satz: 'Aufträge geben, prüfen und das Team wachsen lassen.', ort: 'Am Bienenhaus', farbe: '#4757b8', wer: 'nova',
    gaben: [
      { ab: 4, art: 'ansicht', was: 'zuschauen', name: 'Ansicht „Zuschauen“', satz: 'Schau deinen KI-Kollegen über die Schulter.' },
      { ab: 9, art: 'zimmer', was: 'halla', moebel: 'bilder', name: 'Bilder für Novas Raum', satz: 'Auch KI-Kollegen haben es gern schön. Sie hängen auch im Büro.' },
      { ab: 14, art: 'ansicht', was: 'fern', name: 'Ansicht „Fernbedienung“', satz: 'Den Computer deiner KI am Handy sehen und steuern.' }],
    einstufung: [
      { frage: 'Wie sagst du einem KI-Kollegen am besten, was du brauchst?', opts: [['In einem normalen Satz, mit Ziel und Frist', true], ['In einzelnen Stichwörtern', false], ['Nur auf Englisch', false]] },
      { frage: 'Etwas soll jeden Montag passieren. Was richtest du ein?', opts: [['Einen Wecker am Handy', false], ['Einen Ablauf, der von selbst startet', true], ['Eine Mail an dich selbst', false]] },
      { frage: 'Ein KI-Kollege legt dir etwas zur Freigabe vor. Worauf schaust du?', opts: [['Auf Empfänger, Zahlen und Datum', true], ['Nur auf die Rechtschreibung', false], ['Auf nichts, er wird es schon wissen', false]] }],
    level: [
      { id: 'ki-1', titel: 'Abgeben lernen', wer: 'nova', lage: 'Du machst noch alles selbst. Nova hätte Zeit. Drei Angebote liegen offen, und keiner hat sie verglichen.', ziel: 'Gib zum ersten Mal richtig Arbeit ab.',
        tun: [
          { frage: 'Was gibst du zuerst ab?', von: 'nova', opts: [['Etwas, das oft vorkommt und leicht zu prüfen ist', true, 'Genau. So merkst du schnell, ob es klappt.'], ['Das schwierige Gespräch mit einem Mitarbeiter', false, 'Das bleibt bei dir. Menschen reden mit Menschen.'], ['Alles auf einmal', false, 'Dann verlierst du den Überblick. Fang mit einer Sache an.']] },
          { fn: 'werk-agent-assignment', satz: 'Nova eine Aufgabe zuteilen' },
          { fn: 'halle-suggestions', satz: 'Vorschläge annehmen oder ablehnen' },
          { fn: 'halla-neu-dokument', satz: 'Die Angebote vergleichen lassen', ki: { bei: 1, beleg: ['Drei Angebote, nebeneinander verglichen', 'Kommt als Dokument in die Ablage'], frage: 'Soll ich daraus ein Dokument machen?', ja: 'Ja, mach das', nein: 'Lieber nicht', gut: true, warum: 'Im Chat geht so etwas verloren. Als Dokument findet es jeder.' } }],
        nutzen: 'Jede Stunde, die du abgibst, bekommst du jede Woche wieder.' },
      { id: 'ki-2', titel: 'Einmal sagen reicht', wer: 'nova', lage: 'Du erklärst jede Woche das Gleiche. Der Wochenbericht soll immer gleich aussehen und jeden Montag um acht da sein.', ziel: 'Bring es der KI einmal bei.',
        tun: [
          { fn: 'halla-memory', satz: 'Etwas merken lassen' },
          { fn: 'halla-skills', satz: 'Den Ablauf „Wochenbericht“ beibringen' },
          { fn: 'uhr-routines', satz: 'Den Bericht von selbst kommen lassen', ki: { bei: 0, beleg: ['Bericht: Vertrieb', 'Kommt: jeden Tag um acht'], frage: 'Soll ich das so einrichten?', ja: 'Ja, einrichten', nein: 'Nein, ändern', gut: false, warum: 'Einmal in der Woche reicht. Jeden Tag liest das bald keiner mehr.', neu: 'Alles klar. Der Bericht kommt nur montags um acht.' } }],
        nutzen: 'Was du einmal sauber erklärst, erklärst du nie wieder.' },
      { id: 'ki-3', titel: 'Ein Neuer fürs Protokoll', wer: 'elif', lage: 'In jeder Besprechung schreibt einer mit und kann nicht mitreden. Das letzte Protokoll braucht noch einen Namen für Rückfragen: Sophie.', ziel: 'Richte einen KI-Kollegen ein, der mitschreibt.',
        tun: [
          { fn: 'halla-agent-personas', satz: 'Den Protokoll-Raben anlegen' },
          { fn: 'schreib-documents', satz: 'Im alten Protokoll einen Namen ergänzen', ki: { bei: 1, beleg: ['Rückfragen beantwortet: Sophie Wagner'], frage: 'Soll ich Sophie eintragen?', ja: 'Ja, eintragen', nein: 'Lieber nicht', gut: true, warum: 'Sophie ist die richtige Person. Mit einem Klick ist man bei ihr.' } }],
        nutzen: 'Alle reden mit, und das Protokoll ist trotzdem fertig.' },
      { id: 'ki-4', titel: 'Wenn es eilt', wer: 'nova', lage: 'Nova hat viel auf dem Tisch. Da ruft Donautal an, und es eilt. Den Wochenbericht brauchst du auch schon heute.', ziel: 'Bring die Reihenfolge in Ordnung.',
        tun: [
          { fn: 'halla-session-queue', satz: 'Donautal vorziehen' },
          { fn: 'halla-agent-teammates', satz: 'Nova den nächsten Auftrag schreiben' },
          { fn: 'kraft-agent-laeufe', satz: 'Den Bericht heute schon holen', ki: { bei: 1, beleg: ['Bericht: Wochenbericht Vertrieb', 'Einmal jetzt, am Montag kommt er wie immer'], frage: 'Soll ich ihn jetzt starten?', ja: 'Ja, jetzt starten', nein: 'Lieber nicht', gut: true, warum: 'Der Montag bleibt, wie er ist. Du bekommst ihn nur einmal früher.' } }],
        nutzen: 'Auch KI-Kollegen brauchen jemanden, der sagt, was zuerst kommt.' },
      { id: 'ki-5', titel: 'Das richtige Werkzeug', wer: 'max', lage: 'Für Angebote willst du die gründlichste KI. Jonas soll deinen Rechner mitnutzen, du vertraust ihm. Nova hat Feierabend. Und ein Vertrag soll mit 200 Nutzern gerechnet werden.', ziel: 'Stell ein, womit dein Team arbeitet.',
        tun: [
          { fn: 'kraft-default-model', satz: 'Die gründlichste KI wählen' },
          { fn: 'kraft-agent-hosts', satz: 'Den Rechner für Jonas öffnen' },
          { fn: 'kraft-agent-computer', satz: 'Novas Computer ausschalten' },
          { fn: 'schreib-spreadsheets', satz: 'Den Vertragswert rechnen lassen', ki: { bei: 0, beleg: ['Ich rechne mit 20 Nutzern.', 'Dazu zehn Prozent Aufschlag'], frage: 'Stimmen die Angaben?', ja: 'Ja, rechne', nein: 'Nein, falsche Zahl', gut: false, warum: 'Es sind 200 Nutzer, nicht 20. Eine Null macht hier viel aus.', neu: 'Oh, eine Null zu wenig. Jetzt ist mit 200 gerechnet.' } }],
        nutzen: 'Gutes Werkzeug zahlt sich aus. Prüfen musst du trotzdem selbst.' },
      { id: 'ki-6', titel: 'Leif fängt an', wer: 'nova', lage: 'Zwei KI-Kollegen teilen sich einen Computer und stören sich. Heute kommt Leif dazu. Das Personal braucht für 2027 einen eigenen Ordner.', ziel: 'Gib jedem seinen Platz.',
        tun: [
          { fn: 'halla-hire-agent', satz: 'Leif ins Team holen' },
          { fn: 'halla-schreibtisch', satz: 'Ihm einen eigenen Computer geben' },
          { fn: 'schreib-drive-folders', satz: 'Den Personalordner anlegen lassen', ki: { bei: 1, beleg: ['Neuer Ordner: Personal 2017'], frage: 'Soll der Ordner so heißen?', ja: 'Ja, so heißt er', nein: 'Nein, ändern', gut: false, warum: 'Gemeint ist 2027. Unter 2017 sucht ihn keiner.', neu: 'Stimmt. Der Ordner heißt jetzt „Personal 2027“.' } }],
        nutzen: 'Ein neuer KI-Kollege ist in Minuten startklar. Und du entscheidest, was er kostet.' },
      { id: 'ki-p', pruefung: true, titel: 'Der Tag, an dem du nicht da bist', wer: 'nova', lage: 'Morgen bist du beim Kunden. Der Laden soll trotzdem laufen.', ziel: 'Bereite alles so vor, dass keiner auf dich warten muss.',
        tun: [
          { wer: 'sophie', bitte: 'Ich brauche den Bericht jeden Montag um acht. Bitte, ohne dass ich fragen muss.', fn: 'uhr-routines', statt: ['kraft-default-model', 'halla-memory'], satz: 'Sophie: der Bericht kommt von selbst', ki: { bei: 0, beleg: ['Bericht: Vertrieb', 'Kommt: jeden Montag um acht'], frage: 'Soll ich das so einrichten?', ja: 'Ja, einrichten', nein: 'Nein, ändern', gut: true, warum: 'Tag und Uhrzeit stimmen. Genau so wollte es Sophie.' } },
          { wer: 'lukas', bitte: 'Bei der Risikobewertung komme ich nicht weiter. Kann da Nova mithelfen?', fn: 'werk-agent-assignment', statt: ['halla-schreibtisch', 'halle-suggestions'], satz: 'Lukas: Nova dazuholen' },
          { wer: 'nova', bitte: 'Ich habe drei Aufträge auf dem Tisch, und Donautal eilt. Was mache ich zuerst?', fn: 'halla-session-queue', statt: ['halla-skills', 'halla-agent-personas'], satz: 'Nova: das Dringende vorziehen' }],
        nutzen: 'Ein Betrieb, der einen Tag ohne dich läuft, ist ein guter Betrieb.' }] },

  { id: 'schutz', name: 'Sicherheit und Rechte', satz: 'Wer darf was sehen, und was bleibt unter euch.', ort: 'Am Leuchtturm', farbe: '#3f6f86', wer: 'paul',
    gaben: [
      { ab: 4, art: 'farbe', was: 'nacht', name: 'Farben „Nacht“', satz: 'Der Leuchtturm brennt. Dazu passt eine ruhige Nacht.' },
      { ab: 9, art: 'zimmer', was: 'tor', moebel: 'teppich', name: 'Teppich für Pauls Raum', satz: 'Sicherheit darf gemütlich sein. Er liegt auch im Büro.' },
      { ab: 14, art: 'ansicht', was: 'haus', name: 'Ansicht „Blick ins Haus“', satz: 'Du siehst, wer in welchem Zimmer arbeitet.' }],
    einstufung: [
      { frage: 'Tobias braucht ein Passwort. Wie bekommt er es?', opts: [['Per Zettel', false], ['Über den Passwortspeicher fürs Team', true], ['Per Mail', false]] },
      { frage: 'Eine Gehaltsrunde braucht einen Chat. Welchen?', opts: [['Den Chat für alle', false], ['Einen privaten, in den nur Eingeladene kommen', true], ['Den Chat vom Vertrieb', false]] },
      { frage: 'Ein Link soll nur im Team aufgehen. Was stellst du ein?', opts: [['Nur Leute vom Team mit dem Link', true], ['Jeder, der den Link hat', false], ['Gar nichts, das passt schon', false]] }],
    level: [
      { id: 'schutz-1', titel: 'Der Zettel am Bildschirm', wer: 'paul', lage: 'Das Passwort zum Kundenportal klebt auf einem Zettel. Paul prüft auch, wer den Datenschutzvertrag geschickt hat. Heute kam nur der von Alpen-IT.', ziel: 'Bring das Passwort in Sicherheit und halt die Liste ehrlich.',
        tun: [
          { fn: 'tor-password-vault', satz: 'Das Passwort sicher ablegen' },
          { fn: 'markt-databases', satz: 'Den Vertrag in der Liste abhaken', ki: { bei: 3, beleg: ['Haken bei: Alpen-IT', 'Haken bei: allen anderen Lieferanten auch'], frage: 'Soll ich die Haken so setzen?', ja: 'Ja, alle abhaken', nein: 'Nein, nur Alpen-IT', gut: false, warum: 'Nur Alpen-IT hat geschickt. Eine geschönte Liste hilft bei einer Prüfung nicht.', neu: 'Verstanden. Der Haken steht nur bei Alpen-IT.' } }],
        nutzen: 'Kein Zettel, keine Ausrede. Und bei der nächsten Prüfung stimmt die Liste.' },
      { id: 'schutz-2', titel: 'Was in der Runde bleibt', wer: 'anna', lage: 'Es geht um Gehälter. Nur Anna und du dürft mitreden. Die Mitschrift vom Montag steht noch für alle offen. Und Anna fragt dich nach der Kündigungsfrist im Vertrag.', ziel: 'Schließ die Türen, die offen stehen.',
        tun: [
          { fn: 'tor-vertrauliche-workspaces', satz: 'Einen privaten Chat für die Gehälter anlegen' },
          { fn: 'funk-neu-freigabe', satz: 'Die Mitschrift nur der Runde zeigen' },
          { fn: 'schreib-pdf-search', satz: 'Die Kündigungsfrist nachlesen lassen', ki: { bei: 1, beleg: ['Ich suche die Frist.', 'Das Ergebnis schreibe ich in den Chat für alle.'], frage: 'Soll es in den Chat für alle?', ja: 'Ja, für alle', nein: 'Nein, nur zu mir', gut: false, warum: 'Anna hat nur dich gefragt. Das muss nicht in den Chat für alle.', neu: 'Gut, dann sage ich es nur dir: drei Monate Kündigungsfrist.' } }],
        nutzen: 'Vertrauen entsteht, wenn alle wissen, dass Vertrauliches vertraulich bleibt.' },
      { id: 'schutz-3', titel: 'Wer darf herein?', wer: 'paul', lage: 'Einladen darf gerade jeder, und wer eine Adresse von euch hat, kommt einfach herein. Freya fängt an und braucht einen Zugang.', ziel: 'Lass die Richtigen herein und sonst keinen.',
        tun: [
          { fn: 'tor-team-members', satz: 'Freya einladen' },
          { fn: 'tor-neu-einladeregeln', satz: 'Festlegen, wer einladen darf' },
          { fn: 'tor-neu-linkstandard', satz: 'Festlegen, wer Links öffnen darf' },
          { fn: 'halle-activity-recap', satz: 'Nachsehen lassen, wer zuletzt da war', ki: { bei: 2, beleg: ['Ich zeige dir, wer diese Woche woran war.', 'Ich lese nur, ich ändere keine Rechte.'], frage: 'Soll ich dir das ganze Team zeigen?', ja: 'Ja, zeig es mir', nein: 'Lieber nicht', gut: true, warum: 'Nachsehen ist erlaubt. Rechte ändern bleibt bei dir.' } }],
        nutzen: 'Drei Schalter, und die Haustür ist zu. Das dauert keine zwei Minuten.' },
      { id: 'schutz-4', titel: 'Nur für dich', wer: 'miriam', lage: 'Dein Zahnarzt schreibt dir ins Postfach, und Annas Geschenk steht in einer Notiz. Beides geht das Team nichts an. Sperren soll Luma nur die Rundmails der Messe.', ziel: 'Halt Privates privat.',
        tun: [
          { fn: 'tor-privater-bereich', satz: 'Die Geschenkidee verstecken' },
          { fn: 'post-crm-mail-privacy', satz: 'Die Mails vom Zahnarzt privat halten' },
          { fn: 'post-mail-triage', satz: 'Die Rundmails loswerden', ki: { bei: 2, beleg: ['Sperren: alle Absender außerhalb der Firma'], frage: 'Soll ich sie alle sperren?', ja: 'Ja, alle sperren', nein: 'Nein, nur die Messe', gut: false, warum: 'Dann kämen auch Kunden und der Zahnarzt nicht mehr durch.', neu: 'Gut, dass ich gefragt habe. Gesperrt ist nur die Messe.' } }],
        nutzen: 'Privates bleibt privat, und das Team sieht trotzdem alles, was es braucht.' },
      { id: 'schutz-5', titel: 'Verbunden, aber mit Maß', wer: 'max', lage: 'Die Buchhaltung braucht DATEV, die Entwicklung GitHub. Bei Slack ist die Anmeldung abgelaufen. Und jemand sucht die Notizen zu Donautal.', ziel: 'Verbinde, was gebraucht wird.',
        tun: [
          { fn: 'werft-connected-apps', satz: 'DATEV und GitHub verbinden' },
          { fn: 'kraft-reauth', satz: 'Bei Slack neu anmelden' },
          { frage: 'Ein KI-Kollege bittet um den Zugang zum Bankkonto. Was sagst du?', von: 'paul', opts: [['Erst fragen, wozu, und dann nur das Nötige freigeben', true, 'Genau. So wenig Zugang wie möglich, so viel wie nötig.'], ['Ja, er braucht das bestimmt', false, 'Vielleicht. Aber frag zuerst, wozu. Zugänge gibt man einzeln.'], ['Nie wieder etwas freigeben', false, 'Dann kann er dir auch nicht helfen. Gib gezielt frei, was er braucht.']] },
          { fn: 'wurzel-neu-schnellsuche', satz: 'Die Notizen suchen lassen', ki: { beleg: ['Gefunden: Notizen Call Donautal', 'Ich öffne sie nur für dich.'], frage: 'Soll ich das Dokument öffnen?', ja: 'Ja, öffnen', nein: 'Lieber nicht', gut: true, warum: 'Byte zeigt es nur dir. Geteilt wird dabei nichts.' } }],
        nutzen: 'Verbunden ist schnell. Gut verbunden heißt: Jeder Zugang hat einen Grund.' },
      { id: 'schutz-6', titel: 'Was darf das kosten?', wer: 'anna', lage: 'Die KI hilft viel, sie kostet aber auch. Anna will keine Überraschung auf der Rechnung. Den Bericht für den Vertrieb brauchst du trotzdem heute.', ziel: 'Setz eine Grenze, mit der alle gut schlafen.',
        tun: [
          { fn: 'kraft-quota', satz: 'Nachsehen, wie viel noch da ist' },
          { fn: 'kraft-budgets', satz: 'Eine Grenze im Monat setzen' },
          { fn: 'kraft-agent-laeufe', satz: 'Den Bericht einmal starten lassen', ki: { bei: 1, beleg: ['Bericht: Vertrieb', 'Ich starte ihn jede Stunde, dann ist er immer frisch.'], frage: 'Soll ich das so machen?', ja: 'Ja, jede Stunde', nein: 'Nein, einmal reicht', gut: false, warum: 'Jeder Durchlauf kostet Guthaben. Einmal reicht völlig.', neu: 'Einmal gestartet, und er ist gleich gelungen.' } }],
        nutzen: 'Mit einer Grenze kannst du die KI entspannt arbeiten lassen.' },
      { id: 'schutz-p', pruefung: true, titel: 'Paul geht in den Urlaub', wer: 'paul', lage: 'Paul ist zwei Wochen weg. Heute passt du auf alles auf. Drei Leute stehen schon da.', ziel: 'Hilf allen, ohne eine Tür offen zu lassen.',
        tun: [
          { wer: 'tobias', bitte: 'Ich brauche das Passwort zum Kundenportal. Schreibst du es mir schnell auf einen Zettel?', fn: 'tor-password-vault', statt: ['halle-direct-messages', 'tor-sharing'], satz: 'Tobias: das Passwort, aber sicher' },
          { wer: 'anna', bitte: 'Wir müssen über die Gehaltsrunde reden. Das darf sonst niemand sehen, nicht einmal den Namen.', fn: 'tor-vertrauliche-workspaces', statt: ['halle-channels', 'funk-video-calls'], satz: 'Anna: ein Raum nur für euch' },
          { wer: 'max', bitte: 'Der Datenschutzvertrag von Alpen-IT ist da. Kann das jemand in der Liste abhaken?', fn: 'markt-databases', statt: ['tor-team-members', 'tor-neu-linkstandard'], satz: 'Max: die Liste nachführen', ki: { bei: 3, beleg: ['Haken bei: Alpen-IT', 'Sonst ändere ich nichts.'], frage: 'Soll ich den Haken setzen?', ja: 'Ja, setzen', nein: 'Lieber nicht', gut: true, warum: 'Der Vertrag ist da, und nur dieser. Der Haken stimmt.' } }],
        nutzen: 'Paul kann beruhigt am Strand liegen. Seine Türen sind zu.' }] },

  { id: 'firma', name: 'Die ganze Firma', satz: 'Geld, Technik und Auftritt. Jetzt führst du das Haus.', ort: 'Auf dem Hügel', farbe: '#2f7f5a', wer: 'anna',
    gaben: [
      { ab: 4, art: 'zimmer', was: 'geld', moebel: 'licht', name: 'Warmes Licht für die Buchhaltung', satz: 'Anna rechnet jetzt im Hellen. Es leuchtet auch im Büro.' },
      { ab: 9, art: 'ansicht', was: 'bruecke', name: 'Ansicht „Kommandobrücke“', satz: 'Das Programm groß in der Mitte, dein Team drumherum.' },
      { ab: 14, art: 'ansicht', was: 'buero', name: 'Ansicht „Das Büro“', satz: 'Schau dir an, was du eingerichtet hast.' }],
    einstufung: [
      { frage: 'Zu einer Abbuchung gibt es zwei Rechnungen. Welche nimmst du?', opts: [['Die mit genau dem gleichen Betrag', true], ['Die neuere', false], ['Beide', false]] },
      { frage: 'Ein großer Kunde zahlt vielleicht später. Was machst du?', opts: [['Hoffen', false], ['Vorausrechnen, wie das Konto dann aussieht', true], ['Das Konto wechseln', false]] },
      { frage: 'Ihr zieht aus einem alten Programm um. Was prüfst du danach?', opts: [['Ob etwas fehlt oder doppelt ist', true], ['Ob die Farben gleich sind', false], ['Nichts, das wird schon passen', false]] }],
    level: [
      { id: 'firma-1', titel: 'Wer schuldet uns was?', wer: 'anna', lage: 'Vier Kunden haben noch nicht gezahlt. Bei Kaltenbach fehlt nur die Bestellnummer auf der Rechnung. Du willst wissen, ob das Geld im Januar reicht.', ziel: 'Klär das Geld, ohne jemanden zu verärgern.',
        tun: [
          { fn: 'geld-neu-forderungen', satz: 'Die offene Rechnung von Kaltenbach klären', ki: { bei: 2, beleg: ['Größter Posten: Kaltenbach', 'Ich schreibe: Letzte Mahnung, sonst kommt der Anwalt.'], frage: 'Soll die Mail so hinaus?', ja: 'Ja, so senden', nein: 'Nein, freundlich bleiben', gut: false, warum: 'Es fehlt nur eine Nummer. Wer da droht, verliert einen guten Kunden.', neu: 'Du hast recht. Ich lege dir die Mail morgen um neun wieder vor.' } },
          { fn: 'geld-neu-liquiditaet', satz: 'Vorausrechnen, ob das Geld reicht' }],
        nutzen: 'Du weißt im Dezember, wie der Januar wird. Das lässt dich ruhig schlafen.' },
      { id: 'firma-2', titel: 'Zwei Rechnungen, eine Zahlung', wer: 'anna', lage: 'Das Westufer Hotel hat zwei Rechnungen geschickt. Abgebucht wurden 248,50 Euro, und nur einmal.', ziel: 'Finde heraus, welche Rechnung dazugehört.',
        tun: [
          { fn: 'geld-neu-beleg', satz: 'Die richtige Rechnung zuordnen', ki: { bei: 2, beleg: ['Abgebucht: 248,50 Euro', 'Meine Wahl: die untere Rechnung, der Betrag ist anders'], frage: 'Soll ich diese Rechnung nehmen?', ja: 'Ja, nimm sie', nein: 'Nein, die andere', gut: false, warum: 'Der Betrag muss auf den Cent passen. Das tut nur die obere.', neu: 'Jetzt stimmt es: 248,50 Euro, auf den Cent genau.' } },
          { fn: 'markt-finance-bank-lines', satz: 'Fehlende Belege finden' }],
        nutzen: 'Die Buchhaltung bekommt klare Verhältnisse statt Rätsel.' },
      { id: 'firma-3', titel: 'Das Quartal muss hinaus', wer: 'anna', lage: 'Die Steuerberatung wartet auf das vierte Quartal. Zur Druckerei Prater fehlt noch eine Rechnung über 324 Euro.', ziel: 'Mach die Unterlagen fertig.',
        tun: [
          { fn: 'markt-finance-receipt-sources', satz: 'Belege einsammeln' },
          { fn: 'markt-finance-questions', satz: 'Die fehlende Rechnung anfordern', ki: { bei: 2, beleg: ['Aufgabe: Beleg der Druckerei Prater anfordern', 'Betrag: 324 Euro'], frage: 'Soll ich die Aufgabe speichern?', ja: 'Ja, speichern', nein: 'Lieber nicht', gut: true, warum: 'Firma und Betrag stimmen. Jetzt läuft keiner mehr hinterher.' } },
          { fn: 'markt-finance-quarter-pack', satz: 'Das Quartal abschließen' }],
        nutzen: 'Aus einer Woche Sucherei wird ein Nachmittag.' },
      { id: 'firma-4', titel: 'Der Umzug', wer: 'felix', lage: 'Eure alten Gespräche kommen aus Slack herüber. Das Firmenwissen ist noch nicht verbunden. Und du suchst die PDFs von Sophie.', ziel: 'Bring alles Wissen unter ein Dach.',
        tun: [
          { fn: 'markt-imports', satz: 'Den Umzug aus Slack prüfen' },
          { fn: 'werft-brain-integration', satz: 'Das Firmenwissen anschließen' },
          { fn: 'schreib-neu-dateifilter', satz: 'Die PDFs von Sophie finden lassen', ki: { bei: 3, beleg: ['Person: Sophie Wagner', 'Art: nur PDFs'], frage: 'Suche ich so richtig?', ja: 'Ja, genau so', nein: 'Lieber nicht', gut: true, warum: 'Person und Art stimmen. Mehr braucht es nicht.' } }],
        nutzen: 'Das alte Programm kann weg, und das Wissen bleibt.' },
      { id: 'firma-5', titel: 'Unser Name an der Tür', wer: 'katharina', lage: 'Das Programm soll nach eurer Firma aussehen. Ida von Nordlicht will es sich ansehen. Und den Besuch bei Donautal bereitest du mit Sophie vor.', ziel: 'Zeig, wer ihr seid.',
        tun: [
          { fn: 'markt-white-label', satz: 'Farben und Logo einstellen' },
          { fn: 'markt-referral-link', satz: 'Ida einladen' },
          { fn: 'uhr-calendar-events', satz: 'Den Termin mit Sophie eintragen lassen', ki: { bei: 2, beleg: ['Termin: Vorbereitung Donautal', 'Gast: alle aus der Firma'], frage: 'Soll ich diese Gäste einladen?', ja: 'Ja, alle', nein: 'Nein, nur Sophie', gut: false, warum: 'Vorbereiten willst du mit Sophie. Die anderen hätten nur einen Termin zu viel.', neu: 'Erledigt. Eingeladen ist nur Sophie.' } }],
        nutzen: 'Das Team arbeitet im eigenen Haus, nicht in einem fremden Programm.' },
      { id: 'firma-6', titel: 'Damit alles läuft', wer: 'david', lage: 'Nach dem Ändern des Passworts kommt keiner mehr hinein. David hat die Lösung fertig. Vor der nächsten Panne soll das Team gewarnt werden. Und das Guthaben für die KI ist knapp.', ziel: 'Halt die Technik am Laufen, ohne Technik zu studieren.',
        tun: [
          { fn: 'werft-task-short-id', satz: 'Den Fehler und seine Lösung finden', ki: { bei: 1, beleg: ['Fehler: Login-Schleife', 'Lösung dazu: von David, Nummer 109'], frage: 'Gehört das zusammen?', ja: 'Ja, passt', nein: 'Lieber nicht', gut: true, warum: 'Fehler und Lösung tragen die gleiche Nummer.' } },
          { fn: 'werft-github-prs', satz: 'Nachsehen, ob alles geprüft ist' },
          { fn: 'werft-bots-webhooks', satz: 'Das Team rechtzeitig warnen lassen' },
          { fn: 'kraft-neu-guthaben', satz: 'Guthaben für die KI aufladen' }],
        nutzen: 'Du musst nicht programmieren können. Du musst nur wissen, wo du hinschaust.' },
      { id: 'firma-p', pruefung: true, titel: 'Dein Tag als Chefin oder Chef', wer: 'kira', lage: 'Vier Leute stehen vor deiner Tür. Aus jeder Etappe kommt etwas zurück. Du kannst das alles.', ziel: 'Führ die Firma durch diesen Vormittag.',
        tun: [
          { wer: 'anna', bitte: 'Reicht das Geld im Januar, wenn Donautal erst spät zahlt?', fn: 'geld-neu-liquiditaet', statt: ['geld-neu-beleg', 'kraft-neu-guthaben'], satz: 'Anna: vorausrechnen' },
          { wer: 'tobias', bitte: 'Frau Aigner fragt nach ihrer Rechnung über 52 Lizenzen. Kannst du ihr antworten?', fn: 'post-mail-drafts-ai', statt: ['post-mail-forward', 'halle-polls'], satz: 'Tobias: der Kundin antworten', ki: { bei: 2, beleg: ['An: Thomas Praxmarer', 'Text: Die Rechnung kommt heute neu, mit 52 Lizenzen.'], frage: 'Darf die Antwort hinaus?', ja: 'Ja, abschicken', nein: 'Nein, ändern', gut: false, warum: 'Die Rechnung gehört Frau Aigner. Bei Herrn Praxmarer hat sie nichts verloren.', neu: 'Gerettet. Die Antwort ging an Theresa Aigner.' } },
          { wer: 'lukas', bitte: 'Die IT für München steht still. Irgendetwas ist noch nicht abgehakt.', fn: 'werk-task-dependencies', statt: ['werk-initiatives', 'uhr-time-reports'], satz: 'Lukas: den Weg frei machen' },
          { wer: 'paul', bitte: 'Neue Links gehen gerade für jeden auf. Kannst du das fürs ganze Team richtig einstellen?', fn: 'tor-neu-linkstandard', statt: ['tor-password-vault', 'werft-connected-apps'], satz: 'Paul: Links nur fürs Team' }],
        nutzen: 'Geld, Kunden, Projekte, Sicherheit. Du hast heute eine ganze Firma geführt.' }] },
];

// Aufträge, die es bei den KI-Kollegen sonst nicht gibt. Aufbau wie in data/kollegen.js: ein Satz je Schritt des Klickwegs.
V.levelauftraege = [
  { wer: 'nova', fn: 'halle-smart-tags', titel: 'Chats einsortieren', ich: ['Ich schaue mir die losen Chats an.', 'Ich lasse sie passend ordnen.', 'Ich habe eine Vorschau für dich.'], ergebnis: 'Vier Chats liegen jetzt dort, wo man sie sucht.' },
  { wer: 'nova', fn: 'halle-polls', titel: 'Umfrage zum Ausflug', ich: ['Ich öffne den Chat.', 'Ich nehme eine Umfrage.', 'Ich schreibe die Frage.', 'Ich schicke sie ab.', 'Deine Stimme gebe ich für das Boot ab.'], ergebnis: 'Die Umfrage läuft, die Stimmen zählen sich von selbst.' },
  { wer: 'nova', fn: 'halle-neu-macro-fragen', titel: 'Chat zusammenfassen', ich: ['Ich öffne den Chat zum Kunden.', 'Ich suche heraus, was offen ist.'], ergebnis: 'Du weißt, was offen ist und wer sich darum kümmert.' },
  { wer: 'luma', fn: 'halle-direct-messages', titel: 'Private Nachricht schreiben', ich: ['Ich beginne eine Nachricht.', 'Ich trage ein, wer sie bekommt.', 'Ich wähle die Person aus.', 'Ich schreibe den Text.'], ergebnis: 'Die Nachricht ist angekommen, nur bei einer Person.' },
  { wer: 'byte', fn: 'wurzel-neu-schnellsuche', titel: 'Notizen finden', ich: ['Ich suche nach Donautal.', 'Ich zeige nur Dokumente.', 'Das sind die Notizen.'], ergebnis: 'Die Notizen sind offen.' },
  { wer: 'luma', fn: 'post-whatsapp-chats', titel: 'Auf WhatsApp antworten', ich: ['Ich hole den Chat herein.', 'Ich öffne ihn.', 'Ich schreibe die Antwort.', 'Ich schicke sie ab.'], ergebnis: 'Herr Praxmarer weiß jetzt, wann es losgeht.' },
  { wer: 'luma', fn: 'post-mail-outreach', titel: 'Kontakt vom Messestand einladen', ich: ['Ich trage Jan Petersen ein.', 'Ich schreibe zwei Zeilen.', 'Ich setze den Link zum Termin ein.', 'Die Mail ist fertig.'], ergebnis: 'Jan Petersen hat den Link und sucht sich selbst eine Zeit aus.' },
  { wer: 'kiwi', fn: 'werk-duplicate-detection', titel: 'Doppelte Aufgabe vermeiden', ich: ['Ich tippe den Titel ein.', 'Da gibt es schon eine.'], ergebnis: 'Wir arbeiten in der Aufgabe weiter, die es schon gab.' },
  { wer: 'kiwi', fn: 'uhr-neu-abwesend', titel: 'Abwesenheit eintragen', ich: ['Ich trage dich als abwesend ein.', 'Es gilt für den ganzen Tag.', 'Ich schreibe den Grund dazu.', 'Ich speichere den Eintrag.'], ergebnis: 'Dein freier Tag steht im Kalender, und alle sehen es.' },
  { wer: 'kiwi', fn: 'werk-initiatives', titel: 'Projekt anlegen', ich: ['Ich schreibe den Namen.', 'Ich lege das Projekt an.', 'Ich suche die Aufgabe dazu.', 'Ich ordne sie zu.', 'Ich schaue nach, ob alles stimmt.'], ergebnis: 'Alles zu Feldkirch hat jetzt einen festen Platz.' },
  { wer: 'kiwi', fn: 'werk-templates', titel: 'Vorlage anlegen', ich: ['Ich beginne eine Vorlage.', 'Ich gebe ihr einen Namen.', 'Ich schreibe die Aufgabe hinein.', 'Die Vorlage ist bereit.'], ergebnis: 'Beim nächsten Fest steht der Plan schon da.' },
  { wer: 'echo', fn: 'funk-neu-mitlesen', titel: 'Beim Gespräch mitlesen', ich: ['Ich öffne das laufende Gespräch.', 'Ich lese die Mitschrift.'], ergebnis: 'Die Landkarte ruckelt noch. Max und David kümmern sich darum.' },
  { wer: 'kiwi', fn: 'uhr-time-reports', titel: 'Stunden zusammenrechnen', ich: ['Ich öffne das Projekt.', 'Ich zeige alle Stunden.', 'Ich nehme deinen Namen.', 'Ich ordne nach Tagen.'], ergebnis: 'Knapp vier Stunden im Dezember. Anna hat ihre Zahlen.' },
  { wer: 'byte', fn: 'schreib-trash-restore', titel: 'Gelöschtes zurückholen', ich: ['Ich schaue in den Papierkorb.', 'Ich hole die Datei zurück.', 'Ich prüfe, ob sie da ist.'], ergebnis: 'Die Pressemitteilung liegt wieder an ihrem Platz.' },
  { wer: 'byte', fn: 'schreib-tags-properties', titel: 'Etiketten aufkleben', ich: ['Ich öffne die Etiketten.', 'Ich nehme „Kunde“.', 'Ich nehme noch eines dazu.', 'Ich nehme „Wichtig“.'], ergebnis: 'Beide Etiketten kleben an der Notiz.' },
  { wer: 'byte', fn: 'schreib-doc-versions', titel: 'Alte Fassung holen', ich: ['Ich öffne das Menü.', 'Ich zeige den Verlauf.', 'Das ist die Fassung von gestern.', 'Ich lege eine Kopie daneben.'], ergebnis: 'Die fehlende Zeile ist wieder da, und die neue Fassung auch noch.' },
  { wer: 'byte', fn: 'schreib-word-editor', titel: 'Datum im Angebot ändern', ich: ['Ich öffne die Suche.', 'Ich suche das alte Datum.', 'Ich schreibe das neue Datum.', 'Ich ersetze es überall.'], ergebnis: 'Das neue Datum steht überall. Das alte ist durchgestrichen.' },
  { wer: 'nova', fn: 'schreib-wissen-live-ansichten', titel: 'Zahlen auf die Startseite', ich: ['Ich öffne die Übersicht.', 'Ich lege sie auf deine Startseite.', 'Ich prüfe, ob sie dort liegt.'], ergebnis: 'Die Verkaufszahlen liegen auf deiner Startseite.' },
  { wer: 'byte', fn: 'schreib-documents', titel: 'Namen verlinken', ich: ['Ich gehe in die letzte Zeile.', 'Ich wähle die Person aus.', 'Das Angebot gehört auch dazu.', 'Ich verlinke es.'], ergebnis: 'Mit einem Klick ist man bei Sophie und beim Angebot.' },
  { wer: 'byte', fn: 'schreib-drive-folders', titel: 'Ordner anlegen', ich: ['Ich lege einen Ordner an.', 'Ich gebe ihm einen Namen.', 'Ich ziehe das Organigramm hinein.', 'Ich schaue nach, ob es da ist.'], ergebnis: 'Der Ordner steht, und das Organigramm liegt drin.' },
  { wer: 'byte', fn: 'schreib-neu-dateifilter', titel: 'PDFs von Sophie finden', ich: ['Ich filtere nach Personen.', 'Ich nehme Sophie.', 'Ich filtere nach der Art.', 'Ich zeige nur PDFs.'], ergebnis: 'Das sind alle PDFs von Sophie.' },
  { wer: 'kiwi', fn: 'uhr-routines', titel: 'Bericht von selbst kommen lassen', ich: ['Ich nehme die Vorlage für den Bericht.', 'Ich lege den Ablauf an.', 'Ich prüfe, ob er in der Liste steht.'], ergebnis: 'Der Bericht kommt jeden Montag um acht.' },
  { wer: 'nova', fn: 'kraft-agent-laeufe', titel: 'Wochenbericht starten', ich: ['Ich öffne den Bericht.', 'Ich starte ihn jetzt.', 'Ich schaue, ob er fertig ist.', 'Da ist er.'], ergebnis: 'Der Bericht ist da, mit Quellen zum Nachprüfen.' },
  { wer: 'byte', fn: 'markt-databases', titel: 'Lieferantenliste nachführen', ich: ['Ich öffne die Liste der Lieferanten.', 'Ich schaue auf die Verträge.', 'Ich gehe zum Datenschutz.', 'Ich setze den Haken.'], ergebnis: 'Die Liste stimmt wieder.' },
  { wer: 'nova', fn: 'geld-neu-forderungen', titel: 'Offene Rechnung klären', ich: ['Ich zeige, wer noch nicht gezahlt hat.', 'Ich öffne den größten Posten.', 'Es fehlt nur eine Nummer.'], ergebnis: 'Morgen um neun liegt die Mail wieder oben.' },
  { wer: 'nova', fn: 'geld-neu-beleg', titel: 'Rechnung zuordnen', ich: ['Ich nehme die unklaren Zahlungen.', 'Ich öffne das Hotel.', 'Ich vergleiche die Beträge.', 'Ich ordne die Rechnung zu.'], ergebnis: 'Zahlung und Rechnung gehören jetzt zusammen.' },
  { wer: 'nova', fn: 'markt-finance-questions', titel: 'Beleg anfordern', ich: ['Ich öffne die Buchung.', 'Ich fordere den Beleg an.', 'Die Aufgabe ist fertig ausgefüllt.'], ergebnis: 'Jemand kümmert sich um den Beleg, und jeder sieht es.' },
  { wer: 'kiwi', fn: 'uhr-calendar-events', titel: 'Termin eintragen', ich: ['Ich schreibe den Namen des Termins.', 'Ich füge Gäste hinzu.', 'Ich wähle die Gäste aus.', 'Ich speichere den Termin.'], ergebnis: 'Der Termin steht, und Sophie hat die Einladung.' },
  { wer: 'byte', fn: 'werft-task-short-id', titel: 'Fehler und Lösung verbinden', ich: ['Ich öffne den Fehler.', 'Ich öffne den Vorschlag dazu.'], ergebnis: 'Fehler und Lösung hängen zusammen.' },
];
