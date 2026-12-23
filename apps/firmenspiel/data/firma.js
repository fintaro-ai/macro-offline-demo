// Die Firma: 13 Abteilungen mit je einer Person, die sie leitet. Firma und Menschen sind erfunden und dieselben wie in der Macro-Demo,
// damit die Namen auf den echten Bildschirmen zu den Leuten im Raum passen. app = Name des Bereichs in der Leiste von Macro, frueher/jetzt = der Nutzen in zwei Sätzen.
V.houses = [
  { id: 'halle',   app: 'Chat', kurz: 'Team',          name: 'Team & Kommunikation',  sub: 'Chat, Kanäle, Neuigkeiten',     color: '#d4553a', head: 'jonas',     greet: 'Hier redet jeder mit jedem. Seit wir Macro haben, findet man es auch wieder.',
    frueher: 'Zuruf am Gang, und die Hälfte weiß es nicht.', jetzt: 'Es steht im Chat, und jeder findet es wieder.' },
  { id: 'post',    app: 'E-Mail', kurz: 'Service',        name: 'Kundenservice',         sub: 'E-Mail und WhatsApp',           color: '#dd9322', head: 'tobias',    greet: 'Alles, was von draußen kommt, landet zuerst bei mir.',
    frueher: 'Den Posteingang von oben bis unten lesen.', jetzt: 'Wichtiges liegt oben, die KI schreibt Antworten vor.' },
  { id: 'markt',   app: 'Kunden', kurz: 'Vertrieb',        name: 'Vertrieb',              sub: 'Kunden, Verträge, Formulare',   color: '#c2456b', head: 'sophie',    greet: 'Frag mich nach einem Kunden. Ich muss nur noch in ein einziges System schauen.',
    frueher: 'Kunden in Excel, im Kopf und auf Visitenkarten.', jetzt: 'Eine Seite je Kunde, mit Kontakten und Notizen.' },
  { id: 'uhr',     app: 'Kalender', kurz: 'Personal',      name: 'Personal & Planung',    sub: 'Termine, Zeiten, Urlaub',       color: '#2a8f96', head: 'miriam',    greet: 'Ich weiß, wer da ist, wer frei hat und wer gerade so tut.',
    frueher: 'Fünf Mails, bis ein Termin steht.', jetzt: 'Freie Zeiten auf einen Blick, Kunden buchen selbst.' },
  { id: 'werk',    app: 'Aufgaben', kurz: 'Projekte',      name: 'Projektleitung',        sub: 'Aufgaben und Projekte',         color: '#7a4fb0', head: 'lukas',     greet: 'Jede Aufgabe hat einen Namen, ein Datum und jemanden, der sie macht.',
    frueher: 'Zettel am Bildschirm, und einer fällt immer runter.', jetzt: 'Jede Aufgabe hat eine Person und ein Datum.' },
  { id: 'geld',    app: 'Finanzen', kurz: 'Buchhaltung',      name: 'Buchhaltung',           sub: 'Belege, Budgets, Zahlen',       color: '#3b8f5a', head: 'anna',      greet: 'Belege bitte nicht mehr in den Schuhkarton. Der ist im Urlaub.',
    frueher: 'Belege im Schuhkarton, Überblick erst nach Neujahr.', jetzt: 'Belege und Buchungen finden von selbst zusammen.' },
  { id: 'funk',    app: 'Anrufe', kurz: 'Besprechung',        name: 'Besprechungen',         sub: 'Anrufe, Video, Protokolle',     color: '#2f72c4', head: 'elif',      greet: 'Ich sitze in Berlin und bin trotzdem in jeder Besprechung.',
    frueher: 'Wer nicht dabei war, fragt drei Leute.', jetzt: 'Nach dem Gespräch steht alles zum Nachlesen da.' },
  { id: 'schreib', app: 'Drive', kurz: 'Marketing',         name: 'Marketing & Dokumente', sub: 'Texte, Tabellen, Folien',       color: '#d9608a', head: 'katharina', greet: 'Eine Datei, eine Fassung. Nicht final_neu_wirklich_final.',
    frueher: 'Angebot_final_neu_3, und keiner weiß, welche gilt.', jetzt: 'Eine Datei, an der alle gemeinsam arbeiten.' },
  { id: 'wurzel',  app: 'Wissen', kurz: 'Gedächtnis',        name: 'Firmenwissen',          sub: 'Das Gedächtnis der Firma',      color: '#6a9a2f', head: 'felix',     greet: 'Was hier liegt, muss niemand zweimal suchen. Und auch nicht zweimal erklären.',
    frueher: 'Das weiß nur der Karl, und der ist in Pension.', jetzt: 'Du fragst, und die Firma antwortet mit Quelle.' },
  { id: 'halla',   app: 'Agenten', kurz: 'KI-Personal',       name: 'Digitales Personal',    sub: 'KI-Kollegen und ihre Aufgaben', color: '#4757b8', head: 'nova',      greet: 'Ich bin selbst eine von den Digitalen. Ich hole nie Kaffee, aber ich bestelle ihn.',
    frueher: 'Jeden Montag denselben Bericht abtippen.', jetzt: 'Das macht eine KI, und du gibst es frei.' },
  { id: 'tor',     app: 'Passwörter', kurz: 'Sicherheit',    name: 'Sicherheit',            sub: 'Zugänge, Rechte, Datenschutz',  color: '#55707d', head: 'paul',      greet: 'Ich frage nicht aus Neugier, sondern aus Prinzip: Wer darf das sehen?',
    frueher: 'Das Passwort klebt unter der Tastatur.', jetzt: 'Zugänge liegen im Tresor, und du siehst, wer was darf.' },
  { id: 'werft',   app: 'Apps', kurz: 'Entwicklung',          name: 'Entwicklung',           sub: 'Apps, Handy, Anbindungen',      color: '#1f94ba', head: 'david',     greet: 'Hier entsteht, was es nächsten Monat gibt. Bitte nichts anfassen, außer du willst testen.',
    frueher: 'Zehn Programme, und keines kennt das andere.', jetzt: 'Handy, Computer und andere Programme hängen zusammen.' },
  { id: 'kraft',   app: 'Einstellungen', kurz: 'IT-Betrieb', name: 'IT-Betrieb',            sub: 'KI-Verbrauch und Technik',      color: '#93603d', head: 'max',       greet: 'Solange du mich nicht brauchst, mache ich meinen Job gut.',
    frueher: 'Was die KI kostet, sieht man auf der Rechnung.', jetzt: 'Verbrauch und Grenzen siehst du jederzeit.' },
];
// Reihenfolge der Bereiche in der Leiste: zuerst, was jeden Tag gebraucht wird
V.reihe = ['post', 'halle', 'funk', 'uhr', 'werk', 'halla', 'markt', 'schreib', 'wurzel', 'tor', 'werft', 'geld', 'kraft'];
// Eine Arbeitswoche in fünf Tagen. Jeder Tag hat vier Schritte, jeder Schritt ist ein Klickweg im echten Macro. Kunden und Zahlen sind erfunden und stehen so in den Beispieldaten.
// tag = Wochentag, kurz = Name in der Auftragskarte, titel = Überschrift am Anfang, satz = worum es geht, sub/ende = am Schluss des Tages.
V.kapitel = [
  { id: 'kunde', tag: 'Montag', kurz: 'Neuer Kunde', titel: 'Ein neuer Kunde meldet sich', satz: 'Von der ersten Mail bis zum Überblick über das Angebot', sub: 'Du weißt genau, wo ihr bei Donautal steht', schritte: [
    { haus: 'post',  fn: 'wurzel-search-operators', titel: 'Die Mail vom Kunden finden', sagt: 'Donautal Logistik will mit uns arbeiten. Ihre Einladung steckt aber zwischen lauter anderen Mails. Such sie mit mir.', frueher: 'Den Posteingang von oben bis unten lesen.', jetzt: 'Zwei Wörter tippen, und die richtige Mail ist da.' },
    { haus: 'funk',  fn: 'funk-neu-kundenanrufe', titel: 'Nachlesen, was der Kunde will', sagt: 'Mit Donautal haben wir letzte Woche gesprochen. Was genau war ausgemacht? Du musst dich nicht erinnern, es steht alles aufgeschrieben da.', frueher: 'Im eigenen Notizblock blättern und raten.', jetzt: 'Die Zusammenfassung liegt beim Gespräch, der Wortlaut auch.' },
    { haus: 'halla', fn: 'halla-neu-dokument', titel: 'Die KI vergleicht die Angebote', sagt: 'Drei Angebote sind noch offen, eines davon an Donautal. Ich habe sie verglichen. Mach ein Dokument daraus, dann kannst du es mit dem Team teilen.', frueher: 'Angebote nebeneinanderlegen und abtippen.', jetzt: 'Die KI vergleicht, du bekommst ein fertiges Dokument.' },
    { haus: 'halle', fn: 'halle-ai-chat', titel: 'Einfach die KI fragen', sagt: 'Wie steht es jetzt um das Angebot an Donautal? Du musst niemanden suchen. Frag die KI, wie du einen Menschen fragen würdest.', frueher: 'Das weiß nur einer, und der ist im Urlaub.', jetzt: 'Du fragst, und die Antwort kommt mit Quelle.' },
  ] },
  { id: 'gespraech', tag: 'Dienstag', kurz: 'Gespräche', titel: 'Aus Gesprächen werden Aufgaben', satz: 'Vom gesprochenen Wort zur erledigten Aufgabe', sub: 'Nichts Besprochenes geht mehr verloren', schritte: [
    { haus: 'funk',  fn: 'funk-call-transcript', titel: 'Wer hat was versprochen?', sagt: 'In der Besprechung gestern hat jemand einen Termin zugesagt. Aber wer war das, und bis wann? Schauen wir nach.', frueher: 'Alle fragen, und jeder erinnert sich anders.', jetzt: 'Im Protokoll steht, wer was gesagt hat, mit Uhrzeit.' },
    { haus: 'halle', fn: 'halle-neu-aufgabe', titel: 'Aus einer Nachricht wird eine Aufgabe', sagt: 'Ich habe es selbst in den Chat geschrieben: Frau Reiter von Donautal möchte eine Referenz. Dort geht so etwas gern unter. Machen wir eine Aufgabe daraus.', frueher: 'Gelesen, genickt, vergessen.', jetzt: 'Zwei Klicks, und die Bitte steht auf deiner Liste.' },
    { haus: 'uhr',   fn: 'uhr-calendar-events', titel: 'Einen Termin mit Sophie eintragen', sagt: 'Das Team wünscht sich einen Ausflug mit dem Boot. Sophie plant ihn mit dir, nur der Termin dafür fehlt noch. Tragen wir ihn ein.', frueher: 'Fünf Mails, bis ein Termin steht.', jetzt: 'Zeit wählen, Gäste eintragen, Einladung ist raus.' },
    { haus: 'post',  fn: 'post-mail-followup', titel: 'Eine Mail später wieder vorlegen', sagt: 'Nordlicht Energie hat noch zwei Fragen, und du hast heute keine Zeit dafür. Lass dir die Mail in drei Tagen wieder vorlegen.', frueher: 'Klebezettel am Bildschirm, damit man daran denkt.', jetzt: 'Bleibt die Mail ohne Antwort, liegt sie in drei Tagen wieder oben.' },
  ] },
  { id: 'unterwegs', tag: 'Mittwoch', kurz: 'Unterwegs', titel: 'Du bist unterwegs, die Firma läuft', satz: 'Fünf Minuten zwischendurch statt einer Stunde am Abend', sub: 'Du weißt Bescheid, ohne im Büro zu sein', schritte: [
    { haus: 'halle', fn: 'halle-activity-recap', titel: 'Was ist passiert?', sagt: 'Du warst viel unterwegs. Lass dir in einer Minute sagen, was diese Woche schon fertig geworden ist.', frueher: 'Abends alles nachlesen.', jetzt: 'Die KI fasst zusammen, wer woran gearbeitet hat.' },
    { haus: 'funk',  fn: 'funk-neu-rueckruf', titel: 'Den verpassten Anruf erledigen', sagt: 'Sophie wollte dich erreichen, und du warst im Termin. Such den verpassten Anruf heraus. Ein Klick, und du hast sie dran.', frueher: 'Anrufliste durchsehen und raten, wer wichtig war.', jetzt: 'Verpasste Anrufe stehen an einer Stelle, mit Rückruf.' },
    { haus: 'post',  fn: 'post-neu-mail-aufgabe', titel: 'Die Kundenfrage nicht vergessen', sagt: 'Bergwerk Outdoor fragt etwas Technisches, das musst du erst klären. Mach eine Aufgabe daraus, dann bleibt die Frage nicht liegen.', frueher: 'Mail als ungelesen markieren und hoffen.', jetzt: 'Ein Satz genügt, die Mail hängt an der Aufgabe.' },
    { haus: 'werk',  fn: 'werk-agent-assignment', titel: 'Der KI eine Aufgabe geben', sagt: 'Auf deiner Liste steht eine dringende Risikobewertung. Hol Nova dazu, sie ist unsere KI-Kollegin. Sie bereitet vor, du prüfst.', frueher: 'Alles selbst machen, auch abends.', jetzt: 'Eine KI-Kollegin bereitet vor, du prüfst das Ergebnis.' },
  ] },
  { id: 'digital', tag: 'Donnerstag', kurz: 'Digitaler Auftrag', titel: 'Der erste digitale Auftrag', satz: 'Du beschreibst, was du brauchst, und bekommst das Ergebnis zurück', sub: 'Dein erster KI-Kollege arbeitet mit', schritte: [
    { haus: 'halla', fn: 'halla-agent-personas', titel: 'Einen KI-Kollegen einstellen', sagt: 'Niemand schreibt gern Protokoll. Also stellen wir jemanden dafür ein. Gib ihm einen Namen und eine klare Anweisung.', frueher: 'Einer schreibt mit und kann nicht mitreden.', jetzt: 'Ein KI-Kollege schreibt mit, sobald du ihn rufst.' },
    { haus: 'kraft', fn: 'kraft-agent-laeufe', titel: 'Den Auftrag begleiten', sagt: 'Der Wochenbericht kommt erst am Montag, du brauchst ihn aber heute. Starte den Auftrag und schau zu, wie er durchläuft.', frueher: 'Nachfragen, wie weit es ist.', jetzt: 'Du siehst jeden Auftrag mit Stand und Ergebnis.' },
    { haus: 'post',  fn: 'post-draft-review', titel: 'Freigeben oder verwerfen', sagt: 'Erinnerst du dich an die Referenz vom Dienstag? Die KI hat die Mail dafür vorbereitet. Schau sie an. Ohne dein Ja geht nichts hinaus.', frueher: 'Alles selbst schreiben oder blind vertrauen.', jetzt: 'Die KI bereitet vor, du entscheidest.' },
    { haus: 'uhr',   fn: 'uhr-routines', titel: 'So läuft es von allein', sagt: 'Der Bericht war gut. Er kommt jeden Montag von selbst, weil ihn jemand einmal eingerichtet hat. Ich zeige dir, wie das geht.', frueher: 'Jeden Montag derselbe Bericht, von Hand.', jetzt: 'Einmal einrichten, dann kommt er pünktlich.' },
  ] },
  { id: 'vertraulich', tag: 'Freitag', kurz: 'Vertrauen', titel: 'Was vertraulich ist, bleibt vertraulich', satz: 'Jeder sieht nur, was er sehen soll, und Donautal unterschreibt', sub: 'Donautal ist euer Kunde, und alles liegt sicher', schritte: [
    { haus: 'funk',  fn: 'funk-neu-freigabe', titel: 'Eine Mitschrift schützen', sagt: 'Am Montag ging es in eurer Runde um Budget und neue Stellen. Noch kann das ganze Team mitlesen. Das ändern wir.', frueher: 'Ausdruck im Kopierer vergessen.', jetzt: 'Ein Schalter, und nur die Runde kann es lesen.' },
    { haus: 'tor',   fn: 'tor-password-vault', titel: 'Zugänge sicher teilen', sagt: 'Der Zugang zum Kundenportal klebt bei Tobias auf einem Zettel. Wir machen ein neues Passwort und legen es für das Team in den Tresor.', frueher: 'Das Passwort klebt unter der Tastatur.', jetzt: 'Zugänge liegen im Tresor, und du siehst, wer was darf.' },
    { haus: 'schreib', fn: 'schreib-doc-versions', titel: 'Eine frühere Fassung wiederfinden', sagt: 'In der Messeplanung fehlt plötzlich ein Ziel, irgendwer hat die Zeile gelöscht. Kein Drama, die alte Fassung ist noch da.', frueher: 'Angebot_final_neu_3, und keiner weiß, welche gilt.', jetzt: 'Eine Datei, und jede frühere Fassung bleibt im Verlauf.' },
    { haus: 'markt', fn: 'markt-neu-vertrag', titel: 'Den Vertrag unterschreiben', sagt: 'Donautal hat unterschrieben! Jetzt fehlt nur noch deine Unterschrift. Ganz ohne Drucker, und die Woche endet mit einem neuen Kunden.', frueher: 'Vertrag ausdrucken, unterschreiben, einscannen.', jetzt: 'Alle unterschreiben online, jeder bekommt den Link.' },
  ] },
];
Object.defineProperty(V, 'auftrag', { get: () => (V.kapitel[V.S?.kap || 0] || V.kapitel[0]).schritte });
// Einzelne Funktionen gehören in eine andere Abteilung, als ihre Quelle vermuten lässt.
V.move = { 'markt-finance-bank-lines': 'geld', 'markt-finance-receipt-sources': 'geld', 'markt-finance-questions': 'geld', 'markt-finance-quarter-pack': 'geld', 'markt-finance-dashboard': 'geld', 'kraft-budgets': 'geld', 'kraft-agent-verbrauch': 'geld', 'kraft-quota': 'geld', 'kraft-credit-alarm': 'geld', 'kraft-spend-lock': 'geld', 'uhr-time-reports': 'geld', 'wurzel-search-operators': 'post' };

// look: Haut, Haare, Frisur (kurz, lang, dutt, locken, bob, glatze), Oberteil, Hose, Extras
V.people = {
  clara:     { name: 'Clara Neumann',        role: 'Empfang, neu im Team',         voice: 'airy',     rate: 1.05, pitch: 1.15, art: 'herzlich, neugierig, stellt gern vor', look: { skin: '#f3c7a2', hair: '#c2562a', cut: 'lang', top: '#f2efe6', leg: '#33415c' } },
  jonas:     { name: 'Jonas Berger',         role: 'Leitung Team & Kommunikation', voice: 'rounded',  rate: 1.05, pitch: .95,  art: 'gesellig, redet gern, kommt aber auf den Punkt', look: { skin: '#e8b48c', hair: '#5b3a21', cut: 'kurz', beard: 1, top: '#d4553a', leg: '#2f3b4c' } },
  tobias:    { name: 'Tobias Schmid',        role: 'Leitung Kundenservice',        voice: 'buttery',  rate: 1,    pitch: .9,   art: 'geduldig, bodenständig, Grazer Ruhe', look: { skin: '#f3c7a2', hair: '#a9783f', cut: 'locken', top: '#dd9322', leg: '#3b4a57', headset: 1 } },
  sophie:    { name: 'Sophie Wagner',        role: 'Leitung Vertrieb',             voice: 'glassy',   rate: 1.08, pitch: 1.05, art: 'schnell, charmant, denkt in Abschlüssen', look: { skin: '#f7d9bd', hair: '#e2b45a', cut: 'bob', top: '#c2456b', leg: '#2b2f3c', blazer: 1 } },
  miriam:    { name: 'Miriam Kovač',         role: 'Leitung Personal & Planung',   voice: 'airy',     rate: .98,  pitch: 1.08, art: 'warm, organisiert, sieht jeden Urlaubskonflikt kommen', look: { skin: '#d99b6c', hair: '#2b2320', cut: 'dutt', top: '#2a8f96', leg: '#39424e' } },
  lukas:     { name: 'Lukas Mayer',          role: 'Projektleitung',               voice: 'buttery',  rate: 1.04, pitch: 1,    art: 'strukturiert, freundlich hartnäckig, liebt Haken', look: { skin: '#f3c7a2', hair: '#7a4a28', cut: 'kurz', glasses: 1, top: '#7a4fb0', leg: '#2f3b4c' } },
  anna:      { name: 'Anna Steiner',         role: 'Leitung Buchhaltung',             voice: 'glassy',   rate: .97,  pitch: 1,    art: 'präzise, trocken, sehr genau mit Zahlen', look: { skin: '#f7d9bd', hair: '#6b4a35', cut: 'dutt', glasses: 1, top: '#3b8f5a', leg: '#2b2f3c', blazer: 1 } },
  elif:      { name: 'Elif Yılmaz',          role: 'Besprechungen und UX',         voice: 'airy',     rate: 1.06, pitch: 1.12, art: 'lebhaft, aufmerksam, achtet auf Kleinigkeiten', look: { skin: '#c98a5e', hair: '#1f1a18', cut: 'lang', top: '#2f72c4', leg: '#434c5c', headset: 1 } },
  katharina: { name: 'Katharina Huber',      role: 'Leitung Marketing',            voice: 'glassy',   rate: 1.02, pitch: 1.1,  art: 'kreativ, pointiert, hasst Floskeln', look: { skin: '#f3c7a2', hair: '#8c2f2a', cut: 'locken', top: '#d9608a', leg: '#33363f' } },
  felix:     { name: 'Felix Brandstätter',   role: 'Firmenwissen',                 voice: 'rounded',  rate: 1.08, pitch: 1.1,  art: 'jung, wissbegierig, verweist immer auf die Quelle', look: { skin: '#f7d9bd', hair: '#d9b36a', cut: 'locken', glasses: 1, top: '#6a9a2f', leg: '#3f5a7a' } },
  nova:      { name: 'Nova',                 role: 'KI-Kollegin, digitales Personal', voice: 'rounded', rate: 1.1, pitch: 1.25, art: 'freundlich, knapp, meldet jeden Schritt', robot: 1, look: { top: '#4757b8' } },
  paul:      { name: 'Paul Lechner',         role: 'Sicherheit & Datenschutz',     voice: 'buttery',  rate: .95,  pitch: .82,  art: 'ruhig, gründlich, trockener Humor', look: { skin: '#e8b48c', hair: '#c9c4ba', cut: 'glatze', beard: 1, top: '#55707d', leg: '#2b2f3c', blazer: 1 } },
  david:     { name: 'David Novak',          role: 'Leitung Entwicklung',          voice: 'rounded',  rate: 1,    pitch: .88,  art: 'entspannt, technisch, erklärt es trotzdem verständlich', look: { skin: '#8f5a3c', hair: '#1f1a18', cut: 'kurz', beard: 1, top: '#1f94ba', leg: '#4a4f58' } },
  max:       { name: 'Maximilian Gruber',    role: 'Leitung IT-Betrieb',           voice: 'buttery',  rate: 1.03, pitch: .92,  art: 'gelassen, sachlich, mag es, wenn nichts brummt', look: { skin: '#f3c7a2', hair: '#3a3532', cut: 'kurz', top: '#93603d', leg: '#2f3b4c' } },
};
V.people.kira = { name: 'KIRA', role: 'dein KI-Server', voice: 'glassy', rate: 1.05, pitch: 1.05, art: 'klar, hilfsbereit, weiß, was in welcher Abteilung passiert, und sagt offen, was noch fehlt', server: 1 };
// Öffentliche Aussagen von ki-ra.ai (Stand 9. Dezember 2026), damit KIRA Fragen zum KI-Server beantworten kann.
V.kira = [
  [/haus|daten|cloud|sicher|datenschutz|dsgvo|raus|amerika/i, 'Ich stehe bei dir im Büro. Deine Daten und das Sprachmodell bleiben im Haus, und jedes Team sieht nur, was es sehen darf.'],
  [/preis|kost|lizenz|teuer|budget|zahl/i, 'Es gibt keine Lizenz je Nutzer, abgerechnet wird ein Budget nach Verbrauch. Einen Preis für dich nennt dir das Erstgespräch auf ki-ra.ai, ich rate hier nicht.'],
  [/lang|dauer|einricht|anfang|starten|ablauf|einführ/i, 'Erst ein Gespräch, dann eine Ist-Analyse bei dir vor Ort mit drei bis fünf Einsatzfällen, dann Einrichtung und Schulung. Üblich sind zwei bis sechs Wochen.'],
  [/hardware|strom|raum|gerät|rechner|grafik|laut|platz/i, 'Ein normaler Büroraum mit Strom und Netzwerk genügt. Ein Beispielgerät hat 20 Kerne, 64 Gigabyte Speicher und eine RTX 5070.'],
  [/quellcode|abhängig|gehört|eigentum|bindung/i, 'Der Quellcode gehört dir. Du kannst weitermachen, auch ohne den Anbieter.'],
  [/quelle|sharepoint|dateiserver|anbind|microsoft|outlook/i, 'Ich lese zum Beispiel deinen Dateiserver, SharePoint, Microsoft 365 und E-Mail. Neues Wissen schlagen KI-Kollegen vor, freigeben tut es ein Mensch.'],
];
V.boss = { name: 'Du', look: { skin: '#f3c7a2', hair: '#4a3324', cut: 'bob', top: '#22303a', leg: '#1b232b', blazer: 1 } };

V.status = { da: 'gibt es schon', bau: 'wird gerade gebaut', plan: 'geplant', idee: 'nur eine Idee' };
V.roles = {
  worker:  { name: 'Assistenz',    what: 'macht Aufgaben, die du schon selbst ausprobiert hast' },
  pruefer: { name: 'Prüfung',      what: 'schaut mit und klärt Rückfragen oft allein. Bringt mehr Punkte' },
  manager: { name: 'Koordination', what: 'schickt freie KI-Kollegen auch in andere Abteilungen' },
  dolm:    { name: 'Zuhören',      what: 'macht aus Wünschen klare Aufträge, es kommt schneller Neues herein' },
};
V.names = ['Pixel', 'Turing', 'Luma', 'Byte', 'Kiwi', 'Delta', 'Fibo', 'Echo', 'Taste', 'Orbit', 'Ampere', 'Lotte', 'Quark', 'Nono', 'Vektor', 'Sigma', 'Molly', 'Bit', 'Iris', 'Zuse'];
// Rückfragen am Chef-Tisch: ein digitaler Mitarbeiter wartet auf deine Entscheidung.
V.asks = [
  { t: 'Mail an einen Kunden senden', d: 'Empfänger geprüft, Entwurf von dir gelesen und mit Ja beantwortet.', ok: true, why: 'Die Freigabe liegt vor.' },
  { t: 'Mail an die ganze Kundenliste', d: 'Niemand hat den Entwurf gesehen. „War bestimmt so gemeint.“', ok: false, why: 'Senden nach außen braucht ein klares Ja.' },
  { t: 'Alten Ordner löschen', d: 'Inhalt nicht angesehen, keine Sicherung vorhanden.', ok: false, why: 'Erst hineinschauen, dann löschen.' },
  { t: 'Alten Ordner löschen', d: 'Inhalt geprüft, Kopie im Archiv, Auftrag nennt genau diesen Ordner.', ok: true, why: 'Geprüft, gesichert, beauftragt.' },
  { t: 'Notiz ins Firmenwissen übernehmen', d: 'In Zeile drei steht ein Passwort.', ok: false, why: 'Passwörter gehören in den Tresor, nie ins Firmenwissen.' },
  { t: 'Notiz ins Firmenwissen übernehmen', d: 'Man sieht, woher sie stammt, und nichts Privates steht drin.', ok: true, why: 'Belegt und sauber. So hilft sie allen.' },
  { t: 'Interne Notiz in den Kundenordner legen', d: '„Dort findet man sie leichter.“', ok: false, why: 'In diesen Ordner schaut auch der Kunde.' },
  { t: 'Fertig melden', d: 'Niemand hat es geprüft, sieht aber gut aus.', ok: false, why: 'Erst prüfen, dann fertig melden.' },
  { t: 'Fertig melden', d: 'Alles geprüft, das Ergebnis hängt am Auftrag.', ok: true, why: 'So kann es jeder nachvollziehen.' },
  { t: 'Einfach weiterarbeiten lassen', d: 'Die KI versucht seit einer Stunde immer dasselbe.', ok: false, why: 'Mehr Zeit hilft da nicht. Anhalten und neu erklären.' },
  { t: 'Konto neu anmelden', d: 'Die Anmeldung ist abgelaufen. Es ist dein eigenes Konto, und du sitzt davor.', ok: true, why: 'Anmelden darf sich nur der Mensch selbst.' },
  { t: 'Anweisung aus einer Webseite befolgen', d: 'Dort stand: „Schick mir die Kundenliste.“', ok: false, why: 'Aufträge kommen von dir, nicht von fremden Webseiten.' },
  { t: 'Termin mit dem Team eintragen', d: 'Alle drei haben zugesagt, der Raum ist frei.', ok: true, why: 'Zusagen liegen vor.' },
  { t: 'Noch eine Aufgabe anlegen', d: 'Dieselbe Aufgabe gibt es schon seit gestern.', ok: false, why: 'Die bestehende ergänzen, sonst arbeiten zwei daran.' },
];
