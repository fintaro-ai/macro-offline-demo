# Die Welten

Auf dem Bildschirm heißt es „Welt“, im Programm bleibt „sicht“. Zwei Tipps: Welten, Kachel. Fünf Regale, zusammen 34 (`REGALE` in `js/wahl.js`):

1. **Zusehen und reden:** Zuschauen, Nachrichten, Im Gespräch, Ein Satz genügt, Schreibtisch, Pinnwand, Firmengedächtnis, Fernbedienung
2. **Der Morgen in fünf Minuten:** Dein Tag, Morgenblatt, Karte für Karte, Kurz anhören, Unterschriftenmappe, Wer entscheidet was
3. **Deine Firma als kleine Welt:** Blick ins Haus, Miniaturwelt, Modellbahn, Klötzchenstadt, Brettspiel, Das Büro, Firma von oben, Comicbüro, Alle Bildschirme
4. **Der große Überblick:** Alles auf einen Blick, Abteilungen, Landkarte, Große Fläche, Näher heran, Antwort mit Beleg, Zeittunnel
5. **Lernen und einrichten:** Lernweg, Level, Rundflug, Einziehen

Neue Welten bekommen einen Platz in `REGALE` und eine Zeile in `KARTE` (Zeichen, Alltagswort, Satz, „Gut, wenn …“, Suchwörter). Bilder: `V.sicht.bild(id, '' | 'hoch' | 'quer')`.

# Sechs einfache Ansichten auf die KI-Kollegen

Alle sechs zeigen dieselben fünf KI-Kollegen (`V.kollegen`), dieselben laufenden Aufträge (`V.arbeit`) und dasselbe Macro. Wechselt man die Ansicht, läuft alles weiter.

**Drei Handgriffe gibt es überall, und nur diese drei:** zuschauen, etwas sagen, entscheiden. Jeder ist von überall mit einem Tipp erreichbar.

| Kennung | Name | Die eine Idee | Für wen | Avatar |
|---|---|---|---|---|
| `zuschauen` | Zuschauen | Ein großer Bildschirm, du schaust über die Schulter | wer wissen will, was die KI wirklich tut | Roboter |
| `satz` | Ein Satz genügt | Ein Feld in der Mitte, sonst nichts. Du sagst, was du brauchst, und bekommst das Ergebnis zurück | wer keine Zeit hat | Lichtkugel |
| `haus` | Blick ins Haus | Gezeichnetes Firmenhaus in 2D, wie ein Puppenhaus. KI-Kollegen gehen zwischen den Zimmern | wer sehen will, wo gerade was passiert | Papiermensch |
| `anruf` | Im Gespräch | Wie ein Videoanruf mit deinem KI-Team: Gesichter, geteilter Bildschirm, reden | wer lieber spricht als tippt | Bildschirmgesicht |
| `tafel` | Pinnwand | Eine Pinnwand mit vier Spalten. Bienen tragen die Zettel weiter | wer Ordnung und Überblick mag | KIRA-Biene |
| `wissen` | Firmengedächtnis | Das Wissen der Firma als leuchtendes Netz. Du fragst, und siehst, woher die Antwort kommt | wer sich fragt, woher die KI das weiß | Lichtkugel |

Die Avatar-Art ist nur ein Vorschlag (`{ vor: '…' }`), die Person kann sie im Menü unter „Aussehen“ für alle ändern.

## Was der Kern liefert (`js/arbeit.js`, `js/avatar.js`, `css/arbeit.css`, `data/kollegen.js`)

```js
V.kollegen                       // [{ id, name, macht, satz, haus, farbe, haar }]
A = V.arbeit
A.auf(f)                         // f(was, lauf): neu schritt tipp frage antwort fertig pause schlange. Rückgabe: abmelden. OHNE Zuhörer oder Schirm steht die Arbeit still
A.lauf(id)                       // { wer, r: {id, titel, bitte, fn, ich[], frag, ergebnis}, schritt, von, phase: schaut|geht|tut|fragt|fertig, pause, satz, log: [{t, wann}], vonDir, du } oder null
A.stand(id)                      // idle | arbeitet | fragt | fertig | pause
A.satz(id)  A.prozent(l)  A.schlange(id)  A.fragen()  A.alle()  A.ergebnisse()
A.vorschlaege(id?, n)            // passende Aufträge, r.bitte ist der Satz in Alltagssprache
A.gib(r, id?, vonDir)            // Auftrag geben → { wer, sofort, davor }
await A.sag(id, text, beiText)   // mit einem KI-Kollegen reden → { text, auftrag?, wer?, vorschlaege? }. Versteht Aufträge, Stopp, Pause, Weiter, Ja, Nein. id 'nova' verteilt an alle
A.antworte(id, ja)  A.pause(id)  A.stopp(id)  A.raeum(id)
A.uebernimm(id)                  // selbst im laufenden Macro weitermachen, der KI-Kollege wartet und macht danach weiter
s = A.schirm(id, { lupe, name }) // s.el: Macro-Bild mit Mauszeiger, Klicks und Tippen, folgt von selbst. lupe: true | 1.4…2 vergrößert und folgt dem Zeiger. s.weg() beim Abbauen
A.bild(l)                        // { img, box, … } des aktuellen Schritts, V.bild(img) → Adresse
V.avatar.bau(id, { vor, art, stand })   // Element .av, Breite per CSS (width), folgt dem Stand von selbst nach A.avatare()
A.avatare()                      // im Zuhörer aufrufen, zieht alle Avatare nach · e.toggleAttribute('data-geht', true) lässt Papiermensch und Roboter gehen
V.avatar.redet(id, an)           // Mund bewegt sich, solange gesprochen wird
V.voice.say([['nova', text]])    // Stimme · V.voice.hear(zwischen, fertig) Diktat · V.voice.canHear · V.voice.state
V.thema                          // Farbwelten Macro, Warm, Garten, Nacht: nur Variablen aus css/style.css benutzen, dann passt alles
```

Vorlage zum Abschauen: `js/sicht/zuschauen.js` und `css/sicht/zuschauen.css` (Aufbau, Abmelden in `stopp`, Eingabezeile mit Diktat, Frage und Ergebnis).

## Regeln für alle sechs

1. In den ersten drei Sekunden bewegt sich etwas, und man versteht ohne Text, wer woran arbeitet.
2. Höchstens eine Hauptsache auf dem Schirm. Kein Menü in der Ansicht, keine Einstellungen, keine Zahlenkolonnen, keine Punkte, keine Finanzen.
3. Eine Frage eines KI-Kollegen ist das Auffälligste auf dem Schirm, immer mit seinen zwei Knöpfen (`frag.ja`, `frag.nein`) direkt daneben, und auch ohne Scrollen sichtbar.
4. Jeder Bildschirm lässt sich groß ansehen, und von dort geht es mit einem Tipp zu „Übernehmen“ (`A.uebernimm`) ins echte Macro.
5. Ein Auftrag geht mit einem Satz oder einem Vorschlag. Verstandenes beginnt sofort, Unverstandenes wird ehrlich gesagt.
6. Computer und Handy sind zwei eigene Aufteilungen, nicht eine gestauchte. 360 × 640 bis 1920 × 1080, Querformat, hell, dunkel und alle vier Farbwelten.
7. Tippflächen ab 44 px, Schrift ab 13 px, sichtbarer Fokus, alles mit Tastatur, `prefers-reduced-motion`. Oben rechts liegen immer zwei Knöpfe der Basis (Ansicht, Ton): dort am Computer 210 px × 60 px, am Handy 104 px × 60 px frei lassen.
8. Alles läuft auch auf einem schwachen Handy: nur `transform` und `opacity` bewegen, kein Neubau des ganzen Baums bei jedem Ereignis, nichts bei `tipp`.

---

# Zweite Runde: neun weitere Ansichten und gemeinsame Bausteine

Jede Ansicht geht von etwas aus, das die Leute schon kennen. Die Auswahl fragt: „Womit kennst du dich aus?“

| Kennung | Name | Bekannt von | Die eine Aufgabe, die hier leichter wird | Für wen |
|---|---|---|---|---|
| `fern` | Fernbedienung | Bildschirm teilen, Fernseher | unterwegs am Handy live zusehen, reden und selbst eingreifen | wer unterwegs ist |
| `lernen` | Lernweg | Sprachlern-Apps | Macro in Häppchen von zwei Minuten lernen, Abteilung für Abteilung, mit Nachweis | neue Leute, Schulung |
| `rundflug` | Rundflug | Audioführung im Museum | in fünf Minuten in 3D sehen, was es alles gibt | wer sich zum ersten Mal umsieht |
| `einrichten` | Einziehen | Umzug, Kartons auspacken | das eigene Macro einrichten, ohne es zu merken | wer das Einrichten aufschiebt |
| `abteilungen` | Abteilungen | Bürogang mit offenen Türen | sehen, wie es jeder Abteilung geht, wer Hilfe braucht, was es kostet | wer führt |
| `nachrichten` | Nachrichten | Handy-Messenger | mit KI-Kollegen und Abteilungen schreiben wie mit Freunden | wer nur Chat nutzt |
| `schreibtisch` | Schreibtisch | Computer mit Fenstern, Ordnern, Papierkorb | alles dort finden, wo es immer lag | wer mit dem Computer groß geworden ist |
| `morgenblatt` | Morgenblatt | Zeitung am Frühstückstisch | in drei Minuten lesen oder hören, was war und was zu entscheiden ist | wer gern liest und wenig klickt |
| `stories` | Karte für Karte | Kurzvideos | Ergebnisse durchwischen, mit einem Tipp freigeben | wer schnell und jung unterwegs ist |

Regeln wie oben, dazu `QUALITAET.md`. Finanzen und Zahlentafeln bleiben im Hintergrund. In der ersten Runde galt „keine Punkte“ in den Ansichten, das gilt für `zuschauen` bis `wissen` weiter; Punkte erscheinen dort nur als kurze Meldung.

## Gemeinsame Bausteine (laufen schon in einfacher Form, Schnittstelle bleibt)

```js
// js/status.js: wer tut was (Menschen, KI-Kollegen, echte Mitspielende)
V.tun                        // { tippt: { wort, pose, i }, liest, klickt, telefon, redet, zeigt, wartet, pause, frei, fertig, weg }
V.status.alle() / .ki() / .menschen() / .echte() / .haus('post') / .wer(id)
                             // → { id, art: 'mensch'|'ki'|'echt', name, macht, haus, farbe, tut, satz, titel, fn, seit, schirm, mikro }
V.status.wort(x)             // „Luma schreibt“
ab = V.status.auf(f)         // Änderungen, ab() beim Abbauen

// js/zeit.js: Zeitkapsel
z = V.zeit.fuer(id)          // { el: fertige Leiste, quelle, lage: 'live'|'rueckblick', stelle(n|null), eintraege, neu: Funktion setzen, weg() }
s = V.arbeit.schirm(id, { lupe, quelle: z.quelle }); z.neu = () => s.neu();   // derselbe Bildschirm zeigt dann auch die Vergangenheit
V.zeit.merk({ art, wer, haus, titel, satz })   // etwas festhalten · V.zeit.alle(f) · V.zeit.uhr(t)
// Im Rückblick wird NIE etwas ausgeführt. „Ab hier selbst probieren“ öffnet eine Kopie, das Original läuft weiter.

// js/spiel.js: Punkte mit Grund
V.spiel.gib(5, 'Erste Mail beantwortet')   // Punkte, Eintrag in der Zeitkapsel, kurze Meldung
V.spiel.feier({ titel, satz, punkte, bild }) · V.spiel.ziele() · V.spiel.zaehl('mail') · V.spiel.stufe() · V.spiel.abzeichen() · V.spiel.an

// js/logos.js: Zeichen statt Wörter
V.logo('gmail') · V.logo('donautal', { name: true }) · V.logo.kunde('Donautal Logistik GmbH') → 'donautal'     // Größe per --lg

// js/budget.js und js/freigabe.js (kommen vom Strang „Budget“)
V.budget.von(id)             // { tag, benutzt, rest, prozent, lage: 'gut'|'knapp'|'leer' } je KI-Kollege oder Abteilung
V.budget.setz(id, n) · V.budget.balken(id) → Element · V.budget.auf(f)
V.freigabe.schirm(id)        // { an, wer: 'niemand'|'abteilung'|'alle', bis } · V.freigabe.setz(id, …) · V.freigabe.knopf(id) → Element

// css/glas.css: .glas und Variablen --glas, --glas-u, --glas-r, --glas-s
// Echte Klickwege im laufenden Macro: V.game.play(V.byId[fn]) · mit Vorwahl des Schritts über V.arbeit.uebernimm(id)
// Klickweg-Bilder: V.tours[fn].steps[i] = { say, img, box:[x,y,w,h], do, text } und .end, await V.bild(img)
```

Neue Ansichten melden sich mit `gruppe: 'ki'` an (ruhig, ohne Pins und Alarme), `kennt: 'Handy-Messenger'` (Text für die Auswahl) und stehen in `tools/seite.py` schon in der Liste. Eine Datei `js/sicht/<kennung>.js`, eine `css/sicht/<kennung>.css` (alle Klassen mit eigenem Kürzel), drei Bilder in `img/sicht/`: `<kennung>.webp` (520 × 520, höchstens 60 KB), `<kennung>-hoch.webp` (600 × 1300) und `<kennung>-quer.webp` (1280 × 800, je höchstens 90 KB). Ohne lesbare Schrift und ohne Tasten im Bild. `tools/bilder/vorschau.js` dafür nicht starten, es schreibt 640 × 360.

## Echte Abteilungen (`js/abteilungen.js`, `data/abteilungen.js`)
`V.houses` sind die **Bereiche in Macro** (E-Mail, Chat, Kalender …). Leute denken aber in **Abteilungen** ihrer Firma (Vertrieb, Buchhaltung, Werkstatt …). Neue Ansichten zeigen deshalb Abteilungen und führen von dort in die Bereiche.
```js
V.abteilungen.alle()         // [{ id, name, kurz?, gruppe, zeichen, farbe, satz, leute, ki, bereiche, auftraege, frage }], passend zur Branche der Firma
V.abteilungen.von('vertrieb') · .kurz(a) · .der('sophie') → Abteilungen einer Person · .fuerAuftrag('angebot')
V.abteilungen.stand('vertrieb') // { lage: 'braucht'|'laeuft'|'ruhig', satz, fragen, laeufe }
V.abteilungen.wege(id) → Klickwege · .gelernt(id) → Zahl · V.abteilungen.GRUPPEN
```
Die Liste wächst noch (weitere Abteilungen und Branchen), deshalb nie eine feste Zahl oder feste Plätze annehmen: 6 bis 24 Abteilungen müssen gut aussehen. Namen immer aus den Daten nehmen, nie in die Ansicht schreiben.
