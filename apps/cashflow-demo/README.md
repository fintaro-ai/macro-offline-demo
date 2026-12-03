# Cashflow-Dashboard (offline)

Ein Liquiditäts-Dashboard für ein kleines österreichisches Unternehmen (EUR, de-AT), das **komplett
offline** im Browser läuft. Es zeigt:

- den Kontostand und vier Kennzahlen: Netto der letzten 30 Tage, Burn-Rate, Runway und die geplanten Zahlungen der nächsten 30 Tage,
- den Kontoverlauf mit Prognose in drei Szenarien (Basis, Vorsichtig, Optimistisch) und einer Mindestreserve von 5.000 €,
- Einnahmen und Ausgaben pro Monat sowie die Ausgaben nach Kategorie, jeweils mit Tooltip und einer „Tabelle“-Ansicht,
- Hinweise und Warnungen (große Abbuchungen, Unterschreitung der Reserve), anstehende Zahlungen und alle Buchungen mit Filter und Suche,
- einen **Agenten**: Ein Live-Cursor führt durch das Dashboard und erklärt es (Agent-Tour). Das Agent-Protokoll zeigt
  seine stündlichen Prüfungen von 08:00 bis 18:00 und den Tagesabschluss.

Ohne Abhängigkeiten und ohne Build-Schritt: Vanilla-ES-Module, handgezeichnete SVG-Diagramme, Systemschriften.
Der verbindliche Bauvertrag ist [`SPEC.md`](SPEC.md).

## Offline-Garantie

- **Keine externen Ressourcen:** kein CDN, keine Web-Fonts, keine Analytics. Alle Dateien kommen aus diesem Ordner.
- **Content-Security-Policy** in `index.html`: `default-src 'self'; connect-src 'self'; …`. Der Browser blockiert
  damit jede Verbindung zu einem fremden Host, auch wenn Code es versuchen würde.
- **Der Server** (`server.mjs`) lauscht nur auf `127.0.0.1`, liefert nur Dateien aus diesem Ordner aus (kein
  Path-Traversal, keine versteckten Dateien, keine Verzeichnislisten) und sendet `Cache-Control: no-store`.
- **Importierte Daten bleiben im Browser.** Die Datei wird lokal gelesen und nur im Arbeitsspeicher gehalten. Sie wird
  nicht hochgeladen und nicht im Browser gespeichert (kein `localStorage`). Nach einem Neuladen ist wieder die Demo aktiv.
- **Geprüft:** Der E2E-Test bricht jede Anfrage an einen anderen Host als `127.0.0.1`/`localhost` ab und protokolliert sie.
  Er erwartet null solche Anfragen. Danach schaltet er den Browser offline (`context.setOffline(true)`) und bedient das
  Dashboard weiter.

## Starten

Voraussetzung: Node.js ab Version 20. Ein `npm install` ist nicht nötig.

```bash
cd apps/cashflow-dashboard
npm start                 # http://127.0.0.1:4173/
PORT=8080 npm start       # anderer Port
```

Ein lokaler Server ist nötig, weil Browser ES-Module nicht über `file://` laden. Als Modul lässt sich der Server auch
programmatisch starten: `const { port, close } = await startServer({ port: 0 })`. Port `0` wählt einen freien Port.

## Demo-Daten und lokale Daten

### Demo (Standard)

Ohne weitere Angaben zeigt das Dashboard die **Offline-Demo**: eine frei erfundene kleine IT-GmbH mit erfundenen
Kunden. Die Daten werden mit einem festen Seed (`mulberry32`, Seed 42) erzeugt und sind daher bei jedem Laden gleich.
„Heute“ ist der **02.12.2026**, und der Kontostand beträgt genau **18.000,00 €**. Gebuchte Umsätze laufen ab
01.01.2026, geplante bis 31.05.2027. Im Szenario „Vorsichtig“ fällt die Prognose am 28.03.2027 unter die Reserve.

### Eigene Daten

Echte Finanzdaten gehören **nie** ins Git-Repository. Es gibt zwei Wege:

1. **Datei importieren:** Über „Daten importieren“ eine `.csv`- oder `.json`-Datei wählen. Das Badge wechselt auf
   „Lokale Daten“. „Demo laden“ schaltet zurück.
2. **`data/local.json`:** Die Datei in `data/` ablegen und `http://127.0.0.1:4173/?data=local` öffnen. Fehlt sie oder ist sie
   ungültig, zeigt das Dashboard die Demo und einen Hinweis. `data/.gitignore` schließt `local.json`, `local.csv` und
   `*.local.*` aus, damit diese Dateien nie committet werden.

Alle Zahlen leiten sich aus der Datei ab. „Heute“ ist `meta.today` oder, bei CSV und reinem JSON-Array, das
**späteste gebuchte Datum**. Die Systemuhr wird nie verwendet.

#### JSON-Format

Ein vollständiges Dataset:

```json
{
  "meta": {
    "source": "local", "currency": "EUR", "today": "2026-11-20",
    "openingBalance": 7250, "openingDate": "2026-07-01", "label": "Lokale Daten"
  },
  "transactions": [
    { "id": "t1", "date": "2026-07-21", "amount": 3480, "category": "kunden",
      "label": "RE-0001 Musterfirma Alpha", "status": "booked" },
    { "id": "t2", "date": "2026-12-15", "amount": -1180, "category": "steuer",
      "label": "UVA Q3", "status": "planned", "recurring": "quarterly" }
  ]
}
```

Alternativ geht ein reines Array von Buchungen (`[{ "date": …, "amount": …, … }]`). Für jede Buchung gilt:

- `amount` ist positiv für eine Einnahme und negativ für eine Ausgabe.
- `status` ist `booked` (Datum ≤ heute) oder `planned` (Datum > heute).
- Das Datum ist ISO `JJJJ-MM-TT`.

#### CSV-Format

```csv
Datum;Betrag;Kategorie;Bezeichnung;Status
01.07.2026;7.250,00;opening;Anfangssaldo;gebucht
21.07.2026;3.480,00;kunden;RE-0001 Musterfirma Alpha;gebucht
15.12.2026;-1.180,00;steuer;UVA Q3;geplant
```

- **Trennzeichen:** `;`, `,` oder Tabulator. Anführungszeichen, BOM und Windows-Zeilenenden sind erlaubt. Ein Anführungszeichen
  mitten im Text (z. B. `Monitor 27"`) bleibt ein normales Zeichen; nur am Feldanfang öffnet es ein Feld in Anführungszeichen.
- **Spalten:** `date, amount, category, label, status`. Die deutschen Namen `Datum, Betrag, Kategorie, Bezeichnung, Status`
  gehen ebenfalls. Optional sind `counterparty`/`Gegenpartei`, `id` und `recurring`.
- **Beträge:** deutsch oder international, z. B. `1.234,56`, `-1.234,56`, `1234.5`, `1,234.56`, `€ 12,00` oder `(50,00)`.
  Ein Punkt vor genau drei Ziffern gruppiert Tausender (`1.234` = 1.234 €), ein Komma ist das Dezimaltrennzeichen. Mehrdeutige
  Beträge wie `2,500` (gelesen als 2,50 €) und Beträge mit mehr als zwei Nachkommastellen (auf Cent gerundet) erzeugen einen Hinweis.
- **Datum:** `TT.MM.JJJJ` oder `JJJJ-MM-TT`.
- **Status:** `gebucht`/`booked` oder `geplant`/`planned`. Fehlt der Status, wird er aus dem Datum abgeleitet.
- **Anfangssaldo:** Eine Zeile mit der Kategorie `opening` setzt den Anfangssaldo und das Startdatum. Ohne sie ist der Anfangssaldo 0.
- **Kurzer Verlauf:** Burn-Rate, Runway und der Kategorie-Trend rechnen nur mit vollen Monaten ab dem Monat des Startdatums.
  Leere Monate davor zählen nicht als Monate ohne Ausgaben; ohne einen vollen Monat steht dort „noch offen“.
- **Kategorie:** die id oder die Bezeichnung (siehe Tabelle). Unbekannte Kategorien werden zu `buero` und erzeugen einen Hinweis.
- **Fehler:** Jeder Fehler ist auf Deutsch und nennt die Zeile, z. B. „Zeile 3: Ungültiges Datum „31.02.2026“ …“. Bei einem
  Fehler bleiben die bisherigen Daten aktiv.

| id | Bezeichnung | Art |
|---|---|---|
| `kunden` | Kundenprojekte | Einnahme |
| `abos` | Wartung & Retainer | Einnahme |
| `foerderung` | Förderungen & Sonstiges | Einnahme |
| `personal` | Freelancer & Personal | Ausgabe |
| `steuer` | Steuern & Abgaben | Ausgabe |
| `sv` | SVS & Versicherungen | Ausgabe |
| `ki` | KI & Software-Abos | Ausgabe |
| `infra` | Hosting & Server | Ausgabe |
| `buero` | Büro & Sonstiges | Ausgabe |

Ein vollständiges, frei erfundenes Beispiel liegt in [`tests/fixtures/local-sample.csv`](tests/fixtures/local-sample.csv)
(27 Datenzeilen: der Anfangssaldo und 26 Buchungen, davon 5 geplant; Kontostand 14.401,40 € am 20.11.2026). Der
E2E-Test importiert genau diese Datei.

## URL-Parameter

| Parameter | Werte | Wirkung |
|---|---|---|
| `theme` | `light`, `dark` | Erzwingt helles oder dunkles Design. Ohne Angabe gilt die Systemeinstellung. |
| `scenario` | `base`, `conservative`, `optimistic` | Startet mit diesem Prognose-Szenario. |
| `tour` | `1` | Startet die Agent-Tour direkt nach dem Laden. |
| `tourSpeed` | `normal`, `fast` | Tempo der Tour: normal etwa 900 ms pro Bewegung, fast etwa 80 ms (für Tests). |
| `hour` | `8` … `18` | Zeigt das Agent-Protokoll zu dieser Uhrzeit. Der Tagesabschluss erscheint erst ab 18. |
| `data` | `local` | Lädt `data/local.json` statt der Demo. |

Beispiele: `/?theme=dark&scenario=conservative`, `/?tour=1&tourSpeed=fast`, `/?hour=10`.

## Agent-Tour

„Agent-Tour starten“ (oder `?tour=1`) lässt einen Cursor mit dem Abzeichen „Agent“ über die Seite gleiten. Neben ihm
erklärt eine Sprechblase jeden Schritt, und das Ziel bekommt einen Fokusring. Die Schritte:

1. Begrüßung im Kopfbereich
2. Kontostand
3. Runway
4. Kontoverlauf, mit Hover und Tooltip
5. Klick auf „Vorsichtig“: die Prognose fällt unter die Reserve
6. Hinweise und Warnungen
7. Einnahmen und Ausgaben pro Monat
8. Ausgaben nach Kategorie
9. Agent-Protokoll
10. zurück zu „Basis“
11. „Fertig“

**Esc** oder „Tour stoppen“ beendet die Tour jederzeit. Mit `prefers-reduced-motion` springt der Cursor, statt zu gleiten.
Für Tests steht der Zustand in `window.__tour = { running, step, total, done }`.

## Agent-Protokoll

Der Agent prüft die Daten jede volle Stunde von 08:00 bis 18:00. Das ergibt elf Einträge: Kontostand-Prüfung, Rechnungen
im Blick, große Abbuchungen, Steuertermine, Szenario-Prüfung, Kategorie-Trend, Burn-Rate und Runway, letzte 30 Tage,
Reserve-Prüfung, Wochenvorschau und um 18:00 den **Tagesabschluss**. Der Tagesabschluss enthält den Kontostand, das
Wichtigste und die nächsten Schritte.

Jede Zahl im Text wird aus den Daten berechnet. Das Protokoll ist deterministisch und passt sich nach einem Import an.
„Tag im Zeitraffer abspielen“ spielt den Tag von 08:00 bis 18:00 Eintrag für Eintrag ab. Mit `?hour=10` zeigt das
Protokoll den Stand um 10:00, also drei Einträge und noch keinen Tagesabschluss.

## Tests

```bash
npm test                  # Unit-Tests, danach E2E-Tests mit Screenshots und Video
npm run test:unit         # node --test tests/unit/  (reine Datenschicht, ohne Browser)
npm run test:e2e          # node tests/e2e/run.mjs   (Playwright, Chromium)
npm run screenshots       # nur Screenshots und Tour-Video
```

Der E2E-Runner verwendet die Playwright-**Bibliothek** (nicht `@playwright/test`). Sie muss global installiert und über
`NODE_PATH` erreichbar sein. Der Runner startet `server.mjs` selbst auf einem freien Port. Er gibt pro Schritt eine
`PASS`/`FAIL`-Zeile und am Ende eine Zusammenfassung aus. Schlägt ein Schritt fehl, endet er mit Exit-Code 1.

| Test | Prüft |
|---|---|
| a | Die Seite lädt (`body[data-ready="1"]`), ohne Konsolenfehler und ohne externe Anfragen. Danach ist der Browser offline, und die Bedienung funktioniert weiter. |
| b | Jede `data-testid` aus SPEC.md ist vorhanden (Cursor und Sprechblase erst nach dem Tourstart). Jedes Bedienelement hat einen zugänglichen Namen. Jeder Abschnitt hat eine sichtbare Überschrift. |
| c | Der Kontostand zeigt „18.000,00 €“. |
| d | Die Szenario-Buttons setzen `aria-pressed` und ändern die Prognoselinie. Bei „Vorsichtig“ erscheint eine Reserve-Warnung. |
| e | Hover über jedem Diagramm zeigt einen sichtbaren Tooltip. |
| f | Kategorie-Filter und Suche verringern die Zahl der Buchungszeilen. |
| g | Die „Tabelle“-Schalter blenden die Tabellen ein und wieder aus. |
| h | Der CSV-Import wechselt auf „Lokale Daten“ und aktualisiert die Kennzahlen. Kaputte Dateien erzeugen eine deutsche Fehlermeldung. |
| i | Das Agent-Protokoll hat 11 Einträge und den Tagesabschluss. `?hour=10` zeigt 3 Einträge. Der Zeitraffer spielt den Tag ab. |
| j | Die Tour (schnell) läuft bis zum Ende. Der Cursor ist sichtbar, und die Sprechblase wechselt. Esc stoppt einen zweiten Lauf. |
| k | Der Design-Schalter setzt `data-theme="dark"`. |
| l | Bei 390 px Breite gibt es weder hell noch dunkel einen horizontalen Scrollbalken. |

Optionen für `node tests/e2e/run.mjs`:

- `--screenshots-only`: nur Screenshots und Video
- `--skip-screenshots`: nur Tests
- `--skip-video`: alles außer dem Video
- `--grep <text>`: nur Schritte, deren Name den Text enthält

Bei einem Fehler legt der Runner ein Bildschirmfoto im Temp-Ordner ab (`$TMPDIR/cashflow-e2e/failures/`). Die
Umgebungsvariable `CASHFLOW_E2E_TMP` setzt einen anderen Ordner.

## Screenshots

`npm run screenshots` (und `npm run test:e2e`) schreibt nach [`screenshots/`](screenshots/), mit `deviceScaleFactor` 2:

| Datei | Inhalt |
|---|---|
| `01-desktop-hell.png` | Desktop 1440 px, hell, ganze Seite |
| `02-desktop-dunkel.png` | Desktop 1440 px, dunkel, ganze Seite |
| `03-mobil-hell.png` | Mobil 390 × 844, hell, ganze Seite |
| `04-mobil-dunkel.png` | Mobil 390 × 844, dunkel, ganze Seite |
| `05-agent-tour.png` | mitten in der Tour: Cursor und Sprechblase über dem Kontoverlauf |
| `06-agent-protokoll.png` | das Agent-Protokoll mit Tagesabschluss |
| `07-szenario-vorsichtig.png` | Kontoverlauf im Szenario „Vorsichtig“ mit Reserve-Warnung |
| `08-import-lokal.png` | das Dashboard nach dem Import von `local-sample.csv` |
| `agent-tour.webm` | die ganze Tour in normalem Tempo als Video (1280 × 800) |

Die Demo verwendet weder Zufall noch die Systemuhr. Die Screenshots sind daher reproduzierbar.

## Aufbau

```
index.html            Einstieg, lädt nur src/ui/app.js
server.mjs            statischer Server (127.0.0.1, PORT, Standard 4173)
src/data/             Datenmodell, Demo-Daten, Import (reine ES-Module, ohne DOM)
src/ui/               App und SVG-Diagramme
src/agent/            Agent-Protokoll (log.js), Panel, Tour und deren Styles
data/                 Platz für lokale Daten (gitignored)
tests/unit/           Unit-Tests (node --test)
tests/e2e/run.mjs     E2E-Runner, Screenshots, Video
tests/fixtures/       erfundene Beispieldateien
```
