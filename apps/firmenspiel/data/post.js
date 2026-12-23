// Kundenservice (Tobias): E-Mail und Messenger. Format siehe data/FORMAT.md, Funktionen aus katalog/post.json.
V.add('post', [
  { id: 'post-mail-triage', name: 'Mails ordnen und Absender sperren', status: 'da',
    line: 'Du markierst Wichtiges, archivierst Erledigtes, sperrst lästige Absender und behältst so den Überblick.',
    order: 'Dein Posteingang quillt über. Was ist wichtig, was kann weg, und wen sperren wir aus?',
    done: 'Wichtiges hat ein Etikett, Erledigtes liegt im Archiv, der Tonerversand ist gesperrt.',
    type: 'sort', data: {
      q: 'Leg jede Mail ins passende Fach',
      bins: ['Wichtig', 'Archiv', 'Sperren'],
      cards: [
        ['Kundin fragt: Passt Dienstag?', 0],
        ['Toner-Rabatt, heute schon die vierte Mail', 2],
        ['Danke, hat sich erledigt', 1],
        ['Vertrag liegt zur Unterschrift bereit', 0],
        ['Sie haben ein Schloss gewonnen', 2],
        ['Paket ist letzte Woche angekommen', 1],
      ] } },

  { id: 'post-mail-drafts-ai', name: 'Mail-Entwürfe der KI anpassen', status: 'da',
    line: 'Die KI schreibt Antworten vor und formuliert sie auf Zuruf um. Verschickt wird erst nach deinem Ja.',
    order: 'Der KI-Entwurf an deine Kundin ist viel zu lang. Machst du ihn kurz und freundlich?',
    done: 'Gekürzt, gelesen, freigegeben. Erst dann ging die Mail raus.',
    type: 'compose', data: {
      q: 'Stell den Entwurf zusammen: kurz, freundlich, klar',
      slots: [
        { n: 'Anrede', opts: ['Guten Tag, Frau Moser,', 'An alle, die es angeht:', 'Ey,'], ok: 0 },
        { n: 'Antwort', opts: ['Zum Termin sage ich später vielleicht etwas.', 'Ja, Dienstag um 10 Uhr passt.', 'Termine begleiten die Menschheit seit der Eiszeit.'], ok: 1 },
        { n: 'Versand', opts: ['Sofort raus, ungelesen', 'An alle Kontakte, sicher ist sicher', 'Erst lesen, dann freigeben'], ok: 2 },
      ] } },

  { id: 'post-whatsapp-chats', name: 'WhatsApp-Chats im Team beantworten', status: 'da',
    line: 'Du holst ausgewählte WhatsApp-Chats nach Macro, liest und beantwortest sie dort und teilst sie mit dem Team.',
    order: 'Thomas Praxmarer schreibt dir nur auf WhatsApp. Holst du den Chat zu uns herein?',
    done: 'Der Kunde hat seine Antwort, und du musstest nicht nach dem Handy suchen.',
    type: 'time', data: {
      q: 'Tippe im richtigen Moment: verbinden, holen, antworten',
      act: 'Tippen',
      steps: ['Konto ist verbunden', 'Kundenchat ist ausgewählt', 'Chat liegt in Macro', 'Antwort ist raus'],
      speed: 0.9 } },

  { id: 'post-mailboxes', name: 'Alle Postfächer an einem Ort', status: 'da',
    line: 'Deine eigenen, gemeinsame und dir anvertraute Postfächer liegen in einer Ansicht, ohne ständiges Wechseln.',
    order: 'Du hast zwei Postfächer und wechselst ständig hin und her. Holst du sie zusammen?',
    done: 'Alle drei Eingänge sind leer, und du musstest kein Mal das Postfach wechseln.',
    type: 'route', data: {
      q: 'Gib jedem Postfach so viele Minuten, wie Mails warten',
      total: 10, unit: 'Minuten',
      lanes: [
        { n: 'Dein eigenes', need: 3, tip: 'drei neue Mails' },
        { n: 'Gemeinsam: Team', need: 5, tip: 'fünf neue Mails' },
        { n: 'Vertretung: Anna', need: 2, tip: 'zwei neue Mails' },
      ] } },

  { id: 'post-mail-schedule', name: 'Mail später senden', status: 'da',
    line: 'Deine fertige Mail geht erst zur gewählten Zeit raus, und bis dahin kannst du sie zurückholen.',
    order: 'Bei der Kundin ist längst Feierabend. Schickst du deine Mail erst Dienstag früh los?',
    done: 'Eingeplant. Bis dahin lässt sich die Mail jederzeit zurückholen.',
    type: 'slot', data: {
      q: 'Leg den Versand in eine freie Stunde am Dienstagmorgen',
      rule: '1 Stunde, Dienstag zwischen 8 und 10 Uhr',
      days: ['Di', 'Mi', 'Do'], from: 8,
      busy: [[0, 8, 9], [0, 11, 13], [1, 9, 12], [2, 8, 10], [2, 14, 16]],
      len: 1, want: [0, 8, 10] } },

  { id: 'post-mail-attachment-doc', name: 'Mail-Anhang ablegen', status: 'da',
    line: 'Mit einem Schritt wird aus dem Anhang ein Dokument in deiner Ablage, statt in der Mail zu verschwinden.',
    order: 'An einer Mail hing das Leistungsverzeichnis der Stadtwerke. Legst du es ordentlich ab?',
    done: 'Der Anhang ist jetzt ein Dokument und liegt dort, wo man ihn sucht.',
    type: 'hop', data: {
      q: 'Leg den Mietvertrag fürs Büro in Graz in den richtigen Ordner',
      root: 'Ablage',
      levels: [
        { opts: ['Messefotos', 'Verträge', 'Speisepläne'], ok: 1 },
        { opts: ['Stromverträge', 'Versicherungen', 'Mietverträge'], ok: 2 },
        { opts: ['Büro Graz', 'Parkplatz Wien', 'Kaffeemaschine'], ok: 0 },
      ] } },

  { id: 'post-mail-followup', name: 'An offene Mails erinnern lassen', status: 'da',
    line: 'Du setzt an eine Mail eine Erinnerung, damit sie zur rechten Zeit wieder oben liegt und du nachhaken kannst.',
    order: 'Nordlicht Energie hat zwei Fragen, und heute fehlt dir die Zeit. Lässt du dich erinnern?',
    done: 'Die Hausverwaltung hat geantwortet. Sie sagt, sie wollte gerade.',
    type: 'time', data: {
      q: 'Tippe im richtigen Moment, dann taucht die Mail wieder auf',
      act: 'Erinnern',
      steps: ['Wiedervorlage ist gesetzt', 'Drei Tage sind um', 'Mail taucht wieder auf', 'Freundlich nachgehakt'],
      speed: 1.1 } },

  { id: 'post-mail-forward', name: 'Mail mit Anhängen weiterleiten', status: 'da',
    line: 'Eine Mail geht samt allen Anhängen als Entwurf an neue Empfänger, und du schaust vor dem Senden noch einmal drauf.',
    order: 'Frau Aigner will ihre Rechnung geändert haben. Leitest du die Mail an Anna weiter?',
    done: 'Anna hat beide Rechnungen. Sie freut sich auf ihre Art.',
    type: 'compose', data: {
      q: 'Mach den Entwurf zum Weiterleiten fertig',
      slots: [
        { n: 'An', opts: ['Alle im Adressbuch', 'Zurück an den Druckerservice', 'Anna, Finanzen'], ok: 2 },
        { n: 'Anhänge', opts: ['Beide Rechnungen', 'Keine, sie wird es ahnen', 'Ein Foto vom Drucker'], ok: 0 },
        { n: 'Notiz', opts: ['Rate mal, worum es geht.', 'Bitte beide Rechnungen prüfen.', 'Viel Glück damit.'], ok: 1 },
      ] } },

  { id: 'post-mail-read-receipts', name: 'Sehen, ob die Mail geöffnet wurde', status: 'da',
    line: 'Du siehst, ob und wann deine Mail geöffnet wurde, und weißt so, bei wem sich Nachfassen lohnt.',
    order: 'Ein Kunde hat dein Angebot noch nicht geöffnet. Findest du heraus, bei wem du nachfasst?',
    done: 'Nur die Bäckerei bekommt eine Erinnerung. Alle anderen haben das Angebot längst geöffnet.',
    type: 'find', data: {
      q: 'Finde das Angebot, das noch ungeöffnet ist',
      chips: [['Angebot', 'a'], ['Einladung', 'e'], ['Rechnung', 'r'], ['geöffnet', 'g'], ['ungeöffnet', 'u']],
      items: [
        ['Stadtwerke: Angebot, geöffnet 9:12', 'ag'],
        ['Bergbahn: Einladung, ungeöffnet', 'eu'],
        ['Hotel: Angebot, geöffnet gestern', 'ag'],
        ['Druckerei: Rechnung, ungeöffnet', 'ru'],
        ['Bäckerei: Angebot, ungeöffnet', 'au'],
        ['Museum: Einladung, geöffnet 8:40', 'eg'],
        ['Spedition: Angebot, geöffnet 11:05', 'ag'],
        ['Gärtnerei: Rechnung, geöffnet 7:55', 'rg'],
      ],
      target: 4 } },

  { id: 'post-draft-review', name: 'KI-Entwürfe gesammelt freigeben', status: 'da',
    line: 'Was ein KI-Kollege an Mails und Terminen vorbereitet, prüfst du im Stapel, und erst dein Ja verschickt es.',
    order: 'Die KI hat ein paar Dinge vorbereitet. Ohne dein Ja geht nichts raus. Siehst du sie durch?',
    done: 'Zwei sind raus, zwei werden ausgebessert. Nichts ging ungelesen weg.',
    type: 'judge', data: {
      q: 'Geh den Stapel durch: Was darf raus?',
      yes: 'Freigeben', no: 'Ausbessern',
      cases: [
        { t: 'Mail an die Stadtwerke: Zusage', d: 'Name richtig, Datum richtig, Ton freundlich.', ok: true, why: 'Alles stimmt, ab damit.' },
        { t: 'Mail an Herrn Ebner: Angebot', d: 'Die Anrede lautet „Liebe Frau Moser“.', ok: false, why: 'Falscher Name, erst ausbessern.' },
        { t: 'Termin mit der Bank: 31. Februar', d: 'Diesen Tag kennt kein Kalender.', ok: false, why: 'So lang wird kein Februar.' },
        { t: 'Termin mit Miriam: Bewerbungen', d: 'Zeit und Ort stimmen, Miriam hat zugesagt.', ok: true, why: 'Geprüft und zugesagt.' },
      ] } },

  { id: 'post-focus-inbox', name: 'Nur Mails sehen, die jetzt zählen', status: 'bau',
    line: 'Eine fertige, aber noch abgeschaltete Ansicht soll dir nur die Mails zeigen, die jetzt wichtig sind.',
    order: 'Du hast zehn Minuten bis zum Kundentermin. Beantwortest du nur, was jetzt zählt?',
    done: 'Du siehst nur noch, was zählt. Der Newsletter kommt darüber hinweg.',
    type: 'catch', data: {
      q: 'Fang nur die Mails, die heute auf dich warten',
      good: ['Frist heute', 'Kundin wartet', 'Frage an dich', 'Freigabe fehlt'],
      bad: ['Newsletter', 'Rabattcode', 'Gewinnspiel'],
      need: 6 } },

  { id: 'post-mail-postfaecher', name: 'Unnötige Postfächer ausblenden', status: 'bau',
    line: 'In den E-Mail-Einstellungen blendest du Postfächer aus, die du nicht brauchst, und stellst wichtige nach oben.',
    order: 'In deiner Liste stehen sechs Postfächer, drei davon brauchst du. Räumst du kurz auf?',
    done: 'Drei stehen oben, drei sind aus dem Blick. Gelöscht wurde keins.',
    type: 'sort', data: {
      q: 'Stell die täglichen nach oben, blende die unnötigen aus',
      bins: ['Nach oben', 'Ausblenden'],
      cards: [
        ['Kundenpost, täglich voll', 0],
        ['Test 2, seit Jahren leer', 1],
        ['Messe vom Vorjahr, längst vorbei', 1],
        ['Team, hier schreiben alle hin', 0],
        ['Faxe, das Fax ist verschrottet', 1],
        ['Rechnungen, jeden Morgen neue', 0],
      ] } },

  { id: 'post-crm-mail-privacy', name: 'Private Mails bleiben privat', status: 'da',
    line: 'Du legst mit Regeln und Ausnahmen selbst fest, welche deiner Mails in der Kundenliste zu sehen sind.',
    order: 'Wir brauchen deine Kundenmails, aber nicht dein Privatleben. Legst du fest, was wir sehen?',
    done: 'Die Kundenliste kennt deine Geschäftsmails, aber nicht deine Winterreifen.',
    type: 'judge', data: {
      q: 'Nur Geschäftliches darf in die Kundenliste. Was ist mit dieser Mail?',
      yes: 'Sichtbar', no: 'Privat lassen',
      cases: [
        { t: 'Erinnerung von der Autowerkstatt', d: 'Es geht um die Winterreifen für deinen privaten Wagen.', ok: false, why: 'Private Absender sperrt die Regel aus.' },
        { t: 'Stadtwerke: Termin für die Schulung', d: 'Sie fragen, wann ihre Leute die Software kennenlernen.', ok: true, why: 'Geschäftlich, gehört in die Kundenliste.' },
        { t: 'Kunde aus Linz: Frage zum Angebot', d: 'Er möchte Punkt drei des Angebots besprechen.', ok: true, why: 'Kundenmail, also sichtbar.' },
        { t: 'Frau Moser: Einladung zur Hochzeit', d: 'Sie ist Kundin, aber diese Mail ist rein persönlich.', ok: false, why: 'Genau dafür gibt es Ausnahmen.' },
      ] } },

  { id: 'post-chat-beeper-spiegel', name: 'Macro-Nachrichten in Beeper lesen', status: 'bau',
    line: 'Deine Macro-Chats erscheinen auch in Beeper, einer Sammel-App für Messenger, und Antworten kommen zurück.',
    order: 'Du schaust sowieso nur in deine Sammel-App Beeper. Holst du dir die Macro-Chats gleich dazu?',
    done: 'Eine App weniger zum Nachschauen, und deine Antworten finden den Weg zurück.',
    type: 'memo', data: {
      q: 'Finde zu jeder Macro-Nachricht ihr Spiegelbild in Beeper',
      pairs: [
        ['Macro: Kaffee?', 'Beeper: Kaffee?'],
        ['Macro: Taxi da', 'Beeper: Taxi da'],
        ['Macro: Im Stau', 'Beeper: Im Stau'],
        ['Macro: Danke', 'Beeper: Danke'],
      ] } },

  { id: 'post-chat-beeper-extern', name: 'Kunden im Messenger antworten', status: 'bau',
    line: 'Unter „Extern“ liest du ausgewählte Messenger-Chats in Macro, und jede Antwort gibst du einzeln frei.',
    order: 'Ein Kunde fragt im Messenger nach dem Wartungsvertrag. Antwortest du ihm aus Macro?',
    done: 'Der Kunde hat seine Antwort. Genau eine, und genau die geprüfte.',
    type: 'order', data: {
      q: 'Bring die Antwort Schritt für Schritt auf den Weg',
      steps: ['Unter Extern den Chat wählen', 'Frage des Kunden lesen', 'Antwort schreiben', 'Antwort noch einmal prüfen', 'Einzeln zum Senden freigeben'] } },

  { id: 'post-mail-outreach', name: 'Aus Kontakten Termine machen', status: 'bau',
    line: 'Kundenliste, Anschreiben und Link zur Terminbuchung greifen ineinander, damit aus Antworten Termine werden.',
    order: 'Jan Petersen war am Messestand. Schickst du ihm einen Link, damit er einen Termin bucht?',
    done: 'Kontakt, Mail, Antwort, Link, Termin. Und die Kundenliste weiß Bescheid.',
    type: 'draw', data: {
      q: 'Verbinde den Weg vom Kontakt zum Termin und zurück zur Kundenliste',
      nodes: [[22, 18, 'Kundenliste'], [78, 18, 'Mail'], [78, 50, 'Antwort'], [78, 82, 'Buchungslink'], [22, 82, 'Termin']],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]] } },

  { id: 'post-mail-fristen', name: 'Fristen in Mails erkennen', status: 'plan',
    line: 'Macro soll neue Mails einordnen und Fristen darin erkennen, damit die eiligen zuerst drankommen.',
    order: 'In dieser Mail an dich verstecken sich Fristen. Findest du sie, bevor sie dich finden?',
    done: 'Drei Fristen gefunden. Die von morgen kommt zuerst dran.',
    type: 'mark', data: {
      q: 'Markiere jede Frist in der Mail',
      mode: 'gelb',
      text: 'Guten Tag, den Quartalsbericht brauchen wir [[bis Freitag]]. Die Anmeldung zur Messe endet am [[12. Mai]], und die Rechnung ist [[morgen fällig]]. Das Wetter ist herrlich. Beste Grüße' } },

  { id: 'post-out-of-office', name: 'Abwesenheitsnotiz einschalten', status: 'plan',
    line: 'Vor dem Urlaub soll sich die automatische Antwort direkt bei deinen Mails einschalten lassen.',
    order: 'Morgen beginnt dein Urlaub. Schaltest du noch die Abwesenheitsnotiz ein, bevor du gehst?',
    done: 'Die Notiz antwortet bis zum letzten Urlaubstag. Du bitte nicht.',
    type: 'mix', data: {
      q: 'Stell Beginn, Ende und Länge der Notiz ein',
      sliders: [
        { n: 'Beginn', lo: 20, hi: 38, start: 72, low: 'noch im Büro', high: 'schon im Flieger' },
        { n: 'Ende', lo: 62, hi: 80, start: 25, low: 'Urlaub läuft noch', high: 'längst zurück' },
        { n: 'Länge', lo: 36, hi: 54, start: 92, low: 'nur ein Punkt', high: 'Reisebericht' },
      ] } },

  { id: 'post-address-book', name: 'Empfänger im Adressbuch finden', status: 'plan',
    line: 'Kontakte aus deinem E-Mail-Konto sollen als Adressbuch bei deinen Mails stehen, damit du nicht lange suchst.',
    order: 'Deine vier Mails sind fertig, nur die Empfänger fehlen noch. Schlägst du sie nach?',
    done: 'Vier Mails, vier richtige Empfänger. Die Bäckerei muss keinen Drucker mehr reparieren.',
    type: 'link', data: {
      q: 'Such zu jeder Mail den richtigen Empfänger heraus',
      pairs: [
        ['Der Drucker streikt', 'Frau Egger, Druckertechnik'],
        ['Semmeln für die Sitzung', 'Herr Lang, Bäckerei'],
        ['Heizung im Büro klopft', 'Frau Pichler, Vermieterin'],
        ['Firmenwagen zum Service', 'Herr Ebner, Autowerkstatt'],
      ] } },

  { id: 'post-sms-history', name: 'SMS und Anrufe an einem Ort', status: 'plan',
    line: 'SMS sollen neben deinen Telefonanrufen stehen, damit du alles zusammen siehst und gleich antworten kannst.',
    order: 'Max hat dich angerufen und dir danach geschrieben. Siehst du nach, was da los war?',
    done: 'Max hat den Toner. Anruf und SMS stehen jetzt in einem Verlauf.',
    type: 'order', data: {
      q: 'Bring Anruf und SMS in die richtige Reihenfolge',
      steps: ['Verpasster Anruf von Max', 'Max: Wo liegt der Toner?', 'Du: Im Schrank am Empfang', 'Max: In welchem Schrank?', 'Du: Es gibt nur den einen'] } },

  { id: 'post-mail-share-rules', name: 'Bestimmte Mails automatisch teilen', status: 'plan',
    line: 'Regeln für Absender oder Postfächer sollen Mails von selbst freigeben und dir vorher zeigen, welche das sind.',
    order: 'Mein Team soll von dir nur die Mails der Bäckerei sehen. Prüfst du vorher, welche das wären?',
    done: 'Vorschau: zwei Treffer, beide von der Bäckerei. Jetzt darf die Regel gelten.',
    type: 'calc', data: {
      q: 'Vorschau der Regel: Welche Formel zählt nur die Mails der Bäckerei?',
      head: ['Absender', 'Betreff'],
      rows: [['Bäckerei', 'Angebot'], ['Bank', 'Kontoauszug'], ['Bäckerei', 'Vertrag'], ['Autohaus', 'Winterreifen']],
      label: 'Treffer',
      opts: ['=ANZAHL2(A1:A4)', '=ZÄHLENWENN(A1:A4;"Bäckerei")', '=ZÄHLENWENN(A1:A4;"Bank")'],
      ok: 1, result: '2' } },
]);
