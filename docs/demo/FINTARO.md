# Fintaro · Funktionsverzeichnis

[Demo starten und ausprobieren](../../apps/web/src/demo/finance/README.md) · [Ursprüngliche Inventur](STATUS.md)

Für die Vorführung sind die sieben Register unter **Finanzen** und die 46 direkten Verweise in **Werkzeuge** gedacht. Dieses Verzeichnis ordnet darüber hinaus **alle 359 unterschiedlichen Einträge** der vorhandenen Macro-Inventur nach ihrem Einsatz bei Fintaro. Auch technische Prüfpunkte, Varianten und fehlende Funktionen sind enthalten.

Die Zahl folgt den tatsächlich vorhandenen Tabellenzeilen. Die Summen im Original weichen davon ab. Die Statuswerte stammen aus der ursprünglichen Inventur vom 4. Dezember, einschließlich ihrer später eingepflegten Zeilen. Sie sind keine Abnahme der neuen Einzeldatei. Ein Klick auf eine Zeilennummer zeigt den ursprünglichen Einstieg, die Prüfumgebung und bekannte Lücken.

| Reihenfolge | Einsatz bei Fintaro | Einträge |
|---|---|---:|
| 1 | Buchungen und Belege | 10 |
| 2 | Aufgaben und Abschluss | 7 |
| 3 | Liquidität und Auswertungen | 8 |
| 4 | Kontakte und Verträge | 25 |
| 5 | Post und Gespräche | 18 |
| 6 | Termine und Beratung | 58 |
| 7 | Arbeitsbereich und Team | 16 |
| 8 | Assistenz und Routinen | 106 |
| 9 | Marke und Vorführung | 64 |
| 10 | Technik und Qualität | 47 |

## 1. Buchungen und Belege

Die Buchungszeile bleibt im Finanzmodul. Dokumente, Belegordner und Suche öffnen in Macro.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| Dokumente | Andere Dateien ansehen: PDF, Word, PowerPoint, Bilder, Video, Code, Snippets, Canvas | geht | [38](STATUS.md#L38) |
| Dokumente | Dokument (Markdown) anlegen, schreiben, umbenennen, kommentieren | geht | [39](STATUS.md#L39) |
| Dokumente | Dokument-Versionsverlauf | ungeprüft | [332](STATUS.md#L332) |
| Drive | Drive: Mein Drive, Ordner, Zuletzt verwendet, Markiert | geht | [40](STATUS.md#L40) |
| Drive | Freigaben: „Für mich freigegeben“ und Teilen-Dialog | teilweise | [210](STATUS.md#L210) |
| Drive | Design-Dateien: Messebanner (Photoshop, Ebenen-Gruppen, Verlauf, Formen, Text), Logo-Bogen (Illustrator, drei Zeichenflächen), Kundenportal-App (Figma, drei Screens) in DE und EN; Agenten-Seite „Management-Cockpit“ mit zwei Versionen und Szenen (Übersicht, Pipeline, Support, Liquidität) | teilweise | [278](STATUS.md#L278) |
| Drive | Link auf eine Webseite als Dateityp (`url`): im Ordner Vertrieb DACH (Sales DACH) zwei Links, „Produktseite (macro.com)“ und „Dokumentation (docs.macro.com)“, mit Weltkugel-Symbol; Öffnen zeigt eine Karte mit Adresse und Knopf „Webseite öffnen“ (EN „Open website“), der die Seite in einem neuen Tab öffnet | ungeprüft | [317](STATUS.md#L317) |
| Drive | Dateien hochladen | ungeprüft | [333](STATUS.md#L333) |
| Drive | Papierkorb (löschen, wiederherstellen, endgültig löschen) | ungeprüft | [334](STATUS.md#L334) |
| Suche | Suche (Suchseite und Sprung per / bzw. Cmd-K) | geht | [58](STATUS.md#L58) |

## 2. Aufgaben und Abschluss

Rückfragen gehen nach Bestätigung ins Abschlussprojekt. Freigabestatus und Quartalssperre bleiben am Finanzvorgang.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| Aufgaben | Aufgaben-Tastenkürzel: Status, Priorität, Zuständige (Strg/⌘+Umschalt+S/P/A), erledigt (e), Gehe zu Aufgaben (g, t) | ungeprüft | [382](STATUS.md#L382) |
| Aufgaben/Projekte | Aufgabe anlegen, Status ändern, Detail öffnen | geht | [31](STATUS.md#L31) |
| Aufgaben/Projekte | Aufgabenliste (Liste, Board, Zeitplan) mit Gruppen, Filtern und gespeicherten Ansichten: geseedet sind „Release 4.3 – Kanban“, je ein Kanban für Expansion, ISO 27001 und Kundenportal, „Alle Projekte – Board“, „Team-Board“, „Dringend“, „Meine Aufgaben – Kanban“, „Roadmap – Zeitplan“ | geht | [32](STATUS.md#L32) |
| Aufgaben/Projekte | Projekte (Liste oder Zeitplan, Übersicht, Aufgaben des Projekts als Liste oder Board; ein Board der Projekte selbst hat Macro nicht); gespeicherte Projektansichten „Projekt-Zeitplan“ und „Aktive Projekte“ | geht | [33](STATUS.md#L33) |
| Aufgaben/Projekte | Reviews / Pull Requests | geht | [34](STATUS.md#L34) |
| Aufgaben/Projekte | Zeiterfassung (Woche, Team, Zeit je Projekt) | geht | [35](STATUS.md#L35) |
| Team & Freigaben | Team-Mitglieder, Einladen, Einladungslink, Rollen | ungeprüft | [340](STATUS.md#L340) |

## 3. Liquidität und Auswertungen

Die 13-Wochen-Vorschau wird lokal berechnet. Für zusätzliche Auswertungen stehen Tabellen, Artefakte und Datenbanken bereit.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| Datenbanken | Datenbanken (z. B. Bewerbungen): Ansichten, Zeile anlegen, Zelle ändern | teilweise | [209](STATUS.md#L209) |
| Datenbanken | Formulare / Umfragen (Antwortseite, Vorschau) | ungeprüft | [331](STATUS.md#L331) |
| Tabellen | Tabellen (Spreadsheets) öffnen und bearbeiten | teilweise | [220](STATUS.md#L220) |
| Artefakte | Artefakte: sieben HTML-Seiten (Vertriebs-Pipeline, Support-KPIs, Projektstatus, Liquiditätsplanung, ROI-Rechner, Balkendiagramm-Dashboard Umsatz und offene Deals nach Region, Team-Umfrage mit Live-Balken) in DE und EN, interaktiv (Filter, Regler, Kennzahl-Umschalter, Abstimmen und Zurücknehmen, Tooltips), hell und dunkel nach Systemeinstellung, ohne jeden Netzzugriff | ungeprüft | [319](STATUS.md#L319) |
| Artefakte | Als Dashboard hinzufügen: jedes HTML-Artefakt (Zeile in Artefakte und Kopfzeile des Code-Blocks) lässt sich als Kachel auf die Startseite legen, dort live im abgesicherten Rahmen (kein Netzzugriff), verschieb- und in der Höhe änderbar, mit „Vom Dashboard entfernen“; bleibt nach dem Neuladen | ungeprüft | [320](STATUS.md#L320) |
| Artefakte | Artefakte teilen: Teilen-Knopf an jeder Zeile (Tastatur erreichbar) und im Kopf der geöffneten HTML-Seite; der Teilen-Dialog der App (Einladen mit Rolle, Rechteliste) plus „Link kopieren“ mit einem Link, der auch aus Datei oder statischem Hosting funktioniert (`#/code/&lt;id&gt;`), und die Karte „Öffentliche Seite“ (`#/shared/&lt;id&gt;`: Vollbild ohne Kopfzeile, Seite im Sandbox-Rahmen, Fußzeile „Erstellt mit Macro“, hell/dunkel nach System, Link ohne persönliche Daten) | ungeprüft | [321](STATUS.md#L321) |
| Artefakte | Zur Seitenleiste hinzufügen: jedes HTML-Artefakt (Zeile in Artefakte, Kopfzeile in Drive, Code-Block) bekommt über einen Symbol-Wähler (durchsuchbares Raster der Macro-Symbole, Namensfeld mit dem Namen des Artefakts, Vorschau, Hinzufügen/Abbrechen) einen eigenen Tab in der Seitenleiste; Umbenennen, Symbol ändern, Sortieren und Entfernen in „Seitenleiste anpassen“ und im Kontextmenü des Tabs; bleibt nach dem Neuladen | ungeprüft | [322](STATUS.md#L322) |
| Live-Bearbeitung: Tabellen | Agenten schreiben live in die native Tabelle: `sheet-revenue` (Mara baut eine Umsatztabelle mit Formeln, Summenzeile, Formaten, Kopfstil) und `sheet-team` (zwei Agenten füllen parallel zwei Blöcke, ein dritter setzt Ergebnis und Diagramm); beschriebene Zellen blinken in der Agentenfarbe | teilweise | [285](STATUS.md#L285) |

## 4. Kontakte und Verträge

Kunden, Lieferanten und Vereinbarungen über die vorhandenen Akten aufrufen.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| Kontakte/CRM | Personenverzeichnis (Empfänger, Erwähnungen, Zuständige) | geht | [52](STATUS.md#L52) |
| Kontakte/CRM | Deals-Pipeline (Tabelle/Board, Phase verschieben) | teilweise | [216](STATUS.md#L216) |
| Kontakte/CRM | Kunden: Unternehmen und Personen mit E-Mails, Dateien, Aufgaben, Anrufen, Team | teilweise | [217](STATUS.md#L217) |
| Kontakte/CRM | E-Mail aus Kunden-Aktivität oder Firmen-E-Mails öffnen (Handy) | kaputt | [400](STATUS.md#L400) |
| Verträge | Gegenseite unterschreibt von selbst (15 s nach dem Versand eines in der Demo gesendeten Pakets) | geht | [126](STATUS.md#L126) |
| Verträge | Abgeschlossenes Paket mit unterschriebenen Seiten | geht | [188](STATUS.md#L188) |
| Verträge | Absender unterschreibt selbst ('Jetzt unterschreiben') | geht | [189](STATUS.md#L189) |
| Verträge | Als Empfänger unterschreiben (Signatur übernehmen, Pflichtfelder, abschließen) | geht | [190](STATUS.md#L190) |
| Verträge | Als Empfänger über einen Signierlink unterschreiben (Unterschrift übernehmen, abschließen, abgelaufener Link) | geht | [191](STATUS.md#L191) |
| Verträge | Empfänger und Reihenfolge festlegen, prüfen und senden | geht | [192](STATUS.md#L192) |
| Verträge | Felder im PDF platzieren | geht | [193](STATUS.md#L193) |
| Verträge | Fortschritt und Aktivitätsverlauf eines Pakets | geht | [194](STATUS.md#L194) |
| Verträge | Neues Paket aus einem Drive-PDF auf der Einrichtungsseite | geht | [195](STATUS.md#L195) |
| Verträge | Paket annullieren (Absender) | geht | [196](STATUS.md#L196) |
| Verträge | Paketliste mit Status, Fortschritt und Filtern (Alle, In Bearbeitung, Braucht meine Unterschrift, Abgeschlossen) und Datenbanken | geht | [197](STATUS.md#L197) |
| Verträge | Prüfzertifikat (Abschlusszertifikat, SHA-256-Hashes, Ereignisprotokoll) | geht | [198](STATUS.md#L198) |
| Verträge | Ungültiger oder abgelaufener Signierlink zeigt Hinweis | geht | [199](STATUS.md#L199) |
| Verträge | Unterschrift ablehnen (Empfänger) | geht | [200](STATUS.md#L200) |
| Verträge | Verträge: Pakete aus Drive-PDF anlegen, Felder platzieren, senden, erinnern, selbst unterschreiben, Zertifikat, ablehnen, stornieren | geht | [201](STATUS.md#L201) |
| Verträge | Signierlink kopieren und in derselben Demo öffnen | teilweise | [273](STATUS.md#L273) |
| Verträge | Verträge auf Deutsch und Englisch | teilweise | [274](STATUS.md#L274) |
| Verträge | Verträge im Menü öffnen | teilweise | [275](STATUS.md#L275) |
| Verträge | Erinnern, Dokument ersetzen, Pakete zusammenführen | ungeprüft | [379](STATUS.md#L379) |
| Verträge | Offline unterschriebenes Paket (Chip 'OFFLINE') | ungeprüft | [380](STATUS.md#L380) |
| Verträge | E-Mails des Signatur-Systems (Einladung, Erinnerung) | fehlt | [409](STATUS.md#L409) |

## 5. Post und Gespräche

Für Rechnungen, Rückfragen und Abstimmungen die bestehende Kommunikation verwenden.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| Anrufe/Telefonie | Dialpad verbinden: Einstellungen &gt; Integrationen &gt; Dialpad mit simulierter Zustimmungsseite (Demo-Leitung oder eigene Nummer mit Ländervorwahl), Rückblick Woche/Monat/Quartal (die Anrufliste zeigt die importierten Anrufe sofort), trennen | ungeprüft | [323](STATUS.md#L323) |
| Anrufe/Telefonie | Importierte Dialpad-Anrufe mit Transkript und Zusammenfassung in Anrufe; die Nummer des Anrufers in den Telefonnummern des CRM-Kontakts | ungeprüft | [324](STATUS.md#L324) |
| Anrufe/Telefonie | WhatsApp-Anrufzeilen (angenommen, verpasst) im Messenger | ungeprüft | [325](STATUS.md#L325) |
| Anrufe/Telefonie | Telefonie in der Demo-Steuerung: neuer Dialpad-Anruf; im offenen Anruf Telefon-Einwahl simulieren, Nummer mit Ländervorwahl anrufen, auflegen (Telefon-Kachel, Nummer maskiert) | ungeprüft | [326](STATUS.md#L326) |
| Benachrichtigungen | Benachrichtigungen: Inbox, erledigt markieren, Kanal stummschalten | geht | [36](STATUS.md#L36) |
| E-Mail | Auf E-Mail antworten | geht | [41](STATUS.md#L41) |
| E-Mail | E-Mail lesen (Posteingang Fokus/Wichtig/Sonstiges, Ordner, Labels, Threads) | geht | [42](STATUS.md#L42) |
| E-Mail | E-Mail-Anhänge (PDF/Bilder) öffnen | geht | [43](STATUS.md#L43) |
| E-Mail | Neue E-Mail verfassen, Entwürfe, Geplant senden | teilweise | [211](STATUS.md#L211) |
| E-Mail | E-Mail-Erinnerungen | ungeprüft | [335](STATUS.md#L335) |
| E-Mail | Kunde antwortet live / neue Anfrage trifft ein (geskriptet) | ungeprüft | [336](STATUS.md#L336) |
| E-Mail | Weiteres E-Mail-Konto verbinden (Gmail/Outlook, simuliert) | ungeprüft | [337](STATUS.md#L337) |
| Kanäle/Chat | Direktnachrichten an Personen und Agenten | geht | [49](STATUS.md#L49) |
| Kanäle/Chat | Messenger (WhatsApp-Verknüpfung; in Macro „External“) | geht | [50](STATUS.md#L50) |
| Kanäle/Chat | Kanäle lesen und Nachricht schreiben (Threads, Reaktionen) | geht | [51](STATUS.md#L51) |
| Kanäle/Chat | Anrufe: Liste, Aufzeichnung, Transkript, Zusammenfassung | teilweise | [215](STATUS.md#L215) |
| Kanäle/Chat | Live-Transkript eines laufenden Anrufs (Zeile für Zeile, alle 5–7 s; Pairing Kartenansicht mit eigenem Dialog) | ungeprüft | [327](STATUS.md#L327) |
| E-Mail | Kontakt antwortet auf gesendete Mail (einmal je Verlauf, ein Angebot bekommt eine eigene Antwort mit Bitte um den Vertrag) | geht | [125](STATUS.md#L125) |

## 6. Termine und Beratung

Kalender und Terminplanung für Besprechungen mit der Kanzlei nutzen.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| Kalender | Kalender-Sync-Protokoll mit „Jetzt synchronisieren“ in der Demo-Steuerung | geht | [46](STATUS.md#L46) |
| Kalender | Termin anlegen | geht | [47](STATUS.md#L47) |
| Kalender | Verbundene Kalender: Google/Outlook verbinden (simulierte Anmeldung), synchronisieren, trennen, neu verbinden | geht | [48](STATUS.md#L48) |
| Kalender | Kalender ansehen (Tag, Woche, Monat, Agenda, Mini-Monat) | teilweise | [213](STATUS.md#L213) |
| Kalender | Team-Kalender (Abwesenheiten, Verfügbarkeit, Freigabe ans Team) | teilweise | [214](STATUS.md#L214) |
| Kalender | Termin zusagen/absagen, Gäste einladen, kopieren, löschen | ungeprüft | [339](STATUS.md#L339) |
| Buchungsseite (Gast) | Angaben ausfüllen und Bestätigung mit fiktivem Meeting-Link | geht | [153](STATUS.md#L153) |
| Buchungsseite (Gast) | Buchung stornieren | geht | [154](STATUS.md#L154) |
| Buchungsseite (Gast) | Gästebuchung erscheint sofort beim Gastgeber (Buchungen und Kalender) | geht | [155](STATUS.md#L155) |
| Buchungsseite (Gast) | Team-Termin per Round Robin buchen (genau ein Gastgeber) | geht | [156](STATUS.md#L156) |
| Buchungsseite (Gast) | Termin verschieben (Feiertag ohne Zeiten) | geht | [157](STATUS.md#L157) |
| Buchungsseite (Gast) | Verbesserte Buchungsauswahl (erster freier Tag, Vormittag/Nachmittag, 12h/24h, nächster freier Tag, Tastatur) | geht | [158](STATUS.md#L158) |
| Buchungsseite (Gast) | Überarbeitete Buchungsauswahl: Zeitzone mit Abweichung zu UTC und „Zeitzone ändern“, Wochentage unterscheidbar, 09:00 statt 9:00, Tagesüberschrift „Mittwoch, 9. Dezember“, gewählte Zeit als Zeitspanne, scrollbare Zeitenliste, „(optional)“ statt Pflichtsternen, eingeklappte lange Beschreibung | geht | [159](STATUS.md#L159) |
| Buchungsseite (Gast) | Ladezustand in Endgröße und „Diese Seite ist nicht verfügbar“ mit „Erneut versuchen“ (Profil und Bestätigung); geschlossener oder unbekannter Termin als Karte „Dieser Termin ist nicht buchbar“ mit „Alle Termine anzeigen“ | geht | [160](STATUS.md#L160) |
| Buchungsseite (Gast) | Zum Kalender hinzufügen (.ics) und Details kopieren auf der Bestätigung | geht | [162](STATUS.md#L162) |
| Buchungsseite (Gast) | Öffentliche Profilseite mit allen Buchungslinks | geht | [163](STATUS.md#L163) |
| Buchungsseite (Gast) | Datum und Uhrzeit wählen, mit eigener Zeitzone | teilweise | [269](STATUS.md#L269) |
| Buchungsseite (Gast) | Gast startet in Europe/Vienna (auch im UTC-Browser), Woche ab Montag und 24-Stunden-Format (16:00 statt 4:00 PM) in beiden Pickern und beiden Sprachen, auch beim Verschieben und auf der Bestätigung | ungeprüft | [374](STATUS.md#L374) |
| Buchungsseite (Gast) | Bestätigungsmail der Buchung im Posteingang des Gastgebers | ungeprüft | [375](STATUS.md#L375) |
| Buchungsseite (Gast) | Buchung am CRM-Kontakt mit Nachfass-Aufgabe | ungeprüft | [376](STATUS.md#L376) |
| Buchungsseiten-Simulator | Buchungsseiten-Simulator: echte Buchungsseite auf Handy, Tablet und Desktop | geht | [164](STATUS.md#L164) |
| Buchungsseiten-Simulator | Gastgeber-Ansicht live neben den Rahmen (neue Buchung markiert) | geht | [165](STATUS.md#L165) |
| Buchungsseiten-Simulator | Sprache und Marke im Simulator wechseln | geht | [166](STATUS.md#L166) |
| Buchungsseiten-Simulator | Varianten (Einzelperson, Team Round Robin, Kundenportal) und Terminart wechseln | geht | [167](STATUS.md#L167) |
| Buchungsseiten-Simulator | Hell/Dunkel und Gast-Zeitzone wechseln ohne Neuladen der Rahmen | in Arbeit | [303](STATUS.md#L303) |
| Buchungsseiten-Simulator | Kundenportal im Dunkelmodus (Firmen-Kopfzeile) | in Arbeit | [304](STATUS.md#L304) |
| Buchungsseiten-Simulator | Variante „Team gemeinsam“ (gemeinsamer Link) | ungeprüft | [378](STATUS.md#L378) |
| Kalender-Synchronisierung | Erster Sync importiert Termine; belegte Zeiten verschwinden aus den Buchungslinks | geht | [168](STATUS.md#L168) |
| Kalender-Synchronisierung | Google-/Outlook-Kalender verbinden (simulierte Anmeldung) | geht | [169](STATUS.md#L169) |
| Kalender-Synchronisierung | Sync-Protokoll mit 'Jetzt synchronisieren' und Konflikten | geht | [170](STATUS.md#L170) |
| Kalender-Synchronisierung | Kalender trennen und wieder verbinden | teilweise | [270](STATUS.md#L270) |
| Kalender-Synchronisierung | Einstellungen &gt; Kalender auf Deutsch | in Arbeit | [305](STATUS.md#L305) |
| Teamkalender | Team-Verfügbarkeit mit Buchungen der Kolleginnen und Kollegen; Teamkalender (nur belegt) antwortet | ungeprüft | [377](STATUS.md#L377) |
| Terminplanung | Übersicht „Termine und Buchung“: vier Zähler, Kalenderverbindungen mit Status, Zeitzone des Gastgebers neben der der Gäste, Kasten „Noch offen“ | geht | [161](STATUS.md#L161) |
| Terminplanung | Buchungsseiten-Simulator (echte Buchungsseite in Handy-, Tablet- und Desktop-Rahmen, Varianten, Kundenmarke, Zeitzone, hell/dunkel) | geht | [171](STATUS.md#L171) |
| Terminplanung | Terminplanung für Gastgeber: Buchungslinks, Verfügbarkeit (mit Feiertagen AT/DE), Buchungen bestätigen/absagen/No-Show, Auswertungen, Buchungsseite, Team-Links | geht | [172](STATUS.md#L172) |
| Terminplanung | Öffentliche Buchungsseite für Gäste: Termin buchen, Zeitzone wählen, umbuchen, stornieren, Team (Round Robin) | geht | [173](STATUS.md#L173) |
| Terminplanung | Verbesserte Gäste-Buchungsseite (erster freier Tag, Vormittag/Nachmittag, 12/24h, „Nächster freier Tag“, Kalender-Datei .ics, „Details kopieren“) | ungeprüft | [370](STATUS.md#L370) |
| Terminplanung | Gemeinsamer Team-Link „Gespräch mit Lena und Jonas“ (alle Gastgeber, Start täglich 10:30–21:00 Wien, 24.12.–06.01. gesperrt, 24 h Vorlauf, 60 Tage, max. 5 pro Tag, Pflichtfrage „Firma / Thema“, sofort bestätigt) | ungeprüft | [373](STATUS.md#L373) |
| Terminplanung (Gastgeber) | Anstehende Buchung absagen | geht | [174](STATUS.md#L174) |
| Terminplanung (Gastgeber) | Auswertungen (Insights: Diagramm, Kennzahlen, Zeitraum, Vergleich) | geht | [175](STATUS.md#L175) |
| Terminplanung (Gastgeber) | Buchungen: Anstehend / Unbestätigt / Vergangen | geht | [176](STATUS.md#L176) |
| Terminplanung (Gastgeber) | Buchungsanfrage bestätigen | geht | [177](STATUS.md#L177) |
| Terminplanung (Gastgeber) | Buchungslink ein- und ausschalten | geht | [178](STATUS.md#L178) |
| Terminplanung (Gastgeber) | Buchungsseite (öffentliches Profil) bearbeiten | geht | [179](STATUS.md#L179) |
| Terminplanung (Gastgeber) | Details eines Buchungslinks ansehen | geht | [180](STATUS.md#L180) |
| Terminplanung (Gastgeber) | Feiertage (AT/DE) als freie Tage in der Verfügbarkeit | geht | [181](STATUS.md#L181) |
| Terminplanung (Gastgeber) | Liste der persönlichen Buchungslinks | geht | [182](STATUS.md#L182) |
| Terminplanung (Gastgeber) | Neuen Buchungslink (Terminart) anlegen, 5-Schritt-Dialog | geht | [183](STATUS.md#L183) |
| Terminplanung (Gastgeber) | Nichterscheinen eines Gasts vermerken | geht | [184](STATUS.md#L184) |
| Terminplanung (Gastgeber) | Terminplanung im Menü öffnen | geht | [185](STATUS.md#L185) |
| Terminplanung (Gastgeber) | Verfügbarkeit: Zeitpläne (Wien, Berlin) anzeigen | geht | [186](STATUS.md#L186) |
| Terminplanung (Gastgeber) | Zeitplan bearbeiten (Wochenzeiten, Zeitzone, 12h/24h, speichern) | geht | [187](STATUS.md#L187) |
| Terminplanung (Gastgeber) | Auswertungen als CSV exportieren | teilweise | [271](STATUS.md#L271) |
| Terminplanung (Gastgeber) | Team-Bereich (Alpenblick Software GmbH) mit Team-Links | teilweise | [272](STATUS.md#L272) |
| Terminplanung (Gastgeber) | Ausnahmen für einzelne Tage anlegen (abweichende Zeiten / frei) | ungeprüft | [371](STATUS.md#L371) |
| Terminplanung (Gastgeber) | KI-Buchungsassistent in der Terminplanung (Funkel-Symbol) | ungeprüft | [372](STATUS.md#L372) |
| Terminplanung Deutsch | Terminplanung (Gastgeber- und Gastseiten) komplett auf Deutsch | in Arbeit | [306](STATUS.md#L306) |

## 7. Arbeitsbereich und Team

Die ursprüngliche Macro-Navigation bleibt erhalten. Die beiden Finanzansichten ändern nur die Anordnung der Bausteine.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| Darstellung | Dunkelmodus der App inkl. Demo-Steuerung | geht | [37](STATUS.md#L37) |
| Einstellungen | Abrechnung, Plan, Nutzung (Checkout wird sofort angewendet) | geht | [44](STATUS.md#L44) |
| Einstellungen | Sprache wechseln (DE/EN) und Hell/Dunkel-Design | geht | [45](STATUS.md#L45) |
| Einstellungen | Einstellungen: Konto, Darstellung, Benachrichtigungen, E-Mail, Kalender, CRM, Tags, Kurzbefehle, API-Keys, Bots, Agenten, MCP, Downloads | teilweise | [212](STATUS.md#L212) |
| Einstellungen | Maschinen: Computer kaufen (49 €/89 € im Monat), Auslastung, Ein/Aus, Kündigen, Freigeben | teilweise | [240](STATUS.md#L240) |
| Einstellungen | Einstellungen &gt; Integrationen (Apps und Coding-Agenten verbinden, Importe, MCP) | ungeprüft | [338](STATUS.md#L338) |
| Navigation | Seitenleiste zeigt alle Produkte, Start zuerst, dann gruppiert: Kommunikation (Benachrichtigungen, E-Mail, Kanäle, Anrufe, Messenger), Planung (Kalender, Terminplanung, Aufgaben), Arbeit (Drive, Agenten), Kunden (Kunden, Verträge), Rest (Für Sie, Passwörter, Aktivität, Reviews); „Extern“ heißt in der Demo „Messenger“ (EN „Messengers“); Leiste (eingeklappt) und Handy-Dock in derselben Reihenfolge | ungeprüft | [315](STATUS.md#L315) |
| Navigation | Favoriten in der Seitenleiste: je ein Element pro Art, eine Chat-Sitzung („Vertriebspipeline DACH“, drei Fragen mit Antworten) ganz oben (Word, PDF, Excel, Macro-Tabelle, PowerPoint, Notiz, Canvas, Bild, SVG, Photoshop, Illustrator, Figma, Video, Agenten-Seite, HTML-Seite, Vertrag, Code, Ordner, Projekt, Datenbank, Formular, Kanal, E-Mail, Anruf, Firma); alle | ungeprüft | [316](STATUS.md#L316) |
| Neu-Menü | Neu-Menü (Dokument, Tabelle, Aufgabe, Termin, Kanal … anlegen) | geht | [53](STATUS.md#L53) |
| Sonstiges | Passwörter | geht | [54](STATUS.md#L54) |
| Start/Home | Für Sie (vorgeschlagene Aufgaben/Prioritäten) | geht | [55](STATUS.md#L55) |
| Start/Home | Startseite (Begrüßung, Eingabefeld, Tagesleiste, wichtigste Prioritäten) | geht | [56](STATUS.md#L56) |
| Start/Home | Startseite: Seitenleiste „Zuletzt“ (Letzte Stunde, Heute Morgen …) mit ungelesenen Punkten | geht | [57](STATUS.md#L57) |
| Start/Home | Karte „Tools verbinden / Team einladen“ auf der Startseite | teilweise | [219](STATUS.md#L219) |
| Verlauf | Aktivität (Aktivitäts-Graph, Filter nach Teammitglied) | teilweise | [221](STATUS.md#L221) |
| Verlauf | Zuletzt verwendet (Seitenleiste und Seite /recent, Filter „Nur Ungelesene“) | ungeprüft | [318](STATUS.md#L318) |

## 8. Assistenz und Routinen

Finanzen fragen berechnet Antworten aus dem lokalen Datenbestand. Die vorhandenen Agenten und Routinen haben eigene Demo-Grenzen.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| Routinen | Routinen: Liste, aus Vorlage anlegen, an/aus, „Jetzt ausführen“, Verlauf | teilweise | [218](STATUS.md#L218) |
| Agenten-Teammitglieder | Agent mit eigenem Computer: Bildschirm live ansehen, Übernehmen, Zurückgeben mit Notiz (Antwort in der Direktnachricht) | teilweise | [239](STATUS.md#L239) |
| KI & Agenten | KI-Chat in der Agenten-Ansicht (vorbereitete Antworten, gestreamt; gespeicherte Agenten wie Vertriebsassistent) | geht | [91](STATUS.md#L91) |
| KI & Agenten | Lokale KI (WebGPU): Modellordner wählen, Modell im Browser laden, freie Antworten mit Quellen | ungeprüft | [352](STATUS.md#L352) |
| KI & Live-Agent | Agenten-Sitzung mit gestreamter Antwort und Werkzeugschritten (offline) | geht | [92](STATUS.md#L92) |
| KI & Live-Agent | Anfrage tippen: Agent versteht Deutsch/Englisch und schlägt bei Unklarem Befehle vor | geht | [93](STATUS.md#L93) |
| KI & Live-Agent | Autopilot-Tour mit Steuerung (Pause, Weiter, Szene vor/zurück, Kapitel wählen, Tempo Langsam/Normal/Schnell = 0,5x/1x/1,5x, Stopp). Das Tempo gilt für jede Pause, Einblendung, Cursorbewegung und jeden Tastendruck, wird pro Besucher gemerkt, steht auch unten im Agent-Panel neben „Tour starten“ und kommt per `?demo-tour-speed=slow\|normal\|fast` oder aus der Link-Karte (Agent-Tempo) | geht | [94](STATUS.md#L94) |
| KI & Live-Agent | Anruf-Fenster, solange der Agent erklärt: Avatar-Kachel im Stil des Macro-Mini-Players, Live-Transkript Wort für Wort, bei Pause angehalten (mit den Anfragen des Besuchers, auch der, die den Lauf startet), Schritte (erledigt abgehakt, aktueller hervorgehoben, anfangs zu), beides einklappbar; Transkript, Ecke und Timer bleiben beim Öffnen und Schließen des Panels erhalten; Knöpfe Zurück, Pause/Weiter, Nächster Schritt, Stumm, Beenden, Panel öffnen; weicht in eine andere Ecke aus, wenn es das Ziel des Cursors verdecken würde; während eines Agent-Anrufs sitzt es ohne eigene Kachel direkt über Macros Mini-Player (ein Anruf-Fenster unten rechts); das Transkript zeigt die neue Zeile ab ihrem Anfang und springt nach dem Schließen des Panels wieder dorthin; Escape, Schließen-Knopf und Eingaben im Panel zählen nicht als Übernahme; Statuszeile, Schrittliste und Kapitelkarte zählen dieselben Schritte des Kapitels; auf dem Handy sitzt die Karte über dem Dock und wechselt nach oben, wenn sie verdecken würde, woran der Agent arbeitet; ohne Avatar-Kachel, höchstens 45 % hoch, eingeklappt, solange eine Kapitelkarte zu sehen ist; Stumm gilt auch für den Agent-Anruf | geht | [95](STATUS.md#L95) |
| KI & Live-Agent | Befehl „Auf die Mail von &lt;Firma&gt; antworten“ | geht | [96](STATUS.md#L96) |
| KI & Live-Agent | Befehl „Aufgabe anlegen“ | geht | [97](STATUS.md#L97) |
| KI & Live-Agent | Befehl „Bereich zeigen“ (z. B. zeig mir die E-Mails) | geht | [98](STATUS.md#L98) |
| KI & Live-Agent | Befehl „Dokument öffnen &lt;Name&gt;“ | geht | [99](STATUS.md#L99) |
| KI & Live-Agent | Befehl „Farbschema wechseln“ | geht | [100](STATUS.md#L100) |
| KI & Live-Agent | Befehl „Fintaro, Postfach sortieren“ | geht | [101](STATUS.md#L101) |
| KI & Live-Agent | Befehl „Fintaro, stell dich vor“ | geht | [102](STATUS.md#L102) |
| KI & Live-Agent | Befehl „Kapitel starten“ | geht | [103](STATUS.md#L103) |
| KI & Live-Agent | Befehl „Marke wechseln“ | geht | [104](STATUS.md#L104) |
| KI & Live-Agent | Befehl „Sprache wechseln“ | geht | [105](STATUS.md#L105) |
| KI & Live-Agent | Befehl „Suche &lt;Text&gt;“ | geht | [106](STATUS.md#L106) |
| KI & Live-Agent | Echte Maus/Tastatur/Touch pausiert den Agenten (Übernehmen) | geht | [107](STATUS.md#L107) |
| KI & Live-Agent | Einstiege zum Live-Agenten (Hilfemenü, Demo-Steuerung, Startdialog, Handy-Mehr-Menü) | geht | [108](STATUS.md#L108) |
| KI & Live-Agent | Ergebnisleiste und Zusammenfassung am Ende („Fertig · Schritte · Klicks · Sekunden“, Nochmal, Neue Anfrage) | geht | [109](STATUS.md#L109) |
| KI & Live-Agent | Hervorhebung am bedienten Element (Knopf, Feld, Zeile, Textstelle; bei großen Flächen kleiner Ring am Cursor) und Hinweisblasen bei den Kernschritten der Hauptkapitel („Link kopieren, um diese Demo zu teilen“), DE/EN | geht | [110](STATUS.md#L110) |
| KI & Live-Agent | Macro als KI-Persona unter Original Macro, Fintaro unter den Fintaro-Kits, Kira unter den Kira-Kits (immer als KI gekennzeichnet; Kapitel-, Szenentitel und Beispiele nennen die Persona) | geht | [111](STATUS.md#L111) |
| KI & Live-Agent | Fintaro beibringen (Vormachen aufzeichnen, Lektion wiederholen, vergessen) | geht | [112](STATUS.md#L112) |
| KI & Live-Agent | KI-Assistent/Ask AI im Dokument antwortet offline mit vorbereiteten Antworten (mit Quellen-Chips) | geht | [113](STATUS.md#L113) |
| KI & Live-Agent | Kapitel mehrmals vorführen, ohne etwas doppelt anzulegen | geht | [114](STATUS.md#L114) |
| KI & Live-Agent | Kapitel „Branding“ | geht | [115](STATUS.md#L115) |
| KI & Live-Agent | Kapitel „Demo-Welt wechseln“ | geht | [116](STATUS.md#L116) |
| KI & Live-Agent | Kapitel „Dokumente“ (Zeile ergänzen, kommentieren) | geht | [117](STATUS.md#L117) |
| KI & Live-Agent | Kapitel „E-Mail“ (Angebotsmail beantworten, unter Gesendet finden) | geht | [118](STATUS.md#L118) |
| KI & Live-Agent | Kapitel „Einstellungen und Sprache“ | geht | [119](STATUS.md#L119) |
| KI & Live-Agent | Kapitel „Fintaro lernt: Postfach sortieren“ | geht | [120](STATUS.md#L120) |
| KI & Live-Agent | Kapitel „Onboarding“ | geht | [121](STATUS.md#L121) |
| KI & Live-Agent | Link „Kira · Onboarding (hell)“: Kira hell, Deutsch, echtes Onboarding, Agent startet beim Laden | geht | [122](STATUS.md#L122) |
| KI & Live-Agent | Kapitel „{{name}} spielt den ganzen Ablauf“: Buchung, Mail, Angebot aus der neutralen „Vorlage Angebot“ teilen und mailen, Vertrag zur Unterschrift, Deal gewonnen, Aufgabe | geht | [123](STATUS.md#L123) |
| KI & Live-Agent | Links „Kira · Gesamter Ablauf“ und „Fintaro · Gesamter Ablauf“: angemeldet, Deutsch, hell, Haus-KI spielt den ganzen Ablauf | geht | [124](STATUS.md#L124) |
| KI & Live-Agent | Kapitel „Start und neue Aufgabe“ | geht | [127](STATUS.md#L127) |
| KI & Live-Agent | Kapitel „Suche“ | geht | [128](STATUS.md#L128) |
| KI & Live-Agent | Kleine Fehler: daneben zielen und korrigieren, Tippfehler mit Rücktaste | geht | [129](STATUS.md#L129) |
| KI & Live-Agent | Leiste weicht nach oben aus, wenn sie Eingabefeld oder Hauptknopf verdeckt | geht | [130](STATUS.md#L130) |
| KI & Live-Agent | Live-Agent ist ohne ?demo-tools komplett unsichtbar | geht | [131](STATUS.md#L131) |
| KI & Live-Agent | Markierungen verschwinden bei Ende, Stopp oder Übernahme | geht | [132](STATUS.md#L132) |
| KI & Live-Agent | Menschliche Cursor-Bewegung (Bogen, Überschwingen, Fitts-Tempo, Zielring, Tipp-Rhythmus) | geht | [133](STATUS.md#L133) |
| KI & Live-Agent | Menschlicher Cursor mit kleinen Fehlern (knapp daneben zielen, Vertipper mit Rücktaste) und schneller Reaktion | geht | [134](STATUS.md#L134) |
| KI & Live-Agent | Namensschild klappt am rechten Rand nach links | geht | [135](STATUS.md#L135) |
| KI & Live-Agent | Reduzierte Bewegung (prefers-reduced-motion) | geht | [136](STATUS.md#L136) |
| KI & Live-Agent | Runder Agent-Cursor in Akzentfarbe mit Namensschild, Posen (Denken, Warten, Fertig) | geht | [137](STATUS.md#L137) |
| KI & Live-Agent | Rückfrage vor folgenreichen WebMCP-Aktionen (senden, löschen …) | geht | [138](STATUS.md#L138) |
| KI & Live-Agent | Schnelle Reaktion, nie lange still (Wartehinweis bei Ladezeit) | geht | [139](STATUS.md#L139) |
| KI & Live-Agent | Sichtbare Agent-Effekte: Spotlight mit Aktionsname, große Untertitel mit Kapitelpunkten, Kapitel-Startkarte, Zusammenfassung und „Fertig“-Leiste | geht | [140](STATUS.md#L140) |
| KI & Live-Agent | Spotlight mit Aktionsname, Untertitel mit Szenenpunkten, Kapitel-Startkarte | geht | [141](STATUS.md#L141) |
| KI & Live-Agent | Tipp-Ring statt Pfeil auf dem Handy | geht | [142](STATUS.md#L142) |
| KI & Live-Agent | WebMCP-Abschnitt und Werkzeug-Inspektor in der Demo-Steuerung | geht | [143](STATUS.md#L143) |
| KI & Live-Agent | WebMCP-Formulare (Neue Firma, Neues Projekt, Anmelde-E-Mail) für Chrome deklarativ | geht | [144](STATUS.md#L144) |
| KI & Live-Agent | Wiederholen ohne Duplikate („Aus einem früheren Durchlauf, nicht doppelt angelegt“) | geht | [145](STATUS.md#L145) |
| KI & Live-Agent | „Fintaro trainieren“: einmal vormachen, als Lektion speichern, vom Agenten wiederholen lassen | geht | [146](STATUS.md#L146) |
| KI & Live-Agent | Befehl „Agentenanfrage starten: &lt;Text&gt;“ | teilweise | [228](STATUS.md#L228) |
| KI & Live-Agent | Befehl „Deal verschieben &lt;Firma&gt; [nach &lt;Phase&gt;]“ | teilweise | [229](STATUS.md#L229) |
| KI & Live-Agent | Befehl „Dokument &lt;Name&gt; mit Kanal &lt;Name&gt; teilen“ | teilweise | [230](STATUS.md#L230) |
| KI & Live-Agent | Befehl „Frag die KI [zu &lt;Dokument&gt;]“ | teilweise | [231](STATUS.md#L231) |
| KI & Live-Agent | Befehl „Im Kanal &lt;Name&gt; posten: &lt;Text&gt;“ | teilweise | [232](STATUS.md#L232) |
| KI & Live-Agent | Befehl „Routine anlegen: &lt;Vorlage&gt;“ | teilweise | [233](STATUS.md#L233) |
| KI & Live-Agent | Befehl „Termin anlegen [mit &lt;Firma&gt;] [am &lt;Tag&gt;]“ | teilweise | [234](STATUS.md#L234) |
| KI & Live-Agent | Befehl „Zeig meine Benachrichtigungen“ | teilweise | [235](STATUS.md#L235) |
| KI & Live-Agent | Befehl „Zeile zur Datenbank &lt;Name&gt; hinzufügen“ | teilweise | [236](STATUS.md#L236) |
| KI & Live-Agent | Kapitel „Agenten“ (Anfrage an Vertriebsassistent mit gestreamter Antwort) | teilweise | [237](STATUS.md#L237) |
| KI & Live-Agent | Kapitel „Ein Agent mit eigenem Computer“ (Agent einstellen, Bildschirm öffnen, übernehmen, tippen, mit Notiz zurückgeben) | teilweise | [238](STATUS.md#L238) |
| KI & Live-Agent | Kapitel „Benachrichtigungen“ (erledigt markieren, Kanal stummschalten) | teilweise | [241](STATUS.md#L241) |
| KI & Live-Agent | Kapitel „Datenbanken“ (Bewerber anlegen, Zellen ändern, Board) | teilweise | [242](STATUS.md#L242) |
| KI & Live-Agent | Kapitel „Fintaro lernt: Angebot schreiben“ | teilweise | [243](STATUS.md#L243) |
| KI & Live-Agent | Kapitel „Fintaro lernt: Termin buchen“ | teilweise | [244](STATUS.md#L244) |
| KI & Live-Agent | Kapitel „KI-Assistent“ (Protokoll zusammenfassen lassen) | teilweise | [245](STATUS.md#L245) |
| KI & Live-Agent | Kapitel „Kalender“ (Termin mit Gast nächste Woche) | teilweise | [246](STATUS.md#L246) |
| KI & Live-Agent | Kapitel „Kanäle“ (posten, reagieren, Thread-Antwort) | teilweise | [247](STATUS.md#L247) |
| KI & Live-Agent | Kapitel „Kunden und Pipeline“ (Deal verschieben, Notiz) | teilweise | [248](STATUS.md#L248) |
| KI & Live-Agent | Kapitel „Projekte und Board“ (Projekt öffnen, „Release 4.3 – Kanban“ lesen und eine Karte über ihren Status in eine andere Spalte setzen, dann „Team-Board“, „Roadmap – Zeitplan“ und „Projekt-Zeitplan“) | teilweise | [249](STATUS.md#L249) |
| KI & Live-Agent | Kapitel „Routinen“ (Wochenroutine aus Vorlage, Läufe zeigen) | teilweise | [250](STATUS.md#L250) |
| KI & Live-Agent | Kapitel „Team & Freigaben“ (Dokument mit Kanal teilen) | teilweise | [251](STATUS.md#L251) |
| KI & Live-Agent | Spracheingabe im Live-Agent-Panel (Mikrofon, Whisper lokal, DE/EN) | teilweise | [252](STATUS.md#L252) |
| KI & Live-Agent | Spracheingabe per Mikrofon im Live-Agent-Panel (Whisper im Browser, DE/EN) | teilweise | [253](STATUS.md#L253) |
| KI & Live-Agent | WebMCP-Lesewerkzeuge (13: Suche, Aufgaben, Dokumente, Mails, Kanäle, Kalender, CRM, aktuelle Ansicht) | teilweise | [254](STATUS.md#L254) |
| KI & Live-Agent | Agent auf dem Handy: Kanäle, Kalender, KI-Assistent, Fintaro Angebot/Termin, Projekte, CRM, Long-Press | in Arbeit | [298](STATUS.md#L298) |
| KI & Live-Agent | Live-Agent über Demo-Einstellungen ausblenden (Teil „demo-agent“, lädt neu) | in Arbeit | [299](STATUS.md#L299) |
| KI & Live-Agent | Links „Kira · Onboarding (Fokus)“ und „Kira · Onboarding (Aufbauen)“: wie „Kira · Onboarding (hell)“, mit ?demo-focus=focus bzw. ?demo-focus=reveal | ungeprüft | [314](STATUS.md#L314) |
| KI & Live-Agent | Agent anrufen: im Chat mit dem Agenten der Marke (Kira unter den Kira-Kits, Fintaro unter den Fintaro-Kits, sonst Macro) auf Anrufen drücken; der Agent begrüßt, zeigt das Kapitel „Start und Aufgabe“ und liest dabei jede Zeile vor (Stimme des Geräts, Sprache der Oberfläche); seine Zeilen stehen im Live-Transkript, der Anruf schrumpft zum Mini-Player (Handy: Anruf-Insel); Lautstärke 0 für den Agenten schaltet die Stimme aus | ungeprüft | [328](STATUS.md#L328) |
| KI & Live-Agent | Haus-KI als eigene Person: in einer gebrandeten Demo (Kira- oder Fintaro-Kit) ist Kira bzw. Fintaro ein Teammitglied mit Avatar und KI-Kennzeichen (Mitglieder, &#64;-Erwähnung, Aufgaben zuweisen), begrüßt im eigenen Chat und antwortet dort und auf Erwähnungen (im Thread); mit ?demo-tools übergibt sie vorführbare Bitten an den Live-Agenten | ungeprüft | [329](STATUS.md#L329) |
| KI & Live-Agent | Kapitel „Tipp-Tour“ (`durchtippen`): je Bereich einmal über die Sidebar öffnen und in ruhigem Tempo eintippen (Aufgabe, Absatz, Kanalnachricht, Mail-Antwort, Termin mit Gast, Notiz beim Kunden) | ungeprüft | [330](STATUS.md#L330) |
| KI & Live-Agent | Befehl „Fintaro, Angebot schreiben“ | ungeprüft | [353](STATUS.md#L353) |
| KI & Live-Agent | Befehl „Fintaro, Termin buchen“ | ungeprüft | [354](STATUS.md#L354) |
| KI & Live-Agent | Freie Frage im Home-Composer (Tagesüberblick, Postfach, Mail-Entwurf …) | ungeprüft | [355](STATUS.md#L355) |
| KI & Live-Agent | Lokale KI über WebGPU (Qwen im Browser, Abschnitt „Lokale KI (WebGPU)“) | ungeprüft | [356](STATUS.md#L356) |
| KI & Live-Agent | Lokales Modell im Modell-Picker („Qwen 2.5 1.5B · lokal (WebGPU)“) | ungeprüft | [357](STATUS.md#L357) |
| KI & Live-Agent | Mikrofon im Home-Composer der App (Diktat) | ungeprüft | [358](STATUS.md#L358) |
| KI & Live-Agent | Optionales lokales Modell wählt den Agent-Befehl | ungeprüft | [359](STATUS.md#L359) |
| KI & Live-Agent | Rückfall auf vorbereitete Antworten, wenn das lokale Modell fehlt oder ausfällt | ungeprüft | [360](STATUS.md#L360) |
| KI & Live-Agent | Live-Agent mit Chromes integrierter KI (Prompt API auf dem Gerät; Modell-Download nur per Klick; klare Hinweise, wenn nicht verfügbar) | ungeprüft | [361](STATUS.md#L361) |
| KI & Live-Agent | Live-Agent mit Claude per API-Schlüssel (Sonnet/Opus/Haiku 5.5; Schlüssel nur in diesem Browser, nur an api.anthropic.com; Schlüssel prüfen/entfernen; Rückfall auf den Matcher mit Grund) | ungeprüft | [362](STATUS.md#L362) |
| KI & Live-Agent | WebMCP-Aktionswerkzeuge (24, je Agent-Befehl einer; Cursor führt sie sichtbar aus) | ungeprüft | [363](STATUS.md#L363) |
| Live-Agent | Live-Agent-Eintrag in Demo-Steuerung, Hilfemenü und Handy-Mehr-Menü | geht | [147](STATUS.md#L147) |
| Tastenkürzel | Üben „Du bist dran“ auf deutscher Tastatur: `/` (Umschalt+7) öffnet die Suche, Strg/⌘+Umschalt+Komma die Einstellungen, eine falsche zweite Taste nach „g“ lässt sofort einen neuen Versuch zu, Escape zählt nicht, „Gehe zu Start“ beginnt in Aufgaben | ungeprüft | [381](STATUS.md#L381) |
| Live-Bearbeitung: Agententeam | Flaggschiff-Szene `agent-team`: fünf Agenten arbeiten parallel am Projekt „Angebot Donautal“ (Mara: Angebotstext als Notiz, Noor: Preistabelle, Lena: Begleitmail als Entwurf, nie gesendet, Elias: Übersichtsseite als HTML, Pavel: Aufgabenliste), je rund 55 bis 80 Sekunden, Gesamtdauer etwa 80 bis 100 Sekunden. Links unten angedockte Tafel „Agententeam“ (am Desktop so breit wie die Navigationsspalte, auf dem Handy auf dem Live-Dock gestapelt) mit Zustand (schreibt, wartet, fertig, angehalten, gestoppt), kurzem Dateinamen (Angebotstext, Preistabelle, Begleitmail, Übersichtsseite, Aufgabenliste), „Öffnen“, je Agent Anhalten/Fortsetzen, am Ende Zusammenfassung mit „Noch einmal“; ohne Netz, wiederholbar | fehlt | [415](STATUS.md#L415) |
| Live-Bearbeitung: Canvas | Agenten zeichnen live auf dem echten Canvas: `canvas-architecture` (Mara zeichnet ein Architekturdiagramm mit Kästen, Ellipse, gebundenen Pfeilen und getippten Beschriftungen, Jonas klebt parallel Haftnotizen daneben; ein oder zwei Agenten, Tempo 0,5/1/2×) | fehlt | [410](STATUS.md#L410) |
| Live-Bearbeitung: Code und HTML | Agenten schreiben live in den echten Code-Block: `code-single` (Mara streamt ein TypeScript-Modul mit Prüfungen, führt es skriptgesteuert aus, behebt die fehlschlagende Zeile, zweiter Lauf besteht), `code-parallel` (Mara schreibt den Code, Jonas die Doku daneben in einer Notiz, zwei Fenster) und `html-dashboard` (Elias baut ein Dashboard, die Render-Vorschau füllt sich in Schritten) | fehlt | [413](STATUS.md#L413) |
| Live-Bearbeitung: Folien | Ein Agent baut live eine Präsentation im echten Folien-Editor: `slides-deck` (Mara: Titel, Agenda, Umsatzfolie mit Diagramm und Hinweis-Form, Abschluss; Formen und Texte erscheinen nacheinander; Basis ist die Beispielfolie aus der Demo-Datei, über die Engine zusammengestellt) | fehlt | [411](STATUS.md#L411) |
| Live-Bearbeitung: Formulare, Datenbanken, E-Mail, Kanal | Agenten füllen echte Datensätze live: `form-feedback` (Mara baut ein Kundenfeedback-Formular im Formular-Builder: Titel, Einleitung, fünf Fragen mit Optionen, Pflichtfeld und Hilfetext, am Ende „veröffentlicht“), `database-customers` (zwei Agenten legen Spalten und Zeilen einer Kundentabelle an, parallel, das offene Raster folgt live), `email-reply` (Elias schreibt Empfänger-Chip, Betreff und Antwort in das echte „Neue E-Mail“, nichts wird gesendet) und `channel-update` (Noor schreibt ein Wochenupdate in das Nachrichtenfeld eines eigenen Kanals, nichts wird gepostet) | fehlt | [414](STATUS.md#L414) |

## 9. Marke und Vorführung

Diese Einstellungen betreffen die Gestaltung und die Vorführung. Die Einzeldatei verwendet das Fintaro-Markenpaket.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| Arbeitsplatz-Oberfläche als Theme | Schalter „Arbeitsplatz-Oberfläche“ (mit Feld „Name der Wortmarke“, höchstens 32 Zeichen) in „Demo anpassen“: schaltet den Rahmen `features/workspace-shell` (Seitenleiste, Teamleiste, Arbeitsplatz) mit Neuladen ein oder aus; Aus bringt das einfache Macro zurück; Auswahl in `macro-demo:workspace-shell`, Links `?workspace-shell`, `?workspace-shell=&lt;Name&gt;` und `?workspace-shell=off` unverändert; Karte „Arbeitsplatz-Oberfläche“ in der Übersicht (Alt+Umschalt+D); der Link-Baukasten setzt den Parameter (Beibehalten, Ein mit Name, Aus) | teilweise | [283](STATUS.md#L283) |
| Branding Studio | Barrierefreiheit: Farbsehschwäche-Simulation, Bewegung, Textgröße | geht | [59](STATUS.md#L59) |
| Branding Studio | Branding Studio öffnen (Seitenleisten-Eintrag) | geht | [60](STATUS.md#L60) |
| Branding Studio | Branding Studio über die Demo-Steuerung öffnen (ohne ?demo-tools) | geht | [61](STATUS.md#L61) |
| Branding Studio | Farben, Typografie, Formen bearbeiten (live in der App) | geht | [62](STATUS.md#L62) |
| Branding Studio | Geräte-Rahmen (Desktop/Handy/Tablet) und Onboarding-Vorschau im Rahmen | geht | [63](STATUS.md#L63) |
| Branding Studio | Hell/Dunkel-Modus im Studio und für jede Marke | geht | [66](STATUS.md#L66) |
| Branding Studio | Komponenten-Übersicht hell/dunkel | geht | [67](STATUS.md#L67) |
| Branding Studio | Komponenten live: Beispiele der App-Komponentengalerie (alle Button-Varianten und -Größen, Felder, Auswahl, Menüs, Schalter, Kontrollkästchen, Tabs, Karten, Badges, Hinweise, Dialoge) bedienbar im Entwurf, hell und dunkel nebeneinander | geht | [68](STATUS.md#L68) |
| Branding Studio | Kontrastprüfung mit Ein-Klick-Korrektur | geht | [69](STATUS.md#L69) |
| Branding Studio | Beispielmarken nach Branche: sechs erfundene Betriebe (Kanzlei Grauwald, Praxisklinik Auenfeld, Tischlerei Fichtenried, Brückwerk Pay, Hotel Mirensee, Hangweg Architekten) mit selbst gezeichnetem Zeichen, Wortmarke in gebündelter Schrift, hellem und dunklem Theme | geht | [70](STATUS.md#L70) |
| Branding Studio | Link „Branding Studio“ in Einstellungen &gt; Darstellung | geht | [71](STATUS.md#L71) |
| Branding Studio | Marke anlegen: Kit aus Website, Seitenquelltext, Logo, Farben und Schrift mit Erkennungsprüfung (Logo oben links, Markenfarbe auf Primär, Markenschrift) und Kontrastprüfung (Text 4,5:1, Bedienelemente 3:1), die nicht bestandene Farben selbst korrigiert und jede Korrektur nennt | geht | [72](STATUS.md#L72) |
| Branding Studio | Marke wechseln bleibt nach Neuladen erhalten | geht | [73](STATUS.md#L73) |
| Branding Studio | Marke: App-Name ändern, neue Marke aus der aktiven erzeugen | geht | [74](STATUS.md#L74) |
| Branding Studio | Vorschau einer App-Ansicht neben dem Studio (Home, Mail, Kalender, Docs, Kanäle, Aufgaben) | geht | [75](STATUS.md#L75) |
| Branding Studio | Export: Brand-Kit als ZIP und brand.json | teilweise | [222](STATUS.md#L222) |
| Branding Studio | Galerie: Marken anwenden (Kira A–C, Fintaro, Original Macro, Kundenmarken) und App-Themes | teilweise | [223](STATUS.md#L223) |
| Branding Studio | Vorlagen: Markenleitfaden als Dokument | teilweise | [224](STATUS.md#L224) |
| Branding Studio | Schriftbibliothek: 225 mitgelieferte Open-Source-Familien (Serifen, Grotesk, Slab, Mono, Display, Handschrift) mit Suche, Kategorie und Sortierung; Zeigen, Pfeiltasten oder Scrollen zeigt die Schrift sofort in der ganzen App, Klick, Eingabe oder „Verwenden“ übernimmt sie, Wegbewegen oder Escape stellt die alte wieder her; auf Touch erst tippen für die Vorschau, dann noch einmal. Optional der Fontsource-Katalog (~1.800 Familien) per Klick | ungeprüft | [312](STATUS.md#L312) |
| Demo anpassen | Branding-Kit wählt die passende Demo-Voreinstellung | in Arbeit | [291](STATUS.md#L291) |
| Demo anpassen | Macro-Videos ein-/ausschalten (Teil `tutorial-videos`, standardmäßig an wie in Macro): aus entfernt jede Video-Stelle (Zeilen „So nutzen Sie …“, Schaltflächen in leeren Ansichten, Seitenleisten-Einträge, Video-Dialog mit „Weitere Videos von Macro“), an zeigt sie wieder, ohne Neuladen; die Voreinstellungen Vertrieb, Kommunikation und Minimal blenden sie aus | in Arbeit | [292](STATUS.md#L292) |
| Demo anpassen | Demo anpassen: Voreinstellungen (Alles/Original, Vertrieb, Kommunikation, Minimal) | in Arbeit | [293](STATUS.md#L293) |
| Demo anpassen | Demo-Teile schalten (Live-Agent, Branding Studio, Buchungs-Simulator, WebMCP, Startdialog) | in Arbeit | [294](STATUS.md#L294) |
| Demo anpassen | Einzelne Teile ein-/ausschalten (Startseite, Navigation, KI, Integrationen) mit Suche und Zähler | in Arbeit | [295](STATUS.md#L295) |
| Demo anpassen | Dateitypen in der Navigation (Teil `drive-types`, standardmäßig aus): Datenbanken, Formulare, Canvas und Tabellen als eigene Einträge nach Drive in Seitenleiste, Leiste, Mehr-Menü und Handy-Dock; jeder öffnet das originale Drive nach seinem Typ gefiltert (alle Dateien), nur der passende Eintrag ist markiert; Seed mit je mindestens drei Einträgen (neues Formular „Urlaubsantrag 2027“) | in Arbeit | [296](STATUS.md#L296) |
| Demo anpassen | „Link kopieren“: vorbereiteter Link ohne Demo-Steuerung (?demo-preset, ?demo-hide, ?demo-show) | in Arbeit | [297](STATUS.md#L297) |
| Demo anpassen | Eigene Sets speichern, umbenennen, löschen; „Auf Original zurücksetzen“ | ungeprüft | [341](STATUS.md#L341) |
| Demo-Hülle | Demo-Knopf: kleiner Symbolknopf unten rechts (blass, 30 %, bis Hover/Fokus), öffnet die Demo-Steuerung erst nach 300 ms Verweilen (Touch: 300 ms langes Drücken) oder beim zweiten Klick; Alt+Umschalt+D öffnet sie immer und steht nicht in der Tastenkürzel-Übersicht; Teil „Demo-Knopf“ (`demo-launcher`) blendet ihn aus, die Agent-Kapitel öffnen die Steuerung dann ohne Knopf | geht | [76](STATUS.md#L76) |
| Demo-Hülle | Heiße Ecke auf der normalen Seite: fährt eine Maus in das 56-x-56-px-Feld unten rechts, blendet sich der Demo-Knopf ein (gleicher Knopf wie der Launcher) und nach 1,5 s ohne Maus wieder aus; ein Klick tut dasselbe wie Alt+Umschalt+D (Werkzeuge an, Steuerung offen) | geht | [203](STATUS.md#L203) |
| Demo-Hülle | Demo-Steuerung auf dem Handy (Eintrag „Demo“ im Mehr-Menü, Blatt von unten) | teilweise | [225](STATUS.md#L225) |
| Demo-Hülle | Startdialog beim ersten Besuch (Sprache, Marke, Startart: Arbeitsbereich / Onboarding / Anmeldeseite) | ungeprüft | [342](STATUS.md#L342) |
| Demo-Hülle | Startoption „Mit Live-Agent-Tour starten“ im Startdialog | ungeprüft | [343](STATUS.md#L343) |
| Demo-Leitfaden | Demo-Leitfaden mit 12 Kapiteln und „Zeigen“ (zeigt auf die Bedienelemente) | ungeprüft | [344](STATUS.md#L344) |
| Demo-Leitfaden | Rundgang durch diese Ansicht (Hilfemenü) | ungeprüft | [345](STATUS.md#L345) |
| Demo-Steuerung | Zusatzabschnitte in der Steuerung: Lokale KI, WebMCP-Werkzeuge, Kalender-Sync-Protokoll | teilweise | [226](STATUS.md#L226) |
| Fokusmodus | Fokusmodus: Klassisch (Standard, Original), Schritt für Schritt aufbauen (Leiste, Seitenleiste, Kopfzeilen, Dock und weitere Splits erscheinen, wenn die Tour sie erreicht, man in ihre Nähe klickt oder Escape drückt), Fokus (Unschärfe und Abdunkeln außerhalb des Bereichs im Fokus), Bühne (andere Bereiche treten zurück), Ruhig (Leisten blenden nach 3,5 s aus) | ungeprüft | [313](STATUS.md#L313) |
| Galerie | Demo-Galerie: eine Seite mit allen Kombinationen als Karten (Warmthunder Fenster, Warmthunder Tabs und Macro je in Macro, Kira und Fintaro, hell und dunkel; klassisches Logo für Kira und Fintaro; Onboarding allein und mit jedem Fokusmodus), je Karte Screenshot Desktop und Handy (sonst neutraler Platzhalter), kurze Beschreibung, „Öffnen“ (genau diese Kombination in einem neuen Tab, alle Einstellungen ausdrücklich im Link) und „Link kopieren“; Filter nach Oberfläche, Marke, Farbmodus und Gerät; Deutsch/Englisch umschaltbar; Screenshots per `demo/scripts/gallery-shots.ts` gegen einen statischen Build nach `public/demo-gallery/` mit `manifest.json` | ungeprüft | [393](STATUS.md#L393) |
| Galerie | Demo-Übersicht im Demo-Knopf: große Ansicht (Desktop: großer Dialog, Handy: Vollbild-Blatt mit einer Karte je Zeile) mit Suche und Abschnitten Funktionen, Dateitypen (je Favoriten-Typ eine Karte, auch Photoshop, Illustrator, Figma, SVG, HTML, Agent-Seite), Themes und Marken, UI-Varianten (mit Original-Warmthunder nur auf der gehosteten Seite), Onboarding und Fokus, Logo, Demo-Optionen; je Karte Screenshot (sonst neutraler Platzhalter), Titel, eine Zeile, Aktion (anwenden, öffnen, starten); Sprache und Marke bleiben im Kopf, die bisherigen Zeilen unter dem Tab „Optionen“ | ungeprüft | [394](STATUS.md#L394) |
| Live-Bearbeitung | Agenten schreiben live in echte Markdown-Dateien im echten Editor, mit Chip, Cursor, Pause/Fortsetzen/Stopp, Tempo 0,5/1/2×, Neustart. Szenen: `markdown-single` (Projektbrief mit Überschriften, Liste, Tabelle, Checkliste), `markdown-parallel` (Mara, Jonas, Lena schreiben gleichzeitig in drei Abschnitte eines Quartalsberichts, drei Cursor), `markdown-review` (Jonas schlägt Änderungen vor, Mara schreibt weiter; Vorschläge sind durchgestrichen plus Ersatz, der Editor hat keinen Vorschlagsmodus) | teilweise | [284](STATUS.md#L284) |
| Live-Ereignisse | Live-Ereignisse: Kollegin schreibt, E-Mail kommt an, Aufgabe zugewiesen, alle drei nacheinander | ungeprüft | [346](STATUS.md#L346) |
| Logo Studio | Logo Studio: Website-Import (offline), eingefügter Seitenquelltext, CLI-JSON | geht | [77](STATUS.md#L77) |
| Logo Studio | Logo hochladen (Palette und Varianten), Monogramm-Generator, Vektor-Editor mit SVG/PNG-Export | geht | [78](STATUS.md#L78) |
| Marke | Logo der aktiven Marke oben links neben dem Seitenleisten-Knopf (KIRA-Wortmarke, Fintaro-Logo, im Dunkelmodus invertiert) | geht | [64](STATUS.md#L64) |
| Marke | Gebrandete Demo (?demo-brand=… oder gewählte Marke) startet hell und auf Deutsch, wenn der Besucher nichts gewählt hat | geht | [65](STATUS.md#L65) |
| Marke | Markenauswahl in der Demo-Steuerung (Kira-Vorschläge, Original Macro) | ungeprüft | [347](STATUS.md#L347) |
| Simulation | Simulation „Agenten bei der Arbeit“ (Teil `demo-simulation`, standardmäßig aus, lädt neu): Agenten-Teammitglied Nova schreibt in ihrer Direktnachricht, übernimmt und erledigt die Aufgabe „IT-Ausstattung Büro München bestellen“, gibt zwei Anfragen an Vertriebs- und Support-Agenten (Sitzungen mit live gestreamten Schritten, Benachrichtigung in der Agenten-Zeile) und ergänzt die „Onboarding-Checkliste“ mit Präsenz im Kopf; Texte DE/EN; Steuerung (Pause, Tempo 0,5×–4×, nächster Schritt, Neu starten) | ungeprüft | [383](STATUS.md#L383) |
| Sitzung | Anmeldeseite zeigen / Anmelden mit E-Mail-Code (jeder 6-stellige Code, 000000 = Fehler), Google/Microsoft | geht | [79](STATUS.md#L79) |
| Sitzung | Demo-Daten zurücksetzen (mit Bestätigung) | geht | [80](STATUS.md#L80) |
| Sitzung | Onboarding als neue Mitarbeiterin (Clara) starten | geht | [81](STATUS.md#L81) |
| Sitzung | Neu starten (öffnet Startdialog) | ungeprüft | [348](STATUS.md#L348) |
| Speicher | Änderungen und Einstellungen bleiben nach Neuladen erhalten (Daten, Marke, Sprache, Demo-Auswahl) | teilweise | [227](STATUS.md#L227) |
| Sprache | Sprache über Einstellungen &gt; Darstellung wechseln (Inhalte wechseln mit, bleibt nach Neuladen) | geht | [82](STATUS.md#L82) |
| Sprache | Sprache DE/EN in der Demo-Steuerung umschalten | ungeprüft | [349](STATUS.md#L349) |
| UI-Trennung | Demo-Knopf (Demo-Steuerung) unten rechts | geht | [83](STATUS.md#L83) |
| UI-Trennung | Ohne ?demo-tools sieht die App aus wie das Original | geht | [84](STATUS.md#L84) |
| URL-Parameter | ?demo-fast (keine simulierte Wartezeit) | geht | [85](STATUS.md#L85) |
| URL-Parameter | ?demo-frame=desktop\|phone\|tablet, ?demo-frame-kit=draft\|saved, ?demo-scheme (Geräte-Rahmen im Iframe) | geht | [86](STATUS.md#L86) |
| URL-Parameter | ?demo-shell / ?demo-clean (Demo-Hülle erzwingen oder für Screenshots ausblenden) | geht | [87](STATUS.md#L87) |
| URL-Parameter | ?demo-sim, ?demo-scheme=light\|dark, ?demo-tz=&lt;Zone&gt; (Simulator-Iframes) | geht | [88](STATUS.md#L88) |
| URL-Parameter | ?demo-start=signed-in\|onboarding\|signed-out | geht | [89](STATUS.md#L89) |
| URL-Parameter | ?demo-tools / ?demo-tools=off (Demo-Werkzeuge an/aus, wird im Browser gemerkt) | geht | [90](STATUS.md#L90) |
| URL-Parameter | ?demo-locale=de\|en (Start in einer Sprache) | ungeprüft | [350](STATUS.md#L350) |
| Über | „Über diese Demo“ (Version, Upstream-Commit, integrierte PRs, Feature-Flags, Speicher, Backend-Routen) | ungeprüft | [351](STATUS.md#L351) |

## 10. Technik und Qualität

Diese Einträge betreffen Tests, Auslieferung, alternative Bedienoberflächen und technische Schnittstellen.

| Macro | Funktion oder Prüfpunkt | Inventur | Quelle |
|---|---|---|---:|
| UI-Kit Fensterbank | Klassischer Schreibtisch `fensterbank` (Desktop und Tablet, Fenster-Desktop; eigene Gestaltung in Blaugrau mit einem Akzent, hell und dunkel): Hintergrund mit Verknüpfungskacheln (nur bei leerem Schreibtisch oder „Schreibtisch zeigen“), Aufgabenleiste unten mit Startknopf und Startmenü (Suche, Angeheftet, Zuletzt, alle Module nach Gruppen mit Stecknadel, Neu, Suchen, Zurück zu Macro), eine Schaltfläche je offenem Fenster (das vordere markiert, ein Klick darauf minimiert, auf ein minimiertes holt es zurück), Infobereich mit Benachrichtigungen, Schnelleinstellungen (System, Hell, Dunkel; Sprache folgt Macro) und Uhr, schmaler Streifen „Schreibtisch zeigen“ ganz rechts; Titelleiste mit Minimieren, Maximieren/Wiederherstellen und Schließen rechts, Einrast-Layouts (Hälften, Hälfte mit Vierteln, Viertel) beim Zeigen auf Maximieren mit Vorschau; Fensterwechsler mit Alt+` und Strg+Alt+Tab; Alt+1…9, Alt+S, Alt+Pfeile, Alt+M/W/O/D; Handy: Macros Handy-Ansicht mit eigener Leiste unten (vier Module, Suchen, Start-Blatt); keine eigenen Ansichten; Spans `fensterbank.frame_boot` und `fensterbank.window_open` | teilweise | [281](STATUS.md#L281) |
| UI-Kit Kulisse | Ruhige Einzelbühne `kulisse` (Desktop und Tablet, Fenster-Desktop): ein Fenster groß in der Mitte auf einer Landschaft, die anderen warten als Titelkarten (Symbol, Name, Route) in einem Streifen am Rand; Klick auf eine Karte tauscht sie mit dem Fenster auf der Bühne, Umschalt-Klick oder Ziehen auf die Bühne zeigt zwei Fenster nebeneinander (der Streifen zeigt sie als eine Karte, „Trennen“ löst sie); Dock mit Macros Modulen (Alt+1…9, Suchen, Neu, Zurück zu Macro, bei Ruhe ausblendbar); Schalter „Bühne“ lässt die Fenster wieder frei schweben; Esc geht zum vorigen Fenster; Stand wird gespeichert (Module, nicht Fenster-IDs); Handy: Macros Handy-Ansicht mit eigener Leiste unten | teilweise | [279](STATUS.md#L279) |
| UI-Kit Lotse | Agent-Schreibtisch `lotse` (Fenster-Desktop, eigene Gestaltung, Genre „KI-Betriebsschicht“): links Macros Module und die Gruppe „Pilot“ mit der eigenen Ansicht „Heute“ (Zahlen, Termine und offene Aufgaben aus dem Demo-Backend, Abhaken schreibt zurück), rechts ein einklappbares Pilot-Panel (Haus-KI, immer als KI gekennzeichnet) mit Aufgabenliste, Vorschlägen, Eingabefeld und „Übernehmen“ / „Zurückgeben“; der Pilot spielt Pläne („Woche vorbereiten“, „Posteingang durchgehen“, „Heute planen“) auf Macros echten Fenstern ab (öffnen, nach vorn holen, ab 1024 px in Hälften einrasten) mit einem Cursor-Etikett auf dem bearbeiteten Fenster; unten eine Leiste mit der Pilot-Aktivität und Rückgängig/Wiederholen (nur für Aktionen des Piloten) und darunter eine Werkzeugleiste (Aktivitäts-Schalter, Dock der offenen Fenster mit Übersicht, Desktop, Hälften und Ordnen, Befehlsfeld mit Alt+K; Handy: nur das Befehlsfeld); Alt+F klappt das Panel, Handy: Macros Handy-Layout mit eigener Leiste unten und Panel als Blatt; Zustand (Schema 2) und Verlauf werden gespeichert | ungeprüft | [391](STATUS.md#L391) |
| UI-Kit Warmthunder | Prüfung jedes UI-Kits: `variants/kits.test.ts` (für jede Variante Shell, Name und Hinweis auf Deutsch und Englisch, alle genannten Texte aller Namensräume in beiden Sprachen, auch im gemeinsamen Ordner `kit/`, README mit den Pflichtabschnitten, CSS nur unter der Kit-Wurzel (nicht in `:not()`/`:has()`, Attribut ganz), nichts von außen, keine Rastergrafik, keine Importe aus einem anderen Kit) und `demo/scripts/kit-check.ts` im Browser (Malen und Bereit ab der Rahmenadresse, jeder Starter-Eintrag bis zur Meldung des Rahmens, eigene Ansichten bis gezeichnet (`data-kit-view`), auf dem Fenster-Desktop Fenster-Operationen mit Prüfung auf neu eingehängte Fenster und Heap mit 4 und 8 Fenstern, Heap nach GC, genau ein Rahmen, keine Macro-Navigation darin (Seitenleiste, Rail, Handy-Dock), keine Anfrage nach außen, `--plain`, `--budgets` mit Warmthunders strengeren Zielen); gemeinsame Kit-Doku `variants/kit/README.md` | geht | [202](STATUS.md#L202) |
| UI-Kit Warmthunder | Zwei wählbare Varianten desselben Kits: `warmthunder` und `warmthunder-tabs` (Liste „UI-Kit-Varianten“ als „Warmthunder“ und „Warmthunder (Tabs)“, Oberfläche im Link für die nächsten Besucher); `warmthunder` ist der Fenster-Desktop, `warmthunder-tabs` die Tab-Version (auf dem Handy beide die Tab-Leiste); gemeinsame Kit-Bausteine `variants/kit/` (Live-Rahmen, Rahmen-Steuerung, Wurzelelement), die Route zeichnet die Variante über `shells.ts` | teilweise | [276](STATUS.md#L276) |
| UI-Kit Warmthunder | Fenster-Desktop `warmthunder` (Desktop und Tablet): Starter-Leiste, Hintergrund und ein durchsichtiger Live-Rahmen, darin Macros Teilungen als Fenster; die Leiste markiert laufende Fenster (Balken vorne, Punkt offen, Ring minimiert, zweiter Punkt bei mehreren) und hat „Alle Fenster“; Klick öffnet oder holt nach vorn, zweiter Klick auf das vordere Fenster führt das Modul zur Startseite, Umschalt-Klick oder Mittelklick öffnet ein weiteres Fenster, Alt+1…9 wirken auf die Einträge; leerer Schreibtisch mit Assistenz, Gruß und drei Starts; Warmthunder-Ansichten (Board, Notizen, Agenda) als Fenster im Rahmen (`#/wt-native/&lt;view&gt;`, im Leerlauf vorgeladen); Fenster werden gespeichert und beim nächsten Laden zurückgelegt, Tabs und Fenster behalten je eine eigene Anordnung (Stand v3, v2 und v1 werden übernommen), Links `wt-windows`/`wt-layout`; ab 8 Fenstern Hinweis mit Angebot, das am längsten minimierte zu schließen; Alt+` / Alt+Umschalt+` wechselt zuletzt benutzt zuerst (Leiste der Fenster), Alt+Pfeile rasten ein, Alt+M/W/O/D, Alt+F maximiert; Fensterbefehle in der Palette; Span `warmthunder.window_open` | teilweise | [277](STATUS.md#L277) |
| UI-Kit Warmthunder | Einstieg beim ersten Öffnen auf den echten Tabs (ruhiger Start, die Leiste, die ersten vier Live-Tabs nacheinander, jeweils ab dem Zeichnen im Rahmen gezählt, ein eigener View, zum Schluss „Teilung zeigen“ mit Aufgaben und Board nebeneinander; Weiter, Überspringen, Esc) und Fokustiefe (bei zwei Bereichen tritt der ohne Fokus unter einem Schleier zurück, reduzierte Bewegung respektiert); beides unter Einstellungen &gt; Fokus schaltbar | ungeprüft | [384](STATUS.md#L384) |
| UI-Kit Warmthunder | Teilbarer Link `?demo-ui=warmthunder` öffnet Warmthunder ohne Demo-Werkzeuge (Parameter verschwindet aus der Adresse, Neuladen bleibt im Kit, `?demo-ui=macro` oder `?demo-reset` vergisst es); in „Link für die nächsten Besucher“ als Oberfläche und als fertiger Link „Warmthunder“ | ungeprüft | [385](STATUS.md#L385) |
| UI-Kit Warmthunder | Haus-KI als Assistenz (Kira bei den Kira-Kits, Fintaro bei Fintaro und sonst; immer als KI gekennzeichnet) mit dem Ablauf Termin buchen, dem Unternehmen schreiben, Angebot, Vertrag in den Live-Tabs von Macro; Warmthunder übernimmt Farbe, Schriften und Zeichen eines angewendeten Marken-Kits (Einstellungen &gt; Darstellung &gt; Marke übernehmen) | ungeprüft | [386](STATUS.md#L386) |
| UI-Kit Warmthunder | Live-Rahmen ohne Macro-Navigation: der Rahmen lädt mit `?demo-chrome=none`, Macro zeichnet darin weder Seitenleiste noch Rail noch Handy-Dock; `FrameNavBridge` meldet Module, aktives Modul und Ungelesenes an Warmthunder und nimmt Modulwechsel, Suche, Neu und Alt-Tasten entgegen; das Plakat verschwindet, sobald die erste Ansicht gezeichnet ist (`VARIANT_PAINTED`), `FRAME_READY` folgt, sobald das Demo-Backend ruhig ist | ungeprüft | [387](STATUS.md#L387) |
| UI-Kit Warmthunder | Fenster im Live-Rahmen (Grundlage des Fenster-Desktops): mit `?demo-layout=float` werden Macros Teilungen im einen Rahmen zu schwebenden Fenstern über einem durchsichtigen Hintergrund (Titelleiste mit Minimieren, Maximieren/Wiederherstellen, Schließen; Doppelklick maximiert; Klick holt nach vorn; unter 1280 px öffnen sie maximiert), ohne dass ein Fenster neu lädt; die Seite steuert sie über `VARIANT_WINDOW` (öffnen, Route, Fokus, Minimieren, Wiederherstellen, Maximieren, Schließen, Einrasten, Übersicht, Schreibtisch, Anordnen, Rückgängig, Wiederholen) und liest `VARIANT_WINDOWS`; Alt+`, Alt+Pfeile, Alt+M/W/O/D gehen an die Seite | ungeprüft | [388](STATUS.md#L388) |
| UI-Kit Warmthunder | Warmthunder übernimmt die Navigation: jedes Modul, das Macro anheftet, ist ein Tab in der Leiste (gruppiert: Start, Kommunikation, Planung, Arbeit, Kunden, Weiteres, dazu die eigenen Views), mit Suchen, Neu, Ungelesen-Zählern, Alt+1–9, Vorladen beim Zeigen und Leiste einklappen; die große Bühne zeigt einen Tab oder zwei nebeneinander (Umschalt-Klick oder Teilen-Menü in der Bühnenleiste, live neben eigenem View), Fokus mit Alt+F; genau ein Live-Rahmen für alle Module, nach dem Laden werden alle Module im Leerlauf vorgeladen; Span `warmthunder.tab_switch`; Links `wt-tab`/`wt-split`; alter Fensterstand (v1) wird übernommen | ungeprüft | [389](STATUS.md#L389) |
| UI-Kit Warmthunder | Tablet und Handy: auf dem Tablet (701–1199 px) eine Symbolleiste, deren Marke die volle Leiste über die Bühne legt (Abdunklung, schließt bei Auswahl, Tippen daneben oder Esc), Teilen erst ab 1024 px; auf dem Handy (bis 700 px) keine Warmthunder-Leiste oben (Macros Kopf im Rahmen nennt die Ansicht), die Bühne vom oberen sicheren Bereich bis zur Tab-Leiste unten (die ersten vier von Start, E-Mail, Chat, Aufgaben, Kalender plus „Mehr“, Ziele ab 44 px, über dem unteren sicheren Bereich); „Mehr“ öffnet ein Blatt mit allen Tabs in Gruppen (schließt beim Herunterziehen am Griff, Tippen daneben oder Esc), Suchen (Macros Handy-Suche), Neu, Assistenz, Einstellungen, Verlauf und Zurück zu Macro; kein Teilen, kein Fokus, kein Wischen; der Rahmen lädt mit `demo-frame=phone` und wird beim Überschreiten von 700 px einmal neu geladen, an der Stelle, an die er zuletzt geschickt wurde | ungeprüft | [390](STATUS.md#L390) |
| UI-Kit Werkbank | Schreibtisch-Kit `werkbank` (Desktop und Tablet, Fenster-Desktop): Menüleiste oben (Name des Moduls im vorderen Fenster fett, Menüs Datei, Bearbeiten, Ansicht, Fenster mit Neues Fenster, Schließen, Minimieren, Zoomen, Einrasten, Anordnen, Anordnung rückgängig/wiederholen und der Fensterliste; rechts Suchen, Steuerungs-Flyout mit Darstellung, Sprache (folgt Macro) und Marke, Uhr), schwebendes Dock unten mit Macros Modulen (Vergrößerung beim Zeigen nur per Skalierung, laufender Punkt, Ablage „Weggelegte Fenster“, in die minimierte Fenster hineinfliegen, Stapel „Alle Fenster“, Fach „Weitere Apps“ bei schmaler Seite), Fenster mit drei runden Knöpfen links (Schließen, Minimieren, Zoomen in Violett, Türkis, Rosé), F3 zeigt alle Fenster, Alt+1…9 und Fenstertasten; Handy: Macros Handy-Ansicht mit eigener Leiste unten (vier Module, Suchen, Neu, Zurück); keine eigenen Ansichten; Spans `werkbank.frame_boot` und `werkbank.window_open` | teilweise | [280](STATUS.md#L280) |
| UI-Kit Zweiklang | Chat-und-Tabs-Kit `zweiklang` (Layout Pane: ein fester Inhaltsbereich; Desktop, Tablet, Handy; eigene Gestaltung in dunklem Graphit mit einem Akzent, hell und dunkel): links eine Chatspalte (340 bis 420 px, ziehbar und ausblendbar) mit Chatliste, Suche, Neuer Chat, dem offenen Gespräch (Verlauf mit Schritt-Zeilen, standardmäßig eingeklappt, die Haus-KI immer als KI gekennzeichnet) und der Eingabe unten (mehrzeilig, Senden, Anhängen, Vorschläge, Modell-Hinweis als Demo-Text); das Gespräch folgt einem festen Drehbuch über Macros echte Zahlen (offene Aufgaben, ungelesene E-Mails, Termine) und öffnet auf Wunsch eine Ansicht rechts; rechts eine Tab-Leiste (scrollbar, Schließen, Anheften, Ziehen zum Sortieren, Mittelklick schließt, Alt/Strg+1…9) mit „+“-Menü aller Macro-Module nach Gruppen, darunter der eine Live-Rahmen oder eine der drei eigenen Ansichten (Heute, Notizvorschau, Aktivität); Handy: unten Chats, Ansichten, Macro mit Blatt aller Ansichten; Tablet: Chatspalte als Überlagerung; Spans `zweiklang.frame_boot` | teilweise | [282](STATUS.md#L282) |
| UI-Kit-Baukasten | Neues UI-Kit in einem Durchgang: `demo/scripts/new-ui-kit.ts --id &lt;id&gt; --name &lt;Name&gt; [--layout pane\|windows]` legt ein lauffähiges Kit an (Shell, Starter, der eine Live-Rahmen, Handy-Layout, Speicherstand, Heute-Ansicht, CSS unter der Kit-Wurzel, README, Tests; im Fenster-Layout eine eigene Titelleiste über `variants/chromes.ts`) und trägt es an Ankern in `registry.ts`, `shells.ts`, `chromes.ts` und die deutschen und englischen Texte ein; `--dry-run` zeigt den Plan; `--force` schreibt über ein bestehendes Kit, ergänzt fehlende Texte einzeln und verweigert eine Variante, die `shells.ts` einem anderen Kit gibt, und einen Wechsel des Layouts; der Skill `demo-ui-kit` beschreibt Rahmen, Bridge, Ablauf, Abnahmeliste und Fallstricke | ungeprüft | [392](STATUS.md#L392) |
| WebMCP | WebMCP-Aktionswerkzeuge (je Live-Agent-Befehl ein Werkzeug, der Cursor führt es sichtbar aus) | geht | [148](STATUS.md#L148) |
| WebMCP | Formulare für Agenten ausfüllbar (Neues Unternehmen, Neues Projekt, Anmelde-Mail) | teilweise | [255](STATUS.md#L255) |
| WebMCP | WebMCP-Lesewerkzeuge für KI-Agenten im Browser (Workspace durchsuchen, Aufgaben, Dokumente, Mails, Kanäle, Termine, CRM, aktuelle Ansicht) | teilweise | [256](STATUS.md#L256) |
| WebMCP | Rückfrage im Browser, bevor ein Agent etwas sendet oder löscht | ungeprüft | [364](STATUS.md#L364) |
| WebMCP | WebMCP-Abschnitt und Werkzeug-Inspektor in der Demo-Steuerung (alle Werkzeuge mit Schema, Probelauf mit JSON, Aufrufliste) | ungeprüft | [365](STATUS.md#L365) |
| Deutsch | Deutsche Oberfläche komplett | teilweise | [257](STATUS.md#L257) |
| Deutsch | Terminplanung und Kalender-Einstellungen auf Deutsch | in Arbeit | [300](STATUS.md#L300) |
| E2E | Verträge E2E | geht | [149](STATUS.md#L149) |
| E2E | Live-Agent E2E (alle Kapitel und Befehle) | teilweise | [258](STATUS.md#L258) |
| E2E | Demo-Einstellungen E2E (Teile ein/aus, Voreinstellungen) | in Arbeit | [301](STATUS.md#L301) |
| E2E | Buchungslinks und Buchungs-Simulator E2E | ungeprüft | [366](STATUS.md#L366) |
| E2E | WebMCP-Werkzeuge E2E | ungeprüft | [367](STATUS.md#L367) |
| E2E | Gesamt-E2E-Suite aller Bereiche | fehlt | [407](STATUS.md#L407) |
| Handy | Handy-Layout der Demo | teilweise | [259](STATUS.md#L259) |
| Hosting | Demo als statische Seite / Einzel-HTML ohne Server | geht | [150](STATUS.md#L150) |
| Hosting | Automatische Veröffentlichung per GitHub-Workflow 'Demo Pages' | teilweise | [260](STATUS.md#L260) |
| Hosting | Demo als statische Website (GitHub Pages, Unterordner /macro-offline-demo/) | teilweise | [261](STATUS.md#L261) |
| Hosting | Lokale KI-Modelle auf der Website mitliefern (models-Ordner) | teilweise | [262](STATUS.md#L262) |
| Hosting | Tiefe Links und Neuladen auf der statischen Website (404.html leitet /app/... in die App zurück) | teilweise | [263](STATUS.md#L263) |
| Hosting | Fertigen Build über ein Release veröffentlichen (prebuilt_release) | ungeprüft | [368](STATUS.md#L368) |
| Hosting | Quelltext-Hinweis (AGPL) in der Demo | fehlt | [408](STATUS.md#L408) |
| Packaging | Eine einzelne HTML-Datei per Doppelklick (file://, ohne Server und Internet) | teilweise | [264](STATUS.md#L264) |
| Performance | Schnelle erste Reaktion des Live-Agenten | geht | [151](STATUS.md#L151) |
| Performance | Erster Seitenaufruf (Ladegröße) | ungeprüft | [369](STATUS.md#L369) |
| Qualität | Keine Anfragen nach außen (alles läuft im Browser) | geht | [152](STATUS.md#L152) |
| Qualität | Bekannte Konsolenfehler | teilweise | [265](STATUS.md#L265) |
| Qualität | Keine Seitenfehler (page errors) bei den geprüften Abläufen | teilweise | [266](STATUS.md#L266) |
| Qualität | Typprüfung (tsc) | teilweise | [267](STATUS.md#L267) |
| Qualität | Unit-Tests der Demo (vitest Projekt demo) | teilweise | [268](STATUS.md#L268) |
| Qualität | i18n-Tests und Übersetzungsstand (i18n:status) | in Arbeit | [302](STATUS.md#L302) |
| Qualität | Unit-Tests der App | kaputt | [401](STATUS.md#L401) |
