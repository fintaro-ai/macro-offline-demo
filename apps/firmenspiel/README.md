# KIRA Firmenspiel

Ein Spiel im Browser, das zeigt, wie eine Firma mit Macro und KI-Kollegen arbeitet. Man sieht den KI-Kollegen beim Arbeiten zu, gibt ihnen mit einem Satz etwas ab, entscheidet, was hinausgeht, und benutzt dabei das echte Macro mit erfundenen Beispieldaten.

**Ausprobieren:** https://fintaro-ai.github.io/macro-offline-demo/firmenspiel/

- läuft in jedem aktuellen Browser, am Handy und am Computer, ohne Anmeldung
- lässt sich als App installieren und geht danach auch ohne Netz
- viele Ansichten derselben Firma: Zuschauen, Fernbedienung, Haus, Anruf, Tafel, Firmenwissen, Tagesablauf, Lernweg, Levelkarte, Rundflug in 3D und mehr
- alle Personen, Firmen und Zahlen sind erfunden

## Starten

Es gibt keinen Bauschritt zum Ausprobieren, nur statische Dateien:

```sh
cd apps/firmenspiel
python3 -m http.server 8125      # http://localhost:8125/
```

## Öffentliche Fassung bauen

```sh
npm ci --prefix tools/web        # einmal, verkleinert die Skripte
QUELLE=https://github.com/fintaro-ai/macro-offline-demo/tree/<commit>/apps/firmenspiel \
ADRESSE=https://fintaro-ai.github.io/macro-offline-demo/firmenspiel/ \
sh tools/web.sh /tmp/firmenspiel-web
```

Der Inhalt von `/tmp/firmenspiel-web` gehört in den Ordner `firmenspiel/` des Zweigs `gh-pages`. Alles dazu steht in [WEB.md](WEB.md).

## Wo steht was

| Datei | Inhalt |
| --- | --- |
| [ENGINE.md](ENGINE.md) | wie das Spiel aufgebaut ist und wie man eine neue Firma anlegt |
| [ANSICHTEN.md](ANSICHTEN.md) | wie man eine neue Ansicht baut |
| [DREI-D.md](DREI-D.md), [DAUMEN.md](DAUMEN.md), [SPRECHEN.md](SPRECHEN.md) | 3D-Bühne, Bedienung mit dem Daumen, Sprechen |
| [GESTALTUNG.md](GESTALTUNG.md), [NAMEN.md](NAMEN.md) | Schrift, Abstände, Worte |
| [QUALITAET.md](QUALITAET.md), [KRITIK.md](KRITIK.md) | wann eine Ansicht als fertig gilt |
| [FORSCHUNG.md](FORSCHUNG.md) | Belege, was welche Generation sofort versteht |

## Lizenzen

Der Ordner `macro/` enthält einen Bau des Macro-Clients aus diesem Repository (AGPL-3.0, Änderungen in `macro/kira/AENDERUNGEN.txt`). Alle weiteren Bestandteile und ihre Lizenzen stehen in [LIZENZEN.txt](LIZENZEN.txt). Die Stimmen sind künstlich erzeugt.
