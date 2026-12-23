// Vorlage für eine neue Firma. Kopieren mit: node tools/neue-firma.js <kürzel> "<Name>"
// Es steht nur hier, was anders ist als in der Grundfirma (data/firma.js, data/runde.js). Alles, was fehlt, bleibt wie dort.
V.firmen.neu({
  id: '@@ID@@', name: '@@NAME@@', satz: 'Womit die Firma ihr Geld verdient, in einem Satz.', farbe: '#3b7fd0', zeichen: 'home',
  // Drei Sätze von Clara am Anfang: Begrüßung, was man sieht, was jetzt zu tun ist
  gruss: ['Guten Morgen, ich bin Clara vom Empfang.', 'Das ist deine Firma. Jede Abteilung ist ein Bereich von Macro.', 'Gerade kommt ein Auftrag herein. Geh mit ihm durch die Firma!'],
  // Abteilungen: halle Chat, post E-Mail, markt Kunden, uhr Kalender, werk Aufgaben, geld Finanzen, funk Anrufe, schreib Drive, wurzel Wissen, halla KI-Kollegen, tor Passwörter, werft Apps, kraft Einstellungen
  bereiche: {
    werk: { name: 'Projekte', kurz: 'Projekte', color: '#7a4fb0', greet: 'So begrüßt dich die Leitung.', frueher: 'Wie es vorher war.', jetzt: 'Was jetzt besser ist.' },
  },
  leute: { lukas: { role: 'Projektleitung' } },
  // Fünf Tage: kunde, gespraech, unterwegs, digital, vertraulich. sagt = was die Person sagt, je Schritt, null lässt den alten Satz stehen
  kapitel: { kunde: { titel: 'Ein neuer Kunde meldet sich', sagt: [null, null, null, null] } },
  // Je Tag Entscheidungen, die in dieser Firma wirklich vorkommen. Sie ersetzen die ersten Punkte der Morgenrunde
  entscheidungen: [
    [{ id: '@@ID@@-1', art: 'team', von: 'lukas', haus: 'werk', risiko: 1, titel: 'Kurze Frage, höchstens 45 Zeichen', text: 'Was man wissen muss, um zu entscheiden.', ja: 'Was beim Ja passiert', nein: 'Was beim Nein passiert', wortlaut: 'Nur wenn etwas hinausgeht: der ganze Text. Sonst weglassen.', klug: 'passt', grund: 'Warum das klug ist.', passt: 'Was dann passiert.', aendern: 'Was sonst passiert.', zeig: null, stand: 'plan' }],
  ],
});
