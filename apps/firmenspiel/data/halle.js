// Team & Kommunikation (Jonas): Kanäle, Gespräche, Überblick
V.add('halle', [
  { id: 'halle-channels', name: 'Für jedes Thema ein Gruppenchat', status: 'da',
    line: 'Ein Kanal ist ein Gruppenchat zu einem Thema, in dem Absprachen und Dateien für alle Mitglieder beisammenbleiben.',
    order: 'Das Sommerfest braucht einen eigenen Gruppenchat. Legst du ihn an und holst Sophie dazu?',
    done: 'Der Kanal steht. Die erste Debatte über Kugelschreiber läuft schon.',
    type: 'compose', data: {
      q: 'Leg den Kanal für die Messe an',
      slots: [
        { n: 'Kanalname', opts: ['neuer Kanal 7', 'messe', 'dings'], ok: 1 },
        { n: 'Mitglieder', opts: ['Sophie und Katharina, sie planen den Stand', 'Alle, auch der Lieferdienst', 'Niemand, dann ist Ruhe'], ok: 0 },
        { n: 'Erste Nachricht', opts: ['Hallo?', 'Siehe oben.', 'Hier planen wir die Messe. Wer betreut den Stand?'], ok: 2 },
      ] } },

  { id: 'halle-direct-messages', name: 'Privat schreiben statt vor allen', status: 'da',
    line: 'Private Chats zu zweit oder in einer kleinen festen Gruppe, damit Vertrauliches nicht beim ganzen Team landet.',
    order: 'Am Freitag gibt es Kuchen für Anna, und sie darf nichts merken. Schreibst du das nur Miriam?',
    done: 'Privates bleibt unter vier Augen, der Rest steht im Team-Chat.',
    type: 'sort', data: {
      q: 'Unter vier Augen oder für alle? Leg jede Nachricht richtig ab',
      bins: ['Direktnachricht', 'Team-Chat'],
      cards: [
        ['Max, darf ich dich etwas Privates fragen?', 0],
        ['An alle: Morgen schließt das Büro um 14 Uhr', 1],
        ['Der neue Wochenplan für das ganze Team', 1],
        ['Miriam, nur für dich: dein neues Gehalt', 0],
        ['Wer von euch kommt mit zum Mittagessen?', 1],
        ['David, unter uns: Dein Mikro war noch an', 0],
      ] } },

  { id: 'halle-threads-reactions', name: 'Direkt auf Nachrichten antworten', status: 'da',
    line: 'Du antwortest direkt unter einer Nachricht oder mit einem Emoji, damit der Gruppenchat lesbar bleibt.',
    order: 'Im Kundenchat steht eine Nachricht von mir. Antwortest du mir direkt darunter?',
    done: 'Jede Antwort hängt an ihrer Nachricht. Der Chat ist wieder lesbar.',
    type: 'link', data: {
      q: 'Häng jede Antwort an die passende Nachricht',
      pairs: [
        ['Wann kommt der Kunde?', 'Antwort: Um 9 am Empfang'],
        ['Wer hat den Schlüssel?', 'Antwort: Liegt bei Clara'],
        ['Welche Farbe fürs Plakat?', 'Antwort: Blau, wie immer'],
        ['Wir haben den Auftrag', 'Reaktion: Applaus'],
      ] } },

  { id: 'halle-polls', name: 'Umfrage im Team starten', status: 'da',
    line: 'Du stellst eine Frage mit Antworten zur Auswahl in den Chat, und die Stimmen zählen sich von selbst.',
    order: 'Betriebsausflug mit Boot oder Sauna? Machst du eine Umfrage, statt alle einzeln zu fragen?',
    done: 'Drei Stimmen fürs Kegeln, eine für den Kochkurs. Tobias bringt trotzdem seine Schürze mit.',
    type: 'calc', data: {
      q: 'Die Umfrage zählt live mit. Welche Formel zählt die Stimmen fürs Kegeln?',
      head: ['Person', 'Stimme'],
      rows: [['Miriam', 'Kegeln'], ['Tobias', 'Kochkurs'], ['David', 'Kegeln'], ['Anna', 'Kegeln']],
      label: 'Stimmen für Kegeln',
      opts: ['=SUMME(B1:B4)', '=ZÄHLENWENN(B1:B4;"Kochkurs")', '=ZÄHLENWENN(B1:B4;"Kegeln")'], ok: 2, result: '3' } },

  { id: 'halle-smart-tags', name: 'Gruppenchats automatisch sortieren', status: 'da',
    line: 'Kanäle, also Gruppenchats zu einem Thema, sortieren sich nach deiner Regel von selbst, und du suchst weniger.',
    order: 'Ein paar Gruppenchats liegen lose herum. Lässt du sie von der KI einsortieren?',
    done: 'Die Regel greift. Neue Kundenkanäle finden ihre Gruppe jetzt allein.',
    type: 'compose', data: {
      q: 'Schreib die Regel: Kundenkanäle gehören in die Gruppe „Kunden“',
      slots: [
        { n: 'Wenn', opts: ['gerade Montag ist', 'der Kanalname mit „kunde-“ beginnt', 'der Kaffee alle ist'], ok: 1 },
        { n: 'Vorschau zeigt', opts: ['kantine und parkplatz', 'nichts, wird schon stimmen', 'kunde-nord und kunde-west'], ok: 2 },
        { n: 'Dann', opts: ['in die Gruppe „Kunden“ legen', 'sofort löschen', 'dreimal umbenennen'], ok: 0 },
      ] } },

  { id: 'halle-notifications-ping', name: 'Hinweise abhaken und nachhaken', status: 'da',
    line: 'Eine Liste sammelt alle Hinweise, und du stupst jemanden genau dort an, wo du ihn brauchst.',
    order: 'Deine Hinweise stapeln sich. Hakst du ab, was geklärt ist, und gibst Lukas Bescheid?',
    done: 'Liste leer, Sophie angestupst. Sie weiß genau, um welche Stellen es geht.',
    type: 'sort', data: {
      q: 'Stups Sophie zu offenen Vertragsfragen an, hak den Rest ab',
      bins: ['Abhaken', 'Sophie anstupsen'],
      cards: [
        ['Lukas mag deine Nachricht', 0],
        ['Vertrag: Wer unterschreibt hier?', 1],
        ['Deine Datei ist hochgeladen', 0],
        ['Clara ist dem Chat beigetreten', 0],
        ['Vertrag: Seite 3 ist unklar', 1],
        ['Vertrag: Bis wann gilt die Frist?', 1],
      ] } },

  { id: 'halle-mute-snooze', name: 'Laute Chats stummschalten', status: 'da',
    line: 'Stellt Hinweise zu einem Chat oder Eintrag stumm, ganz oder bis zu einem Zeitpunkt, damit du in Ruhe arbeitest.',
    order: 'Der Chat „Kaffeeküche“ piept im Minutentakt. Stellst du ihn stumm, damit du Ruhe hast?',
    done: '„Kaffeeküche“ schweigt bis 12 Uhr. Über die neuen Bohnen streiten sie auch ohne dich.',
    type: 'slot', data: {
      q: 'Leg fest, wann der Chat „Kaffeeküche“ stumm ist',
      rule: '3 Stunden stumm, Dienstag zwischen 8 und 12 Uhr',
      days: ['Mo', 'Di', 'Mi'], from: 8,
      busy: [[0, 10, 11], [1, 8, 9], [1, 13, 14], [2, 9, 10]],
      len: 3, want: [1, 8, 12] } },

  { id: 'halle-chat-titel-icons', name: 'Chats am Symbol erkennen', status: 'plan',
    line: 'Jeder Chat soll von selbst einen passenden Titel und ein farbiges Symbol bekommen, damit du ihn schnell findest.',
    order: 'Du hast vier Chats offen, alle heißen „Neuer Chat“. Welcher war noch mal die Rechnung?',
    done: 'Vier Chats, vier Symbole. „Neuer Chat“ geht in Rente.',
    type: 'memo', data: {
      q: 'Finde zu jedem Chat-Titel sein Symbol',
      pairs: [
        ['Rechnung Mai', 'Goldene Münze'],
        ['Reise zur Messe', 'Blauer Koffer'],
        ['Drucker klemmt', 'Graues Zahnrad'],
        ['Geburtstag Max', 'Rosa Torte'],
      ] } },

  { id: 'halle-activity-recap', name: 'Nachlesen, was du verpasst hast', status: 'da',
    line: 'Ein Verlauf zeigt, wer was getan hat, und die KI fasst den Vortag oder Verpasstes kurz für dich zusammen.',
    order: 'Du warst viel unterwegs. Liest du kurz nach, was diese Woche fertig geworden ist?',
    done: 'Drei Dinge fertig, ein Ladekabel vermisst. Du bist auf dem Stand.',
    type: 'mark', data: {
      q: 'Markiere die drei Dinge, die gestern fertig wurden',
      mode: 'gelb',
      text: 'Miriam hat den [[Urlaubsplan]] abgeschlossen. David sucht noch sein Ladekabel. Die [[Webseite]] ist jetzt online. Der Drucker klemmt weiter. Das [[Angebot]] ist verschickt.' } },

  { id: 'halle-lagebericht', name: 'Kurzer Bericht zur Lage der Firma', status: 'plan',
    line: 'Ein kurzer Bericht aus belegten Daten soll zeigen, was fertig ist, was hängt und was du entscheiden musst.',
    order: 'In neunzig Sekunden kommt dein Taxi. Was ist fertig, was hängt, was musst du entscheiden?',
    done: 'Lage klar, Taxi erwischt. Zwei Entscheidungen liegen ganz oben.',
    type: 'sort', data: {
      q: 'Sortiere die Meldungen für den Lagebericht',
      bins: ['Fertig', 'Blockiert', 'Entscheidung'],
      cards: [
        ['Test bestanden, der Beleg liegt bei', 0],
        ['Messestand mieten oder kaufen? Du bist gefragt', 2],
        ['Neue Laptops stecken im Zoll fest', 1],
        ['Zugang fehlt, die Arbeit steht still', 1],
        ['Das Handbuch ist abgegeben', 0],
        ['Budget erhöhen, ja oder nein?', 2],
      ] } },

  { id: 'halle-agent-tv', name: 'KI-Arbeit als Firmenfernsehen', status: 'idee',
    line: 'Eine animierte Firmenansicht könnte wie im Fernsehen zeigen, was die KI-Kollegen heute belegt erledigt haben.',
    order: 'Am Empfang soll laufen, was die KI heute geschafft hat. Wählst du aus? Nur Belegtes, bitte.',
    done: 'Sendung im Kasten, alles belegt. Die Gerüchte bleiben in der Kaffeeküche.',
    type: 'catch', data: {
      q: 'Fang nur Ereignisse mit Beleg für die Sendung',
      good: ['Beleg: Prüfung okay', 'Beleg: Fehler weg', 'Beleg: Bericht da', 'Beleg: Angebot raus'],
      bad: ['Gerücht', 'Wohl fast fertig', 'Kiwi vermutet es'],
      need: 6 } },

  { id: 'halle-ai-chat', name: 'Einfach die KI fragen', status: 'da',
    line: 'Die KI beantwortet Fragen mit dem, was in Macro und im Internet steht. Weiterfragen kannst du auch später noch.',
    order: 'Wie steht es um das Angebot an Donautal? Frag die KI, statt alle im Büro zu fragen.',
    done: 'Um 10 Uhr, mit Fundstelle. Der Chat bleibt offen, falls sein Zug Verspätung hat.',
    type: 'hop', data: {
      q: 'Wann kommt der Kunde aus Linz? Folge dem Assistenten',
      root: 'KI-Chat',
      levels: [
        { opts: ['Im Kaffeesatz lesen', 'In Macro suchen', 'Einfach etwas erfinden'], ok: 1 },
        { opts: ['Chat „Drucker kaputt“', 'Chat „Steuern“', 'Chat „Kundentermine“'], ok: 2 },
        { opts: ['„Der Kunde aus Linz kommt um 10 Uhr“', '„Wer hat mein Rad gesehen?“', '„Der Parkplatz ist voll“'], ok: 0 },
      ] } },

  { id: 'halle-suggestions', name: 'Vorschläge für nächste Schritte', status: 'da',
    line: 'Macro schlägt von sich aus nächste Schritte, Antworten und regelmäßige Aufgaben vor, damit nichts liegen bleibt.',
    order: 'Macro hat ein paar Ideen für deinen Tag. Entscheidest du, welche davon wirklich helfen?',
    done: 'Zwei gute Ideen angenommen, zwei weggewischt. Macro nimmt es sportlich.',
    type: 'judge', data: {
      q: 'Nimm gute Vorschläge an und wisch die unnötigen weg',
      yes: 'Annehmen', no: 'Wegwischen',
      cases: [
        { t: 'Antwort an Katharina vorbereiten', d: 'Sie hat gestern etwas gefragt und wartet noch.', ok: true, why: 'Eine offene Frage ist ein guter nächster Schritt.' },
        { t: 'Paul an den Termin erinnern', d: 'Der Termin war letzte Woche, und Paul war dabei.', ok: false, why: 'Schon vorbei, daran muss niemand mehr denken.' },
        { t: 'Wochenbericht jeden Freitag vorbereiten', d: 'Du schreibst ihn seit acht Wochen jeden Freitag von Hand.', ok: true, why: 'Was sich wiederholt, darf eine regelmäßige Aufgabe werden.' },
        { t: 'Aufgabe „Drucker reparieren“ anlegen', d: 'Die Aufgabe gibt es schon, Max arbeitet gerade daran.', ok: false, why: 'Einmal reparieren reicht. Hoffentlich.' },
      ] } },

  { id: 'halle-sprachmodus', name: 'Mit der KI sprechen statt tippen', status: 'bau',
    line: 'Du sprichst deinen Auftrag, liest live mit und hörst die Antwort. Als Erstes wird das Diktieren gebaut.',
    order: 'Du hast Laptop und Kaffee in den Händen. Sprichst du deinen Auftrag einfach ein?',
    done: 'Auftrag gesprochen, Antwort gehört. Der Kaffee ist sogar noch warm.',
    type: 'time', data: {
      q: 'Sprich deinen Auftrag ein und hör dir die Antwort an',
      act: 'Jetzt',
      steps: ['Macro hört dir zu', 'Dein Text läuft live mit', 'Die KI antwortet', 'Macro spricht die Antwort'],
      speed: 1 } },

  { id: 'halle-companion-dot', name: 'Ein Punkt zeigt, was die KI tut', status: 'bau',
    line: 'Ein kleiner Punkt auf Mac, Handy und im Browser zeigt live, was die KI-Kollegen tun. Du kannst auch mit ihm reden.',
    order: 'KI-Kollege Turing sitzt seit zehn Minuten an deinem Bericht. Siehst du ihm über die Schulter?',
    done: 'Der Punkt sitzt auf allen Geräten. Du siehst live, was Turing tut, und kannst ihm etwas sagen.',
    type: 'draw', data: {
      q: 'Verbinde den Punkt mit dem KI-Kollegen und deinen drei Geräten',
      nodes: [[50, 16, 'KI-Kollege'], [50, 48, 'Punkt'], [19, 82, 'Mac'], [50, 82, 'Browser'], [81, 82, 'Smartphone']],
      edges: [[0, 1], [1, 2], [1, 3], [1, 4]] } },

  { id: 'halle-live-dictation', name: 'In jedes Textfeld diktieren', status: 'da',
    line: 'Du sprichst in jedes Textfeld, statt zu tippen, und in einer Besprechung ist dein Mikro so lange stumm.',
    order: 'Mitten im Videogespräch brauchst du eine Notiz. Diktierst du sie, ohne dass der Kunde mithört?',
    done: 'Die Notiz steht, und niemand in der Runde weiß jetzt, wo deine Schmerzgrenze liegt.',
    type: 'order', data: {
      q: 'Diktiere im Videogespräch, ohne dass die Runde mithört',
      steps: ['Textfeld antippen', 'Diktat starten', 'Die Runde hört dich nicht mehr', 'Text einsprechen', 'Diktat beenden'] } },

  { id: 'halle-chat-merge', name: 'Chats einer Person zusammenlegen', status: 'plan',
    line: 'Schreibt jemand über mehrere Messenger, soll daraus ein Chat werden, den du auch wieder trennen kannst.',
    order: 'Lukas schreibt dir mal per WhatsApp, mal per Signal. Legst du zusammen, was zusammengehört?',
    done: 'Eine Person, ein Chat. IT-Leiter und Möbelverkäufer bleiben getrennt.',
    type: 'judge', data: {
      q: 'Leg Chats nur zusammen, wenn es dieselbe Person ist',
      yes: 'Zusammenlegen', no: 'Trennen',
      cases: [
        { t: 'Lukas (WhatsApp) und Lukas (Signal)', d: 'Gleiche Telefonnummer, gleiches Foto, gleiche Grußformel.', ok: true, why: 'Eine Person, zwei Messenger.' },
        { t: 'Max (Telegram) und Max (WhatsApp)', d: 'Der eine leitet deine IT, der andere verkauft Büromöbel.', ok: false, why: 'Gleicher Name, zwei Leute.' },
        { t: 'Einkauf (Signal) und Einkauf (WhatsApp)', d: 'Beide zeigen dasselbe Firmenlogo, haben aber eigene Nummern und Namen.', ok: false, why: 'Ein Logo, zwei Menschen.' },
        { t: 'Tobias (Signal) und „Tobi“ (Telegram)', d: 'Gleiche Nummer, und er schreibt: „Das bin auch ich.“', ok: true, why: 'Tobias hat nur einen Spitznamen.' },
      ] } },

  { id: 'halle-news-to-channels', name: 'Neues aus dem Netz verteilen', status: 'plan',
    line: 'Beiträge von X, YouTube, Blogs und zu neuen Programmversionen sollen genau einmal im passenden Chat landen.',
    order: 'Zehn neue Beiträge, und Felix postet jeden dreimal. Legst du fest, was wohin gehört?',
    done: 'Zehn Beiträge, vier Chats, keiner doppelt. Felix hat wieder Zeit fürs Studium.',
    type: 'route', data: {
      q: 'Leite zehn neue Beiträge in die passenden Chats',
      total: 10, unit: 'Beiträgen',
      lanes: [
        { n: 'Chat Technik', need: 4, tip: 'vier Programm-Neuheiten' },
        { n: 'Chat Marketing', need: 3, tip: 'drei Werbevideos' },
        { n: 'Chat Vertrieb', need: 2, tip: 'zwei Verkaufs-Blogs' },
        { n: 'Chat Sicherheit', need: 1, tip: 'eine Warnung vor Betrug' },
      ] } },

  { id: 'halle-web-push', name: 'Hinweise trotz geschlossener Seite', status: 'da',
    line: 'Hast du Macro geschlossen, meldet sich dein Browser trotzdem, wenn es etwas Neues für dich gibt.',
    order: 'Mach Macro ruhig zu und schreib dein Angebot fertig. Hörst du es trotzdem, wenn Miriam ruft?',
    done: 'Seite zu, Hinweis da. Miriam musste nicht einmal anrufen.',
    type: 'catch', data: {
      q: 'Macro ist zu. Fang die Hinweise an dich, lass die Werbung ziehen',
      good: ['Miriam ruft dich', 'Antwort von Lukas', 'Neue Erwähnung', 'Nachricht von Paul'],
      bad: ['Werbung', 'Glücksrad', 'Räumungsverkauf'],
      need: 7 } },

  { id: 'halle-feedback-channel', name: 'Eigener Chat für jedes Kundenteam', status: 'da',
    line: 'Jedes neue Kundenteam bekommt automatisch einen privaten Chat für Fragen, in dem kein anderes Team mitliest.',
    order: 'Unser neuer Kunde hat gleich am ersten Tag eine Frage. Sorgst du dafür, dass sie ankommt?',
    done: 'Frage gestellt, Antwort bekommen. Und kein anderes Team hat mitgelesen.',
    type: 'order', data: {
      q: 'Bring die erste Rückfrage eines neuen Teams ans Ziel',
      steps: ['Neues Kundenteam kommt an', 'Privater Chat entsteht', 'Team stellt dort seine Frage', 'Wir antworten dem Kundenteam'] } },

  { id: 'halle-favorites-pins', name: 'Wichtiges immer griffbereit', status: 'da',
    line: 'Was du täglich brauchst, steht in deiner sortierbaren Favoritenliste oder an festem Platz auf der Startseite.',
    order: 'Zwei Chats suchst du jeden Morgen. Heftest du sie ganz oben an?',
    done: 'Alle drei hängen auf der Startseite. Das Protokoll vom Vorjahr bleibt, wo es ist.',
    type: 'mark', data: {
      q: 'Hefte die drei Dinge an, die du jeden Tag brauchst',
      mode: 'gelb',
      text: 'Du öffnest täglich den [[Wochenplan]], die [[Kundenliste]] und den [[Umsatzbericht]]. Das Protokoll vom Vorjahr und die alte Parkplatzliste schaust du nie an.' } },

  { id: 'halle-snippets', name: 'Fertige Textbausteine einsetzen', status: 'da',
    line: 'Texte, die du ständig brauchst, liegen als Bausteine bereit, damit du sie nicht jedes Mal neu tippst.',
    order: 'Den Weg zu uns tippst du jedes Mal neu. Machst du einen Textbaustein daraus?',
    done: 'Einmal geschrieben, immer zur Hand. Claras Tastatur kann abkühlen.',
    type: 'link', data: {
      q: 'Setz in jeder Lage den passenden Textbaustein ein',
      pairs: [
        ['Gast sucht den Weg', 'Baustein „Anfahrt“'],
        ['Neue Kollegin startet', 'Baustein „Willkommen“'],
        ['Lieferung kommt später', 'Baustein „Verspätung“'],
        ['Paul fährt in Urlaub', 'Baustein „Abwesenheit“'],
      ] } },

  { id: 'halle-voice-profile', name: 'Hörtest: So spricht die KI mit dir', status: 'plan',
    line: 'Bei einem Hörtest soll jeder aussuchen, mit welcher Stimme und in welcher Art die KI mit ihm spricht.',
    order: 'Die KI braucht noch eine Stimme für dich: tief, ruhig und per Du. Hörst du kurz hinein?',
    done: 'Stimme „Kamin“ ist als Favorit gespeichert. Der Montag klingt jetzt milder.',
    type: 'judge', data: {
      q: 'Hörtest: Du magst es tief, ruhig und per Du. Welche Stimme passt?',
      yes: 'Speichern', no: 'Weiterhören',
      cases: [
        { t: 'Stimme „Wecker“', d: 'Hell und hastig: „Morgen! Na, hast du gut geschlafen?“', ok: false, why: 'Per Du, aber weder tief noch ruhig.' },
        { t: 'Stimme „Notar“', d: 'Tief und ruhig: „Guten Morgen. Haben Sie gut geschlafen?“', ok: false, why: 'Fast. Leider siezt sie dich.' },
        { t: 'Stimme „Kamin“', d: 'Tief und ruhig: „Guten Morgen. Lass dir Zeit.“', ok: true, why: 'Tief, ruhig und per Du.' },
        { t: 'Stimme „Eilbote“', d: 'Tief, aber im Eiltempo: „Hast du kurz? Nein? Dann los!“', ok: false, why: 'Tief und per Du, nur eben nicht ruhig.' },
      ] } },

  { id: 'halle-voice-tempo', name: 'Sprechtempo der KI einstellen', status: 'plan',
    line: 'Spricht die KI zu langsam oder zu schnell, soll sich ihr Tempo live von halb bis doppelt so schnell regeln lassen.',
    order: 'Die KI liest dir das alte Protokoll in aller Ruhe vor. Stellst du das Tempo passend ein?',
    done: 'Bekanntes doppelt so schnell, neue Zahlen schön langsam. So bleibt man dran.',
    type: 'mix', data: {
      q: 'Stell für jede Lage das passende Sprechtempo ein',
      sliders: [
        { n: 'Altes Protokoll', lo: 76, hi: 94, start: 12, low: 'zum Einschlafen', high: 'Eichhörnchen' },
        { n: 'Normales Gespräch', lo: 40, hi: 58, start: 90, low: 'zäh wie Teer', high: 'Auktionator' },
        { n: 'Neue Zahlen', lo: 12, hi: 30, start: 70, low: 'steht fast still', high: 'zu schnell' },
      ] } },
]);
