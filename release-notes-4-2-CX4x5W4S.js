var e={de:`**Version:** 4.2 „Firn“ · **Veröffentlicht:** {{dl:-28}} · **Verantwortlich:** @lukas · **Technik:** @david

Mit Release 4.2 wird die Plantafel schneller, die Techniker-App lernt Fotos mit Anmerkungen, und Wartungspläne lassen sich endlich als Vorlage wiederverwenden. Vielen Dank an die Pilotkunden für das Feedback!

## Highlights

### Plantafel bis zu 3× schneller

Bei mehr als 200 Einsätzen pro Tag lädt die Plantafel jetzt im Schnitt in 0,8 statt 2,4 Sekunden. Verschieben per Drag-and-drop funktioniert auch über Standortgrenzen.

### Fotos mit Anmerkungen in der Techniker-App

Technikerinnen und Techniker können Fotos direkt markieren – Pfeile, Kreise, Text. Die Anmerkungen erscheinen im Einsatzbericht und im Kundenportal.

### Vorlagen für Wartungspläne

Wiederkehrende Wartungspläne (z. B. „Jahreswartung Kühlanlage“) werden einmal angelegt und auf beliebig viele Anlagen angewendet.

## Alle Änderungen

| Bereich | Änderung | Typ |
|---|---|---|
| Plantafel | Virtuelles Scrollen und schnellere Filter | Verbesserung |
| Plantafel | Mehrfachauswahl mit Umschalttaste | Neu |
| Techniker-App | Fotoanmerkungen | Neu |
| Techniker-App | Unterschrift auch im Querformat | Verbesserung |
| Wartung | Vorlagen für Wartungspläne | Neu |
| Wartung | Fristen-Export als CSV | Neu |
| Kundenportal | Dunkles Design | Neu |
| Schnittstellen | SAP PM: Rückmeldung von Arbeitszeiten | Verbesserung |
| Allgemein | Österreichische und deutsche Feiertage 2027 hinterlegt | Verbesserung |

## Behobene Fehler

- Einsätze mit Startzeit genau um Mitternacht wurden am Vortag angezeigt.
- Der PDF-Export des Einsatzberichts schnitt lange Materiallisten ab.
- In der Android-App blieb die Synchronisation nach Flugmodus gelegentlich hängen.
- Umlaute in Dateinamen von Anhängen wurden im Kundenportal falsch dargestellt.

## Hinweise für Administratorinnen und Administratoren

- [x] Kein Wartungsfenster nötig – Rollout erfolgt schrittweise
- [x] Neue Berechtigung „Vorlagen verwalten“ ist standardmäßig nur für Admins aktiv
- [ ] Bitte prüfen Sie Ihre SAP-PM-Zuordnung der Leistungsarten (Änderung der Rückmeldung)

## Ausblick

Release 4.3 „Gletscher“ bringt den Offline-Modus und SSO mit Entra ID – Details in [[doc:roadmap-2027]].
`,en:`**Version:** 4.2 “Firn” · **Released:** {{dl:-28}} · **Owner:** @lukas · **Engineering:** @david

Release 4.2 makes the planning board faster, teaches the technician app to annotate photos and finally lets you reuse maintenance plans as templates. Many thanks to our pilot customers for their feedback!

## Highlights

### Planning board up to 3× faster

With more than 200 jobs per day the planning board now loads in 0.8 instead of 2.4 seconds on average. Drag and drop also works across sites.

### Annotated photos in the technician app

Technicians can mark up photos directly – arrows, circles, text. Annotations appear in the job report and in the customer portal.

### Maintenance plan templates

Recurring maintenance plans (e.g. “annual cooling unit service”) are created once and applied to any number of assets.

## All changes

| Area | Change | Type |
|---|---|---|
| Planning board | Virtual scrolling and faster filters | Improvement |
| Planning board | Multi-select with Shift | New |
| Technician app | Photo annotations | New |
| Technician app | Signature in landscape too | Improvement |
| Maintenance | Maintenance plan templates | New |
| Maintenance | Deadline export as CSV | New |
| Customer portal | Dark theme | New |
| Integrations | SAP PM: working time confirmations | Improvement |
| General | Austrian and German public holidays 2027 included | Improvement |

## Fixed bugs

- Jobs starting exactly at midnight were shown on the previous day.
- The job report PDF export cut off long material lists.
- In the Android app, sync occasionally stalled after flight mode.
- Umlauts in attachment file names were garbled in the customer portal.

## Notes for administrators

- [x] No maintenance window needed – rollout is gradual
- [x] The new permission “Manage templates” is enabled for admins only by default
- [ ] Please check your SAP PM mapping of activity types (confirmation change)

## Outlook

Release 4.3 “Gletscher” brings offline mode and SSO with Entra ID – details in [[doc:roadmap-2027]].
`};export{e as default};