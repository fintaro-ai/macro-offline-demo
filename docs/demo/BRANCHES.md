# Branches und Stände der Offline-Demo

Stand 01.12.2026. Diese Seite hält fest, welcher Branch was enthält und wie er geprüft wurde.

| Branch | Basis | Inhalt | Prüfstand |
| --- | --- | --- | --- |
| `main` | Upstream `macro-inc/macro` vom 28.11.2026 (`1fd1528be`) plus 252 offene UI-PRs | Der eigenständige Showcase: Demo-Backend im Browser, Branding Studio, OpenUI-Vorschau, synthetische Mailbox, lokalisierte Home, Offline-HTML-Paket (`scripts/offline-html`) | Klicklauf in DE und EN ohne externe Requests und ohne Seitenfehler; `file://`-Paket funktioniert |
| `production-base` | macro.com-Production, Tag `v2026.11.25.1` (`37a040e0`) | Demo-Schicht auf dem veröffentlichten Stand, ohne unveröffentlichten `main` und ohne die 252 PRs. Details: [production-base-port.md](production-base-port.md) | `tsc` 0 Fehler, 147 Demo-Tests, 72 Klickschritte ohne Fehler, Build 62 s |
| `integration/branding-qa` | `main` | Branding-QA der Galerie | 10 Commits hinter `main` |

## Warum zwei Basen

`main` baut auf dem laufenden Upstream auf. Das ist neuer als das, was macro.com ausliefert, und die 252 PRs sind noch unveröffentlicht. Deshalb weicht die Oberfläche in einigen Details von macro.com ab. `production-base` zeigt den Stand, den macro.com wirklich ausliefert.

`production-base` hat eine eigene Wurzel, weil sie aus dem Production-Tag entstanden ist. Sie lässt sich nicht fortschreiben, sondern ist ein Zielstand für das Übertragen der Funktionen von `main`.

## Noch nicht auf `production-base`

- Offline-HTML-Paket, OpenUI-Vorschau, synthetische Mailbox, lokalisierte Home, Aktivitäts- und Zeiterfassungs-Handler.
- Deutsch bleibt dort lückenhaft, wo Production selbst Englisch fest einbaut.

## Bekannte Lücken auf `main`

- Der README-Build braucht die Pakete `@openuidev/*`; ohne sie bricht Rolldown ab. Der Pages-Workflow prüft sie vorab (`scripts/demo-pages/preflight.mjs`, [HOSTING.md](HOSTING.md)).
- Deutsch: 546 Texte sind veraltet (das Englische hat sich seit der Übersetzung geändert). Sie fallen nicht aus, zeigen aber ggf. alten Wortlaut.
- 3 bis 5 Demo-Anfragen je Lauf bleiben unbeantwortet (`hotkey-profiles`, `external-chats`, `GraphqlUser.contacts`, `team_agents`).
- Auf dem Handy leitet `/settings/account` auf Home um.
