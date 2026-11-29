# Offline-Demo des Macro-Webclients (Kira-Branding)

Die echte Weboberfläche von Macro (Upstream `macro-inc/macro`, Stand 28.11.2026), eins zu eins, ohne Backend und
ohne Cloud. Ein Demo-Backend im Browser beantwortet jede Anfrage mit fiktiven Daten aus dem deutschsprachigen Raum.
Branch: `demo/offline-showcase`.

| | |
| --- | --- |
| **Original-UI** | Kein Nachbau: der echte Webclient, gebaut im Demo-Modus (`VITE_DEMO_MODE`). |
| **Ohne Backend** | `fetch`, XHR, WebSocket, EventSource und Navigationen werden im Browser beantwortet; geprüft: 0 externe Requests, CSP als zweite Sperre. |
| **Deutsch und Englisch** | Oberfläche vollständig übersetzt (4.584 Texte, Sie-Form); Sprache und Demo-Daten live umschaltbar. |
| **Experimentelle Funktionen** | Alle Feature-Flags an (enable-* an, disable-* aus), sechs begründete Ausnahmen. |
| **Offene Upstream-PRs** | 252 von 300 PRs mit UI-Änderungen integriert; Liste: [upstream-prs.md](upstream-prs.md). |
| **Branding Studio** | Marken live wechseln oder neu anlegen: Kira-Vorschläge, Website-Import, Logo Studio, Kontrastprüfung, Export. |
| **Demo-Welt** | Fiktive Alpenblick Software GmbH (Wien) mit Team, Kunden, Projekten; alle Namen und Domains sind erfunden (`.example`). |

## Branding auswählen

Alle acht Marken auf denselben Screens (Deutsch, Desktop 1440 × 900 und Handy). Bild anklicken für volle Größe.
Kontrast: Anzahl der Text-/Flächen-Paare unter WCAG AA (von 23 je Modus). Bewertung aus der Screenshot-Prüfung
(Eindruck / Lesbarkeit, 1–5).

| Marke | Login | Home | Komponenten | Handy |
| --- | --- | --- | --- | --- |
| **Kira · A Editorial** (Standard)<br>Vorschlag, nicht freigegeben<br>`#1f4a5c` · Newsreader / Source Sans 3<br>Kontrast 0 / 0 · Bewertung 4 / 4 | [![](screenshots/branding/kira-editorial/login-klein.jpg)](screenshots/branding/kira-editorial/login.png) | [![](screenshots/branding/kira-editorial/home-klein.jpg)](screenshots/branding/kira-editorial/home.png) | [![](screenshots/branding/kira-editorial/studio-hell-klein.jpg)](screenshots/branding/kira-editorial/studio-hell.png) | [![](screenshots/branding/kira-editorial/handy-klein.jpg)](screenshots/branding/kira-editorial/handy.png) |
| **Kira · B Skulptural**<br>Vorschlag, nicht freigegeben<br>`#3f1dcb` · Bricolage Grotesque / DM Sans<br>Kontrast 0 / 0 · Bewertung 3 / 4 | [![](screenshots/branding/kira-sculptural/login-klein.jpg)](screenshots/branding/kira-sculptural/login.png) | [![](screenshots/branding/kira-sculptural/home-klein.jpg)](screenshots/branding/kira-sculptural/home.png) | [![](screenshots/branding/kira-sculptural/studio-hell-klein.jpg)](screenshots/branding/kira-sculptural/studio-hell.png) | [![](screenshots/branding/kira-sculptural/handy-klein.jpg)](screenshots/branding/kira-sculptural/handy.png) |
| **Kira · C Bento**<br>Vorschlag, nicht freigegeben<br>`#0e7c74` · Nunito / Figtree<br>Kontrast 0 / 0 · Bewertung 4 / 4 | [![](screenshots/branding/kira-bento/login-klein.jpg)](screenshots/branding/kira-bento/login.png) | [![](screenshots/branding/kira-bento/home-klein.jpg)](screenshots/branding/kira-bento/home.png) | [![](screenshots/branding/kira-bento/studio-hell-klein.jpg)](screenshots/branding/kira-bento/studio-hell.png) | [![](screenshots/branding/kira-bento/handy-klein.jpg)](screenshots/branding/kira-bento/handy.png) |
| **Fintaro Workspace**<br>`#192a6e` · Plus Jakarta Sans<br>Kontrast 0 / 0 · Bewertung 3 / 3 | [![](screenshots/branding/fintaro-workspace/login-klein.jpg)](screenshots/branding/fintaro-workspace/login.png) | [![](screenshots/branding/fintaro-workspace/home-klein.jpg)](screenshots/branding/fintaro-workspace/home.png) | [![](screenshots/branding/fintaro-workspace/studio-hell-klein.jpg)](screenshots/branding/fintaro-workspace/studio-hell.png) | [![](screenshots/branding/fintaro-workspace/handy-klein.jpg)](screenshots/branding/fintaro-workspace/handy.png) |
| **SERVAS** (Import von servas.ai)<br>`#e54645` · Manrope<br>Kontrast 0 / 0 · Bewertung 3 / 3 | [![](screenshots/branding/servas/login-klein.jpg)](screenshots/branding/servas/login.png) | [![](screenshots/branding/servas/home-klein.jpg)](screenshots/branding/servas/home.png) | [![](screenshots/branding/servas/studio-hell-klein.jpg)](screenshots/branding/servas/studio-hell.png) | [![](screenshots/branding/servas/handy-klein.jpg)](screenshots/branding/servas/handy.png) |
| **Original Macro**<br>`#61a3e6` · Inter<br>Kontrast 11 / 0 · Bewertung 3 / 2 | [![](screenshots/branding/macro-original/login-klein.jpg)](screenshots/branding/macro-original/login.png) | [![](screenshots/branding/macro-original/home-klein.jpg)](screenshots/branding/macro-original/home.png) | [![](screenshots/branding/macro-original/studio-hell-klein.jpg)](screenshots/branding/macro-original/studio-hell.png) | [![](screenshots/branding/macro-original/handy-klein.jpg)](screenshots/branding/macro-original/handy.png) |
| **Alpenblick Software** (Demo-Firma)<br>`#1d5aa6` · Manrope / Inter<br>Kontrast 0 / 0 · Bewertung 4 / 5 | [![](screenshots/branding/alpenblick/login-klein.jpg)](screenshots/branding/alpenblick/login.png) | [![](screenshots/branding/alpenblick/home-klein.jpg)](screenshots/branding/alpenblick/home.png) | [![](screenshots/branding/alpenblick/studio-hell-klein.jpg)](screenshots/branding/alpenblick/studio-hell.png) | [![](screenshots/branding/alpenblick/handy-klein.jpg)](screenshots/branding/alpenblick/handy.png) |
| **Donautal Logistik** (Demo-Firma)<br>`#0b4f6c` · Work Sans / IBM Plex Sans<br>Kontrast 0 / 0 · Bewertung 4 / 4 | [![](screenshots/branding/donautal/login-klein.jpg)](screenshots/branding/donautal/login.png) | [![](screenshots/branding/donautal/home-klein.jpg)](screenshots/branding/donautal/home.png) | [![](screenshots/branding/donautal/studio-hell-klein.jpg)](screenshots/branding/donautal/studio-hell.png) | [![](screenshots/branding/donautal/handy-klein.jpg)](screenshots/branding/donautal/handy.png) |

Weitere Screens je Marke (Onboarding, Einstellungen, Komponenten dunkel) liegen unter
[`screenshots/branding/<marke>/`](screenshots/branding/).

**Empfehlung aus der Prüfung:** Kira · A Editorial oder Kira · C Bento für Kira; Alpenblick wirkt als Kundenmarke am
stimmigsten. Die drei Kira-Varianten sind Vorschläge: Logo, Schrift und Farben von Kira sind noch nicht entschieden,
deshalb nur eine Wortmarke und kein erfundenes Logo.

## Funktionen

| Bereich | Was die Demo zeigt | Stand |
| --- | --- | --- |
| Anmeldung | Echte Login-Seite; beliebige E-Mail und sechsstelliger Code (`000000` zeigt den Fehlerfall); Abmelden bleibt in der App | fertig |
| Onboarding | Echter Ablauf mit neun Schritten (Willkommen, Vision, Sicherheit, Postfächer, Tools, Team, Plan, Routinen) als neue Mitarbeiterin | fertig |
| Sprache | Deutsch und Englisch für Oberfläche und Demo-Daten, live umschaltbar, bleibt nach Neuladen | fertig |
| Einstellungen | Konto, Darstellung, Sprache, Team (12 Personen, Rollen, Pläne) | fertig |
| Branding Studio | Presets und alle App-Themes, Marke, Logo Studio (Website-Import, Upload, Generator, Vektor-Editor), Farben mit Palettengenerator, Typografie (82 Open-Source-Schriftschnitte), Formen, Kontrast (WCAG 2.2 und APCA, Korrektur per Klick), Farbsehschwäche-Simulation, Komponenten hell/dunkel, Geräte-Vorschau, Export als ZIP (Logos, `brand.json`, CSS-Variablen, Design-Tokens, Tailwind, Brand-Guide, `branding/`-Ordner für echte Builds) | fertig |
| Home | Arbeitsübersicht | Daten in Arbeit |
| E-Mail, Kalender, Kontakte, CRM | Posteingang mit Signal/Noise, Entwürfe, Senden; Termine und Buchungslinks; Pipeline „Vertrieb DACH“ in Euro | Daten in Arbeit |
| Dokumente, Drive, Canvas, Tabellen | Echter Editor mit Zusammenarbeit offline, Kommentare, Versionen, PDF/DOCX/PPTX/XLSX | Daten in Arbeit |
| Kanäle und Calls | Kanäle, DMs, Threads, Reaktionen, Live-Ereignisse; Calls mit lokaler Kamera ohne Medienserver | Daten in Arbeit |
| Aufgaben, Projekte, Datenbanken, Formulare | Liste, Board, Gantt; Projekte wie „Release 4.3“ oder „ISO 27001 & NIS2“ | Daten in Arbeit |
| KI und Agenten | Vorbereitete Antworten, die gestreamt werden, Agenten-Sitzungen, Routinen; optional ein lokales Modell über WebGPU | in Arbeit |
| Ohne Webserver | Start per Doppelklick (`file://`) | geplant |
| Abnahme | Jeder Screen und Button automatisch durchgeklickt (Desktop und Handy, DE und EN) | geplant |

## Neue Funktionen aus offenen Upstream-PRs (Auswahl)

Die wichtigsten der 252 integrierten PRs; alle mit Status und Begründung in [upstream-prs.md](upstream-prs.md).

| Bereich | Funktion | PR |
| --- | --- | --- |
| E-Mail | Antworten, Allen antworten und Weiterleiten als Schaltflächen unter dem Thread | [#10128](https://github.com/macro-inc/macro/pull/10128) |
| E-Mail | Lesebereich mit der Leertaste ein- und ausblenden | [#11516](https://github.com/macro-inc/macro/pull/11516) |
| E-Mail | IMAP-Postfächer im Web einrichten | [#12265](https://github.com/macro-inc/macro/pull/12265), [#12264](https://github.com/macro-inc/macro/pull/12264) |
| Kalender | Aufgabe für den angezeigten Tag anlegen | [#10001](https://github.com/macro-inc/macro/pull/10001) |
| Kalender | Helles Kalenderraster | [#12247](https://github.com/macro-inc/macro/pull/12247) |
| Agenten | KI-Begleiter (Maskottchen) | [#8189](https://github.com/macro-inc/macro/pull/8189) |
| Agenten | HTML-Code-Modus mit Artifacts | [#10170](https://github.com/macro-inc/macro/pull/10170) |
| Agenten | Agenten-Profile und -Dashboards | [#10675](https://github.com/macro-inc/macro/pull/10675) |
| Agenten | Archiv-Filter, Arbeitsanzeige und PR-Status in der Agentenliste | [#9972](https://github.com/macro-inc/macro/pull/9972) |
| Agenten | Hintergrund-Jobs im Code-Modus, abbrechbar | [#11642](https://github.com/macro-inc/macro/pull/11642) |
| Agenten | Berechtigungen im Chat und auf der Berechtigungsseite | [#11401](https://github.com/macro-inc/macro/pull/11401), [#11851](https://github.com/macro-inc/macro/pull/11851) |
| Kanäle | Link-Vorschauen | [#9838](https://github.com/macro-inc/macro/pull/9838) |
| Kanäle | Private Agenten-Threads | [#10132](https://github.com/macro-inc/macro/pull/10132) |
| Routinen | Auslöser nach Ort | [#10070](https://github.com/macro-inc/macro/pull/10070) |
| Canvas | Einzelne Elemente verlinken und erwähnen | [#12090](https://github.com/macro-inc/macro/pull/12090) |
| Canvas | Folienübergänge im Präsentationsmodus | [#10661](https://github.com/macro-inc/macro/pull/10661) |
| Suche | Datenbankzeilen und die Chat-Ansicht über Cmd+K finden | [#12056](https://github.com/macro-inc/macro/pull/12056), [#10761](https://github.com/macro-inc/macro/pull/10761) |
| CRM | Telefonnummern bei Kontakten, Import von Dialpad-Anrufen, Salesforce-Import | [#9586](https://github.com/macro-inc/macro/pull/9586), [#9428](https://github.com/macro-inc/macro/pull/9428), [#12270](https://github.com/macro-inc/macro/pull/12270) |
| Aufgaben | Status und Titel direkt in Erwähnungen bearbeiten | [#7754](https://github.com/macro-inc/macro/pull/7754) |
| Oberfläche | Seitenleiste entlang jedes Docks, Team-Logo im Dock | [#11638](https://github.com/macro-inc/macro/pull/11638), [#11662](https://github.com/macro-inc/macro/pull/11662) |
| Oberfläche | Einklappbarer Seitenbereich auf breiten Touch-Geräten | [#12223](https://github.com/macro-inc/macro/pull/12223) |
| Oberfläche | Hinweise erscheinen über Eingabefeldern; die Kein-Zugriff-Seite nennt das Element | [#11800](https://github.com/macro-inc/macro/pull/11800), [#8283](https://github.com/macro-inc/macro/pull/8283) |
| Integrationen | Verbindungsseite für Agenten-Apps | [#8168](https://github.com/macro-inc/macro/pull/8168) |

## Screenshot-Prüfung

Alle 56 Screenshots wurden automatisch geprüft (0 Seitenfehler, 0 Konsolenfehler, 0 externe Requests) und einzeln
angesehen. Offen und als Nächstes in Arbeit:

- Fest einprogrammierte englische Texte auf deutschen Seiten (Login, Onboarding, Home-Tour, „What should we work on?“,
  „No activity yet“, Seite „Darstellung“).
- Home ist leer, bis die Fachdaten fertig sind.
- Die Home-Tour öffnet sich von selbst und verdeckt das Eingabefeld.
- Login und Onboarding übernehmen die Markenfarben noch nicht ganz.
- In der hellen Studio-Ansicht zeigt das dunkle Vorschaufeld doppelte Rahmen; Theme-Namen werden abgeschnitten.

## Starten

Voraussetzung: Abhängigkeiten installiert (`bun install`) und die WASM-Pakete gebaut (`bun run dev:prepare` in `apps/web`).

```sh
cd apps/web
VITE_DEMO_MODE=true VITE_DISABLE_BROWSER_TURSO_CACHE=true MACRO_DEV_HTTPS=false \
  bunx vite -c vite.config.ts --port 3005 --strictPort
# http://localhost:3005/  (Routen im Hash, z. B. #/home)
```

Produktions-Build der Demo (liest `.env.demo`, Basis `/app`):

```sh
cd apps/web
bunx vite build -c vite.config.ts --mode demo
mkdir -p /tmp/demo-serve && ln -sfn "$PWD/dist" /tmp/demo-serve/app
python3 -m http.server 3006 -d /tmp/demo-serve   # http://localhost:3006/app/
```

| URL-Parameter | Wirkung |
| --- | --- |
| `?demo-reset` | Demo-Daten neu anlegen, angemeldet als Lena Hofer |
| `?demo-start=onboarding` | Neue Mitarbeiterin durchläuft das echte Onboarding |
| `?demo-start=signed-out` | Echte Login-Seite |
| `?demo-locale=de` / `en` | Sprache und Demo-Daten wählen |
| `?demo-fast` | Ohne simulierte Wartezeiten |

Technik und Erweiterung (Router, Store, GraphQL, Websockets, Seeds): [`apps/web/src/demo/README.md`](../../apps/web/src/demo/README.md).

## English summary

An offline build of the real Macro web client (upstream `macro-inc/macro`, 2026-11-28) with an in-browser demo backend:
no server, no cloud, zero external requests. German and English interface and demo data, every experimental flag on,
252 of 300 open upstream UI pull requests integrated, and a Branding Studio with three Kira brand proposals, website
import, contrast checks (WCAG 2.2 and APCA) and brand-kit export. Domain demo data (mail, calendar, documents, channels,
tasks, CRM, AI), `file://` packaging and the full end-to-end acceptance run are in progress.
