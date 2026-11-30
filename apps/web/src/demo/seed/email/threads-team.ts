/**
 * Mail inside Alpenblick: release planning, pipeline, finance, people,
 * marketing and support, plus threads teammates shared with Lena from their
 * own inboxes.
 */
import type { ThreadSpec } from './build';

export const TEAM_THREADS: ThreadSpec[] = [
  {
    key: 'release-go-no-go',
    mailbox: 'lena',
    subject: {
      de: 'Release 4.3 „Gletscher“: Go/No-Go am Donnerstag',
      en: 'Release 4.3 "Gletscher": go/no-go on Thursday',
    },
    labels: ['intern'],
    unread: true,
    focus: { category: 'TEAM', importance: 81, needsReply: true, needsFollowUp: false, importanceTrend: 'UP', dueInDays: 3 },
    messages: [
      {
        from: 'max',
        to: ['lena'],
        cc: ['david', 'lukas'],
        at: { d: 1, t: '17:20' },
        body: {
          de: `Hallo Lena,

kurzer Stand zu Release 4.3 vor dem Go/No-Go am Donnerstag:

- Offline-Modus Techniker-App: 92 % fertig, letzte Tests mit der Bäckerei Steinbauer laufen
- SSO mit Entra ID: in der QA, zwei kleinere Bugs offen
- Audit-Log-Export: fertig
- Blocker: Performance der Kartenansicht bei mehr als 500 Einsätzen

Kannst du am Donnerstag um 14:00 Uhr dabei sein? Für die Entscheidung brauchen wir dich wegen der Zusage an Donautal.

Max`,
          en: `Hi Lena,

a quick status on release 4.3 ahead of Thursday's go/no-go:

- Offline mode in the technician app: 92% done, final tests with Bäckerei Steinbauer running
- SSO with Entra ID: in QA, two minor bugs open
- Audit log export: done
- Blocker: map view performance with more than 500 jobs

Can you join on Thursday at 14:00? We need you for the decision because of our commitment to Donautal.

Max`,
        },
      },
      {
        from: 'lukas',
        to: ['max', 'lena'],
        cc: ['david'],
        at: { d: 0, t: '08:15' },
        body: {
          de: `Morgen zusammen,

der Entwurf der Release Notes liegt im Drive unter „Produkt / Release 4.3“. David und ich haben den Fix für die Kartenansicht gestern Abend noch getestet: 800 Einsätze laden jetzt in unter zwei Sekunden.

Aus meiner Sicht: Go, sofern die SSO-Bugs bis Mittwoch geschlossen sind.

Lukas`,
          en: `Morning all,

the draft release notes are in Drive under "Product / Release 4.3". David and I tested the map view fix last night: 800 jobs now load in under two seconds.

From my side: go, as long as the SSO bugs are closed by Wednesday.

Lukas`,
        },
      },
    ],
  },
  {
    key: 'pipeline-kw48',
    mailbox: 'lena',
    subject: { de: 'Pipeline-Update KW 48', en: 'Pipeline update week 48' },
    labels: ['intern'],
    favorite: true,
    messages: [
      {
        from: 'sophie',
        to: ['lena'],
        cc: ['max'],
        at: { d: 2, t: '18:30' },
        html: {
          de: `<div dir="ltr"><p>Hallo Lena,</p><p>hier der Wochenstand der Vertriebspipeline DACH:</p><table style="border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left;padding:4px 12px;border-bottom:2px solid #1f4e5f">Kunde</th><th style="text-align:left;padding:4px 12px;border-bottom:2px solid #1f4e5f">Phase</th><th style="text-align:right;padding:4px 12px;border-bottom:2px solid #1f4e5f">Wert/Jahr</th><th style="text-align:left;padding:4px 12px;border-bottom:2px solid #1f4e5f">Nächster Schritt</th></tr></thead><tbody><tr><td style="padding:4px 12px">Donautal Logistik AG</td><td style="padding:4px 12px">Angebot</td><td style="padding:4px 12px;text-align:right">113.760 €</td><td style="padding:4px 12px">Video-Call Do., Vorstand 10.12.</td></tr><tr><td style="padding:4px 12px">Stadtwerke Feldkirch</td><td style="padding:4px 12px">Verhandlung</td><td style="padding:4px 12px;text-align:right">84.000 €</td><td style="padding:4px 12px">Angebot bis 18.12.</td></tr><tr><td style="padding:4px 12px">Hofmann Maschinenbau</td><td style="padding:4px 12px">Qualifiziert</td><td style="padding:4px 12px;text-align:right">66.000 €</td><td style="padding:4px 12px">Workshop 9.12. in Stuttgart</td></tr><tr><td style="padding:4px 12px">Nordlicht Energie</td><td style="padding:4px 12px">Lead</td><td style="padding:4px 12px;text-align:right">30.000 €</td><td style="padding:4px 12px">Demo 15.12.</td></tr><tr><td style="padding:4px 12px">Bergwerk Outdoor</td><td style="padding:4px 12px">Qualifiziert</td><td style="padding:4px 12px;text-align:right">18.960 €</td><td style="padding:4px 12px">Pilotangebot verschickt</td></tr></tbody></table><p>Gewichteter Forecast Q1: <b>162.400 €</b> (Vorwoche 148.900 €). Zirbenholz ist endgültig auf 2027 verschoben.</p><p>LG Sophie</p></div>`,
          en: `<div dir="ltr"><p>Hi Lena,</p><p>here is this week's DACH sales pipeline:</p><table style="border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left;padding:4px 12px;border-bottom:2px solid #1f4e5f">Customer</th><th style="text-align:left;padding:4px 12px;border-bottom:2px solid #1f4e5f">Stage</th><th style="text-align:right;padding:4px 12px;border-bottom:2px solid #1f4e5f">Value/year</th><th style="text-align:left;padding:4px 12px;border-bottom:2px solid #1f4e5f">Next step</th></tr></thead><tbody><tr><td style="padding:4px 12px">Donautal Logistik AG</td><td style="padding:4px 12px">Proposal</td><td style="padding:4px 12px;text-align:right">€113,760</td><td style="padding:4px 12px">Video call Thu, board 10 Dec</td></tr><tr><td style="padding:4px 12px">Stadtwerke Feldkirch</td><td style="padding:4px 12px">Negotiation</td><td style="padding:4px 12px;text-align:right">€84,000</td><td style="padding:4px 12px">Bid due 18 Dec</td></tr><tr><td style="padding:4px 12px">Hofmann Maschinenbau</td><td style="padding:4px 12px">Qualified</td><td style="padding:4px 12px;text-align:right">€66,000</td><td style="padding:4px 12px">Workshop 9 Dec in Stuttgart</td></tr><tr><td style="padding:4px 12px">Nordlicht Energie</td><td style="padding:4px 12px">Lead</td><td style="padding:4px 12px;text-align:right">€30,000</td><td style="padding:4px 12px">Demo 15 Dec</td></tr><tr><td style="padding:4px 12px">Bergwerk Outdoor</td><td style="padding:4px 12px">Qualified</td><td style="padding:4px 12px;text-align:right">€18,960</td><td style="padding:4px 12px">Pilot proposal sent</td></tr></tbody></table><p>Weighted Q1 forecast: <b>€162,400</b> (last week €148,900). Zirbenholz has definitely moved to 2027.</p><p>Best, Sophie</p></div>`,
        },
      },
      {
        from: 'lena',
        to: ['sophie'],
        cc: ['max'],
        at: { d: 1, t: '07:45' },
        body: {
          de: `Danke, Sophie – super Übersicht! Lass uns diese Woche alles auf Donautal und Feldkirch konzentrieren. Für die Feldkirch-Referenzen frage ich bei der Brauerei Kaltenbach und den Gemeindewerken an.

Lena`,
          en: `Thanks, Sophie – great overview! Let's focus everything on Donautal and Feldkirch this week. For the Feldkirch references I'll ask Brauerei Kaltenbach and the municipal utility.

Lena`,
        },
      },
    ],
  },
  {
    key: 'rueckstellungen-q4',
    mailbox: 'lena',
    subject: {
      de: 'Freigabe: Rückstellungen Q4 und Liquiditätsplanung 2027',
      en: 'Approval needed: Q4 provisions and 2027 cash flow plan',
    },
    labels: ['finanzen'],
    unread: true,
    focus: { category: 'TEAM', importance: 73, needsReply: true, needsFollowUp: false, importanceTrend: 'UP', dueInDays: 3 },
    messages: [
      {
        from: 'anna',
        to: ['lena'],
        at: { d: 1, t: '14:10' },
        attachments: [
          { file: { de: 'Liquiditaetsplanung_2027_v2.xlsx', en: 'Cash_flow_plan_2027_v2.xlsx' }, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size: 48_212 },
        ],
        body: {
          de: `Hallo Lena,

anbei die Liquiditätsplanung 2027 (Version 2) und meine Vorschläge für die Rückstellungen zum Jahresende:

- Urlaubsrückstellung: 86.400 €
- Prämien Vertrieb Q4: 41.000 €
- Rechtsberatung AVV/Rahmenverträge: 6.500 €

Die Liquidität reicht auch im ungünstigen Szenario bis Ende 2027, wenn Donautal im ersten Quartal startet. Kannst du bis Mittwoch freigeben? Dann kann ich es an Frau Moser weitergeben.

Danke dir!
Anna`,
          en: `Hi Lena,

attached is the 2027 cash flow plan (version 2) and my proposals for the year-end provisions:

- Holiday provision: €86,400
- Q4 sales bonuses: €41,000
- Legal advice on DPA/framework agreements: €6,500

Liquidity lasts until the end of 2027 even in the downside scenario if Donautal starts in the first quarter. Could you approve by Wednesday? Then I can pass it on to Ms Moser.

Thanks!
Anna`,
        },
      },
    ],
  },
  {
    key: 'eskalation-steinbauer',
    mailbox: 'lena',
    subject: {
      de: 'Eskalation Bäckerei Steinbauer – Filiale Urfahr ohne Netz',
      en: 'Escalation Bäckerei Steinbauer – Urfahr branch without network',
    },
    labels: ['kunden'],
    messages: [
      {
        from: 'jonas',
        to: ['lena'],
        cc: ['tobias'],
        at: { d: 3, t: '11:48' },
        body: {
          de: `Hallo Lena,

kurz zur Info: In der Filiale Urfahr konnten die Techniker heute früh zwei Wartungsaufträge nicht abschließen, weil im Keller kein Netz ist. Frau Steinbauer war verständlicherweise verärgert.

Workaround bis 4.3: Die Aufträge werden oben im Verkaufsraum abgeschlossen, Tobias hat eine kurze Anleitung geschickt. Können wir den Offline-Modus für Steinbauer als Pilotkunden freischalten?

LG Jonas`,
          en: `Hi Lena,

just so you know: this morning the technicians in the Urfahr branch couldn't close two maintenance jobs because there is no network in the basement. Ms Steinbauer was understandably annoyed.

Workaround until 4.3: jobs are closed upstairs in the shop; Tobias sent short instructions. Can we enable offline mode for Steinbauer as a pilot customer?

Cheers, Jonas`,
        },
      },
      {
        from: 'lena',
        to: ['jonas'],
        cc: ['tobias', 'max'],
        at: { d: 3, t: '13:05' },
        body: {
          de: `Danke Jonas, gute Idee. Max, könnt ihr Steinbauer in die Beta für den Offline-Modus aufnehmen? Ich rufe Frau Steinbauer heute noch an.

Lena`,
          en: `Thanks Jonas, good idea. Max, can you add Steinbauer to the offline mode beta? I'll call Ms Steinbauer today.

Lena`,
        },
      },
      {
        from: 'tobias',
        to: ['lena', 'jonas'],
        cc: ['max'],
        at: { d: 2, t: '09:20' },
        body: {
          de: `Update: Steinbauer ist seit heute in der Beta. Die ersten drei Aufträge in Urfahr wurden offline erfasst und nach dem Hochgehen sauber synchronisiert.

Tobias`,
          en: `Update: Steinbauer has been in the beta since today. The first three jobs in Urfahr were recorded offline and synced cleanly once back online.

Tobias`,
        },
      },
    ],
  },
  {
    key: 'onboarding-clara',
    mailbox: 'lena',
    subject: {
      de: 'Onboarding Clara Neumann – Startpaket ist vorbereitet',
      en: 'Onboarding Clara Neumann – starter pack is ready',
    },
    labels: ['recruiting'],
    messages: [
      {
        from: 'miriam',
        to: ['lena'],
        cc: ['sophie'],
        at: { d: 2, t: '09:30' },
        body: {
          de: `Hallo Lena,

Clara Neumann startet am Montag im Vertrieb. Alles ist vorbereitet:

- Laptop und Telefon liegen bei mir
- Zugänge zu Alpenblick, Mail und CRM sind angelegt
- Buddy in den ersten Wochen ist Sophie
- Onboarding-Checkliste ist im Drive unter „People / Onboarding“

Magst du am Montag um 10:00 Uhr ein kurzes Willkommen übernehmen?

Liebe Grüße
Miriam`,
          en: `Hi Lena,

Clara Neumann starts in sales on Monday. Everything is ready:

- Laptop and phone are with me
- Accounts for Alpenblick, email and CRM are set up
- Sophie is her buddy for the first weeks
- The onboarding checklist is in Drive under "People / Onboarding"

Would you do a short welcome on Monday at 10:00?

Best
Miriam`,
        },
      },
      {
        from: 'lena',
        to: ['miriam'],
        cc: ['sophie'],
        at: { d: 2, t: '10:12' },
        body: {
          de: 'Sehr gerne, danke Miriam! Ich trage mir 10:00 Uhr ein und bringe Kaffee mit.\n\nLena',
          en: "Happy to, thanks Miriam! I'll block 10:00 and bring coffee.\n\nLena",
        },
      },
    ],
  },
  {
    key: 'messe-standplan',
    mailbox: 'lena',
    subject: {
      de: 'Messeauftritt Digital Business Wien: Standplan und Budget',
      en: 'Digital Business Wien trade fair: booth plan and budget',
    },
    labels: ['messe'],
    messages: [
      {
        from: 'katharina',
        to: ['lena'],
        cc: ['sophie'],
        at: { d: 2, t: '15:15' },
        attachments: [{ image: 'image-standplan', name: { de: 'Standplan_Stand214_v2.png', en: 'Booth_plan_booth214_v2.png' } }],
        body: {
          de: `Hallo Lena,

anbei der überarbeitete Standplan für die Digital Business Wien (Halle B, Stand 214). Neu sind drei Demo-Inseln statt zwei und ein abgetrennter Besprechungsbereich für Kundentermine.

Budget gesamt: 18.500 € (Standfläche 9.200 €, Bau 6.100 €, Catering und Druck 3.200 €). Gib mir bitte bis Freitag Bescheid, dann kann ich den Messebauer beauftragen.

Liebe Grüße
Katharina`,
          en: `Hi Lena,

attached is the revised booth plan for Digital Business Wien (hall B, booth 214). New: three demo islands instead of two and a separate meeting area for customer appointments.

Total budget: €18,500 (space €9,200, build €6,100, catering and print €3,200). Please let me know by Friday so I can commission the stand builder.

Best
Katharina`,
        },
      },
      {
        from: 'sophie',
        to: ['katharina', 'lena'],
        at: { d: 1, t: '08:40' },
        body: {
          de: 'Sieht super aus! Für die Besprechungsecke bräuchten wir einen Bildschirm – dann können wir dort auch Kundendemos zeigen.\n\nSophie',
          en: "Looks great! We'd need a screen in the meeting corner – then we can run customer demos there too.\n\nSophie",
        },
      },
    ],
  },
  {
    key: 'roadmap-2027',
    mailbox: 'lena',
    subject: {
      de: 'Roadmap 2027 – Entwurf zur Durchsicht',
      en: 'Roadmap 2027 – draft for review',
    },
    labels: ['intern'],
    messages: [
      {
        from: 'lukas',
        to: ['lena'],
        cc: ['max', 'elif'],
        at: { d: 4, t: '16:05' },
        body: {
          de: `Hallo Lena,

der Entwurf der Produkt-Roadmap 2027 ist fertig. Die drei Schwerpunkte:

- Kundenportal Relaunch inklusive Barrierefreiheit nach BFSG (Q1/Q2)
- KI-gestützte Einsatzplanung: Vorschläge für Touren und Ersatzteile (Q2/Q3)
- Erweiterung Deutschland: Schnittstellen zu DATEV und SAP (Q3)

Feedback gerne bis nächste Woche, dann stellen wir die Roadmap im Jour fixe vor.

Lukas`,
          en: `Hi Lena,

the draft product roadmap for 2027 is ready. The three priorities:

- Customer portal relaunch including accessibility under the BFSG (Q1/Q2)
- AI-assisted scheduling: suggestions for routes and spare parts (Q2/Q3)
- Expansion in Germany: interfaces to DATEV and SAP (Q3)

Feedback welcome by next week; then we'll present the roadmap at the weekly meeting.

Lukas`,
        },
      },
    ],
  },
  {
    key: 'support-bericht-november',
    mailbox: 'lena',
    subject: { de: 'Support-Bericht November', en: 'Support report November' },
    labels: ['intern'],
    unread: true,
    focus: { category: 'TEAM', importance: 52, needsReply: false, needsFollowUp: false, importanceTrend: 'DOWN' },
    messages: [
      {
        from: 'tobias',
        to: ['lena'],
        cc: ['jonas'],
        at: { d: 0, t: '07:30' },
        body: {
          de: `Guten Morgen Lena,

die Zahlen aus dem Support für November:

- 312 Tickets (−8 % zum Oktober)
- Erste Antwort im Median nach 38 Minuten
- Zufriedenheit 4,6 von 5
- Top-Themen: Export von Wartungsprotokollen, Kartenansicht, Passwort-Zurücksetzen

Die Login-Störung vom 19.11. hat 41 Tickets verursacht, alle sind gelöst.

Schöne Woche!
Tobias`,
          en: `Good morning Lena,

the support numbers for November:

- 312 tickets (−8% vs. October)
- Median first response after 38 minutes
- Satisfaction 4.6 out of 5
- Top topics: exporting maintenance logs, map view, password resets

The login outage on 19 November caused 41 tickets, all resolved.

Have a good week!
Tobias`,
        },
      },
    ],
  },
  {
    key: 'postmortem-login',
    mailbox: 'lena',
    subject: {
      de: 'Postmortem Login-Störung vom 19.11. – Entwurf',
      en: 'Postmortem login outage on 19 Nov – draft',
    },
    labels: ['intern'],
    messages: [
      {
        from: 'david',
        to: ['lena'],
        cc: ['max'],
        at: { d: 5, t: '12:20' },
        body: {
          de: `Hallo Lena,

hier die Kurzfassung des Postmortems:

- Dauer: 47 Minuten (08:12–08:59 Uhr)
- Ursache: abgelaufenes Zertifikat im SSO-Proxy, die automatische Erneuerung war durch eine Konfigurationsänderung deaktiviert
- Auswirkung: Anmeldung für alle SSO-Kunden nicht möglich, keine Datenverluste

Maßnahmen: Monitoring für Zertifikatslaufzeiten, Erneuerung im Deployment-Check, Statusseite schneller aktualisieren. Das vollständige Dokument liegt im Drive.

David`,
          en: `Hi Lena,

here is the short version of the postmortem:

- Duration: 47 minutes (08:12–08:59)
- Cause: an expired certificate in the SSO proxy; automatic renewal had been disabled by a configuration change
- Impact: sign-in impossible for all SSO customers, no data loss

Actions: monitoring for certificate expiry, renewal in the deployment check, faster status page updates. The full document is in Drive.

David`,
        },
      },
    ],
  },
  {
    key: 'prototyp-kundenportal',
    mailbox: 'lena',
    subject: {
      de: 'Kundenportal-Prototyp: Ergebnisse aus 6 Nutzerinterviews',
      en: 'Customer portal prototype: results from 6 user interviews',
    },
    labels: ['intern'],
    favorite: true,
    messages: [
      {
        from: 'elif',
        to: ['lena'],
        cc: ['lukas'],
        at: { d: 3, t: '10:40' },
        attachments: [{ image: 'image-portal', name: { de: 'Prototyp_Kundenportal_Startseite.png', en: 'Prototype_customer_portal_home.png' } }],
        body: {
          de: `Hallo Lena,

wir haben den Prototyp mit sechs Personen aus vier Kundenunternehmen getestet. Die wichtigsten Erkenntnisse:

- Die Übersicht der nächsten Einsätze ist für alle der wichtigste Einstieg
- Störungsmeldungen mit Foto werden sehr gut angenommen
- Rechnungen suchen viele zuerst unter „Aufträge“ – das bauen wir um

Anbei ein Screenshot der neuen Startseite. Nächster Schritt: Barrierefreiheitstest nach BFSG.

Liebe Grüße
Elif`,
          en: `Hi Lena,

we tested the prototype with six people from four customer companies. Key findings:

- The overview of upcoming jobs is everyone's most important entry point
- Fault reports with a photo are very well received
- Many look for invoices under "Work orders" first – we'll change that

Attached is a screenshot of the new home page. Next step: accessibility testing under the BFSG.

Best
Elif`,
        },
      },
    ],
  },
  {
    key: 'nutzungsdaten-q4',
    mailbox: 'lena',
    subject: {
      de: 'Auswertung Nutzungsdaten Q4 – erste Ergebnisse',
      en: 'Q4 usage analysis – first results',
    },
    labels: ['intern'],
    messages: [
      {
        from: 'felix',
        to: ['lena'],
        cc: ['max'],
        at: { d: 1, t: '11:25' },
        body: {
          de: `Hallo Lena,

erste Ergebnisse aus der Auswertung der Nutzungsdaten (anonymisiert, Oktober–November):

- Aktive Nutzerinnen und Nutzer: +23 % gegenüber Q3
- Meistgenutzte Funktion: Wochenplanung in der Disposition
- Die mobile App wird zu 71 % vor 9:00 Uhr geöffnet

Eine Frage zur Anonymisierung: Darf ich für die Auswertung nach Branchen die Kundennamen verwenden, oder bleiben wir bei Branchen-Codes?

Viele Grüße
Felix`,
          en: `Hi Lena,

first results from the usage analysis (anonymised, October–November):

- Active users: +23% vs. Q3
- Most used feature: weekly planning in dispatch
- 71% of mobile app sessions start before 9:00

A question on anonymisation: may I use customer names for the analysis by industry, or do we stick to industry codes?

Best regards
Felix`,
        },
      },
      {
        from: 'max',
        to: ['felix'],
        cc: ['lena'],
        at: { d: 1, t: '12:02' },
        body: {
          de: 'Bitte bei Branchen-Codes bleiben, Felix – Kundennamen nur mit Freigabe im Einzelfall. Gute Arbeit!\n\nMax',
          en: 'Please stick to industry codes, Felix – customer names only with case-by-case approval. Good work!\n\nMax',
        },
      },
    ],
  },
  {
    key: 'weihnachtsfeier',
    mailbox: 'lena',
    subject: {
      de: 'Weihnachtsfeier am 17.12. – bitte bis Freitag anmelden',
      en: 'Holiday party on 17 Dec – please sign up by Friday',
    },
    labels: ['intern'],
    messages: [
      {
        from: 'lena',
        to: ['max', 'sophie', 'jonas', 'anna', 'lukas', 'katharina', 'david', 'elif', 'tobias', 'miriam', 'felix'],
        at: { d: 3, t: '12:30' },
        body: {
          de: `Liebes Team,

unsere Weihnachtsfeier findet am Donnerstag, 17.12., ab 18:00 Uhr im Heurigen „Zum Kahlenberg“ in Wien statt. Für alle aus München, Berlin, Graz und Linz übernehmen wir Anreise und Hotel.

Bitte meldet euch bis Freitag in der Umfrage im Kanal #allgemein an.

Ich freue mich auf einen schönen Abend mit euch!
Lena`,
          en: `Dear team,

our holiday party is on Thursday 17 December from 18:00 at the "Zum Kahlenberg" wine tavern in Vienna. For everyone from Munich, Berlin, Graz and Linz we cover travel and hotel.

Please sign up by Friday in the poll in the #allgemein channel.

Looking forward to a lovely evening with you!
Lena`,
        },
      },
      {
        from: 'felix',
        to: ['lena'],
        at: { d: 2, t: '17:05' },
        body: {
          de: 'Danke für die Einladung, ich bin dabei! Ich komme mit dem Zug aus Linz.\n\nFelix',
          en: "Thanks for the invite, I'm in! I'll take the train from Linz.\n\nFelix",
        },
      },
    ],
  },
  {
    key: 'shared-messe-hannover',
    mailbox: 'sophie',
    shareAccess: 'COMMENT',
    subject: {
      de: 'Standbuchung Messe Hannover 2027 – Kostenübersicht',
      en: 'Hanover trade fair 2027 booth booking – cost overview',
    },
    messages: [
      {
        from: 'messe',
        to: ['sophie'],
        at: { d: 6, t: '10:00' },
        noSignature: true,
        body: {
          de: `Sehr geehrte Frau Wagner,

vielen Dank für Ihr Interesse an einer Standfläche. Für 24 m² in Halle 6 (Reihenstand) ergeben sich folgende Kosten:

- Standfläche: 7.440 € (310 € pro m²)
- Medienpauschale und Ausstellerausweise: 890 €
- Optionaler Systemstand inklusive Möblierung: 4.200 €

Die Reservierung halten wir bis 15.12. für Sie frei.

Mit freundlichen Grüßen
Ihr Ausstellerservice`,
          en: `Dear Ms Wagner,

thank you for your interest in exhibition space. For 24 m² in hall 6 (row booth) the costs are:

- Space: €7,440 (€310 per m²)
- Media fee and exhibitor badges: €890
- Optional system booth including furniture: €4,200

We will hold the reservation for you until 15 December.

Kind regards
Exhibitor services`,
        },
      },
      {
        from: 'sophie',
        to: ['messe'],
        at: { d: 5, t: '14:30' },
        body: {
          de: `Sehr geehrte Damen und Herren,

vielen Dank für das Angebot. Wir melden uns bis 12.12. mit einer verbindlichen Entscheidung.

Mit freundlichen Grüßen
Sophie Wagner`,
          en: `Dear Sir or Madam,

thank you for the offer. We will get back to you with a binding decision by 12 December.

Kind regards
Sophie Wagner`,
        },
      },
    ],
  },
  {
    key: 'shared-kaltenbach-feedback',
    mailbox: 'jonas',
    shareAccess: 'VIEW',
    subject: {
      de: 'Feedback Tourenplanung – Brauerei Kaltenbach',
      en: 'Route planning feedback – Brauerei Kaltenbach',
    },
    messages: [
      {
        from: 'kaltenbach.kaltenbach',
        to: ['jonas'],
        at: { d: 4, t: '17:40' },
        body: {
          de: `Hallo Herr Berger,

nach vier Wochen mit der neuen Tourenplanung ein großes Lob an Ihr Team: Die Lieferfenster für unsere Gastronomie-Kunden halten wir jetzt zu 96 % ein, vorher waren es etwa 80 %.

Ein Wunsch: Könnten die Fahrer die Leergut-Rücknahme direkt in der App erfassen?

Beste Grüße
Georg Kaltenbach`,
          en: `Hello Mr Berger,

after four weeks with the new route planning, big praise for your team: we now hit 96% of the delivery windows for our restaurant customers, up from around 80%.

One request: could drivers record returned empties directly in the app?

Best regards
Georg Kaltenbach`,
        },
      },
      {
        from: 'jonas',
        to: ['kaltenbach.kaltenbach'],
        at: { d: 4, t: '18:15' },
        body: {
          de: `Hallo Herr Kaltenbach,

vielen Dank für das schöne Feedback! Die Leergut-Erfassung lässt sich mit einer eigenen Checkliste im Auftrag abbilden – ich richte sie Ihnen gerne diese Woche ein.

Viele Grüße
Jonas Berger`,
          en: `Hello Mr Kaltenbach,

thank you for the lovely feedback! Returned empties can be recorded with a custom checklist on the job – I'm happy to set it up for you this week.

Best regards
Jonas Berger`,
        },
      },
    ],
  },
];
