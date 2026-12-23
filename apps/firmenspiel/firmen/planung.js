// Planungsbüro: wenige Leute, viele Projekte, viel Schriftverkehr. Nur die Unterschiede zur Grundfirma, alles erfunden.
V.firmen.neu({
  id: 'planung', name: 'Planungsbüro', satz: 'Häuser, Brücken und Gutachten. Viele Besprechungen, viele Fassungen.', farbe: '#4f7f6b', zeichen: 'schreib',
  gruss: ['Guten Morgen, ich bin Clara vom Empfang.', 'Das ist dein Büro. Pläne, Besprechungen und Fristen liegen an einem Ort.', 'Eine Anfrage ist da. Die Beispiele im Programm sind aus einer anderen Firma, der Weg ist derselbe.'],
  bereiche: {
    halle: { name: 'Projektteams', color: '#b8603f', greet: 'Jedes Projekt hat seinen eigenen Chat. Wer neu dazukommt, liest einfach nach.' },
    post: { name: 'Schriftverkehr', kurz: 'Schreiben', color: '#c08a2e', greet: 'Behörde, Bauherr, Fachplaner: Alles kommt hier an, und nichts bleibt liegen.' },
    markt: { name: 'Bauherren', kurz: 'Bauherren', color: '#8d5a86', greet: 'Ich weiß, wer was bestellt hat. Und wer noch etwas unterschreiben muss.' },
    uhr: { name: 'Fristen und Termine', kurz: 'Fristen', color: '#2f8a80', greet: 'Eine verpasste Frist kostet uns das Projekt. Deshalb verpassen wir keine.', frueher: 'Fristen im Kopf und auf dem Wandkalender.', jetzt: 'Einmal eingetragen, erinnert dich das Programm rechtzeitig.' },
    werk: { name: 'Projekte', kurz: 'Projekte', color: '#4f63a6' },
    funk: { name: 'Baubesprechungen', kurz: 'Besprechung', color: '#2f72c4', greet: 'Nach der Besprechung gibt es ein Protokoll. Und zwar gleich, nicht am Freitag.', frueher: 'Das Protokoll kam eine Woche später, und keiner war einverstanden.', jetzt: 'Das Protokoll ist da, bevor alle im Auto sitzen.' },
    schreib: { name: 'Pläne und Gutachten', kurz: 'Pläne', color: '#a65368', greet: 'Fassung C ist gültig. Fassung B hängt nur noch im Museum.' },
    wurzel: { name: 'Bürowissen', kurz: 'Erfahrung', color: '#5b8a45', greet: 'Welche Auflage gab es damals bei der Brücke? Frag mich, ich vergesse nichts.' },
    werft: { name: 'Technik und Software', kurz: 'Software', color: '#46617a' },
  },
  leute: { jonas: { role: 'Leitung Projektteams' }, tobias: { role: 'Leitung Sekretariat' }, sophie: { role: 'Betreuung Bauherren' }, miriam: { role: 'Fristen und Personal' }, lukas: { role: 'Projektleitung' }, elif: { role: 'Leitung Baubesprechungen' }, katharina: { role: 'Pläne und Gutachten' }, felix: { role: 'Bürowissen' } },
  kapitel: {
    kunde: { titel: 'Donautal Logistik lädt uns ein', sagt: ['Donautal Logistik lädt uns zu einem Videogespräch über unser Angebot ein. Die Mail steckt zwischen lauter anderen. Such sie mit mir.'] },
    gespraech: { titel: 'Aus der Baubesprechung werden Aufgaben', satz: 'Vom gesprochenen Wort zum Protokoll' },
  },
  entscheidungen: [
    [
      { id: 'p-frist', art: 'ki', von: 'nova', haus: 'uhr', risiko: 2, titel: 'Frist der Behörde eintragen?', text: 'Im Bescheid stehen vier Wochen Frist ab Montag. Ich würde das Ende eintragen und nach zwei Wochen erinnern.', ja: 'Frist eintragen', nein: 'Nicht eintragen', klug: 'passt', grund: 'Zwei Wochen Vorlauf reichen. Das Datum rechnet bei einer Behörde trotzdem ein Mensch nach.', passt: 'Frist und Erinnerung stehen im Kalender.', aendern: 'Die Frist steht nur im Bescheid.', zeig: 'uhr-calendar-events', stand: 'plan' },
      { id: 'p-fassung', art: 'team', von: 'katharina', haus: 'schreib', risiko: 2, titel: 'Plan Fassung C hinausschicken?', text: 'Der Bauherr drängt. Die Statik hat Fassung C noch nicht gesehen. Soll der Plan trotzdem hinaus?', ja: 'Plan senden', nein: 'Nicht senden', wortlaut: 'Guten Tag,\nanbei der Plan in Fassung C.\nHerzliche Grüße', klug: 'weiter', an: 'lukas', grund: 'Lukas holt die Freigabe der Statik. Erst dann geht der Plan hinaus.', passt: 'Der Plan ist draußen. Die Statik hat zwei Anmerkungen.', aendern: 'Der Bauherr wartet auf den Plan.', weiter: 'Lukas hat die Freigabe bis Mittag.', zeig: 'schreib-doc-comments', stand: 'da' },
    ],
    [
      { id: 'p-protokoll', art: 'wissen', von: 'nova', haus: 'funk', risiko: 1, titel: 'Protokoll der Baubesprechung', text: 'Sieben Punkte, vier Zuständige, zwei offene Fragen. Soll es an alle gehen?', ja: 'An alle senden', nein: 'Noch nicht senden', wortlaut: 'Hallo zusammen,\nanbei das Protokoll: sieben Punkte, vier Zuständige, zwei offene Fragen.\nHerzliche Grüße', klug: 'passt', grund: 'Alle Punkte haben einen Namen. Je früher es draußen ist, desto weniger Streit.', passt: 'Das Protokoll ist bei allen Beteiligten.', aendern: 'Das Protokoll wartet auf deine Änderungen.', zeig: 'funk-call-transcript', stand: 'da' },
      { id: 'p-auflage', art: 'wissen', von: 'felix', haus: 'wurzel', risiko: 2, titel: 'Auflage gilt auch für das neue Projekt?', text: 'Beim letzten Hallenbau verlangte die Behörde einen Schallnachweis. Ich würde ihn gleich einplanen.', ja: 'Nachweis einplanen', nein: 'Nicht einplanen', klug: 'passt', grund: 'Aus einem alten Projekt lernen spart dem neuen drei Wochen.', passt: 'Der Nachweis steht im Projektplan.', aendern: 'Die Behörde wird sich melden.', zeig: null, stand: 'plan' },
    ],
    [],
    [
      { id: 'p-gutachten', art: 'ki', von: 'nova', haus: 'schreib', risiko: 3, titel: 'Gutachten unterschreiben und senden?', text: 'Der Entwurf ist fertig. Eine Quelle auf Seite neun konnte ich nicht prüfen.', ja: 'Gutachten senden', nein: 'Nicht senden', wortlaut: 'Guten Tag,\nanbei das unterschriebene Gutachten.\nHerzliche Grüße', klug: 'aendern', grund: 'Mit deiner Unterschrift haftest du. Erst die Quelle prüfen, dann unterschreiben.', passt: 'Das Gutachten ist draußen, mit einer offenen Quelle.', aendern: 'Katharina prüft Seite neun und legt es dir morgen vor.', zeig: 'markt-neu-vertrag', stand: 'da' },
    ],
  ],
});
