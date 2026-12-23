# Daumen und unendliche Fläche

## Die Daumenphilosophie
Man hält das Handy in einer Hand, die andere trägt etwas. Alles Wichtige passiert mit **einem Daumen**, ohne umzugreifen und ohne hinzusehen, wo man tippt. Oben wird geschaut, unten wird gehandelt.
1. **Bogen statt Leiste:** Der Daumen beschreibt einen Bogen um den Ballen. Die fünf häufigsten Dinge liegen auf diesem Bogen, das wichtigste dort, wo der Daumen ruht.
2. **Ziehen statt zielen:** Halten und ziehen ersetzt kleine Ziele. Hoch ist näher heran, runter ist weiter weg, zur Seite ist die Zeit. Loslassen beendet, nichts passiert aus Versehen.
3. **Immer derselbe Platz:** KIRA in der Mitte unten, Zurück unten auf der Seite des Daumens, Zeit am Rand.
4. **Linke und rechte Hand:** umschaltbar mit einem Tipp, wird am Verhalten erkannt und nur vorgeschlagen, nie von selbst umgestellt.
5. **Oben kommt herunter:** Was oben steht, lässt sich mit einem Zug nach unten in Reichweite holen.
6. **Kein Verlust:** Wischen entscheidet nie. Entscheiden heißt auf ein Wort tippen.
Am Computer heißt das: Mausrad ist näher und weiter, Leertaste halten und ziehen verschiebt, Pfeile und Buchstaben gehen immer.

## `js/daumen.js`
```js
V.daumen.hand                    // 'rechts' | 'links', V.daumen.setze(h), V.daumen.auf(f)
V.daumen.faecher(host, [{ i, name, tun, ruft }], { mitte })   // Fächer um den Daumenballen, 5 bis 7 Dinge, auf breiten Schirmen eine Leiste
V.daumen.regler(host, { hoch, seite, ende })   // halten und ziehen: hoch(-1…1) für Nähe, seite(-1…1) für Zeit, mit Rasten und leichtem Ticken
V.daumen.zeitrand(host, z)       // die Zeitkapsel als Griff am Daumenrand: ziehen spult, loslassen bleibt stehen, Doppeltipp ist wieder live. z aus V.zeit
V.daumen.erreicht(el)            // 0 bis 1: wie gut ein Element mit dem Daumen zu treffen ist (für Prüfungen)
```

## `js/flaeche.js`: die unendliche Fläche
Eine Fläche ohne Rand, auf der alles liegt: Dateien, Mails, Aufgaben, Termine, Gespräche, Kunden, Menschen, KI-Kollegen und ihre laufenden Fenster. **Stufenloser Zoom mit Sinn:** Je näher, desto mehr zeigt ein Ding.
| Nähe | Ein Ding ist |
|---|---|
| Überblick | Farbfleck mit Name des Gebiets, Zahl nur, wenn sie etwas auslöst |
| Gebiet | Zeichen und Titel |
| Ding | Karte mit erster Zeile, wer daran arbeitet |
| Inhalt | das Dokument oder Fenster selbst, lesbar und live |
```js
f = V.flaeche.bau(host, { dinge, faeden, gebiete, start, art: '2d'|'3d' })
// Ding: { id, art: 'datei'|'mail'|'aufgabe'|'termin'|'gespraech'|'kunde'|'mensch'|'ki'|'fenster'|'notiz', titel, satz, x, y, z?, b, h, haus, abteilung, wer, seit, fn, mal(el, stufe) }
f.flieg(id|{x,y,k}, { dauer }) → Promise · f.zurueck() (Weg zurück wie im Browser) · f.passt() alles zeigen
f.nimm(id) · f.verbinde(a, b) · f.neu(ding) · f.ordne('abteilung'|'person'|'zeit'|'auftrag'|'frei')   // Umordnen mit weicher Bewegung
f.zeit(t|null)                   // Zeitkapsel: die Fläche, wie sie um t war. Neues verschwindet, Geändertes zeigt seinen alten Stand, Rückblick deutlich beschriftet
f.suche(text) · f.stufe · f.auf(f2) · f.weg()
V.flaeche.dinge()                // alles aus dem Bestand: V.fns, V.auftraege, V.zeit, V.status, Runde, Dateien der Beispielfirma. Ein Ding je echtem Gegenstand, kein Füllmaterial
```
2D zeichnet die weiten Stufen auf Canvas und nur nahe Dinge als DOM (höchstens 40 gleichzeitig), 3D nutzt `V.drei`. 2.000 Dinge bleiben flüssig. Man verliert sich nie: kleine Übersicht in der Ecke, „Alles zeigen“ im Daumenbereich, Zurück geht den Weg zurück. Tastatur und Vorlesen: dieselben Dinge als Liste nach Nähe.
