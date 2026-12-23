// Budgets der KI-Kollegen und Abteilungen, dazu die Freigabe von Bildschirmen. Nur Inhalte, alles erfunden.
// Gezählt wird in Aufträgen, nie in Euro: ein leichter Auftrag zählt halb, ein normaler einfach, ein schwerer doppelt.
V.budgetdaten = {
  groesse: { leicht: .5, normal: 1, schwer: 2 },
  auftrag: { antwort: 'normal', angebot: 'schwer', post: 'normal', nachfassen: 'leicht', ablage: 'leicht', zusage: 'leicht', kundentermin: 'normal', freiezeit: 'normal', verschieben: 'leicht', merken: 'leicht', aufgabe: 'leicht', rueckblick: 'schwer', vergleich: 'schwer', frist: 'normal', rechnen: 'schwer', absatz: 'normal', mailsuche: 'leicht', kundenakte: 'normal' },
  // Was sich ein KI-Kollege zwischendurch selbst sucht, ist im Tagesplan eingerechnet und zählt nicht (0). 1 hieße: es zählt wie ein Auftrag von dir
  routine: 0,
  // Aufträge je Tag. KI-Kollegen und Bereiche in Macro einzeln, jede Abteilung aus data/abteilungen.js bekommt sonst: sonst
  sonst: 14, tag: { nova: 16, luma: 14, echo: 12, kiwi: 12, byte: 10, halle: 16, post: 24, markt: 14, uhr: 18, werk: 14, geld: 10, funk: 18, schreib: 20, wurzel: 14, halla: 18, tor: 8, werft: 10, kraft: 10 },
  // Damit man am Anfang schon etwas sieht: Das war heute schon dran. Byte ist deshalb knapp
  heute: { nova: ['rueckblick', 'vergleich'], luma: ['post', 'antwort'], echo: ['zusage', 'kundenakte', 'kundentermin'], kiwi: ['verschieben', 'merken', 'freiezeit'], byte: ['rechnen', 'absatz', 'mailsuche', 'ablage', 'frist', 'rechnen'] },
  mehr: 5, knapp: .3, klein: 1, gross: 24,
  // Funktionen aus dem Katalog zum Nachmachen im echten Macro
  macro: { grenze: 'kraft-budgets', rest: 'kraft-quota' },
};
V.freigabedaten = {
  // Vorgabe für KI-Kollegen: zusehen darf jeder, mitsteuern nur die eigene Abteilung
  ki: { sehen: 'alle', steuern: 'abteilung' }, feierabend: 17, kurz: 15,
  // Wer beim Start gerade selbst etwas zeigt (von sich aus, mit Ablauf)
  zeigt: [{ wer: 'david', an: 'alle', minuten: 15, dabei: ['elif'] }],
  // Antworten, wenn man jemanden fragt. Schlüssel: Tätigkeit aus V.tun, sonst gilt ja
  antwort: { telefon: 'Gerade nicht, ich telefoniere. Frag mich gleich noch einmal.', redet: 'Gerade nicht, ich bin im Gespräch. Frag mich gleich noch einmal.', pause: 'Ich mache kurz Pause. Frag mich gleich noch einmal.', ja: 'Gern. Schau mir eine Viertelstunde zu.' },
  macro: { ki: 'halla-agent-teammates', mensch: 'funk-screen-share' },
};
