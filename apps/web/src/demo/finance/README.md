# Fintaro · Finanzen in Macro

Dieser Zweig erweitert die deutsche Offline-Demo für die fiktive Alpenblick Software GmbH. In der Desktop-Seitenleiste steht **Finanzen** unter **Start**, am Handy neben der Glocke. Im unveränderten Produktbetrieb bleibt die Route deaktiviert.

**Start im Demo-Build** über `?demo-brand=fintaro-workspace&demo-locale=de&workspace-shell=off#/finance`. Die Variante verwendet das Fintaro-Markenpaket des Branding Studio und die normale Macro-Navigation. Der Inhalt ist auf den 11. Dezember 2026 festgelegt.

## Rundgang in drei Minuten

1. **Übersicht** zeigt Kontostand, Forderungen, Prüfbedarf und den Quartalsstand. In der Geschäftsführung steht die Liquidität zuerst. Mit **Anpassen** lassen sich die Bausteine für jede Ansicht einzeln sortieren und ausblenden. Die Vorlagen stammen aus den Abteilungen Office und Geschäftsführung der Workspace-Shell. Der Wechsel ändert keine Berechtigungen.
2. **Finanzen fragen** → **Offene Forderungen** zeigt drei Rechnungen über insgesamt 30.240 €. **Posten anzeigen** führt direkt zu den betreffenden Zeilen. Die Auswertung durchsucht lokale Daten und nutzt feste Regeln.
3. **Bürobedarf Donau GmbH** → **Beleg zuordnen** → **Freigeben**. Der Betrag von 480 € lässt sich vor der Entscheidung mit der Rechnung vergleichen. Die Warteschlange sinkt von vier auf drei Vorgänge. Ein Klick auf **Rückgängig** nimmt die letzte Entscheidung in der geöffneten Zeile zurück.
4. **Druckerei Prater OG** → **Beleg anfordern** → Entwurf bearbeiten. Erst **Aufgabe speichern** legt einen Eintrag in Macros lokaler Aufgabentabelle an. Er lässt sich im Abschlussprojekt öffnen. Es geht keine E-Mail hinaus. Die gleiche Buchung behält beim Wiederholen ihre Aufgaben-ID.
5. **Liquidität** zeigt, was bei einer um bis zu acht Wochen verspäteten Zahlung über 12.000 € passiert. Unter **Wochenwerte und Annahmen** stehen die Einzelwerte und wiederkehrenden Zahlungen. Bereits überfällige Forderungen fließen mangels festem Zahlungsdatum nicht ein.
6. **Quellen** → **Vorlage laden** → **CSV auswählen**. Importe verlangen Bestätigung. Beim erneuten Import erkennt die Demo Dubletten. Verwende ausschließlich erfundene Daten. Pausieren und Aktivieren simulieren den Verbindungsstatus.
7. **Quartal** berechnet den Saldo aus den erfassten Steuerbeträgen der freigegebenen Buchungen. Der Abschluss verlangt eine Bestätigung und sperrt die Periode lokal. Offene Vorgänge bleiben sichtbar. Die Periode lässt sich wieder öffnen. Im CSV-Export stehen deutsche Beträge mit Dezimalkomma. Es gibt keine Übermittlung an Bank, Kanzlei oder Finanzamt.
8. **Werkzeuge** gruppiert 46 Verweise auf die vorhandenen Macro-Ansichten. Über die Kaltenbach-Mail lassen sich Rückfrage, PDF, Firma und Vertrag nachvollziehen. Weitere Beispiele sind Rechnungsroutine, Liquiditätsartefakt, Jahresabschlussprojekt und Besprechung mit der Steuerberatung.
9. **Aktivität** protokolliert die Entscheidungen. **Einrichtung** → **Finanzdaten zurücksetzen** stellt den Finance-Ausgangszustand wieder her. Bereits angelegte Macro-Aufgaben bleiben erhalten. Für einen völlig leeren Teststand ein neues Browserprofil verwenden.

## Technische Einbindung

Der Arbeitsbereich verwendet zwölf Komponenten aus Macro. `Panel` und `Scroll` bilden den Rahmen. `Card`, `Item` und `NavRow` zeigen die Finanzdaten. `Badge`, `CountBadge`, `ProgressRing`, `Hotkey`, `Button`, `Tabs` und `Input` kommen ebenfalls aus `@ui`. Die Anordnung der Bereiche, die Finanzlogik und das SVG der 13-Wochen-Vorschau gehören zum Modul. Die Demodaten bleiben lokal. Für die Finanzfunktionen ist kein AJAX-Backend erforderlich.

- `nav.ts` und `route.ts` registrieren einen einzigen neuen Arbeitsbereich über Sidebar, Dock und Split-Router. Standardaktionen laufen über die Komponenten aus `@ui`.
- `destinations.ts` berechnet die Dokument-, E-Mail-, Aufgaben- und Firmenverweise über die UUIDs der vorhandenen Demo-Seeds.
- `state.ts` speichert in der lokalen Demo-Welt pro angemeldeter Person. Vorlagen ändern die Anzeige. Eine bestätigte Rückfrage verwendet das Aufgabenprojekt und die Eigenschaften der vorhandenen Belegaufgabe.
- `ledger.ts` enthält 26 Kontoumsätze und drei Forderungen in ganzen Cent. Die Startwerte der Konten sind 37.200 € und 51.800 €. 20.360,50 € Nettobewegung ergeben 109.360,50 € Kontostand. Die offenen Rechnungen zählen separat.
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

Der Browserlauf benötigt Playwright mit Chromium und schreibt Prüfprotokoll und Screenshots ins Arbeitsverzeichnis. Optional legt `CHROME` die ausführbare Browserdatei fest. Die Demo lässt sich ohne Webserver per Doppelklick öffnen. Bei einem Paket ohne `MACRO_FINANCE_DEMO` bleibt der bisherige Einstieg erhalten.

Die getestete Einzeldatei verwendet den veröffentlichten Macro-Webclient aus `gh-pages` (7e9d863c, Webclient e348c65f) mit neu kompiliertem Finanzmodul und integrierten Navigations- und Route-Einträgen. Der Quellzweig basiert auf dem jüngeren Stand 0bf140d4. Der vollständige Build aller WASM-Pakete dieses Quellzweigs ist separat zu prüfen. Das Einzelpaket enthält keine zusätzlichen Tutorialvideos und keine Zweitkopie der alternativen Oberfläche Warmthunder.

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
MACRO_FINANCE_DEMO=1 node scripts/offline-html/pack.cjs "$work/finance" Fintaro-Offline.html
```

Danach mit den beiden Browserläufen oben testen. Die lokale PDF-Vorschau, die Checkliste zum Jahresabschluss und die Rechnungsroutine sind zusätzlich über **Werkzeuge** erreichbar.

## Rückkehr aus Macro

Nach dem Öffnen einer Aufgabe, eines Belegs oder eines Kontakts aus der Buchungsansicht bietet die Übersicht **Weiterprüfen** an. Im Sitzungsspeicher steht nur die zuletzt verlassene Vorgangs-ID je Demo-Benutzer. **Ausblenden** oder das Zurücksetzen der Finanzdaten löscht die Zuordnung. Innerhalb der Prüfliste wechseln die Pfeiltasten die markierte Zeile. Die Eingabetaste öffnet sie, Escape kehrt zur Liste zurück. Texteingaben, Dialoge und offene Bestätigungen sind von dieser Abkürzung ausgenommen.

## Prüfung auf dem MacBook

- **Prüfung starten** öffnet den ersten ungeklärten Bankumsatz. Die Aktion erscheint, solange offene Prüffälle vorliegen und die Übersicht im Lesemodus ist.
- Ab 900 px Platz im Macro-Bereich bleiben Liste und Detail nebeneinander geöffnet. Beide Seiten scrollen unabhängig. **Fokus** blendet die Liste aus. Schmalere Bereiche zeigen automatisch das Detail mit Vor- und Zurücknavigation.
- Die Prüfreihenfolge folgt beim Öffnen dem Suchergebnis, der gefilterten Buchungsliste oder dem jeweiligen Abschnitt der Übersicht. Eine Freigabe bleibt bis zum Wechsel sichtbar. **Nächster Prüffall** überspringt geklärte Buchungen und beginnt am Ende wieder vorne.
- **J** und **K** wechseln die Buchung. Im Listenbereich funktionieren auch die Pfeiltasten. **Escape** schließt zuerst die Vorschau, dann den Fokus und schließlich die Prüfung. Tastenkombinationen mit Modifikatortasten gehören weiterhin zu Macro.
- In der Prüfliste öffnet die Leertaste bei **Rechenzentrum Süd**, **Moser** und **Kaltenbach** die erste PDF-Seite. Alternativ **Vorschau** wählen. Klick oder Eingabetaste vergrößert den Beleg. Das vollständige PDF öffnet über den Drive-Verweis. Dafür werden die mitgelieferten PDFs und der PDF-Worker aus Macro verwendet.
- Ungespeicherte Aufgabenentwürfe bleiben je Buchung bis zum Verwerfen, Speichern, Zurücksetzen oder Verlassen des Finanzmoduls im Arbeitsspeicher. Ein Neuladen verwirft Entwürfe. Der Demo-Speicher enthält nur die ausdrücklich gespeicherte Aufgabe.

### Suche, Aufgaben und Rückkehr

- Mit **↓** aus der Buchungssuche zum ersten Treffer springen, mit **↑** wieder zurück. Bei genau einem Treffer öffnet **Enter** die Buchung. **Escape** im Suchfeld entfernt den Suchtext.
- **Mit Aufgabe** zeigt Buchungen mit einer noch vorhandenen Macro-Aufgabe. Die Liste liest den Aufgabenbestand direkt, auch nach einem Zurücksetzen der Finanzdaten. Eine zweite Bearbeitung überschreibt keine vorhandene Aufgabe. Bei einem Konflikt bleibt der Entwurf zum Kopieren geöffnet.
- **Entwürfe** sammelt ungespeicherte Rückfragen im geöffneten Finanzmodul. Beim Wechsel zwischen Vorgängen bleibt der Text erhalten. Erst **Verwerfen** oder **Aufgabe speichern** beendet die Bearbeitung. Ein Finanz-Reset, Verlassen des Moduls oder Neuladen verwirft alle offenen Entwürfe.
- Aus **Aktivität** öffnet **Zum Vorgang** die Buchung. **Zurück** setzt den Fokus auf den Ausgangseintrag.

## Gehostete Demo mit bcli prüfen

Der gehostete Lauf verwendet eine eigene, autorisierte bcli-Cloudsession und Playwright über CDP. Bei einer HTTPS-Adresse verlangt der Test eine laufende Remote-Sitzung. Er öffnet für jeden Test einen eigenen Browserkontext ohne gespeicherte Anmeldungen. Die URL darf keinen Schlüssel enthalten. Bei einer geschützten Site den Testzugriff über die Umgebung des Runners bereitstellen. `FINANCE_SITE_ORIGIN` muss genau dem Ursprung der Site entsprechen. `FINANCE_SITE_TOKEN` bleibt im Arbeitsspeicher und wird ausschließlich an diesen Ursprung gesendet. Keine Zugangs- oder Sitzungsdaten in die Protokolle übernehmen.

```sh
# Die Sitzungs-ID und der Ursprung stammen aus der aktuellen eigenen Sitzung.
export BCLI_CDP_URL="$(bcli --env cloud session url "$SID")"
node scripts/offline-html/finance-smoke.cjs "$FINANCE_SITE_ORIGIN"
node scripts/offline-html/finance-smoke.cjs "$FINANCE_SITE_ORIGIN" mobile
unset BCLI_CDP_URL FINANCE_SITE_TOKEN
```

Die vom Tester angelegte Sitzung auch bei Fehlern mit `bcli --env cloud session stop "$SID"` schließen und den Zustand prüfen. Bei einem nicht erreichbaren Exit-Node bleibt die Browserprüfung offen. Die bisherige Offline-Abnahme und die Prüfung der veröffentlichten URL sind getrennt zu dokumentieren.
