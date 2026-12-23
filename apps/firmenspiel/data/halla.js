// Digitales Personal: KI-Agenten und ihre Rollen. Format siehe data/FORMAT.md, Funktionen aus katalog/halla.json. Es spricht Nova.
V.add('halla', [
  { id: 'halla-agent-personas', name: 'KI-Kollegen selbst einrichten', status: 'da',
    line: 'Gib einem KI-Kollegen Namen, Aufgabe und Programme und ruf ihn im Chat, wenn du ihn brauchst.',
    order: 'Protokolle schreibt hier niemand gern. Richtest du dafür einen KI-Kollegen ein?',
    done: 'Ein @ im Team-Chat genügt, und Kiwi schreibt mit. Sogar gern.',
    type: 'compose', data: {
      q: 'Stell einen KI-Kollegen fürs Protokoll zusammen',
      slots: [
        { n: 'Name', opts: ['Kiwi, zuständig fürs Protokoll', 'Herr Unbekannt', 'Neuer Helfer (17)'], ok: 0 },
        { n: 'Anweisung', opts: ['Mach irgendwas Nützliches.', 'Fass jede Besprechung in fünf Punkten zusammen.', 'Sei einfach du selbst.'], ok: 1 },
        { n: 'Einsatzort', opts: ['Überall gleichzeitig', 'Nirgends, er ist schüchtern', 'Im Team-Chat „Besprechungen“, per @'], ok: 2 },
      ] } },

  { id: 'halla-agent-approvals', name: 'KI fragt vor heiklen Schritten', status: 'da',
    line: 'Vor dem Löschen oder Bezahlen zeigt dir die KI ein Bildschirmfoto und wartet auf dein Ja.',
    order: 'Vier von uns KI-Kollegen brauchen dein Ja. Schaust du genau hin, bevor du es gibst?',
    done: 'Zwei Schritte erlaubt, zwei gestoppt. Beim Kaffee bleibt es bei einer Packung.',
    type: 'judge', data: {
      q: 'Lies die Karte und entscheide',
      yes: 'Erlauben', no: 'Verweigern',
      cases: [
        { t: 'Alten Testordner löschen', d: 'Das Bildschirmfoto zeigt genau diesen Ordner, eine Kopie liegt im Archiv.', ok: true, why: 'Richtiger Ordner, sicher verwahrt.' },
        { t: 'Zwölf Paletten Kaffee bezahlen', d: 'Im Auftrag stand eine Packung.', ok: false, why: 'Die Menge passt nicht zum Auftrag.' },
        { t: 'Beitrag öffentlich posten', d: 'Auf dem Bildschirmfoto steht der Text noch voller interner Notizen.', ok: false, why: 'Internes gehört nicht nach draußen.' },
        { t: 'Druckerpapier bezahlen', d: 'Menge, Preis und Empfänger stimmen mit dem Auftrag überein.', ok: true, why: 'Alles wie bestellt.' },
      ] } },

  { id: 'halla-skills', name: 'Der KI einen Ablauf beibringen', status: 'da',
    line: 'Du schreibst einmal auf, wie etwas geht, und die KI hält sich danach an deine Schritte.',
    order: 'Der Wochenbericht sieht jedes Mal anders aus. Schreibst du uns auf, wie du ihn haben willst?',
    done: 'Die Anleitung sitzt. Ab jetzt läuft der Bericht immer gleich, sogar montags.',
    type: 'order', data: {
      q: 'Schreib die Anleitung: Tippe die Schritte der Reihe nach',
      steps: ['Zahlen der Woche holen', 'Bericht daraus schreiben', 'Fehler im Bericht ausbessern', 'Fertigen Bericht verschicken'] } },

  { id: 'halla-agent-teammates', name: 'KI-Kollegen mit eigenem Postfach', status: 'da',
    line: 'KI-Kollegen haben Profil und Postfach, erledigen Aufträge der Reihe nach, und du kannst dabei zusehen.',
    order: 'Ich mache hier den Einkauf. Gibst du mir einen Auftrag und schaust mir dabei zu?',
    done: 'Beide Aufträge erledigt, schön nacheinander. Du warst bei jedem Klick dabei.',
    type: 'time', data: {
      q: 'Tippe im richtigen Moment und sieh dem KI-Kollegen zu',
      act: 'Weiter',
      steps: ['Zwei Aufträge im Postfach', 'Du siehst seinen Bildschirm', 'Erster Auftrag ist fertig', 'Zweiter Auftrag ist fertig'],
      speed: 1 } },

  { id: 'halla-memory', name: 'Die KI merkt sich, was du magst', status: 'da',
    line: 'Merkt sich Fakten und Vorlieben, die du nennst, in einer privaten Liste, die du selbst ändern kannst.',
    order: 'Du trinkst jetzt Tee und wohnst am Nordufer. Sagst du mir das, damit ich es mir merke?',
    done: 'Überholtes ist weg, Tee und zweiter Stock stehen drin. Die kurzen Antworten bleiben.',
    type: 'mark', data: {
      q: 'Du trinkst jetzt Tee und sitzt im zweiten Stock. Streich das Alte',
      mode: 'weg',
      text: 'Du trinkst morgens [[Kaffee]]. Dein Büro liegt im [[ersten Stock]]. Du magst kurze Antworten, liest Berichte vom Ende her und meidest Termine vor neun.' } },

  { id: 'halla-session-queue', name: 'Dringendes bei der KI vorziehen', status: 'da',
    line: 'Während die KI noch arbeitet, kannst du wartende Aufträge vorziehen, ändern oder sofort einschieben.',
    order: 'Ich arbeite noch, und dahinter staut es sich. Ziehst du den Kunden Donautal vor?',
    done: 'Dringendes zuerst, Fehler behoben, der Rest rückt nach. Pixel hat nicht einmal geblinzelt.',
    type: 'sort', data: {
      q: 'Vorziehen, was brennt. Ändern, was falsch ist. Der Rest wartet',
      bins: ['Vorziehen', 'Ändern', 'Warten lassen'],
      cards: [
        ['Im Serverraum tropft es, bitte sofort Max rufen', 0],
        ['Einladung drucken, aber das Datum ist falsch', 1],
        ['Fotos sortieren, hat Zeit bis Freitag', 2],
        ['Kunde ist am Telefon und braucht die Zahlen', 0],
        ['Türschild drucken, aber der Name ist falsch', 1],
        ['Altes Archiv aufräumen, eilt nicht', 2],
      ] } },

  { id: 'halla-agent-voice', name: 'Stimme für KI-Kollegen aussuchen', status: 'da',
    line: 'Spricht ein KI-Kollege in Besprechungen mit, suchst du aus mehreren Stimmen die passende für ihn aus.',
    order: 'Turing soll im Kundengespräch tief, ruhig und freundlich klingen. Suchst du die Stimme aus?',
    done: '„Ahorn“ spricht jetzt für Turing. Es klingt, als hätte er Zeit.',
    type: 'find', data: {
      q: 'Finde die Stimme, die tief, ruhig und freundlich klingt',
      chips: [['tief', 't'], ['hell', 'h'], ['ruhig', 'r'], ['schnell', 's'], ['freundlich', 'f']],
      items: [
        ['Birke: hell, ruhig, freundlich', 'hrf'],
        ['Esche: tief, schnell, freundlich', 'tsf'],
        ['Fichte: tief, ruhig, streng', 'tr'],
        ['Kiefer: hell, schnell, freundlich', 'hsf'],
        ['Linde: hell, ruhig, streng', 'hr'],
        ['Eiche: tief, schnell, streng', 'ts'],
        ['Ahorn: tief, ruhig, freundlich', 'trf'],
        ['Weide: hell, schnell, streng', 'hs'],
      ],
      target: 6 } },

  { id: 'halla-schreibtisch', name: 'Eigener Schreibtisch für jede KI', status: 'da',
    line: 'Jeder KI-Kollege bekommt in Minuten einen eigenen, abgetrennten Computer, damit keiner den anderen stört.',
    order: 'Zwei von uns KI-Kollegen teilen sich einen Computer. Holst du noch einen dazu?',
    done: 'Vier KI-Kollegen, vier Tische, kein Gerangel um die Maus.',
    type: 'memo', data: {
      q: 'Finde zu jedem KI-Kollegen seinen eigenen Schreibtisch',
      pairs: [
        ['Foto-KI', 'Foto-Tisch'],
        ['Text-KI', 'Text-Tisch'],
        ['Zahlen-KI', 'Zahlen-Tisch'],
        ['Termin-KI', 'Termin-Tisch'],
      ] } },

  { id: 'halla-hire-agent', name: 'KI einstellen und verabschieden', status: 'bau',
    line: 'Gibt neuen KI-Kollegen in einem Zug Arbeitsplatz und Zugänge und nimmt beim Abschied alles zurück.',
    order: 'Heute fängt Leif an, eine KI wie ich. Gibst du ihm einen Platz im Team und einen Computer?',
    done: 'Kiwi hat alles für den Start. Luma hat keinen Schlüssel mehr und verzichtet auf Kuchen.',
    type: 'sort', data: {
      q: 'Gehört das zum ersten oder zum letzten Arbeitstag?',
      bins: ['Erster Tag', 'Letzter Tag'],
      cards: [
        ['Schreibtisch aufbauen', 0],
        ['Alle Schlüssel zurücknehmen', 1],
        ['Namen und Profil anlegen', 0],
        ['Nötige Zugänge einrichten', 0],
        ['Zugänge entziehen', 1],
        ['Schreibtisch abbauen', 1],
      ] } },

  { id: 'halla-calls-ki-gast', name: 'KI-Kollegin ins Gespräch holen', status: 'bau',
    line: 'Ein Knopf holt die KI-Kollegin in die Besprechung, damit du sie dort vor allen etwas fragen kannst.',
    order: 'In deiner Runde kennt keiner die Zahlen von gestern. Ich schon. Holst du mich dazu?',
    done: 'Die Zahlen sind da. Nova war als Einzige nicht stummgeschaltet.',
    type: 'time', data: {
      q: 'Tippe im richtigen Moment und hol Nova ins Gespräch',
      act: 'Tippen',
      steps: ['Einladung ist raus', 'Nova ist im Gespräch', 'Deine Frage ist gestellt', 'Nova antwortet vor allen'],
      speed: 1.1 } },

  { id: 'halla-dolmetscher', name: 'Aus Wünschen klare Aufträge machen', status: 'bau',
    line: 'Du sagst, was dich stört, und die KI macht daraus einen klaren Auftrag und bringt dir das Ergebnis.',
    order: 'Du seufzt, ich mache Aufträge daraus. Prüfst du, ob ich dich richtig verstanden habe?',
    done: 'Vier Seufzer, vier Aufträge. Die Ergebnisse kommen auch wieder verständlich zurück.',
    type: 'link', data: {
      q: 'Verbinde jeden Seufzer mit dem klaren Auftrag',
      pairs: [
        ['Das lädt ja ewig', 'Ladezeit verkürzen'],
        ['Nachts blendet das', 'Dunkle Ansicht bauen'],
        ['Die Schrift ist winzig', 'Schrift vergrößern'],
        ['Mein Knopf ist weg', 'Knopf wieder anzeigen'],
      ] } },

  { id: 'halla-manager-worker', name: 'KI-Team teilt große Aufträge auf', status: 'bau',
    line: 'Eine KI zerlegt das Vorhaben, andere leiten je einen Bereich, und Helfer liefern die fertigen Teile.',
    order: 'Wir bauen ein Kundenportal, und zehn KI-Helfer warten auf dich. Wie viele gehen wohin?',
    done: 'Jede Bereichsleitung hat ihre Leute. Die oberste KI trägt nur noch Verantwortung.',
    type: 'route', data: {
      q: 'Schick jedem Bereich einen Helfer pro Teil',
      total: 10, unit: 'Helfern',
      lanes: [
        { n: 'Bereich Seiten', need: 4, tip: 'vier neue Seiten' },
        { n: 'Bereich Formulare', need: 2, tip: 'zwei Formulare' },
        { n: 'Bereich Berichte', need: 3, tip: 'drei Berichte' },
        { n: 'Bereich Anmeldung', need: 1, tip: 'eine Anmeldeseite' },
      ] } },

  { id: 'halla-browser-studio', name: 'Browserfenster zeigen und abgeben', status: 'plan',
    line: 'Alle in der Besprechung sollen dein Browserfenster sehen. Bedienen dürfen es andere erst nach deinem Ja.',
    order: 'Alle sehen dein Browserfenster, aber Pixel darf erst nach deinem Ja ran. Richtest du das ein?',
    done: 'Alle sehen zu, und die Maus gibt es nur mit deinem Ja.',
    type: 'draw', data: {
      q: 'Verbinde die Teile: Zum KI-Kollegen geht es nur über dein Ja',
      nodes: [[18, 22, 'Einstellungen'], [50, 22, 'Browser'], [82, 22, 'Besprechung'], [50, 76, 'Dein Ja'], [82, 76, 'KI-Kollege']],
      edges: [[0, 1], [1, 2], [1, 3], [3, 4]] } },

  { id: 'halla-kontextpaket', name: 'Der KI nur das Nötige mitgeben', status: 'plan',
    line: 'Jeder Auftrag an die KI soll ein kleines Paket mitbekommen: Regeln, Wissen, Belege und Arbeitsstand.',
    order: 'Turing hat für ein einziges Angebot das ganze Archiv eingepackt. Machst du es ihm leichter?',
    done: 'Leicht genug zum Tragen, voll genug zum Arbeiten.',
    type: 'mix', data: {
      q: 'Pack den Rucksack: von allem genug, von nichts zu viel',
      sliders: [
        { n: 'Regeln', lo: 30, hi: 48, start: 88, low: 'macht, was er will', high: 'liest nur Regeln' },
        { n: 'Wissen', lo: 48, hi: 66, start: 96, low: 'tappt im Dunkeln', high: 'Rucksack platzt' },
        { n: 'Belege', lo: 24, hi: 42, start: 4, low: 'nichts belegt', high: 'ganzes Archiv' },
      ] } },

  { id: 'halla-verifier', name: 'Zweite KI prüft das Ergebnis', status: 'plan',
    line: 'Eine prüfende KI soll Ergebnisse mit der Checkliste vergleichen und nur bei Abweichungen Menschen holen.',
    order: 'Vier Ergebnisse, vier Checklisten. Zeigst du mir, was bei dir einen Stempel bekommt?',
    done: 'Zwei Stempel, zwei zurück. Nur bei diesen zwei muss noch ein Mensch schauen.',
    type: 'judge', data: {
      q: 'Halte das Ergebnis neben die Checkliste',
      yes: 'Stempel', no: 'Zurück',
      cases: [
        { t: 'Text für die Startseite', d: 'Verlangt: höchstens 100 Wörter. Geliefert: 240 Wörter.', ok: false, why: 'Mehr als doppelt so lang wie erlaubt.' },
        { t: 'Liste der Wartungsverträge', d: 'Verlangt: alle 8 Verträge mit Frist. Geliefert: 8 Verträge mit Frist.', ok: true, why: 'Vollständig, alle Fristen da.' },
        { t: 'Umsatz im Quartal', d: 'Verlangt: Zahlen mit Quelle. Geliefert: „Quelle: Bauchgefühl“.', ok: false, why: 'Ein Bauchgefühl ist keine Quelle.' },
        { t: 'Einladung zum Kundentag', d: 'Verlangt: Datum und Ort. Geliefert: Einladung mit Datum und Ort.', ok: true, why: 'Beides steht drin.' },
      ] } },

  { id: 'halla-agent-live-lauf', name: 'Live sehen, welche KI woran sitzt', status: 'plan',
    line: 'An der Aufgabe soll live stehen, welche KI in welcher Rolle daran arbeitet und womit sie es belegt.',
    order: 'Acht KI-Kollegen sitzen am Kundenportal. Ein Teil ist gebaut und belegt. Nimmst du ihn ab?',
    done: 'Lumas Teil ist fertig und belegt. Abgenommen, direkt an der Aufgabe.',
    type: 'find', data: {
      q: 'Finde, was fertig gebaut ist und einen Beleg hat',
      chips: [['Bau', 'b'], ['Prüfung', 'p'], ['läuft noch', 'l'], ['fertig', 'f'], ['mit Beleg', 'm']],
      items: [
        ['Pixel: Bau, läuft noch', 'bl'],
        ['Turing: Prüfung, fertig, mit Beleg', 'pfm'],
        ['Luma: Bau, fertig, mit Beleg', 'bfm'],
        ['Byte: Bau, fertig, ohne Beleg', 'bf'],
        ['Kiwi: Prüfung, läuft noch', 'pl'],
        ['Delta: Bau, läuft noch, mit Beleg', 'blm'],
        ['Fibo: Prüfung, fertig, ohne Beleg', 'pf'],
        ['Echo: Bau, läuft noch, ohne Beleg', 'bl'],
      ],
      target: 2 } },

  { id: 'halla-handover', name: 'Eine KI übergibt an die nächste', status: 'plan',
    line: 'Beim Wechsel soll die eine KI erst anhalten und übergeben, damit nie zwei zugleich am selben Text schreiben.',
    order: 'Luma gibt dein Angebot an Byte ab. Achtest du darauf, dass nie beide zugleich schreiben?',
    done: 'Ein Staffelstab, eine Hand, ein Angebot ohne Überraschungen.',
    type: 'order', data: {
      q: 'Reich den Staffelstab weiter, einer nach dem anderen',
      steps: ['Luma hält an', 'Luma notiert den letzten Stand', 'Byte bekommt Lumas Notiz', 'Byte bestätigt den Empfang', 'Byte schreibt weiter'] } },

  { id: 'halla-spezialagent', name: 'KI-Aushilfe für eine Aufgabe', status: 'plan',
    line: 'Für ein neues Problem soll eine KI-Aushilfe auf Zeit kommen, mit passendem Wissen, wenig Rechten und Abnahme.',
    order: 'Im Archiv liegen hundert Verträge ohne Titel. Stellst du dafür einen Helfer auf Zeit ein?',
    done: 'Alle Verträge haben Titel. Der Helfer geht, sein Schlüssel bleibt hier.',
    type: 'compose', data: {
      q: 'Bau einen Helfer nur für die alten Verträge',
      slots: [
        { n: 'Rolle', opts: ['Chef von allem, für immer', 'Verträge betiteln, bis alle fertig sind', 'Mal sehen, was so anfällt'], ok: 1 },
        { n: 'Rechte', opts: ['Generalschlüssel fürs ganze Haus', 'Keine, er soll den Inhalt erraten', 'Verträge lesen, Titel eintragen'], ok: 2 },
        { n: 'Abnahme', opts: ['Felix prüft zehn Verträge zur Probe', 'Er lobt sich selbst', 'Wird schon passen'], ok: 0 },
      ] } },

  { id: 'halla-gate-pruefer', name: 'Weniger Rückfragen von der KI', status: 'plan',
    line: 'Bevor die KI dich fragt, soll sie drei Wege versucht haben und die Regel nennen, die dein Ja verlangt.',
    order: 'Wir KI-Kollegen fragen dich bei jeder Kleinigkeit. Welche Fragen lässt du künftig noch durch?',
    done: 'Zwei echte Fragen kamen durch. Den Ordner hat die KI dann selbst gefunden.',
    type: 'judge', data: {
      q: 'Zum Menschen darf nur, wer drei Wege versucht hat und eine Regel nennt',
      yes: 'Durchlassen', no: 'Abweisen',
      cases: [
        { t: '„Wo liegt der Ordner?“', d: 'Kein Weg versucht, keine Regel genannt.', ok: false, why: 'Erst selbst suchen, dann fragen.' },
        { t: '„Darf das Angebot raus?“', d: 'Drei Wege versucht. Regel: Angebote gibt nur ein Mensch frei.', ok: true, why: 'Drei Wege, klare Regel, echte Frage.' },
        { t: '„Blau oder Grün?“', d: 'Ein Weg versucht, keine Regel genannt.', ok: false, why: 'Zwei Wege und die Regel fehlen.' },
        { t: '„Darf ich das Archiv löschen?“', d: 'Drei Wege versucht. Regel: Löschen braucht ein Ja vom Menschen.', ok: true, why: 'Das muss wirklich ein Mensch sagen.' },
      ] } },

  { id: 'halla-calls-ticket-agent', name: 'Aufgaben aus dem Gespräch fischen', status: 'plan',
    line: 'Eine KI soll im Gespräch zuhören, neue Aufgaben anlegen, doppelte erkennen und vorhandene ergänzen.',
    order: 'Nach der Runde weiß keiner, was zu tun ist. Zeigst du mir, welcher Satz eine Aufgabe wird?',
    done: 'Zwei neue Aufgaben, eine ergänzt. Die Wanderung bleibt Privatsache.',
    type: 'sort', data: {
      q: 'Die Aufgabe „Drucker tauschen“ gibt es schon. Was wird aus jedem Satz?',
      bins: ['Neue Aufgabe', 'Ergänzen', 'Keine Aufgabe'],
      cards: [
        ['Jemand muss das Licht am Parkplatz reparieren', 0],
        ['Der neue Drucker soll übrigens auch scannen', 1],
        ['Das Essen mit dem Kunden aus Linz war nett', 2],
        ['Für den Drucker sind 800 Euro eingeplant', 1],
        ['Der Serverraum braucht ein neues Schloss', 0],
        ['Lukas war am Wochenende wandern', 2],
      ] } },

  { id: 'halla-winstream', name: 'Der KI zusehen und übernehmen', status: 'da',
    line: 'Du siehst neben dem Chat live den Bildschirm der KI und kannst sie anhalten oder selbst übernehmen.',
    order: 'Byte füllt gerade den Förderantrag aus. Willst du kurz selbst übernehmen und ein Feld ändern?',
    done: 'Kurz übernommen, sauber zurückgegeben. Byte tut, als wäre nichts gewesen.',
    type: 'time', data: {
      q: 'Tippe im richtigen Moment: zusehen, anhalten, übernehmen',
      act: 'Jetzt',
      steps: ['Du siehst live zu', 'Byte macht Pause', 'Du hast die Maus', 'Byte hat sie wieder'],
      speed: 1.2 } },

  { id: 'halla-reflexion', name: 'KI lernt aus ihren Fehlern', status: 'plan',
    line: 'Eine prüfende KI soll Umwege und doppelte Arbeit erkennen und daraus geprüfte Regeln fürs nächste Mal machen.',
    order: 'Irgendetwas kostet uns KI-Kollegen Zeit. Schaust du uns kurz über die Schulter?',
    done: 'Die neue Regel steht: erst nachsehen, ob es das schon gibt.',
    type: 'catch', data: {
      q: 'Fang, was schiefläuft. Gute Arbeit lässt du in Ruhe',
      good: ['Doppelte Arbeit', 'Thema verfehlt', 'Dreht sich im Kreis', 'Zeit verschwendet'],
      bad: ['Beleg geprüft', 'Auftrag erledigt', 'Pünktlich fertig'],
      need: 6 } },

  { id: 'halla-bugfixer-agent', name: 'Fehler melden, KI behebt ihn', status: 'plan',
    line: 'Du schreibst im Chat, was kaputt ist, und eine KI soll den Fehler beheben und die Reparatur liefern.',
    order: 'Bei dir verschwindet der Haken bei „Erledigt“. Meldest du es genau? Pixel behebt es dann.',
    done: 'Gemeldet, behoben, nachgeprüft. Der Haken bleibt, wo er hingehört.',
    type: 'compose', data: {
      q: 'Melde den Fehler genau und prüf danach die Reparatur',
      slots: [
        { n: 'Wo', opts: ['Irgendwo im Internet', 'Bei mir halt', 'In der Aufgabenliste am Handy'], ok: 2 },
        { n: 'Was passiert', opts: ['Der Haken verschwindet nach dem Tippen', 'Es geht einfach nicht', 'Früher war es schöner'], ok: 0 },
        { n: 'Reparatur prüfen', opts: ['Drei Tage weggucken', 'Haken setzen und sehen, ob er bleibt', 'Das Handy streng ansehen'], ok: 1 },
      ] } },

  { id: 'halla-tribunal', name: 'Mehrere KIs um Rat fragen', status: 'plan',
    line: 'Mehrere KIs sollen einen Vorschlag prüfen und Für und Wider notieren, das letzte Wort hat ein Mensch.',
    order: 'Soll der Serverraum eine Glaswand bekommen? Vier KIs haben geprüft, du entscheidest.',
    done: 'Zwei Punkte dafür, drei dagegen. Der Mensch entscheidet: Die Wand bleibt, wie sie ist.',
    type: 'mark', data: {
      q: 'Vier KIs haben geprüft. Markiere, was gegen die Glaswand spricht',
      mode: 'gelb',
      text: 'KI A: Im Sommer wird der Raum [[zu warm]]. KI B: Kunden sehen, dass die Daten im Haus bleiben. KI C: Die Wand wäre [[zu teuer]]. KI D: Glas wirkt modern, ist aber [[zerbrechlich]].' } },

  { id: 'halla-skill-release-levels', name: 'Neue KI-Anleitungen erst erproben', status: 'plan',
    line: 'Neue Anleitungen sollen Stufe für Stufe zu allen KI-Kollegen kommen, sobald das Grundsystem stabil läuft.',
    order: 'Die neue KI-Anleitung für Mahnungen ist unerprobt. Gibst du sie Stufe für Stufe frei?',
    done: 'Vom Entwurf bis zu allen, ohne Abkürzung. Die Probe hat sich gelohnt.',
    type: 'order', data: {
      q: 'Heb die Anleitung Stufe für Stufe höher, von klein nach groß',
      steps: ['Entwurf schreiben', 'Probelauf mit einem KI-Kollegen', 'Ergebnis der Probe prüfen', 'Für ein Team freigeben', 'Für alle KI-Kollegen freigeben'] } },

  { id: 'halla-agent-hierarchie', name: 'Eine Chefetage aus KI-Kollegen', status: 'idee',
    line: 'Eine oberste KI könnte große Aufträge an KI-Projektchefs geben, die wiederum Bauleiter und Prüfer anleiten.',
    order: 'Du gibst oben einen großen Auftrag ab, unten kommt er fertig heraus. Wer steuert dabei wen?',
    done: 'Oben ein Satz, unten fertige Arbeit. Dazwischen sehr viel Nicken.',
    type: 'draw', data: {
      q: 'Verbinde die Ebenen von oben nach unten',
      nodes: [[50, 14, 'Oberste KI'], [21, 38, 'Projektchef 1'], [79, 38, 'Projektchef 2'], [21, 62, 'Bauleiter 1'], [79, 62, 'Bauleiter 2'], [50, 86, 'Prüf-Helfer']],
      edges: [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 5]] } },

  { id: 'halla-talking-guide', name: 'Rundgang mit Stimme und Zeiger', status: 'idee',
    line: 'Eine Stimme mit Zeiger könnte dich am Handy durch die KI-Zentrale führen, auch nur zur Probe.',
    order: 'Du bist zum ersten Mal in der Zentrale. Folgst du mir? Ein Auftrag wartet auf deine Antwort.',
    done: 'Angekommen. Die Stimme sagt „Gern geschehen“, der Zeiger verbeugt sich.',
    type: 'hop', data: {
      q: 'Folge der Stimme: „Zum Auftrag, der auf Antwort wartet“',
      root: 'Zentrale',
      levels: [
        { opts: ['Kosten', 'Einstellungen', 'Aufträge'], ok: 2 },
        { opts: ['Offene Aufträge', 'Erledigte Aufträge', 'Gelöschte Aufträge'], ok: 0 },
        { opts: ['Läuft gerade', 'Wartet auf Antwort', 'Beginnt morgen'], ok: 1 },
      ] } },
]);
