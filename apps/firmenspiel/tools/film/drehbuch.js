// Drehbuch des Films. Reihenfolge = Schnittfolge. satz: was die Stimme sagt. bei: welche Welt zu welchem Wort gehört (Liste, durch | getrennt).
// Namen der Welten kommen aus dem Spiel selbst, damit Film und Spiel nie auseinanderlaufen.
module.exports = {
  tempo: 30, breite: 1920, hoehe: 1080, stimme: 'kira',
  szenen: [
    { id: 'titel', art: 'titel', clip: 'luft-titel', satz: 'Das ist das KIRA Firmenspiel. | Deine Firma, als Spiel.', nach: .5 },
    { id: 'theme', art: 'schichten', clips: ['miniatur', 'macro'], satz: 'Das Spiel ist ein Theme. | Außen siehst du eine Spielwelt. | Innen steckt Macro: | Mails, Termine, Aufgaben und Dateien.', nach: .35 },
    { id: 'login', art: 'schichten2', clips: ['miniatur', 'macro'], satz: 'Und SyncLogin ist die Tür dazu: | einmal anmelden, | Konten verbinden, | und festlegen, was eine KI darf.', nach: .6 },
    { id: 'p1', art: 'punkt', nr: 1, kopf: 'Sag einen Satz', clip: 'satz', welt: 'satz', satz: 'Du sagst einen Satz, und ein KI-Kollege macht sich an die Arbeit.', nach: .3 },
    { id: 'p2', art: 'punkt', nr: 2, kopf: 'Sieh jeden Klick', clip: 'zuschauen', welt: 'zuschauen', satz: 'Du siehst dabei jeden Klick.', nach: .5 },
    { id: 'p3', art: 'punkt', nr: 3, kopf: 'Ohne dein Ja geht nichts hinaus', clip: 'frage', satz: 'Vor heiklen Schritten fragt er dich. Erst nach deinem Ja geht etwas hinaus.', nach: .4 },
    { id: 'p4', art: 'punkt', nr: 4, kopf: 'Spul zurück', clip: 'rueckblick', satz: 'Jeden Moment kannst du dir noch einmal ansehen.', nach: .4 },
    { id: 'p5', art: 'handy', nr: 5, kopf: 'Steuere den Computer vom Handy', clip: 'fern-hand', hinten: 'fern', welt: 'fern', satz: 'Und vom Handy aus steuerst du den Computer mit dem Daumen.', nach: .6 },
    { id: 'zahl', art: 'zahl', satz: 'Dieselbe Firma gibt es in vierunddreißig Welten.', nach: .5 },
    { id: 'g1', art: 'welten', gruppe: 'Welten in 3D', satz: 'In 3D: | von oben, | als Büro, | als Rundflug, | als Miniatur, | als Brettspiel, | als Modellbahn, | aus Klötzchen, | als Comic, | mit allen Bildschirmen | und als Zeittunnel.', bei: [null, 'luft', 'buero', 'rundflug', 'miniatur', 'brettspiel', 'modellbahn', 'kloetze', 'comic', 'fensterraum', 'zeittunnel'], nach: .6 },
    { id: 'g2', art: 'welten', gruppe: 'Vertraut', satz: 'Ganz vertraut: | als Haus, | als Videoanruf, | als Pinnwand, | als Schreibtisch, | als Nachrichten, | nach Abteilungen | oder alles auf einen Blick.', bei: [null, 'haus', 'anruf', 'tafel', 'schreibtisch', 'nachrichten', 'abteilungen', 'bruecke'], nach: .6 },
    { id: 'g3', art: 'welten', gruppe: 'Unendliche Fläche', satz: 'Auf einer Fläche ohne Ende: | als großer Tisch, | als Landkarte, | zum Hineinzoomen, | als Sternbild | und als Gedächtnis der Firma.', bei: [null, 'leinwand', 'landkarte', 'eintauchen', 'sternbild', 'wissen'], nach: .6 },
    { id: 'g4', art: 'welten', gruppe: 'Für den Morgen', satz: 'Für den Morgen: | kurz anhören, | unterschreiben, | Aufgaben verteilen, | Zeitung lesen, | Karte für Karte | oder Tag für Tag.', bei: [null, 'briefing-a', 'briefing-b', 'briefing-c', 'morgenblatt', 'stories', 'tag'], nach: .6 },
    { id: 'g5', art: 'welten', gruppe: 'Zum Anfangen', satz: 'Und zum Anfangen: | einziehen, | dazulernen, | und Level schaffen.', bei: [null, 'einrichten', 'lernen', 'level'], nach: .7 },
    { id: 'app', art: 'geraete', clips: ['kloetze', 'zuschauen-hand', 'landkarte-hand'], satz: 'Das Firmenspiel läuft im Browser, am Handy und am Computer. | Als App sogar ohne Netz.', nach: .4 },
    { id: 'schluss', art: 'schluss', satz: 'Heute siehst du Beispieldaten. | Der nächste Schritt ist dein echtes Macro, mit SyncLogin als Zugang.', nach: 2.6 },
  ],
};
