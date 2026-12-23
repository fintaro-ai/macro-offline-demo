# Firmen-Engine: so ist das Spiel aufgebaut

Eine Firma, ein Macro, mehrere Arten sie zu bedienen. Alles sind einfache Skripte ohne Bauwerkzeug, globaler Name `V`.

| Schicht | Dateien | Aufgabe |
|---|---|---|
| Firma | `data/firma.js`, `data/runde.js`, `data/*.js` | Abteilungen, Menschen, Aufträge, Entscheidungen. Nur Inhalte, kein Verhalten |
| Regeln | `js/state.js`, `js/auftrag.js`, `js/runde.js`, `js/alarm.js`, `js/duell.js` | Spielstand, Auftrag, Morgenrunde, Tickets, Duell |
| Macro | `js/macro.js`, `js/stage.js`, `js/engine/live.js`, `js/engine/bruecke.js`, `macro/` | das laufende Macro im Spiel, geführte und freie Bedienung |
| Echte Daten | `js/echt.js` | eigenes Macro über den Connector, nur nach Knopfdruck |
| Gespräch | `js/talk.js`, `js/voice.js` | mit jeder Person reden, getippt oder gesprochen |
| Ansichten | `js/sicht.js`, `js/sicht/<id>.js`, `css/sicht/<id>.css` | wie man die Firma sieht und bedient |
| 3D | `js/world.js`, `js/stadt.js`, `js/build.js`, `js/engine/*` | nur für Ansichten mit `welt` |

## Eine Ansicht bauen

Datei `js/sicht/<id>.js`, Stil in `css/sicht/<id>.css` (jede Regel beginnt mit `body[data-sicht=<id>]` oder einer Klasse mit eigener Vorsilbe). `python3 tools/seite.py` hängt beides ein.

```js
V.sicht.reg({
  id: 'tag', name: 'Dein Tag', satz: 'Karte für Karte durch den Tag. Gut für unterwegs.', bild: 'img/sicht/tag.webp',
  welt: false,            // false: ohne 3D · 'luft' oder 'haus': braucht die 3D-Welt in dieser Bauweise
  start(host) {},         // Oberfläche in <main id="sicht"> aufbauen. Wird bei jedem Wechsel neu aufgerufen
  stopp() {},             // eigene Zeitgeber, Beobachter und Zuhörer abräumen
  neu() {},               // der Stand hat sich geändert, sparsam nachziehen. Wird sehr oft aufgerufen
  tick(d) {},             // jedes Bild, d in Sekunden. Nur für Bewegung, die CSS nicht kann
  anfang(erstesMal) {},   // die Person ist von der Startseite hereingekommen
});
```

Regeln, die jede Ansicht einhält:

1. **Derselbe Stand.** Gelesen und geschrieben wird nur über `V.S` und `V.G`. Eigenes Merken nur, was reine Darstellung ist. Umschalten mitten im Auftrag verliert nichts.
2. **Macro bleibt voll nutzbar.** Jeder Bereich ist mit höchstens zwei Tipps im laufenden Macro offen (`V.stage.frei(haus)`), der Auftrag führt mit einem Knopf weiter (`V.weg.hin()`).
3. **Jeder Effekt führt zu einem Handgriff.** Kein Schmuck, der so tut, als wäre er bedienbar.
4. **Macro ist das Gestaltungssystem.** Farben, Schriften und Rundungen aus den Variablen in `css/style.css`, Zeichen aus den vorhandenen `<symbol>`s (`U.ic(name)`), KIRA in Gelb. Hell und dunkel.
5. **Nie leer, nie abgeschnitten.** Hauptknöpfe sind immer sichtbar, höchstens drei offene Punkte auf einmal, der Rest hinter „Alle“.
6. **Geplantes heißt geplant.** Was es in Macro noch nicht gibt, trägt den Status `plan` oder `bau` sichtbar.
7. **Ohne 3D muss alles gehen.** `V.w` kann `null` sein. Nur Ansichten mit `welt` dürfen es benutzen.
8. Tippflächen ab 44 px, Schrift ab 13 px, sichtbarer Fokus, Tastatur, `prefers-reduced-motion`, 360 px Breite und Querformat.
9. Finanzen und Auswertungen werden nicht beworben. Sie sind da, aber nicht vorne.

### Was die Basis schon kann

- **Firma**: `V.houses` (`{id, app, name, kurz, head, color, …}`), `G.house(id)`, `V.people[id]` (`name, role, look`), `V.reihe` (Reihenfolge der Bereiche), `V.fns`/`V.byId` (alle Funktionen), `V.status`.
- **Bilder**: `img/leute/<id>.webp` (Gesicht), `-steht`, `-redet`, `-winkt`, `-jubelt` (freigestellt, 420 × 720), `U.face(id)`; `lena` ist die Person, die spielt. `V.shot(haus)` liefert ein Bild des Bereichs.
- **Auftrag**: `V.kapitel` (fünf Tage), `V.weg.an / schritt / kap / hin() / neu(nr) / weiter()`, `S.kap`, `S.weg`, `S.kapFertig[id]`. Karte unten: `#auftrag` im `#dock`, eine Ansicht darf sie ausblenden, wenn sie selbst denselben Knopf zeigt.
- **Morgenrunde**: `V.runde.offen / liste / entscheide(e, 'passt'|'aendern'|'weiter') / zurueck(e) / klug() / fertig / naechsterTag()`, Risiko 3 nur durch Halten bestätigen, `V.arten[e.art]`.
- **Macro**: `V.stage.frei(haus)` frei bedienen, `V.game.play(V.byId[id], bestellt)` geführt, `V.stage.open`, `V.stage.close()`. Das Fenster liegt immer genau auf `.slot` in `#stage`. Wer es andocken will, ändert per CSS die Lage von `#stage` für seine Ansicht, der Rahmen folgt.
- **Reden**: `V.talk.open(haus | 'empfang' | 'server' | 'runde')`, `V.talk.ask(text)`, `V.talk.mic()`, `V.voice.state` (`idle, listen, think, speak`).
- **Echte Daten**: `V.echt.da`, `V.echt.kann(haus)`, `await V.echt.liste(haus)` (`[{t, s, u}]`), nur nach einem Tipp, nichts speichern, nur mit `textContent` anzeigen.
- **Oberfläche**: `U.open(name, farbe, bauen, {title, sub})` Blatt, `U.toast(text, titel)`, `U.katalog()`, `U.team()`, `U.hire()`, `V.leiste.melden()`, `V.el(tag, klasse, text)`, `U.btn(text, klasse, fn)`, `U.ic(name)`.
- **KI-Kollegen**: `S.agents`, `V.game.run(a)` (`st: work | block | done …`), `U.agent(id)`.
- **Mitspielende**: `V.duell` (`open, leute, status`), `V.alarm.offen()` (Tickets, wenn jemand stumm ist oder nicht teilt).
- **Ton**: `V.sfx.tap() ok() pop() coin() win(n) big()`, erst nach dem ersten Tipp.
- **Ereignisse**: `G.on(name, fn)` mit `punkte, learned, hired, fired, quest, entschieden, reload, saved`.

- **KI-Kollegen bei der Arbeit**: `V.arbeit`, `V.avatar`, `V.thema`, beschrieben in `ANSICHTEN.md`.

## Texte

Deutsch, Du, kurze Hauptsätze, Wörter wie im Büro. Kein Fachjargon (Agent → KI-Kollege, Call → Anruf, Channel → Chat, Workflow → Ablauf). Kein Ausrufezeichen-Gewitter, keine Emojis, keine Gedankenstriche. Keine echten Namen, Kunden oder Zahlen. Nur die Marke KIRA, dazu der Name Macro.

## Eine neue Firma bauen

Die Grundfirma steht in `data/firma.js` und `data/runde.js`. Jede weitere Firma beschreibt in **einer** Datei `firmen/<kürzel>.js` nur, was anders ist: Name, Abteilungen, Rollen, Farben, Aufträge, Entscheidungen. Spielcode wird dafür nicht angefasst. Beispiele: `firmen/metall.js` (Metallbau) und `firmen/planung.js` (Planungsbüro).

1. Anlegen: `node tools/neue-firma.js baeckerei "Bäckerei"`
2. Texte in `firmen/baeckerei.js` anpassen. Die wichtigste Frage ist: **Welche zehn Entscheidungen fallen hier jede Woche an?** Daraus werden die Punkte der Morgenrunde.
3. Prüfen: `node tools/firmen.js baeckerei` nennt falsche Verweise und zu lange Texte in ganzen Sätzen.
4. Einhängen: `python3 tools/seite.py`, ansehen mit `?firma=baeckerei`.
5. Ausgeben: `sh tools/ausgabe.sh <Ordner>`

Im Spiel wechselt man unter „Menü → Firma“ ohne Neuladen. Jede Firma hat ihren eigenen Spielstand, Ton und Ansicht gelten für alle.

**Grenzen.** Die Beispieldaten im Macro-Fenster sind für alle Firmen gleich. Namen von Menschen und Kunden deshalb nur ändern, wenn auch die Daten in Macro dazu passen.

## Eigenes Macro statt der Beispieldaten

Zwei getrennte Wege, beide vorbereitet:

- **Fenster**: Adresse des eigenen Macro in den Einstellungen eintragen oder die Seite mit `?macro=https://…` öffnen. Dann zeigt jedes Fenster das eigene Macro. Auf claude.ai erlaubt der Browser keine fremden Seiten im Rahmen, dieser Weg ist für den eigenen Server gedacht. Geführte Aufträge laufen dann in Bildern, weil Klickhilfen nur in den Beispieldaten verlässlich sind.
- **Daten**: Auf claude.ai liest das Spiel über den Macro-Connector (`js/echt.js`) auf Knopfdruck eigene Mails, Anrufe, Aufgaben und Termine und kann eine Aufgabe anlegen. Gespeichert wird davon nichts.
