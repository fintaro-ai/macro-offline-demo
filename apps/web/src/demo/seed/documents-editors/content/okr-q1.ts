export default {
  de: `# Q1-2027-OKRs – Alpenblick Software GmbH

**Verantwortlich:** @lena · **Zeitraum:** 1. Jänner bis 31. März 2027 · **Status:** Entwurf zur Freigabe im Jour fixe am {{date:+1}}

> Wir wollen 2027 vom „guten Werkzeug für Einsatzplanung“ zur Plattform werden, auf der Stadtwerke und Mittelständler ihren gesamten Außendienst steuern. Das erste Quartal legt dafür die Basis: Deutschland skalieren, Release 4.3 ausliefern und Compliance sauber abschließen.

## Zusammenfassung

| Objective | Verantwortlich | Fortschritt (Prognose) | Ampel |
|---|---|---|---|
| O1 Wachstum Deutschland | @sophie | 35 % | 🟢 im Plan |
| O2 Release 4.3 „Gletscher“ | @max | 20 % | 🟡 Risiko Offline-Sync |
| O3 Kundenzufriedenheit | @jonas | 40 % | 🟢 im Plan |
| O4 ISO/IEC 27001 & NIS2 | @lena | 25 % | 🟡 Audit-Termin offen |
| O5 Team & Organisation | @miriam | 30 % | 🟢 im Plan |

## O1 – Wir wachsen in Deutschland profitabel

Die Pipeline in Deutschland liegt aktuell bei rund 340.000 € Jahreswert. Mit dem Büro in München und dem Partnerprogramm wollen wir im ersten Quartal sichtbar zulegen.

- **KR 1.1:** ARR von 4,1 Mio. € auf 4,8 Mio. € steigern
- **KR 1.2:** 6 Neukunden in Deutschland mit mindestens 40 Lizenzen gewinnen (Ist: 2)
- **KR 1.3:** Abschluss Donautal Logistik AG über 120 Lizenzen Flottenmodul – siehe [[doc:angebot-donautal]]
- **KR 1.4:** 3 zertifizierte Vertriebspartner in Bayern und Baden-Württemberg onboarden

### Szenarien ARR (in Tausend €)

| Szenario | Jänner | Februar | März | Kommentar |
|---|---|---|---|---|
| Basis | 4.230 | 4.390 | 4.690 | ohne Donautal |
| Ziel | 4.250 | 4.480 | 4.800 | mit Donautal ab März |
| Stretch | 4.280 | 4.560 | 4.950 | plus Stadtwerke Feldkirch |

## O2 – Release 4.3 „Gletscher“ erscheint pünktlich und stabil

- **KR 2.1:** Release 4.3 bis {{dl:+47}} ausrollen – Plan in [[doc:roadmap-2027]]
- **KR 2.2:** Offline-Modus der Techniker-App bei 3 Pilotkunden produktiv
- **KR 2.3:** SSO mit Entra ID für alle Enterprise-Kunden freigeschaltet
- **KR 2.4:** Kritische Fehler nach Release unter 2 pro Woche

## O3 – Unsere Kundinnen und Kunden empfehlen uns weiter

- **KR 3.1:** NPS von 38 auf 45 erhöhen
- **KR 3.2:** Erstreaktionszeit im Support unter 2 Stunden (Ist: 3,4 Stunden)
- **KR 3.3:** Churn bei Bestandskunden unter 1 % pro Quartal halten
- **KR 3.4:** Upgrade von Bäckerei Steinbauer GmbH auf Business abschließen

## O4 – Wir sind auditfähig nach ISO/IEC 27001 und NIS2

- [x] Gap-Analyse abgeschlossen (Dezember)
- [x] Richtlinie Informationssicherheit v2 verabschiedet
- [ ] Verarbeitungsverzeichnis aktualisiert – [[doc:dsgvo-verzeichnis]]
- [ ] Internes Audit durch externe Prüferin bis Ende Februar
- [ ] AVV-Vorlage durch die Kanzlei Pichler & Partner freigegeben

## O5 – Team und Organisation wachsen mit

- **KR 5.1:** zwei Senior-Entwickler:innen für das Team in Wien einstellen
- **KR 5.2:** Onboarding neuer Mitarbeitender in maximal 10 Arbeitstagen abgeschlossen – siehe [[doc:onboarding-checkliste]]
- **KR 5.3:** Mitarbeitendenbefragung mit mindestens 80 % Beteiligung

## Abhängigkeiten und Risiken

1. **Offline-Synchronisation:** Konfliktauflösung ist aufwendiger als geplant. Puffer von zwei Wochen ist eingeplant (@david).
2. **Ausschreibung Stadtwerke Feldkirch:** Zuschlag frühestens im Februar, nicht im Basisszenario enthalten.
3. **Recruiting:** Der Markt für Backend-Entwicklung in Wien ist eng; Alternative ist ein Remote-Profil aus Brno.

## Nächste Schritte

- [ ] Kommentare bis Freitag einarbeiten (alle)
- [ ] Szenarien ARR mit der Finanzplanung abgleichen (@anna)
- [ ] Finale Version im Jour fixe am {{date:+1}} beschließen (@lena)
- [ ] OKRs im Team-Kanal #ankündigungen veröffentlichen (@katharina)
`,
  en: `# Q1 2027 OKRs – Alpenblick Software GmbH

**Owner:** @lena · **Period:** 1 January to 31 March 2027 · **Status:** draft for sign-off in the jour fixe on {{date:+1}}

> In 2027 we want to grow from a “good field scheduling tool” into the platform municipal utilities and mid-sized companies run their entire field service on. The first quarter lays the groundwork: scale Germany, ship release 4.3 and wrap up compliance properly.

## Summary

| Objective | Owner | Progress (forecast) | Status |
|---|---|---|---|
| O1 Growth in Germany | @sophie | 35% | 🟢 on track |
| O2 Release 4.3 “Gletscher” | @max | 20% | 🟡 risk: offline sync |
| O3 Customer satisfaction | @jonas | 40% | 🟢 on track |
| O4 ISO/IEC 27001 & NIS2 | @lena | 25% | 🟡 audit date open |
| O5 Team & organisation | @miriam | 30% | 🟢 on track |

## O1 – We grow profitably in Germany

Our German pipeline currently stands at about €340,000 in annual value. With the Munich office and the partner programme we want to grow visibly in the first quarter.

- **KR 1.1:** Grow ARR from €4.1M to €4.8M
- **KR 1.2:** Win 6 new customers in Germany with at least 40 licences each (current: 2)
- **KR 1.3:** Close Donautal Logistik AG for 120 fleet module licences – see [[doc:angebot-donautal]]
- **KR 1.4:** Onboard 3 certified sales partners in Bavaria and Baden-Württemberg

### ARR scenarios (in thousand €)

| Scenario | January | February | March | Comment |
|---|---|---|---|---|
| Base | 4,230 | 4,390 | 4,690 | without Donautal |
| Target | 4,250 | 4,480 | 4,800 | with Donautal from March |
| Stretch | 4,280 | 4,560 | 4,950 | plus Stadtwerke Feldkirch |

## O2 – Release 4.3 “Gletscher” ships on time and stable

- **KR 2.1:** Roll out release 4.3 by {{dl:+47}} – plan in [[doc:roadmap-2027]]
- **KR 2.2:** Offline mode of the technician app live at 3 pilot customers
- **KR 2.3:** SSO with Entra ID enabled for all enterprise customers
- **KR 2.4:** Fewer than 2 critical bugs per week after the release

## O3 – Our customers recommend us

- **KR 3.1:** Raise NPS from 38 to 45
- **KR 3.2:** First response time in support below 2 hours (current: 3.4 hours)
- **KR 3.3:** Keep churn among existing customers below 1% per quarter
- **KR 3.4:** Complete the upgrade of Bäckerei Steinbauer GmbH to Business

## O4 – We are audit-ready for ISO/IEC 27001 and NIS2

- [x] Gap analysis completed (December)
- [x] Information security policy v2 adopted
- [ ] Record of processing activities updated – [[doc:dsgvo-verzeichnis]]
- [ ] Internal audit by an external auditor by the end of February
- [ ] DPA template approved by Kanzlei Pichler & Partner

## O5 – Team and organisation grow with us

- **KR 5.1:** Hire two senior developers for the Vienna team
- **KR 5.2:** Onboarding of new hires completed within 10 working days – see [[doc:onboarding-checkliste]]
- **KR 5.3:** Employee survey with at least 80% participation

## Dependencies and risks

1. **Offline sync:** conflict resolution takes more effort than planned. A two-week buffer is planned (@david).
2. **Stadtwerke Feldkirch tender:** award in February at the earliest, not part of the base scenario.
3. **Recruiting:** the Vienna market for backend engineers is tight; the alternative is a remote profile from Brno.

## Next steps

- [ ] Work in all comments by Friday (everyone)
- [ ] Align ARR scenarios with the financial plan (@anna)
- [ ] Adopt the final version in the jour fixe on {{date:+1}} (@lena)
- [ ] Publish the OKRs in the #ankündigungen channel (@katharina)
`,
};
