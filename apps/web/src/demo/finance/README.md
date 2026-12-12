# FIMURA und Fintaro · Finanzen in Macro

**Nur das Design ändern** · In der [Demo-Steuerung](../../../../../README.md) unter **Marke** FIMURA wählen. Die aktuelle Ansicht bleibt offen. Beim nächsten Start lädt die Demo das Postfach der gewählten Marke.

Im Demo-Build öffnet **FIMURA · Rechnung prüfen** denselben Rechnungsfall wie Fintaro. Beide Varianten speichern Bearbeitungen getrennt. Direkt zum Finanzmodul führt `?demo-brand=fimura#/finance`. Die Wortmarke ist ein Entwurf, die Farben und Schriften stammen aus der bestehenden Finanzdemo.

**Die Einzeldatei startet in der Kundenmail.** Öffne den PDF-Anhang und vergleiche ihn mit der Bestellung BK-4471. Die Kundin nutzt sieben zusätzliche Lizenzen, für Hallein sind acht bestellt. Ob sie zusammengehören, ist offen. Der Antwortentwurf fragt nach. Der blaue Pfeil sendet nur in der lokalen Demo.

Öffne **Finanzen → Forderungen → Brauerei Kaltenbach**. Die 51.192 € sind offen. Vergleiche Rechnung, Vertrag und Bestellung. In Annas Aufgabe kannst du die Klärung abhaken. Die Firmenakte und Theresa Aigners Kontakt liegen direkt am Fall. **Morgen um 9 Uhr erinnern** stellt die E-Mail in Macro zurück. Die Offline-Demo verschickt keine Benachrichtigung.

Am Handy siehst du die Nachricht und eine Vorschau. Tippe auf den Entwurf, um ihn zu bearbeiten. Der Pfeil links oben führt über **Save Draft** zur Nachricht. **Finanzen** liegt im unteren Menü.

Der Demo-Build behält die normale Macro-Startseite. Für die bisherige Fintaro-Übersicht `?demo-brand=fintaro-workspace#/finance` verwenden. Der Stichtag ist der 11. Dezember 2026. Ein neues Browserprofil zeigt den Ausgangszustand, ein vorhandenes behält seine eigenen Daten.

## Rundgang in drei Minuten

1. **Übersicht** zeigt Kontostand, Forderungen, Prüfbedarf und den Quartalsstand. In der Geschäftsführung steht die Liquidität zuerst. Mit **Anpassen** lassen sich die Bausteine für jede Ansicht einzeln sortieren und ausblenden. Die Vorlagen stammen aus den Abteilungen Office und Geschäftsführung der Workspace-Shell. Der Wechsel ändert keine Berechtigungen.
2. **Finanzen fragen** → **Offene Forderungen** zeigt vier Rechnungen über insgesamt 81.432 €. **Posten anzeigen** führt direkt zu den betreffenden Zeilen. Die Auswertung durchsucht lokale Daten und nutzt feste Regeln.
3. **Bürobedarf Donau GmbH** → **Beleg zuordnen** → **Freigeben**. Der Betrag von 480 € lässt sich vor der Entscheidung mit der Rechnung vergleichen. Die Warteschlange sinkt von vier auf drei Vorgänge. Ein Klick auf **Rückgängig** nimmt die letzte Entscheidung in der geöffneten Zeile zurück.
4. **Druckerei Prater OG** → **Beleg anfordern** → Entwurf bearbeiten. Erst **Aufgabe speichern** legt einen Eintrag in Macros lokaler Aufgabentabelle an. Er lässt sich im Abschlussprojekt öffnen. Es geht keine E-Mail hinaus. Die gleiche Buchung behält beim Wiederholen ihre Aufgaben-ID.
5. **Liquidität** zeigt, was bei einer um bis zu acht Wochen verspäteten Zahlung über 12.000 € passiert. Unter **Wochenwerte und Annahmen** stehen die Einzelwerte und wiederkehrenden Zahlungen. Bereits überfällige Forderungen fließen mangels festem Zahlungsdatum nicht ein.
6. **Quellen** → **Vorlage laden** → **CSV auswählen**. Importe verlangen Bestätigung. Beim erneuten Import erkennt die Demo Dubletten. Verwende ausschließlich erfundene Daten. Pausieren und Aktivieren simulieren den Verbindungsstatus.
7. **Quartal** berechnet den Saldo aus den erfassten Steuerbeträgen der freigegebenen Buchungen. Der Abschluss verlangt eine Bestätigung und sperrt die Periode lokal. Offene Vorgänge bleiben sichtbar. Die Periode lässt sich wieder öffnen. Im CSV-Export stehen deutsche Beträge mit Dezimalkomma. Es gibt keine Übermittlung an Bank, Kanzlei oder Finanzamt.
8. **Werkzeuge** gruppiert 46 Verweise auf die vorhandenen Macro-Ansichten. Über die Kaltenbach-Mail lassen sich Rückfrage, PDF, Firma und Vertrag nachvollziehen. Weitere Beispiele sind Rechnungsroutine, Liquiditätsartefakt, Jahresabschlussprojekt und Besprechung mit der Steuerberatung.
9. **Aktivität** protokolliert die Entscheidungen. **Einrichtung** → **Finanzdaten zurücksetzen** stellt den Finance-Ausgangszustand wieder her. Bereits angelegte Macro-Aufgaben bleiben erhalten. Für einen völlig leeren Teststand ein neues Browserprofil verwenden.

## Technische Einbindung

- `nav.ts` und `route.ts` registrieren einen einzigen neuen Arbeitsbereich über Sidebar, Dock und Split-Router. Standardaktionen laufen über die Komponenten aus `@ui`.
- `destinations.ts` berechnet die Dokument-, E-Mail-, Aufgaben- und Firmenverweise über die UUIDs der vorhandenen Demo-Seeds.
- `state.ts` speichert in der lokalen Demo-Welt pro angemeldeter Person. Vorlagen ändern die Anzeige. Eine bestätigte Rückfrage verwendet das Aufgabenprojekt und die Eigenschaften der vorhandenen Belegaufgabe.
- `ledger.ts` enthält 25 Kontoumsätze und vier Forderungen in ganzen Cent. Die Startwerte der Konten sind 37.200 € und 51.800 €. −32.451,50 € Nettobewegung ergeben 56.548,50 € Kontostand. Die offenen Rechnungen zählen separat.
- Die Demo enthält drei vorhandene Drive-PDFs und ein synthetisches Belegbeispiel für die 480-€-Prüfung. Die übrigen Zeilen haben keine zusätzlichen PDF-Dateien.

## Build und Prüfung

Die allgemeinen Voraussetzungen und die WASM-Pakete beschreibt die [Anleitung zur Offline-Demo](../README.md). Mit installierten Abhängigkeiten und gebautem WASM im Repo-Stamm ausführen.

```sh
(cd apps/web && bunx vite build --mode demo --base ./)
MACRO_FINANCE_DEMO=1 MACRO_DEPS="$PWD" node scripts/offline-html/pack.cjs apps/web/dist Fintaro-Offline.html
node --experimental-strip-types --test apps/web/src/demo/scripts/finance-ledger.test.ts
node scripts/offline-html/finance-smoke.cjs Fintaro-Offline.html
node scripts/offline-html/finance-smoke.cjs Fintaro-Offline.html mobile
```

Für die FIMURA-Einzeldatei statt der Fintaro-Befehle nach dem Vite-Build ausführen.

```sh
MACRO_FINANCE_DEMO=fimura MACRO_DEPS="$PWD" node scripts/offline-html/pack.cjs apps/web/dist FIMURA-Offline.html
MACRO_FINANCE_DEMO=fimura node scripts/offline-html/finance-smoke.cjs FIMURA-Offline.html
MACRO_FINANCE_DEMO=fimura node scripts/offline-html/finance-smoke.cjs FIMURA-Offline.html mobile
```

Der Browserlauf benötigt Playwright mit Chromium und schreibt Prüfprotokoll und Screenshots ins Arbeitsverzeichnis. Optional legt `CHROME` die ausführbare Browserdatei fest. Die Demo lässt sich ohne Webserver per Doppelklick öffnen. Bei einem Paket ohne `MACRO_FINANCE_DEMO` bleibt der bisherige Einstieg erhalten.

Die bisherige Fintaro-Einzeldatei verwendet den veröffentlichten Macro-Webclient aus `gh-pages` (7e9d863c, Webclient e348c65f) mit neu kompiliertem Finanzmodul und integrierten Navigations- und Route-Einträgen. Der Quellzweig basiert auf dem jüngeren Stand 0bf140d4. Auch die Mail, die verknüpfte Rechnung und die Vorschau werden beim Packen aktualisiert. Der vollständige Neubau einschließlich WASM, Aufgabenagent und Tour-Links ist separat zu prüfen. Das Einzelpaket enthält keine zusätzlichen Tutorialvideos und keine Zweitkopie der alternativen Oberfläche Warmthunder.

### Einzeldatei aus dem veröffentlichten Client bauen

Im Stamm des Feature-Branches mit Node 24, npm und Git ausführen. Das Skript ist an die Modulnamen und Exporte genau dieses veröffentlichten Clients gebunden. Es lädt keine fremden Daten, lässt den Client unverändert und schreibt in einen neuen Ordner. Der reguläre Vite-Build oben arbeitet ohne diesen Zwischenschritt.

```sh
work=$(mktemp -d)
git fetch --depth=1 origin 7e9d863c7cebb2f4215040256ba1f912a2232e73
mkdir "$work/client" "$work/deps"
git archive 7e9d863c7cebb2f4215040256ba1f912a2232e73 | tar -xf - -C "$work/client"
export MACRO_DEPS="$work/deps"
npm install --prefix "$MACRO_DEPS" @babel/core@7.29.19 @babel/preset-typescript@7.29.17 \
  acorn@8.19.2 babel-preset-solid@1.9.19 es-module-lexer@1.7.0 esbuild@0.28.2 \
  solid-js@1.9.20 uuid@11.1.1
node --experimental-strip-types scripts/offline-html/finance-client.cjs "$work/client" "$work/finance"
MACRO_FINANCE_DEMO=fimura node scripts/offline-html/pack.cjs "$work/finance" FIMURA-Offline.html
```

Danach mit den beiden Browserläufen oben testen. Die lokale PDF-Vorschau, die Checkliste zum Jahresabschluss und die Rechnungsroutine sind zusätzlich über **Werkzeuge** erreichbar.
