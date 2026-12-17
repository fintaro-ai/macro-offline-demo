# Offline-Demo des Macro-Webclients

**[Dashboard Builder](dashboard-builder/README.md)** · Vorlagen, Modulkatalog, native HTML-Artefakte, Versionsvergleich, Direktstart und Offline-Paket.

**Finanzmodul im Entwicklungsstand** · [Belegprüfung öffnen und testen](finance-review.md). Die veröffentlichten Downloads unten haben jeweils einen eigenen Versionsstand.


Die echte Weboberfläche von Macro (Upstream `macro-inc/macro`, Stand 28.11.2026), eins zu eins, ohne Backend und
ohne Cloud. Ein Demo-Backend im Browser beantwortet jede Anfrage mit fiktiven Daten aus dem deutschsprachigen Raum.
Einzige Ausnahme: Gibt eine vortragende Person dem Live-Agenten einen Claude-API-Schlüssel, gehen seine Anfragen an `api.anthropic.com`; der Schlüssel bleibt nur in diesem Browser.
Quellstand und weitere Entwicklung liegen auf [`main`](https://github.com/fintaro-ai/macro-offline-demo/tree/main). Die [Offline-Downloads](https://github.com/fintaro-ai/macro-offline-demo/releases) sind nach gebauter Revision gekennzeichnet.
Die Demo lässt sich auch als statische Website veröffentlichen, etwa auf GitHub Pages: [HOSTING.md](HOSTING.md).

**Fintaro · Rechnung prüfen** öffnet im echten Postfach die Rechnung 2026-1187 und einen bearbeitbaren Entwurf.
Unter „Link für die nächsten Besucher“ den fertigen Link wählen oder an die lokale Demo-Datei anhängen

`?demo-preset=minimal&demo-clean&demo-brand=fintaro-workspace#/mail/3e3e812f-8166-505a-9041-fb3b167c73ff`

Zum ersten Test ein frisches Browserprofil verwenden. Der Link setzt keine Daten zurück. Eine bereits geladene
Beispielwelt behält ihren bisherigen Mailverlauf. Der blaue Sendepfeil arbeitet nur innerhalb der Demo.

Die normale Adresse zeigt Macro main und sonst nichts: die Original-Marke, keine Demo-Steuerung, kein Startdialog,
kein Leitfaden, kein Live-Agent. Branding Studio, Demo-Steuerung, Live-Agent, WebMCP und lokale KI erscheinen nur
mit `?demo-tools` in der Adresse; eine dort gewählte Marke bleibt gespeichert. Es gibt zwei Ausnahmen. Die erste ist die Ecke unten rechts: Fährt eine Maus dorthin, blendet sich der Demo-Knopf ein (nicht am Handy, nicht mit `?demo-clean`) und fadet wieder aus, wenn die Maus weg ist; ein Klick schaltet die Werkzeuge an. Alt+Shift+D tut dasselbe. Die zweite ist das Modul Finanzen ([Belegprüfung](finance-review.md), `#/finance`): Es steht auch ohne `?demo-tools` in der Navigation; ein Build mit `VITE_DEMO_FINANCE=false` lässt es weg.

| | |
| --- | --- |
| **Original-UI** | Kein Nachbau: der echte Webclient, gebaut im Demo-Modus (`VITE_DEMO_MODE`). |
| **Ohne Backend** | `fetch`, XHR, WebSocket, EventSource und Navigationen werden im Browser beantwortet; geprüft: 0 externe Requests, CSP als zweite Sperre. |
| **Deutsch und Englisch** | Sprache und Demo-Daten sind umschaltbar. Die sieben Markenansichten verwenden deutsche Texte; einige Fachansichten enthalten englische Bedienelemente. Besonders deutlich ist das im Routinen-Editor. |
| **Experimentelle Funktionen** | Alle Feature-Flags an (enable-* an, disable-* aus), sechs begründete Ausnahmen. |
| **Offene Upstream-PRs** | 252 von 300 PRs mit UI-Änderungen integriert; Liste: [upstream-prs.md](upstream-prs.md). |
| **Branding Studio** (`?demo-tools`) | Marken live wechseln oder neu anlegen: Kira Secure Suite und Fintaro aus ihren Markenquellen, Website-Import, Logo Studio, Kontrastprüfung, Export. Ohne Auswahl gilt die Original-Marke. |
| **Arbeitsplatz-Oberfläche** (`?workspace-shell`, `?workspace-shell=<Name>`) | Eigene Oberfläche über Macro auf zwei Ebenen: der Arbeitsplatz der Mitarbeitenden (Dashboard, Kommunikation über Macros Kanäle, 2nd Brain, Sandbox, Admin-Cockpit, Manufaktur, Lieferscheine) und der Bereich der IT (Lagebild, CEO-Agent, Digitales Team, Freigaben, Rechte, Bestellung, Einrichtung); der Name steht im Wortzeichen. Maximilian Gruber ist die IT, Person wechseln unten in der Seitenleiste (`apps/web/src/features/workspace-shell`). Ohne den Parameter bleibt alles Original-Macro; `?workspace-shell=off` schaltet ihn wieder ab. Auch als Theme wählbar: Schalter „Arbeitsplatz-Oberfläche“ (mit Feld für den Namen) in **Demo anpassen**, eigene Karte in der Demo-Übersicht und Auswahl im Link für die nächsten Besucher; ein Schalter lädt die Seite neu. |
| **Demo-Übersicht** (`?demo-tools`, Demo-Knopf oder Alt+Shift+D) | Jede Wahl als Karte mit Bildschirmfoto: zuerst **Module** (jeder schaltbare Teil der App mit Symbol, Bild, Live-Vorschau und Schalter), dann Oberflächen, Marken, Logo, Start, **Funktionen** (darunter **Zusammen live**), **Dashboards** (Dashboard Builder, Live-Dashboard, HTML-Dashboards, Agenten- und Arbeitsplatz-Dashboard), Dateitypen und Demo-Optionen. |
| **Zusammen live** (`?demo-connect=1`) | Zwei Geräte zeigen sich etwas mit Zeiger und kurzen Notizen; Inhalte bleiben auf jedem Gerät. Einstieg über den Link oder die Karte in der Demo-Übersicht; mit `?demo-tools` auch über die Demo-Einstellungen, am Handy **Mehr → Zusammen live** oder Alt+Umschalt+L. Die normale Adresse zeigt nichts davon. Anleitung und eigener Host: [LIVE.md](LIVE.md). |
| **Räume und Status** (`?demo-tools`) | Kanäle wie ein Treffpunkt: Eine laufende Besprechung zeigt in der Chat-Seitenleiste die Gesichter der Anwesenden, bevor man selbst beitritt, und eine Einzelunterhaltung zeigt am Bild der Person, ob sie gerade erreichbar ist (Fokus, Pause, nicht stören). Jeder Status läuft von selbst ab, hält aber nichts auf; wer in einem Raum sitzt, ist ohnehin sichtbar da. Die normale Adresse zeigt beides nicht (`enable-channel-room-presence`, `enable-user-availability`), und auf dem Handy gibt es beides noch nicht: die Handy-Liste zeichnet eigene Zeilen. |
| **Demo-Welt** | Fiktive Alpenblick Software GmbH (Wien) mit Team, Kunden, Projekten; alle Namen und Domains sind erfunden (`.example`). Unter den Kira-Marken öffnet stattdessen die Welt des Kira-Teams (Weltpaket): Vornamen und öffentliche Rollen, Initialen-Avatare ohne Fotos, Postfächer auf `kira.example`; Original Macro und Fintaro behalten Alpenblick unverändert. |

## Finanzarbeitsplatz · Live-Agent-Prototyp

[Einzeldatei herunterladen](finance-live-agent.html) und per Doppelklick öffnen. Dieser private Begleitprototyp ist **kein im Macro-Webclient integriertes Modul**. Die Excel-/ERP-inspirierte Oberfläche verwendet ausschließlich eigene Gestaltung und fiktive Rechnungen. Kein BMD-, Microsoft-, KI- oder Produktionssystem wird kontaktiert.

1. In der Tour Kontext prüfen, auf **Zu prüfen** filtern und einen Entwurf öffnen.
2. Titel prüfen und ausdrücklich **Lokal speichern** klicken. Im selben Browserkontext nach Reload dieselbe Aufgaben-ID kontrollieren. Falls der Browser `file://`-Speicher verweigert, meldet die Demo das und lässt den Entwurf geöffnet.
3. Native WebMCP-Abnahme separat in einem unterstützten Chrome auf einer erlaubten lokalen Test-Origin: **WebMCP aktivieren**, drei `macro_*`-Werkzeuge mit einem realen WebMCP-Client entdecken und aufrufen, dann deaktivieren und Abmeldung prüfen. Keine API bedeutet: Die Tour funktioniert als deterministische Simulation. Native Registrierung/Browser-E2E ist hier noch nicht belegt.

Reproduzierbarer Mock-Test ohne Abhängigkeiten: `node docs/demo/finance-live-agent.test.mjs`. Abgedeckt: Teilfehler und Bereinigung, Kontext, Filter, Entwurf ohne automatische Speicherung, Sperre gegen Überschreiben, manuelles Speichern, Wiederöffnung und Fallback ohne API.

## Branding auswählen

Alle acht Marken auf denselben Screens (Deutsch, Desktop 1440 × 900 und Handy). Bild anklicken für volle Größe.
Die Vorschauen führen zum Original. Unter der Galerie stehen alle sieben Ansichten jeder Marke.

| Marke | Login | Home | Komponenten | Handy |
| --- | --- | --- | --- | --- |
| **Kira Secure Suite · A Editorial**<br>Vorschlag, nicht freigegeben<br>`#1f4a5c` · Newsreader / Source Sans 3 | [![](screenshots/branding/kira-editorial/login-klein.jpg)](screenshots/branding/kira-editorial/login.png) | [![](screenshots/branding/kira-editorial/home-klein.jpg)](screenshots/branding/kira-editorial/home.png) | [![](screenshots/branding/kira-editorial/studio-hell-klein.jpg)](screenshots/branding/kira-editorial/studio-hell.png) | [![](screenshots/branding/kira-editorial/handy-klein.jpg)](screenshots/branding/kira-editorial/handy.png) |
| **Kira Secure Suite · B Skulptural**<br>Vorschlag, nicht freigegeben<br>`#3f1dcb` · Bricolage Grotesque / DM Sans | [![](screenshots/branding/kira-sculptural/login-klein.jpg)](screenshots/branding/kira-sculptural/login.png) | [![](screenshots/branding/kira-sculptural/home-klein.jpg)](screenshots/branding/kira-sculptural/home.png) | [![](screenshots/branding/kira-sculptural/studio-hell-klein.jpg)](screenshots/branding/kira-sculptural/studio-hell.png) | [![](screenshots/branding/kira-sculptural/handy-klein.jpg)](screenshots/branding/kira-sculptural/handy.png) |
| **Kira Secure Suite · C Bento**<br>Vorschlag, nicht freigegeben<br>`#0e7c74` · Nunito / Figtree | [![](screenshots/branding/kira-bento/login-klein.jpg)](screenshots/branding/kira-bento/login.png) | [![](screenshots/branding/kira-bento/home-klein.jpg)](screenshots/branding/kira-bento/home.png) | [![](screenshots/branding/kira-bento/studio-hell-klein.jpg)](screenshots/branding/kira-bento/studio-hell.png) | [![](screenshots/branding/kira-bento/handy-klein.jpg)](screenshots/branding/kira-bento/handy.png) |
| **Fintaro Workspace**<br>`#192a6e` · Plus Jakarta Sans | [![](screenshots/branding/fintaro-workspace/login-klein.jpg)](screenshots/branding/fintaro-workspace/login.png) | [![](screenshots/branding/fintaro-workspace/home-klein.jpg)](screenshots/branding/fintaro-workspace/home.png) | [![](screenshots/branding/fintaro-workspace/studio-hell-klein.jpg)](screenshots/branding/fintaro-workspace/studio-hell.png) | [![](screenshots/branding/fintaro-workspace/handy-klein.jpg)](screenshots/branding/fintaro-workspace/handy.png) |
| **SERVAS** (Import von servas.ai)<br>`#e54645` · Manrope | [![](screenshots/branding/servas/login-klein.jpg)](screenshots/branding/servas/login.png) | [![](screenshots/branding/servas/home-klein.jpg)](screenshots/branding/servas/home.png) | [![](screenshots/branding/servas/studio-hell-klein.jpg)](screenshots/branding/servas/studio-hell.png) | [![](screenshots/branding/servas/handy-klein.jpg)](screenshots/branding/servas/handy.png) |
| **Original Macro**<br>`#61a3e6` · Inter | [![](screenshots/branding/macro-original/login-klein.jpg)](screenshots/branding/macro-original/login.png) | [![](screenshots/branding/macro-original/home-klein.jpg)](screenshots/branding/macro-original/home.png) | [![](screenshots/branding/macro-original/studio-hell-klein.jpg)](screenshots/branding/macro-original/studio-hell.png) | [![](screenshots/branding/macro-original/handy-klein.jpg)](screenshots/branding/macro-original/handy.png) |
| **Alpenblick Software** (Demo-Firma)<br>`#1d5aa6` · Manrope / Inter | [![](screenshots/branding/alpenblick/login-klein.jpg)](screenshots/branding/alpenblick/login.png) | [![](screenshots/branding/alpenblick/home-klein.jpg)](screenshots/branding/alpenblick/home.png) | [![](screenshots/branding/alpenblick/studio-hell-klein.jpg)](screenshots/branding/alpenblick/studio-hell.png) | [![](screenshots/branding/alpenblick/handy-klein.jpg)](screenshots/branding/alpenblick/handy.png) |
| **Donautal Logistik** (Demo-Firma)<br>`#0b4f6c` · Work Sans / IBM Plex Sans | [![](screenshots/branding/donautal/login-klein.jpg)](screenshots/branding/donautal/login.png) | [![](screenshots/branding/donautal/home-klein.jpg)](screenshots/branding/donautal/home.png) | [![](screenshots/branding/donautal/studio-hell-klein.jpg)](screenshots/branding/donautal/studio-hell.png) | [![](screenshots/branding/donautal/handy-klein.jpg)](screenshots/branding/donautal/handy.png) |

### Einzelprüfung nach Marke

Jede Zelle öffnet die zugehörige unbeschnittene Originalaufnahme. Der Farbwert stammt vom primären Bedienelement, der Kontrastwert vom Text der Löschen-Schaltfläche in der jeweiligen Komponentenfläche.

| Marke | Anmeldung | Onboarding | Home am Desktop | Darstellung | Komponenten hell | Komponenten dunkel | Home am Handy |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Kira Secure Suite · A Editorial | [Anmeldung · #1f4a5c](screenshots/branding/kira-editorial/login.png) | [Loslegen · #1f4a5c](screenshots/branding/kira-editorial/onboarding.png) | [Arbeitsübersicht · 19 Aktivitätszeilen](screenshots/branding/kira-editorial/home.png) | [Beide Farbschemanamen vollständig](screenshots/branding/kira-editorial/settings.png) | [Löschen · 5,56∶1](screenshots/branding/kira-editorial/studio-hell.png) | [Löschen · 6,47∶1](screenshots/branding/kira-editorial/studio-dunkel.png) | [28 Aktivitätszeilen · Ganzbild](screenshots/branding/kira-editorial/handy.png) |
| Kira Secure Suite · B Skulptural | [Anmeldung · #3f1dcb](screenshots/branding/kira-sculptural/login.png) | [Loslegen · #3f1dcb](screenshots/branding/kira-sculptural/onboarding.png) | [Arbeitsübersicht · 19 Aktivitätszeilen](screenshots/branding/kira-sculptural/home.png) | [Beide Farbschemanamen vollständig](screenshots/branding/kira-sculptural/settings.png) | [Löschen · 5,60∶1](screenshots/branding/kira-sculptural/studio-hell.png) | [Löschen · 7,30∶1](screenshots/branding/kira-sculptural/studio-dunkel.png) | [30 Aktivitätszeilen · Ganzbild](screenshots/branding/kira-sculptural/handy.png) |
| Kira Secure Suite · C Bento | [Anmeldung · #0e7c74](screenshots/branding/kira-bento/login.png) | [Loslegen · #0e7c74](screenshots/branding/kira-bento/onboarding.png) | [Arbeitsübersicht · 19 Aktivitätszeilen](screenshots/branding/kira-bento/home.png) | [Beide Farbschemanamen vollständig](screenshots/branding/kira-bento/settings.png) | [Löschen · 5,35∶1](screenshots/branding/kira-bento/studio-hell.png) | [Löschen · 6,84∶1](screenshots/branding/kira-bento/studio-dunkel.png) | [28 Aktivitätszeilen · Ganzbild](screenshots/branding/kira-bento/handy.png) |
| Fintaro Workspace | [Anmeldung · #192a6e](screenshots/branding/fintaro-workspace/login.png) | [Loslegen · #192a6e](screenshots/branding/fintaro-workspace/onboarding.png) | [Arbeitsübersicht · 19 Aktivitätszeilen](screenshots/branding/fintaro-workspace/home.png) | [Beide Farbschemanamen vollständig](screenshots/branding/fintaro-workspace/settings.png) | [Löschen · 5,61∶1](screenshots/branding/fintaro-workspace/studio-hell.png) | [Löschen · 6,38∶1](screenshots/branding/fintaro-workspace/studio-dunkel.png) | [30 Aktivitätszeilen · Ganzbild](screenshots/branding/fintaro-workspace/handy.png) |
| SERVAS | [Anmeldung · #e54645](screenshots/branding/servas/login.png) | [Loslegen · #e54645](screenshots/branding/servas/onboarding.png) | [Arbeitsübersicht · 19 Aktivitätszeilen](screenshots/branding/servas/home.png) | [Beide Farbschemanamen vollständig](screenshots/branding/servas/settings.png) | [Löschen · 5,31∶1](screenshots/branding/servas/studio-hell.png) | [Löschen · 7,91∶1](screenshots/branding/servas/studio-dunkel.png) | [30 Aktivitätszeilen · Ganzbild](screenshots/branding/servas/handy.png) |
| Original Macro | [Anmeldung · #1d1c1a](screenshots/branding/macro-original/login.png) | [Loslegen · #1d1c1a](screenshots/branding/macro-original/onboarding.png) | [Arbeitsübersicht · 19 Aktivitätszeilen](screenshots/branding/macro-original/home.png) | [Beide Farbschemanamen vollständig](screenshots/branding/macro-original/settings.png) | [Löschen hell 2,64 / dunkel 4,47∶1 · unter AA im hellen Feld](screenshots/branding/macro-original/studio-hell.png) | [Löschen hell 1,87 / dunkel 6,30∶1 · unter AA im hellen Feld](screenshots/branding/macro-original/studio-dunkel.png) | [30 Aktivitätszeilen · Ganzbild](screenshots/branding/macro-original/handy.png) |
| Alpenblick Software | [Anmeldung · #1d5aa6](screenshots/branding/alpenblick/login.png) | [Loslegen · #1d5aa6](screenshots/branding/alpenblick/onboarding.png) | [Arbeitsübersicht · 19 Aktivitätszeilen](screenshots/branding/alpenblick/home.png) | [Beide Farbschemanamen vollständig](screenshots/branding/alpenblick/settings.png) | [Löschen · 5,23∶1](screenshots/branding/alpenblick/studio-hell.png) | [Löschen · 7,93∶1](screenshots/branding/alpenblick/studio-dunkel.png) | [30 Aktivitätszeilen · Ganzbild](screenshots/branding/alpenblick/handy.png) |
| Donautal Logistik | [Anmeldung · #0b4f6c](screenshots/branding/donautal/login.png) | [Loslegen · #0b4f6c](screenshots/branding/donautal/onboarding.png) | [Arbeitsübersicht · 19 Aktivitätszeilen](screenshots/branding/donautal/home.png) | [Beide Farbschemanamen vollständig](screenshots/branding/donautal/settings.png) | [Löschen · 5,21∶1](screenshots/branding/donautal/studio-hell.png) | [Löschen · 8,05∶1](screenshots/branding/donautal/studio-dunkel.png) | [30 Aktivitätszeilen · Ganzbild](screenshots/branding/donautal/handy.png) |

**Stand 06.12.:** KIRA hat jetzt eine eigene Marke. Das Studio führt sie als „KIRA (offiziell)“ aus `kira-garage`
(Commit `a50ae0c`: Tokens, Original-Logo, Favicon, Wix Madefor Display und Instrument Sans) und Fintaro als
„Fintaro · Brand Kit (offiziell)“ aus `brand-kit/core` (Commit `b905786`). Die drei Kira-Varianten oben sind veraltete
Entwürfe aus der Zeit davor und nur zum Vergleich da; der Fintaro-Ausgangsstand für Kira ist entfernt. Die Aufnahmen
oben zeigen noch den früheren Stand der Fintaro-Marke und der Entwürfe; neue Aufnahmen der offiziellen Kits fehlen.

**Stand 07.12.:** KIRA heißt jetzt „Kira Secure Suite“ (Kit- und App-Name; Logos unverändert). Beide offiziellen Kits legen
Hell und Dunkel vollständig fest: Kira Secure Suite hell auf Papier `#f2f2f2` mit Tinte `#272f3c` und Gold `#ffae00`,
dunkel auf vertiefter Tinte `#141921` mit Schiefer-Linien, Papier-Text und Gold; Fintaro hell ganz in Weiß mit Navy
`#192a6e` und Links in Periwinkle `#4360b4`, dunkel in Schwarz `#050608` mit Fintaro-Blau `#547aff` (Links `#789bff`)
und Türkis `#99ceeb`. Schriften gelten in beiden Modi (Wix Madefor Display / Instrument Sans bzw. Plus Jakarta Sans /
JetBrains Mono). Text, gedämpfter Text, Links und Primärschaltflächen erreichen in beiden Modi mindestens 4,5∶1.

## Funktionen

| Bereich | Was die Demo zeigt | Stand |
| --- | --- | --- |
| Anmeldung | Echte Login-Seite; beliebige E-Mail und sechsstelliger Code (`000000` zeigt den Fehlerfall); Abmelden bleibt in der App | fertig |
| Onboarding | Echter Ablauf mit neun Schritten (Willkommen, Vision, Sicherheit, Postfächer, Tools, Team, Plan, Routinen) als neue Mitarbeiterin | fertig |
| Sprache | Deutsch und Englisch für Oberfläche und Demo-Daten, live umschaltbar, bleibt nach Neuladen | fertig |
| Einstellungen | Konto, Darstellung, Sprache, Team (12 Personen, Rollen, Pläne) | fertig |
| Branding Studio | Presets und alle App-Themes, Marke, Logo Studio (Website-Import, Upload, Generator, Vektor-Editor), Farben mit Palettengenerator, Typografie (82 Open-Source-Schriftschnitte), Formen, Kontrast (WCAG 2.2 und APCA, Korrektur per Klick), Farbsehschwäche-Simulation, Komponenten hell/dunkel, Komponenten live (die Beispiele der App-Komponentengalerie bedienbar im Entwurf), Geräte-Vorschau, Export als ZIP (Logos, `brand.json`, CSS-Variablen, Design-Tokens, Tailwind, Brand-Guide, `branding/`-Ordner für echte Builds) | fertig |
| Home | Aktivitäten, Tagesübersicht und Eingabe am Desktop; Aktivitäten auf dem Handy | [Desktop](screenshots/branding/kira-editorial/home.png) · [Handy](screenshots/branding/kira-editorial/handy.png) |
| E-Mail, Kalender, Kontakte, CRM | Posteingang mit Signal/Noise, Entwürfe, Senden; Termine und Buchungslinks; Pipeline „Vertrieb DACH“ in Euro | Fachansichten und Datenstand unten verlinkt |
| Dokumente, Drive, Canvas, Tabellen | Echter Editor mit Zusammenarbeit offline, Kommentare, Versionen, PDF/DOCX/PPTX/XLSX | Drive und Wiederöffnen im Dokumenteditor bildlich belegt |
| Kanäle und Calls | Kanäle, DMs, Threads, Reaktionen, Live-Ereignisse; Calls mit lokaler Kamera ohne Medienserver | Kanalansicht belegt, Call separat zu prüfen |
| Aufgaben, Projekte, Datenbanken, Formulare | Liste, Board, Gantt; Projekte wie „Release 4.3“ oder „ISO 27001 & NIS2“; gespeicherte Ansichten wie „Release 4.3 – Kanban“, „Team-Board“ und „Roadmap – Zeitplan“ | Aufgabenliste und Projektansicht belegt |
| KI und Agenten | Vorbereitete Antworten, die gestreamt werden, Agenten-Sitzungen, Routinen; optional ein lokales Modell über WebGPU | Agenten, Routinen und gespeicherte Kira-Artefakte unten verlinkt |
| WebMCP für KI-Agenten im Browser | Nur mit `?demo-tools` in der Adresse bietet die Demo ihren Arbeitsbereich als Werkzeuge an (`document.modelContext`): 13 lesende Werkzeuge (Suche, Aufgaben, Dokumente, E-Mail, Kanäle, Kalender, CRM, aktuelle Ansicht) und je ein Werkzeug pro Befehl des Live-Agenten, der die Aktion sichtbar mit seinem Cursor ausführt; sendende oder löschende Aktionen fragen vorher auf der Seite nach. Der Werkzeug-Inspektor in der Demo-Steuerung führt jedes Werkzeug mit JSON-Argumenten in jedem Browser aus; in Chrome ab 149 über `chrome://flags/#enable-webmcp-testing` | fertig, Test im echten Chromium (`--enable-features=WebMCP`) und mit Testdoppel |
| Ohne Webserver | Start der gepackten HTML-Datei per Doppelklick (`file://`), Dokument speichern und wiederöffnen | [Originalaufnahme](screenshots/offline-document-reopened-file.png) · [Laufprotokoll](offline-document-file-acceptance.json) |
| Abnahme | Jeder Screen und Button automatisch durchgeklickt (Desktop und Handy, DE und EN) | geplant |

### Fachansichten

Die Bilder zeigen den deutschsprachigen synthetischen Arbeitsbereich. Die vier CRM-Aufnahmen stammen aus `cf15b091`. Der letzte Kontakt, die Listenbeschreibung und der Import sind dort auf Deutsch beschriftet. In den Listen sind noch die Spaltenüberschriften „Owner“, „Revenue“, „Company“ und „Last contacted“ sichtbar. E-Mail, Projekte und Kalender enthalten ebenfalls englische Bedienelemente. Im Routinen-Editor sind die Eingabebeschriftungen überwiegend englisch.

| Fachansicht | Geöffneter Zustand |
| --- | --- |
| E-Mail | [Geöffneter Nachrichtenfaden](screenshots/bereiche/e-mail.png) |
| Kanäle | [Kanal mit Beiträgen und Reaktionen](screenshots/bereiche/kanal.png) |
| Aufgaben | [Aufgabenliste mit Zuständigen und Fälligkeiten](screenshots/bereiche/aufgaben.png) |
| Projekte | [Aufgaben des Projekts Release 4.3](screenshots/bereiche/projekte.png) |
| Kalender | [Kalenderwoche mit Geschäftsterminen](screenshots/bereiche/kalender.png) |
| Drive | [Dateien und Arbeitsordner](screenshots/bereiche/drive.png) |
| Routinen | [Editor zum Entwerfen einer Routine](screenshots/bereiche/routinen.png) |
| Suche | [Volltextsuche nach Donautal](screenshots/bereiche/suche.png) |
| Projektübersicht | [Ziel, Meilensteine und Risiken des Projekts Release 4.3](screenshots/bereiche/projektuebersicht.png) |
| CRM | [Firmenliste mit Donautal Logistik](screenshots/bereiche/crm.png) |
| Firmendetail | [Detailansicht Donautal Logistik AG](screenshots/bereiche/firma.png) |
| Kontakte | [Personenliste mit Markus Ebner](screenshots/bereiche/kontakte.png) |
| Personendetail | [Detailansicht Markus Ebner](screenshots/bereiche/kontakt.png) |
| Agenten | [Agentenbereich mit Übersicht der gespeicherten Sitzungen](screenshots/bereiche/agenten.png) |
| Dokumenteditor · frühere Funktionsbelege | [Quelldatei wieder geöffnet](screenshots/offline-document-reopened-file.png) · `7688c612`. [Statischer Webstart](screenshots/offline-document-reopened-static.png) · `1c9cd6ed`. Beide Bilder enthalten den damaligen Benachrichtigungshinweis. |
| SQL-Editor · früherer Funktionsbeleg | [SQL-Abfrage mit Ergebnisdaten](screenshots/offline-sql-editor.png) · `37c4e939`. Das Bild zeigt die eigenständige Editor-Prüfansicht. |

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

Die [56 Einzelaufnahmen](#einzelprüfung-nach-marke) sind einzeln gesichtet. Die acht Bilder der Darstellungsauswahl stammen aus `cf15b09118dc0e25d18e55ac68fae8b3ef4893bb` (Vite-Index SHA-256 `50381c5ed233b577e0493cbe37efe3e9e2b5f4c30327337bbb07482d064935f1`). Alle acht Paare von Farbschemanamen sind bei 1440 × 900 Pixeln vollständig sichtbar. Alpenblick hat im Auswahlfeld jetzt 241 Pixel Platz für den Namen. Die 48 übrigen Markenbilder stammen aus `5e09153c238c408674424b5d0fe3e40aa07e95e1`. Die [frühere Galerie](https://github.com/fintaro-ai/macro-offline-demo/blob/b1f8a6d78aa470ec5cb58f958312be4c76f4e73c/docs/demo/README.md) enthält auch die ursprünglichen acht Einstellungsansichten. Der Index des früheren Vite-Builds hat die SHA-256 `989595feeaa9c17364b2a5801adca5e94754d8d3b228178d02a1cd21f81360e4`. Die Aufnahmen verwenden den privaten BCLI-Cloudbrowser und eine synthetische Demo-Sitzung. Aufnahmen der Anmeldung und des Onboardings von Fintaro, SERVAS, Original Macro, Alpenblick und Donautal stammen aus der identischen Revision in der gepackten HTML-Datei (SHA-256 `d4d8c1529a221af45c2e442ee58982edabe0368937bf1940a1d1ae78057f2fbd`).

Die Sitzung verwendete Deutsch (Österreich) und die Zeitzone Europa/Wien am 30. November 2026. Zeitbezogene Demo-Einträge und Abstände ändern sich bei späteren Läufen. Desktopaufnahmen haben 1440 × 900 Pixel. Die Handyaufnahmen zeigen die vollständige 390 × 844 CSS-Pixel große Touch-Ansicht mit 780 × 1688 Bildpixeln. Der durchgängige Vorlauf auf `92f0c7a6` meldete bei 56 Aufnahmen keine Seitenfehler, Konsolenfehler oder HTTP-Anfragen an andere Ursprünge. Die Tour blieb beim Öffnen geschlossen. Die angemeldete Ansicht, das Onboarding und die Anmeldung wurden über die regulären Demo-Einstiege geöffnet. Farbschema, Aktionen, Tourstatus, Bildabmessungen und horizontaler Überlauf werden im Rezept geprüft.

Die sieben gestalteten Marken erfüllen im gemessenen Zustand der Löschen-Schaltfläche den Schwellenwert von 4,5∶1. Bei Original Macro erreicht der Text im hellen Komponentenfeld 2,64∶1 bei heller Rahmenfarbe und 1,87∶1 bei dunkler Rahmenfarbe. Im dunklen Komponentenfeld sind es 4,47∶1 und 6,30∶1. Die Originalreferenz verwendet die nativen Macro-Themes. Diese Werte beziehen sich auf genau diese Schaltfläche.

[Aufnahmerezept der Markenmatrix](../../apps/web/src/demo/studio/e2e/branding-matrix.mjs) · [Aufnahmerezept der Fachansichten](../../apps/web/src/demo/studio/e2e/feature-screens.mjs)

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

### URL-Parameter

| URL-Parameter | Wirkung |
| --- | --- |
| `?demo-reset` | Demo-Daten neu anlegen, angemeldet als Lena Hofer |
| `?demo-start=onboarding` | Neue Mitarbeiterin durchläuft das echte Onboarding |
| `?demo-start=signed-out` | Echte Login-Seite |
| `?demo-start=signed-in` | Angemeldet starten, Daten bleiben |
| `?demo-locale=de` / `en` | Sprache und Demo-Daten wählen; ohne den Parameter folgt der erste Besuch der Browsersprache (Deutsch bei deutschem Browser, sonst Englisch) |
| `?demo-locale=fr` (jede der 21 Sprachen) | Oberfläche in dieser Sprache, Demo-Daten auf Englisch |
| `?demo-theme=light` / `dark` / `system` | Hell- oder Dunkelmodus (auch `hell`/`dunkel`); gilt als Wahl des Besuchers, für App und das helle bzw. dunkle Theme der Marke |
| `?demo-brand=kira` | Marke aus dem Branding Studio (`kira`, `fintaro-workspace`, `fintaro-website`, …; `macro` = Original Macro) |
| `?demo-preset=sales` | Voreinstellung, was die Demo zeigt (`original`, `sales`, `communication`, `minimal`, `dashboards`); `?demo-hide=` / `?demo-show=` schalten einzelne Teile |
| `?demo-tools` | Demo-Werkzeuge einschalten (`?demo-tools=off` wieder aus) |
| `?demo-gallery` | Galerie aller Varianten, Marken, Farbmodi, Logo- und Onboarding-Varianten mit Bildschirmfotos (Desktop und Handy), Filtern, **Öffnen** (genau diese Kombination in neuem Tab) und **Link kopieren**; Deutsch und Englisch, ohne `?demo-tools` |
| `?demo-map=1` | [Netzplan](NETZPLAN.md): Systeme, Zustände und Verbindungen als Karte oder Liste, mit Beispieldaten oder einer eigenen JSON-Datei; ohne `?demo-tools` |
| `?meeting-live=de` / `en` | Ersetzt die ganze App durch die Seite **Meeting Live** (ein simuliertes Gespräch mit Sprache und Ton) in dieser Sprache; ohne Wert oder mit einem anderen gilt die Sprache der Oberfläche. Funktioniert ohne `?demo-tools` und bleibt in der Adresse, ein Neuladen öffnet also wieder das Meeting; der Pfeil **Zurück zur Demo** oben links entfernt den Parameter. Mit `?demo-tools` öffnen es auch der Startdialog und die Demo-Übersicht |
| `?demo-dashboard-builder=1` | Öffnet einmalig den [Dashboard Builder](dashboard-builder/README.md) mit der Vorlage **Mein Tag** im Composer für neue Chats; nur auf `#/agents` und nur mit `?demo-tools`. Der Parameter wird nach dem Öffnen aus der Adresse entfernt |
| `?demo-ui=warmthunder` / `warmthunder-tabs` / `macro` | Oberfläche aus dem UI-Kit: Warmthunder mit schwebenden Fenstern, Warmthunder mit Tabs oder wieder das normale Macro; für diesen Besucher gemerkt, ohne `?demo-tools` |
| `?workspace-shell` / `?workspace-shell=<Name>` / `?workspace-shell=off` | Arbeitsplatz-Oberfläche an (mit Namen im Wortzeichen, höchstens 32 Zeichen) oder wieder aus; bleibt in der Adresse, gemerkt, ohne `?demo-tools`; kombinierbar mit `?demo-brand=…` |
| `?demo-logo=workspace` / `classic` | Wo eine Marke ihr Logo in der Seitenleiste zeigt: Kopfzeile über der Navigation (Standard) oder neben dem Einklappen-Knopf; gemerkt, ohne `?demo-tools` |
| `?demo-focus=classic` / `reveal` / `focus` / `stage` / `quiet` | Wie sich die Demo präsentiert (auch `klassisch`, `aufbauen`, `fokus`, `bühne`, `ruhig`); gemerkt, ohne `?demo-tools` |
| `?demo-tour` / `?demo-tour=<kapitel>` | Startet beim Laden die ganze Tour oder ein bekanntes Kapitel (z. B. `crm`). Die Tour aktiviert die Werkzeuge nur für diesen Aufruf. Ist die Tour ungültig, mehrfach angegeben oder mit `demo-tools=off` kombiniert, entfällt auch eine wartende Tour. Das Tempo bleibt dann unverändert. |
| `?demo-tour-speed=slow` / `normal` / `fast` | Tempo des Live-Agenten (0,5×, 1×, 1,5×), für diesen Besucher gemerkt wie die Wahl in seiner Steuerung |
| `?demo-connect=1` | Startbildschirm von **Zusammen live** öffnen ([LIVE.md](LIVE.md)) |
| `#/mail`, `#/calendar`, … | Seite, auf der die Demo öffnet |
| `?demo-fast` | Ohne simulierte Wartezeiten |

Alles lässt sich kombinieren, zum Beispiel `?demo-brand=kira&demo-start=onboarding&demo-locale=en#/home`. Den fertigen Link baut **Demo anpassen → Link für die nächsten Besucher** in der Demo-Steuerung (mit `?demo-tools`). Fertig ist dort **Kira · Onboarding (hell)**: `?demo-preset=original&demo-brand=kira&demo-start=onboarding&demo-locale=de&demo-theme=light&demo-tour=onboarding` öffnet Kira hell auf Deutsch im echten Onboarding, und der Agent führt sofort durch jeden Schritt bis zur Startseite. **Kira · Gesamter Ablauf** und **Fintaro · Gesamter Ablauf** (`?demo-preset=original&demo-brand=kira&demo-start=signed-in&demo-locale=de&demo-theme=light&demo-tour=gesamter-ablauf`, für Fintaro `demo-brand=fintaro-workspace`) öffnen angemeldet, und die Haus-KI der Marke spielt eine Kundin von der Buchung über Mail, Angebot und Vertrag bis zum gewonnenen Deal durch.

## Abnahme-Suite

`bun run demo:e2e <URL>` in `apps/web` besucht jede Route der App mit den Ids der Demo-Welt, klickt die Bedienelemente jeder Ansicht und geht die Kernabläufe durch (Anmeldung, Onboarding, Aufgabe, Dokument, Chat-Nachricht, Mail-Antwort, Termin, CRM-Deal, Sprache, Marke, Zurücksetzen), jeweils auf Desktop und Handy in Deutsch und Englisch. Sie scheitert bei Seitenfehlern, Anfragen nach außen, unbeantworteten Demo-Anfragen und englischem Text auf deutschen Seiten. Aufbau, Optionen und Allow-Listen: [`apps/web/tests/demo-e2e/README.md`](../../apps/web/tests/demo-e2e/README.md). Die Suite erwartet unseren Standard (Original Macro, keine Demo-Hülle); der Produktname ist `Macro`.

Technik und Erweiterung (Router, Store, GraphQL, Websockets, Seeds): [`apps/web/src/demo/README.md`](../../apps/web/src/demo/README.md).

## English summary

An offline build of the real Macro web client (upstream `macro-inc/macro`, 2026-11-28) with an in-browser demo backend:
no server, no cloud, zero external requests (unless a presenter gives the live agent a Claude API key). German and English interface and demo data, every experimental flag on,
252 of 300 open upstream UI pull requests integrated, and a Branding Studio with the official Kira Secure Suite and Fintaro kits (from their brand repositories), website
import, contrast checks (WCAG 2.2 and APCA) and brand-kit export. The gallery links 56 current branding screenshots and representative domain views. The packaged HTML has a verified local document-editing and reopen path. The domain screenshots and functional acceptance records document their respective coverage.
