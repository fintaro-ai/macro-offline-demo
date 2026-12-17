# Dashboard Builder

**Meine Dashboards → +** öffnet den Baukasten direkt im neuen Agenten-Chat. Der Direktstart zeigt **Mein Tag** mit vier Bausteinen. Du kannst sie ändern, bevor du den Entwurf absendest.

Der Baukasten ist ein Demo-Werkzeug. **Meine Dashboards**, **Dashboard erstellen**, der Raster-Knopf am Handy, die Freigabe im Artefakt und die Einträge-Ebene erscheinen nur mit `?demo-tools`. Die normale Adresse zeigt Macro unverändert.

![Sechs Vorlagen, vier ausgewählte Bausteine und der vorbereitete Entwurf](images/builder.png)

## Vom Entwurf zur Kundenübersicht

1. **Alle Module** öffnen, nach **CRM** suchen und mit **+** die Firmen nach Land hinzufügen.
2. Unter **Auswahl** die Karten mit den Pfeilen sortieren und **Übernehmen** wählen.
3. Das Dashboard benennen und **Dashboard erstellen · N Bausteine** wählen. **Im Chat anpassen** legt den Entwurf nur in den Chat, ohne einen selbst getippten Text zu überschreiben.
4. Links den neuen Eintrag öffnen. Die Sprechblase lädt das gespeicherte HTML-Artefakt als Kontext in einen neuen Chat. Ein vorhandener Textentwurf bleibt geschützt.
5. In der Karte **Firmen nach Land** ein Land wählen, eine Firma suchen und zur Kundenakte wechseln. Die Ansicht zeigt die Einträge, auf die das aktuelle Demoprofil zugreifen kann.

| Modulauswahl | Touch-Ansicht |
|---|---|
| <img src="images/modules.png" alt="Modulkatalog mit Suche, Auswahl und Verknüpfungen" width="475"> | <img src="images/mobile.png" alt="Vorlagen und Entwurf am Handy" width="250"> |

Die sechs Vorlagen lassen sich kombinieren. Von 26 Zielen liefern 20 Kennzahlen. Sechs öffnen ausschließlich ihre native Ansicht. Zehn zusätzliche Bausteine enthalten feste Beispieldaten. Die vier Detailansichten für Posteingang, Aufgaben, Kalender und Firmen laden die Einträge beim Öffnen neu.

![Gespeichertes Dashboard mit fünf Karten neben dem Chat](images/view.png)

## Freigabe und Versionen

Öffne die Weltkugel im Artefakt oder die drei Punkte neben dem Dashboard. Auf dem Handy findest du **Versionen und Freigabe** unter der Titelleiste.

| Aktion | Ergebnis |
|---|---|
| Vergleichen | Zeigt geänderte Karten, Summen, Zeiträume und Kategorien. |
| Werte aktualisieren | Speichert die aktuellen Demodaten als neue Version. |
| Wiederherstellen | Übernimmt die früheren Werte in eine zusätzliche Version. |
| Als Vorlage nutzen | Legt ein privates Dashboard mit aktuellen Werten an. Tab und Freigabe bleiben beim Original. |
| Tab anheften | Zeigt die Arbeitsversion direkt in der Seitenleiste. |
| Veröffentlichen | Fragt, wer die Seite sieht (**Nur ich** als Standard, **Mein Team**, **Mit Anmeldung**), verlangt eine ausdrückliche Bestätigung und verknüpft die gewählte Version mit einer lokalen Vorschau unter `dashboards.example`. Die Vorschau folgt späteren Änderungen erst nach erneuter Freigabe; jede Freigabe steht im Freigabe-Verlauf. |
| HTML herunterladen | Speichert Kennzahlen, Diagramme und Tabellen. Private Eintragslisten bleiben in der App. |

![Versionsvergleich mit geänderten Mailkategorien, neuer Firmenkarte und Freigabe](images/versions.png)

Jede Karte nennt Quelle und Stand; fehlende Werte zeigen „–“ statt 0. Die Demo führt feste Chatbefehle mit synthetischen Daten aus. Zum Beispiel ergänzt „Ergänze Cashflow“ im zugehörigen Chat eine Karte: Version 2 markiert sie mit **Neu**, die Antwort nennt die Änderung, und das Vergleichssymbol **Änderungen** im Artefaktkopf öffnet den Vergleich mit der Vorversion. Unbekannte Befehle schlagen die nächsten Bausteine vor. Die Reihenfolge lässt sich per Pfeil ändern. Freies Platzieren und Skalieren, öffentliche Domains und produktive Zugriffsprüfungen sind nicht Teil der Offline-Demo. Die lokale Rücknahme entfernt keine bereits heruntergeladenen Dateien.

## Drei eigenständige Beispiele

Die HTML-Dateien herunterladen und im Browser öffnen. Es sind exportierte Ansichten. Der Editor befindet sich im Webclient.

[Mein Tag](examples/Mein-Tag.html) · [Finanzen und CRM](examples/Finanzen-CRM.html) · [Standortvergleich](examples/Standortvergleich.html)

## Branch starten

Die [Entwicklungsumgebung](../README.md#starten) mit Bun, den Projektabhängigkeiten und den WASM-Paketen vorbereiten. Im Stammverzeichnis des ausgecheckten Branches:

```sh
cd apps/web
VITE_DEMO_MODE=true VITE_DISABLE_BROWSER_TURSO_CACHE=true MACRO_DEV_HTTPS=false \
  bunx vite -c vite.config.ts --host 127.0.0.1 --port 3005 --strictPort
```

[Lokalen Builder öffnen](http://127.0.0.1:3005/?demo-dashboard-builder=1&demo-locale=de&workspace-shell=off&demo-tools&demo-clean&demo-hide=view-tours#/agents)

Der Parameter `demo-dashboard-builder=1` öffnet den Entwurf einmalig auf `#/agents`. Andere Ansichten und bestehende Links zu Artefakten bleiben erhalten. Ohne Parameter öffnet das Plus neben **Meine Dashboards** den Editor.

## Offline-Datei erzeugen

Die folgenden Befehle laufen vom Stammverzeichnis aus. Für den regulären Neubau gelten die Voraussetzungen des Webclients.

```sh
(cd apps/web && bunx vite build -c vite.config.ts --mode demo --base ./)
MACRO_DEPS="$PWD" node scripts/offline-html/pack.cjs apps/web/dist Macro-Dashboard-Builder.html --dashboard-builder
```

Für die getestete inkrementelle Variante werden Node.js 24, Git, Bash, Python 3, tar und die Abhängigkeiten aus dem Bun-Lockfile benötigt. Sie kompiliert die geänderten Module und kombiniert sie mit dem festgelegten öffentlichen Frontend. Dabei bleiben der ursprüngliche Checkout und der öffentliche Pages-Branch unverändert.

```sh
bun install --ignore-scripts --frozen-lockfile
git fetch origin gh-pages
git worktree add --detach ../dashboard-frontend 7e9d863c7cebb2f4215040256ba1f912a2232e73
bash scripts/dashboard-builder/build-offline.sh ../dashboard-frontend Macro-Dashboard-Builder.html
```

Der zweite Weg prüft die Revision des Frontends und verlangt einen freien Ausgabepfad. Das Ergebnis in Chrome oder Brave öffnen. Beim Verschieben der Datei, dem Wechsel des Browserprofils oder dem Zurücksetzen der Demo können lokal gespeicherte Dashboards fehlen.

## Prüfungen

```sh
(cd apps/web && bash ../../scripts/dashboard-builder/test.sh)
node scripts/dashboard-builder/tests/launch.cjs Macro-Dashboard-Builder.html
node scripts/dashboard-builder/tests/Export-Test.cjs
```

Für die Browserprüfungen Chromium über Playwright installieren oder `CHROMIUM` auf die ausführbare Datei setzen. Die übrigen Fälle starten mit dem üblichen Einstieg ohne vorausgewählte Vorlage. Bei laufendem lokalem Server lassen sie sich so ausführen.

```sh
url='http://127.0.0.1:3005/?demo-locale=de&workspace-shell=off&demo-tools&demo-clean&demo-fast&demo-hide=view-tours#/agents'
for test in Browser Navigation Module Alle-Bausteine Eintraege Finanzen Versionen Mobil Mobil-Versionen; do
  node "scripts/dashboard-builder/tests/$test-Test.cjs" "$url" || exit 1
done
```

Jeder Fall verwendet ein frisches Browserprofil. Die erwarteten Werte beziehen sich auf die deutschen Beispieldaten. Zeitabhängige Kalenderwerte und die Anzahl offener Nachrichten können sich ändern.

[Komponenten und Datenquellen](../../../apps/web/src/demo/README.md#personal-dashboards-in-the-native-ui) · [Quellcode](../../../apps/web/src/demo/my-dashboards) · [Browserprüfungen](../../../scripts/dashboard-builder/tests)
