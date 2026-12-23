// Metallbau: Werkstatt, Montage und viele Baustellen. Nur die Unterschiede zur Grundfirma, alles erfunden.
V.firmen.neu({
  id: 'metall', name: 'Metallbau', satz: 'Tore, Geländer und Treppen. Eine Werkstatt und viele Baustellen.', farbe: '#b3541e', zeichen: 'werk',
  gruss: ['Guten Morgen, ich bin Clara vom Büro.', 'Das ist dein Betrieb. Werkstatt, Montage und Büro arbeiten mit demselben Programm.', 'Eine Anfrage ist da. Die Beispiele im Programm sind aus einer anderen Firma, der Weg ist derselbe.'],
  bereiche: {
    halle: { name: 'Büro und Montage', kurz: 'Team', color: '#b3541e', greet: 'Die Monteure sind draußen, wir sind drinnen. Seit es den Chat gibt, reden wir trotzdem miteinander.', frueher: 'Zwölf Anrufe auf die Baustelle, neun davon umsonst.', jetzt: 'Eine Nachricht an den Trupp, und alle wissen Bescheid.' },
    post: { name: 'Kundendienst', color: '#c98a1b', greet: 'Tor klemmt, Treppe quietscht: Das kommt alles zuerst zu mir.' },
    markt: { name: 'Angebote', kurz: 'Angebote', color: '#3f6f8f', greet: 'Ohne genaues Maß kein Angebot. Und ohne Angebot kein Auftrag.' },
    uhr: { name: 'Einsatzplanung', kurz: 'Montageplan', color: '#2a8f96', greet: 'Wer steht wann auf welcher Baustelle? Frag mich, nicht die Wandtafel.', frueher: 'Die Wandtafel, und jemand hat sie abgewischt.', jetzt: 'Der Plan ist am Handy, auch auf der Baustelle.' },
    werk: { name: 'Baustellen', kurz: 'Baustellen', color: '#5f5aa2', greet: 'Jede Baustelle hat eine Liste. Was drauf steht, wird gemacht.' },
    schreib: { name: 'Pläne und Fotos', kurz: 'Pläne', color: '#a8556f', greet: 'Hier liegt immer der letzte Plan. Nicht der vom Vorjahr.', frueher: 'Gebaut wurde nach dem alten Plan.', jetzt: 'Es gibt nur einen Plan, und der ist aktuell.' },
    wurzel: { name: 'Werkstattwissen', kurz: 'Erfahrung', color: '#5f8f36', greet: 'Welche Schweißnaht, welcher Stahl, welcher Lack? Steht alles da, auch wenn der Meister im Urlaub ist.' },
    werft: { name: 'Maschinen und IT', kurz: 'Maschinen', color: '#46617a' },
  },
  leute: { jonas: { role: 'Leitung Büro und Montage' }, tobias: { role: 'Leitung Kundendienst' }, sophie: { role: 'Leitung Angebote' }, miriam: { role: 'Einsatzplanung' }, lukas: { role: 'Bauleitung' }, katharina: { role: 'Pläne und Dokumentation' }, felix: { role: 'Werkstattmeister' }, david: { role: 'Maschinen und Technik' } },
  kapitel: {
    kunde: { titel: 'Donautal Logistik fragt bei uns an', sagt: ['Donautal Logistik lädt uns zu einem Videogespräch über unser Angebot ein. Die Mail steckt zwischen lauter anderen. Such sie mit mir.'] },
    gespraech: { titel: 'Vom Baustellengespräch zur Aufgabe' },
    unterwegs: { titel: 'Du bist auf der Baustelle, der Betrieb läuft' },
  },
  entscheidungen: [
    [
      { id: 'm-kleber', art: 'team', von: 'lukas', haus: 'werk', risiko: 2, titel: 'Anderer Lack für das Geländer?', text: 'Der bestellte Lack kommt erst in zwei Wochen. Ein ähnlicher wäre morgen da. Soll ich den nehmen?', ja: 'Anderen Lack nehmen', nein: 'Auf den Lack warten', klug: 'weiter', an: 'felix', grund: 'Ob der Lack wirklich gleichwertig ist, weiß der Werkstattmeister.', passt: 'Lackiert wird morgen. Felix hätte gern vorher draufgeschaut.', aendern: 'Die Baustelle wartet zwei Wochen.', weiter: 'Felix sagt: passt, aber zwei Schichten.', zeig: 'schreib-doc-comments', stand: 'da' },
      { id: 'm-tor', art: 'ki', von: 'nova', haus: 'post', risiko: 1, titel: 'Reparaturtermin zusagen?', text: 'Bei einem Kunden klemmt das Tor. Am Donnerstag um acht wäre ein Trupp in der Nähe.', ja: 'Termin zusagen', nein: 'Noch nicht zusagen', wortlaut: 'Guten Tag,\nam Donnerstag um acht kommt unser Trupp und stellt Ihr Tor ein.\nHerzliche Grüße', klug: 'passt', grund: 'Kurzer Weg, freie Leute, zufriedener Kunde.', passt: 'Der Kunde hat den Termin schon bestätigt.', aendern: 'Der Kunde wartet noch auf eine Antwort.', zeig: 'post-draft-review', stand: 'da' },
    ],
    [
      { id: 'm-mass', art: 'wissen', von: 'nova', haus: 'schreib', risiko: 2, titel: 'Zwei Maße für dieselbe Treppe', text: 'Im Plan stehen 98 Zentimeter, auf der Baustelle hieß es 102. Soll nach dem Plan geschnitten werden?', ja: 'Nach Plan schneiden', nein: 'Erst nachmessen', klug: 'aendern', grund: 'Bei zwei Maßen wird noch einmal gemessen, bevor jemand schneidet.', passt: 'Geschnitten nach Plan. Leider vier Zentimeter zu schmal.', aendern: 'Lukas misst heute Nachmittag nach.', zeig: null, stand: 'plan' },
      { id: 'm-foto', art: 'team', von: 'jonas', haus: 'halle', risiko: 1, titel: 'Baustellenfotos für alle?', text: 'Die Monteure schicken Fotos bisher einzeln. Sie könnten gleich in den Chat der Baustelle.', ja: 'In den Chat stellen', nein: 'Einzeln lassen', klug: 'passt', grund: 'Ein Ort je Baustelle, und niemand sucht mehr Fotos.', passt: 'Ab heute liegt jedes Foto bei seiner Baustelle.', aendern: 'Die Fotos kommen weiter einzeln.', zeig: 'halle-channels', stand: 'da' },
    ],
    [
      { id: 'm-regen', art: 'ki', von: 'nova', haus: 'uhr', risiko: 1, titel: 'Montage wegen Regen verschieben?', text: 'Für morgen ist Regen angesagt. Übermorgen wären alle frei.', ja: 'Auf übermorgen legen', nein: 'Morgen lassen', wortlaut: 'Guten Tag,\nfür morgen ist Regen angesagt. Wir kommen einen Tag später und montieren im Trockenen.\nHerzliche Grüße', klug: 'passt', grund: 'Bei Nässe schweißt man draußen nicht.', passt: 'Kunde und Trupp wissen Bescheid.', aendern: 'Morgen stehen drei Leute im Regen.', zeig: 'uhr-team-free-time', stand: 'da' },
    ],
    [
      { id: 'm-liefer', art: 'ki', von: 'nova', haus: 'schreib', risiko: 2, titel: 'Lieferschein passt nicht zur Bestellung', text: 'Bestellt waren 40 Formrohre, auf dem Lieferschein stehen 36. Soll ich ihn trotzdem abhaken?', ja: 'Trotzdem abhaken', nein: 'Nicht abhaken', klug: 'weiter', an: 'anna', grund: 'Anna hat die Bestellung und klärt das mit dem Händler.', passt: 'Vier Rohre fehlen, und es merkt erst die Baustelle.', aendern: 'Der Lieferschein bleibt liegen, und die vier Rohre fehlen weiter.', weiter: 'Anna hat angerufen, der Rest kommt morgen.', zeig: null, stand: 'plan' },
    ],
    [
      { id: 'm-pruefung', art: 'wissen', von: 'felix', haus: 'wurzel', risiko: 1, titel: 'Anleitung: Tor richtig einstellen', text: 'Aus drei Reparaturen habe ich eine Anleitung gemacht. Dürfen sie alle sehen?', ja: 'Allen zeigen', nein: 'Noch nicht zeigen', klug: 'passt', grund: 'Beim vierten Tor braucht es dann keinen Anruf beim Meister.', passt: 'Die Anleitung ist am Handy jedes Monteurs.', aendern: 'Felix ergänzt noch ein Foto.', zeig: 'halla-skills', stand: 'da' },
    ],
  ],
});
