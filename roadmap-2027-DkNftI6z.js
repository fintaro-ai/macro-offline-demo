var e={de:`**Produktverantwortung:** @lukas · **Technik:** @max · **Design:** @elif · **Stand:** {{d:-1}}

Diese Roadmap beschreibt, was wir 2027 für Alpenblick Cloud bauen – und warum. Sie ist mit den [[doc:okr-q1]] abgestimmt und wird quartalsweise im Produktrat überprüft. Prioritäten ergeben sich aus Kundengesprächen, Support-Tickets und der Vertriebspipeline.

## Leitplanken

1. **Außendienst zuerst:** Jede Funktion muss auch mit schlechtem Netz in der Techniker-App funktionieren.
2. **Datenhaltung in Deutschland:** Neue Dienste laufen ausschließlich im Rechenzentrum Süd in Nürnberg.
3. **Barrierefrei per Default:** Neue Oberflächen erfüllen WCAG 2.1 AA ab dem ersten Release.
4. **Integrationen statt Insellösung:** SAP PM, Telematik und Entra ID sind Standard, nicht Projektgeschäft.

## Überblick nach Quartal

| Quartal | Thema | Wichtigste Ergebnisse | Verantwortlich |
|---|---|---|---|
| Q1 | Release 4.3 „Gletscher“ | Offline-Modus, SSO mit Entra ID, Audit-Log-Export | @max |
| Q2 | Kundenportal-Relaunch | Störungsmeldung mit Fotos, Statusverfolgung, BFSG-konform | @elif |
| Q3 | Intelligente Tourenplanung | Vorschläge nach Qualifikation, Fahrzeit und SLA | @lukas |
| Q4 | Partner-Marktplatz | Schnittstellen für Telematik- und ERP-Anbieter | @david |

## Q1 – Release 4.3 „Gletscher“

Ziel ist ein stabiler Release bis Mitte Jänner. Pilotkunden sind die Brauerei Kaltenbach KG und die Bäckerei Steinbauer GmbH.

- [x] Konzept Offline-Synchronisation (ADR-012) freigegeben
- [x] SSO mit Entra ID im Staging
- [ ] Offline-Modus für die Techniker-App im Pilotbetrieb
- [ ] Audit-Log-Export als CSV und über die API
- [ ] QA-Runde mit 140 Testfällen abgeschlossen
- [ ] Release Notes 4.3 veröffentlicht – Vorlage siehe [[doc:release-notes-4-2]]

### Risiken

| Risiko | Wahrscheinlichkeit | Auswirkung | Gegenmaßnahme |
|---|---|---|---|
| Konflikte bei paralleler Bearbeitung offline | mittel | hoch | Feldweise Zusammenführung, Status nur vorwärts |
| Entra-ID-Konfiguration bei Kunden | hoch | mittel | Einrichtungsassistent und Checkliste für IT |
| Testaufwand Android-Geräte | mittel | mittel | Geräte-Pool mit 8 Modellen in Graz |

## Q2 – Kundenportal-Relaunch

Ergebnis der Nutzerinterviews mit 14 Kundinnen und Kunden: Das Portal soll wie eine Paketverfolgung funktionieren. Wer eine Störung meldet, will wissen, wann jemand kommt.

- Störungsmeldung mit Fotos und Standort
- Live-Status des Einsatzes inklusive Ankunftsfenster
- Dokumente zum Auftrag (Bericht, Prüfprotokoll) als PDF
- Barrierefreiheit nach BFSG, extern geprüft vor dem Go-live

{{img:prototyp-kundenportal|Prototyp Kundenportal v2}}

## Q3 – Intelligente Tourenplanung

Die Disposition plant heute im Schnitt 47 Einsätze pro Tag und Standort per Hand. Ein Vorschlagssystem soll Fahrzeiten um 15 % senken.

## Q4 – Partner-Marktplatz

Fünf Partner haben Interesse an zertifizierten Schnittstellen signalisiert, darunter zwei Telematik-Anbieter aus Bayern.

## Offene Entscheidungen

- [ ] Preisgestaltung für das Kundenportal: im Business-Paket enthalten oder Add-on? (@sophie, @anna)
- [ ] Unterstützung von iOS 16 einstellen? (@david)
- [ ] Zeitpunkt für den Wechsel auf die neue Kartenbasis (@lukas)
`,en:`**Product owner:** @lukas · **Engineering:** @max · **Design:** @elif · **As of:** {{d:-1}}

This roadmap describes what we will build for Alpenblick Cloud in 2027 – and why. It is aligned with the [[doc:okr-q1]] and reviewed every quarter in the product council. Priorities come from customer conversations, support tickets and the sales pipeline.

## Guardrails

1. **Field service first:** every feature must also work in the technician app on a poor connection.
2. **Data stays in Germany:** new services run exclusively at Rechenzentrum Süd in Nuremberg.
3. **Accessible by default:** new interfaces meet WCAG 2.1 AA from their first release.
4. **Integrations, not islands:** SAP PM, telematics and Entra ID are standard, not project work.

## Overview by quarter

| Quarter | Theme | Key outcomes | Owner |
|---|---|---|---|
| Q1 | Release 4.3 “Gletscher” | Offline mode, SSO with Entra ID, audit log export | @max |
| Q2 | Customer portal relaunch | Fault reports with photos, status tracking, BFSG-compliant | @elif |
| Q3 | Smart route planning | Suggestions by skills, travel time and SLA | @lukas |
| Q4 | Partner marketplace | Integrations for telematics and ERP vendors | @david |

## Q1 – Release 4.3 “Gletscher”

The goal is a stable release by mid-January. Pilot customers are Brauerei Kaltenbach KG and Bäckerei Steinbauer GmbH.

- [x] Offline sync concept (ADR-012) approved
- [x] SSO with Entra ID on staging
- [ ] Offline mode for the technician app in pilot operation
- [ ] Audit log export as CSV and via the API
- [ ] QA round with 140 test cases completed
- [ ] Release notes 4.3 published – template in [[doc:release-notes-4-2]]

### Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Conflicts from parallel offline edits | medium | high | Field-level merge, status only moves forward |
| Entra ID configuration at customers | high | medium | Setup wizard and checklist for IT teams |
| Test effort for Android devices | medium | medium | Device pool with 8 models in Graz |

## Q2 – Customer portal relaunch

Result of interviews with 14 customers: the portal should work like parcel tracking. Whoever reports a fault wants to know when someone will come.

- Fault reports with photos and location
- Live job status including arrival window
- Job documents (report, inspection record) as PDF
- Accessibility under the BFSG, externally audited before go-live

{{img:prototyp-kundenportal|Customer portal prototype v2}}

## Q3 – Smart route planning

Dispatchers currently plan an average of 47 jobs per day and site by hand. A suggestion engine should cut travel time by 15%.

## Q4 – Partner marketplace

Five partners have signalled interest in certified integrations, including two telematics vendors from Bavaria.

## Open decisions

- [ ] Pricing for the customer portal: included in Business or an add-on? (@sophie, @anna)
- [ ] Drop support for iOS 16? (@david)
- [ ] Timing for moving to the new map base (@lukas)
`};export{e as default};