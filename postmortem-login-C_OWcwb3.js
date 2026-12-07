var e={de:`**Vorfall:** INC-2026-031 · **Datum:** {{dl:-12}} · **Dauer:** 47 Minuten (08:12–08:59 Uhr) · **Schweregrad:** P1 · **Autoren:** @david, @tobias · **Review:** @max

> Blameless Postmortem: Wir suchen Ursachen in Systemen und Abläufen, nicht bei Personen.

## Zusammenfassung

Am Montagmorgen konnten sich 61 % der Nutzerinnen und Nutzer nicht an Alpenblick Cloud anmelden. Betroffen waren vor allem Kunden mit Single Sign-on und alle Logins über die Techniker-App. Ursache war ein abgelaufenes Zwischenzertifikat im Identity-Dienst nach einer automatischen Erneuerung, die nur teilweise ausgerollt wurde.

## Auswirkungen

| Kennzahl | Wert |
|---|---|
| Betroffene Kunden | 38 von 212 |
| Fehlgeschlagene Logins | 4.870 |
| Support-Tickets | 57 |
| Verpasste Einsätze (gemeldet) | 9 |
| SLA-Verletzung | Ja, bei 2 Enterprise-Kunden |

## Zeitlinie (MEZ)

| Zeit | Ereignis |
|---|---|
| 06:00 | Automatische Zertifikatserneuerung auf 2 von 3 Knoten erfolgreich |
| 08:12 | Erste fehlgeschlagene Logins beim Schichtbeginn der Technikerinnen und Techniker |
| 08:18 | Erste Support-Tickets (Bäckerei Steinbauer, Brauerei Kaltenbach) |
| 08:35 | Alarmierung erst nach 23 Minuten durch die Fehlerrate im Gateway |
| 08:41 | @david identifiziert den Knoten mit dem alten Zertifikat |
| 08:52 | Knoten aus dem Load Balancer genommen, Logins funktionieren wieder |
| 08:59 | Zertifikat auf allen Knoten erneuert, Vorfall beendet |
| 09:30 | Kundeninformation über die Statusseite und per E-Mail (@jonas) |

## Ursachen

1. **Technisch:** Die Erneuerung lief pro Knoten und wurde nicht auf Vollständigkeit geprüft.
2. **Erkennung:** Kein synthetischer Login-Test; die Alarmierung hing an der Fehlerrate, die bei geringer Last morgens erst spät anschlug.
3. **Kommunikation:** Die Statusseite wurde erst nach dem Vorfall aktualisiert.

## Was gut lief

- Support hat innerhalb von 6 Minuten das Muster erkannt und eskaliert.
- Die Rollback-Anleitung für den Load Balancer war aktuell und schnell umsetzbar.

## Maßnahmen

- [x] Zertifikatserneuerung als atomarer Rollout mit Prüfung aller Knoten (@david)
- [x] Synthetischer Login-Check alle 60 Sekunden, Alarm nach 2 Fehlschlägen (@david)
- [ ] Statusseite automatisch aus dem Monitoring befüllen (@max)
- [ ] Runbook „Login-Störung“ in das Support-Handbuch übernehmen (@tobias)
- [ ] Gutschrift für betroffene Enterprise-Kunden gemäß SLA (@anna)

## Lessons Learned

Monitoring muss die Kundensicht abbilden, nicht nur die Systemsicht. Ab sofort bekommt jede kritische Benutzerreise (Login, Einsatz abschließen, Störung melden) einen synthetischen Test.
`,en:`**Incident:** INC-2026-031 · **Date:** {{dl:-12}} · **Duration:** 47 minutes (08:12–08:59) · **Severity:** P1 · **Authors:** @david, @tobias · **Review:** @max

> Blameless postmortem: we look for causes in systems and processes, not in people.

## Summary

On Monday morning 61% of users could not sign in to Alpenblick Cloud. Customers using single sign-on and all technician app logins were hit hardest. The cause was an expired intermediate certificate in the identity service after an automatic renewal that only partly rolled out.

## Impact

| Metric | Value |
|---|---|
| Affected customers | 38 of 212 |
| Failed logins | 4,870 |
| Support tickets | 57 |
| Missed jobs (reported) | 9 |
| SLA breach | Yes, for 2 enterprise customers |

## Timeline (CET)

| Time | Event |
|---|---|
| 06:00 | Automatic certificate renewal succeeds on 2 of 3 nodes |
| 08:12 | First failed logins as technicians start their shifts |
| 08:18 | First support tickets (Bäckerei Steinbauer, Brauerei Kaltenbach) |
| 08:35 | Paging fired, alerting only after 23 minutes via the gateway error rate |
| 08:41 | @david identifies the node with the old certificate |
| 08:52 | Node removed from the load balancer, logins work again |
| 08:59 | Certificate renewed on all nodes, incident closed |
| 09:30 | Customer notice via the status page and email (@jonas) |

## Causes

1. **Technical:** renewal ran per node and was not checked for completeness.
2. **Detection:** no synthetic login test; alerting depended on the error rate, which triggered late under low morning load.
3. **Communication:** the status page was only updated after the incident.

## What went well

- Support recognised the pattern within 6 minutes and escalated.
- The load balancer rollback guide was current and quick to apply.

## Actions

- [x] Certificate renewal as an atomic rollout with a check of all nodes (@david)
- [x] Synthetic login check every 60 seconds, alert after 2 failures (@david)
- [ ] Fill the status page automatically from monitoring (@max)
- [ ] Add the “login outage” runbook to the support handbook (@tobias)
- [ ] Credit affected enterprise customers per SLA (@anna)

## Lessons learned

Monitoring must reflect the customer’s view, not just the system’s. From now on every critical user journey (login, completing a job, reporting a fault) gets a synthetic test.
`};export{e as default};