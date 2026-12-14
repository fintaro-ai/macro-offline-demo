/**
 * Projects (initiatives) and tasks of Alpenblick Software GmbH, in German
 * and English. Days are relative to the demo's today; ids come from the keys
 * (`tpd:task:<key>`, `tpd:project:<key>`), the same in both locales.
 */
import { invoice } from '../email/invoice.ts';
import type { DemoText } from '../world';

/** b = not started, p = in progress, r = in review, d = completed, x = canceled */
export type StatusCode = 'b' | 'p' | 'r' | 'd' | 'x';
/** u = urgent, h = high, m = medium, l = low */
export type PriorityCode = 'u' | 'h' | 'm' | 'l' | '';

export type ProjectSeed = {
  key: string;
  name: DemoText;
  owner: string;
  members: string[];
  lead: string[];
  status: StatusCode;
  priority: PriorityCode;
  start: number;
  due: number;
  created: number;
  description: DemoText;
  icon?: { emoji: string; color: string };
};

export type TaskSeed = {
  key: string;
  project?: string;
  t: DemoText;
  s: StatusCode;
  p: PriorityCode;
  /** Assignee person keys. */
  a: string[];
  /** Creator (person key); defaults to the first assignee. */
  by?: string;
  due?: number;
  start?: number;
  /** Team label keys. */
  tags?: string[];
  points?: number;
  effort?: 'S' | 'M' | 'L';
  parent?: string;
  dependsOn?: string[];
  /** Company keys from world.ts. */
  companies?: string[];
  /** Days since creation. */
  age?: number;
  md?: DemoText;
};

export const LABELS: { key: string; name: DemoText; color: string }[] = [
  { key: 'kunde', name: { de: 'Kunde', en: 'Customer' }, color: 'blue' },
  { key: 'bug', name: { de: 'Bug', en: 'Bug' }, color: 'red' },
  { key: 'feature', name: { de: 'Feature', en: 'Feature' }, color: 'purple' },
  {
    key: 'compliance',
    name: { de: 'Compliance', en: 'Compliance' },
    color: 'orange',
  },
  { key: 'vertrieb', name: { de: 'Vertrieb', en: 'Sales' }, color: 'green' },
  {
    key: 'marketing',
    name: { de: 'Marketing', en: 'Marketing' },
    color: 'pink',
  },
  { key: 'intern', name: { de: 'Intern', en: 'Internal' }, color: 'gray' },
];

export const PERSONAL_LABELS: { key: string; name: DemoText; color: string }[] =
  [
    { key: 'wichtig', name: { de: 'Wichtig', en: 'Important' }, color: 'red' },
    {
      key: 'recherche-markt',
      name: { de: 'Recherche/Markt', en: 'Research/Market' },
      color: 'teal',
    },
    {
      key: 'recherche-wettbewerb',
      name: { de: 'Recherche/Wettbewerb', en: 'Research/Competitors' },
      color: 'yellow',
    },
  ];

export const PROJECTS: ProjectSeed[] = [
  {
    key: 'r43',
    name: { de: 'Release 4.3 „Gletscher“', en: 'Release 4.3 “Glacier”' },
    owner: 'max',
    members: ['max', 'david', 'elif', 'lukas', 'tobias', 'felix', 'lena'],
    lead: ['max'],
    status: 'p',
    priority: 'h',
    start: -40,
    due: 47,
    created: -45,
    icon: { emoji: '🏔️', color: 'blue' },
    description: {
      de: '## Ziel\n\nRelease 4.3 „Gletscher“ bringt den **Offline-Modus der Techniker-App**, **SSO mit Microsoft Entra ID** und den **Audit-Log-Export** für Enterprise-Kunden. Auslieferung am 15. Jänner 2027.\n\n## Meilensteine\n\n| Meilenstein | Termin | Verantwortlich |\n| --- | --- | --- |\n| Feature Freeze | Mitte Dezember | Maximilian Gruber |\n| QA-Runde abgeschlossen | Anfang Jänner | Tobias Schmid |\n| Release & Release Notes | 15. Jänner | Lukas Mayer |\n\n## Risiken\n\n- Konfliktauflösung im Offline-Modus ist komplexer als geplant\n- Entra-ID-Testmandant von Hofmann Maschinenbau erst ab KW 50 verfügbar',
      en: '## Goal\n\nRelease 4.3 “Glacier” ships the **offline mode of the technician app**, **SSO with Microsoft Entra ID** and the **audit log export** for enterprise customers. Delivery on 15 January 2027.\n\n## Milestones\n\n| Milestone | Date | Owner |\n| --- | --- | --- |\n| Feature freeze | mid-December | Maximilian Gruber |\n| QA round done | early January | Tobias Schmid |\n| Release & release notes | 15 January | Lukas Mayer |\n\n## Risks\n\n- Conflict resolution in offline mode is harder than planned\n- Hofmann Maschinenbau’s Entra ID test tenant is only available from week 50',
    },
  },
  {
    key: 'exp27',
    name: { de: 'Expansion Deutschland 2027', en: 'Germany Expansion 2027' },
    owner: 'sophie',
    members: [
      'sophie',
      'lena',
      'katharina',
      'jonas',
      'anna',
      'miriam',
      'lukas',
    ],
    lead: ['sophie'],
    status: 'p',
    priority: 'h',
    start: -30,
    due: 130,
    created: -38,
    icon: { emoji: '🇩🇪', color: 'green' },
    description: {
      de: '## Ziel\n\nAufbau des Vertriebs in Deutschland: **Büro München**, **Partnerprogramm** und **Messeauftritt**. Zielwert 2027: 600.000 € neuer Jahresumsatz (ARR) aus DE.\n\n## Schwerpunkte\n\n- Logistik und Maschinenbau in Bayern und Baden-Württemberg\n- Stadtwerke über Partner\n- Preisliste DE mit Umsatzsteuer-Logik',
      en: '## Goal\n\nBuild up sales in Germany: **Munich office**, **partner program** and **trade fair presence**. 2027 target: €600,000 new annual recurring revenue from Germany.\n\n## Focus\n\n- Logistics and engineering in Bavaria and Baden-Württemberg\n- Municipal utilities through partners\n- German price list with VAT logic',
    },
  },
  {
    key: 'iso',
    name: { de: 'ISO/IEC 27001 & NIS2', en: 'ISO/IEC 27001 & NIS2' },
    owner: 'lena',
    members: ['lena', 'max', 'anna', 'tobias', 'miriam', 'felix'],
    lead: ['lena', 'max'],
    status: 'p',
    priority: 'u',
    start: -60,
    due: 60,
    created: -66,
    icon: { emoji: '🛡️', color: 'orange' },
    description: {
      de: '## Ziel\n\nZertifizierung nach **ISO/IEC 27001:2022** und Umsetzung der **NIS2**-Pflichten bis Ende Jänner. Grundlage für Ausschreibungen von Stadtwerken und Enterprise-Kunden.\n\n## Stand\n\n- [x] Gap-Analyse\n- [x] Geltungsbereich festgelegt\n- [ ] Risikobehandlungsplan\n- [ ] Interne Audits\n- [ ] Zertifizierungsaudit',
      en: '## Goal\n\nCertification to **ISO/IEC 27001:2022** and the **NIS2** obligations by the end of January. A requirement in tenders from utilities and enterprise customers.\n\n## Status\n\n- [x] Gap analysis\n- [x] Scope defined\n- [ ] Risk treatment plan\n- [ ] Internal audits\n- [ ] Certification audit',
    },
  },
  {
    key: 'portal',
    name: { de: 'Kundenportal Relaunch', en: 'Customer Portal Relaunch' },
    owner: 'lukas',
    members: [
      'lukas',
      'elif',
      'david',
      'jonas',
      'lena',
      'tobias',
      'felix',
      'katharina',
    ],
    lead: ['lukas', 'elif'],
    status: 'p',
    priority: 'h',
    start: -45,
    due: 90,
    created: -50,
    icon: { emoji: '🧭', color: 'purple' },
    description: {
      de: '## Ziel\n\nDas Kundenportal wird neu gestaltet: Rechnungen, Tickets und Wartungsprotokolle an einem Ort, **barrierefrei nach BFSG** (WCAG 2.2 AA).\n\n## Erkenntnisse aus den Interviews\n\n1. Rechnungen werden am häufigsten gesucht\n2. Ticketstatus ist unklar\n3. Mobile Nutzung durch Techniker vor Ort',
      en: '## Goal\n\nThe customer portal gets a redesign: invoices, tickets and maintenance logs in one place, **accessible under the European Accessibility Act** (WCAG 2.2 AA).\n\n## Interview insights\n\n1. Invoices are what people look for most\n2. Ticket status is unclear\n3. Technicians use it on their phones on site',
    },
  },
  {
    key: 'ja26',
    name: { de: 'Jahresabschluss 2026', en: 'Annual Accounts 2026' },
    owner: 'anna',
    members: ['anna', 'lena', 'felix'],
    lead: ['anna'],
    status: 'p',
    priority: 'm',
    start: -5,
    due: 88,
    created: -12,
    icon: { emoji: '📊', color: 'yellow' },
    description: {
      de: '## Ziel\n\nJahresabschluss 2026 gemeinsam mit **Moser Steuerberatung** bis Ende Februar fertigstellen.\n\n## Termine\n\n- Belegerfassung Dezember bis 10. Jänner\n- Bilanzbesprechung mit Christine Moser\n- Unterzeichnung durch die Geschäftsführung',
      en: '## Goal\n\nFinish the 2026 annual accounts with **Moser Steuerberatung** by the end of February.\n\n## Dates\n\n- December receipts recorded by 10 January\n- Balance sheet meeting with Christine Moser\n- Sign-off by management',
    },
  },
  {
    key: 'kalt',
    name: {
      de: 'Onboarding Brauerei Kaltenbach',
      en: 'Kaltenbach Brewery Onboarding',
    },
    owner: 'jonas',
    members: ['jonas', 'felix', 'lena'],
    lead: ['jonas'],
    status: 'd',
    priority: 'm',
    start: -48,
    due: -14,
    created: -52,
    icon: { emoji: '🍺', color: 'amber' },
    description: {
      de: 'Einführung von Alpenblick Cloud (Business, 45 Nutzer) bei der Brauerei Kaltenbach KG in Salzburg. **Abgeschlossen**, Abnahme unterschrieben.',
      en: 'Roll-out of Alpenblick Cloud (Business, 45 users) at Brauerei Kaltenbach KG in Salzburg. **Done**, acceptance signed.',
    },
  },
  {
    key: 'mkt',
    name: { de: 'Kampagne Q1 2027', en: 'Q1 2027 Campaign' },
    owner: 'katharina',
    members: ['katharina', 'sophie', 'lena'],
    lead: ['katharina'],
    status: 'b',
    priority: 'm',
    start: 10,
    due: 100,
    created: -9,
    icon: { emoji: '📣', color: 'pink' },
    description: {
      de: 'Kampagne „Einsatzplanung ohne Zettelwirtschaft“ für Handwerk und Stadtwerke: Case Study, Webinar, LinkedIn und Newsletter.',
      en: 'The “Scheduling without paperwork” campaign for trades and utilities: case study, webinar, LinkedIn and newsletter.',
    },
  },
];

const T = (de: string, en: string): DemoText => ({ de, en });

const LISTED_TASKS: TaskSeed[] = [
  // --- Release 4.3 ---------------------------------------------------------------
  {
    key: 'r43-offline',
    project: 'r43',
    t: T('Offline-Modus Techniker-App', 'Offline mode for the technician app'),
    s: 'p',
    p: 'h',
    a: ['david'],
    by: 'max',
    start: -25,
    due: 20,
    tags: ['feature'],
    effort: 'L',
    points: 21,
    age: 30,
    md: T(
      '## Ziel\n\nTechnikerinnen und Techniker sollen Einsätze auch **ohne Netz** (Keller, Umspannwerk) dokumentieren können. Änderungen werden synchronisiert, sobald wieder Empfang besteht.\n\n## Teilaufgaben\n\n- Lokale Datenbank in der App\n- Konfliktauflösung\n- Sync-Status in der Oberfläche\n- Feldtest mit Stadtwerke Feldkirch\n\n## Akzeptanzkriterien\n\n- [ ] 7 Tage offline ohne Datenverlust\n- [ ] Konflikte werden nachvollziehbar angezeigt\n- [ ] Akkuverbrauch +5 % maximal',
      '## Goal\n\nTechnicians must be able to document jobs **without a connection** (basements, substations). Changes sync as soon as there is signal again.\n\n## Subtasks\n\n- Local database in the app\n- Conflict resolution\n- Sync status in the UI\n- Field test with Stadtwerke Feldkirch\n\n## Acceptance criteria\n\n- [ ] 7 days offline without data loss\n- [ ] Conflicts are shown traceably\n- [ ] At most +5% battery use'
    ),
  },
  {
    key: 'r43-sync',
    project: 'r43',
    parent: 'r43-offline',
    t: T(
      'Konfliktauflösung bei gleichzeitigen Änderungen',
      'Conflict resolution for simultaneous edits'
    ),
    s: 'p',
    p: 'h',
    a: ['david'],
    start: -6,
    due: 6,
    points: 8,
    tags: ['feature'],
    dependsOn: ['r43-sqlite'],
  },
  {
    key: 'r43-sqlite',
    project: 'r43',
    parent: 'r43-offline',
    t: T(
      'Lokale Datenbank in der Android- und iOS-App',
      'Local database in the Android and iOS app'
    ),
    s: 'd',
    p: 'h',
    a: ['david'],
    start: -20,
    due: -6,
    points: 13,
    tags: ['feature'],
  },
  {
    key: 'r43-offline-ui',
    project: 'r43',
    parent: 'r43-offline',
    t: T(
      'Offline-Hinweis und Sync-Status in der App-Oberfläche',
      'Offline notice and sync status in the app UI'
    ),
    s: 'r',
    p: 'm',
    a: ['elif'],
    start: -4,
    due: 2,
    points: 3,
    tags: ['feature'],
  },
  {
    key: 'r43-offline-test',
    project: 'r43',
    parent: 'r43-offline',
    t: T(
      'Feldtest Offline-Modus mit Stadtwerke Feldkirch',
      'Offline mode field test with Stadtwerke Feldkirch'
    ),
    s: 'b',
    p: 'h',
    a: ['tobias', 'jonas'],
    by: 'max',
    start: 9,
    due: 14,
    tags: ['kunde'],
    companies: ['feldkirch'],
    dependsOn: ['r43-sync'],
  },
  {
    key: 'r43-sso',
    project: 'r43',
    t: T(
      'SSO mit Microsoft Entra ID (SAML/OIDC)',
      'SSO with Microsoft Entra ID (SAML/OIDC)'
    ),
    s: 'p',
    p: 'u',
    a: ['max'],
    start: -12,
    due: 3,
    points: 8,
    tags: ['feature', 'kunde'],
    companies: ['hofmann'],
    age: 20,
    md: T(
      '## Hintergrund\n\nHofmann Maschinenbau und die Stadtwerke Feldkirch verlangen Single Sign-on über **Microsoft Entra ID**. Ohne SSO keine Freigabe durch die IT der Kunden.\n\n## Umfang\n\n- SAML 2.0 und OpenID Connect\n- Just-in-time-Provisionierung von Nutzern\n- Gruppen → Rollen in Alpenblick Cloud\n\n## Offene Fragen\n\n- [ ] SCIM jetzt oder in 4.4?\n- [x] Testmandant bei Hofmann angefragt',
      '## Background\n\nHofmann Maschinenbau and Stadtwerke Feldkirch require single sign-on through **Microsoft Entra ID**. No approval from the customers’ IT without SSO.\n\n## Scope\n\n- SAML 2.0 and OpenID Connect\n- Just-in-time user provisioning\n- Groups → roles in Alpenblick Cloud\n\n## Open questions\n\n- [ ] SCIM now or in 4.4?\n- [x] Test tenant requested from Hofmann'
    ),
  },
  {
    key: 'r43-sso-doc',
    project: 'r43',
    t: T(
      'Admin-Doku: Entra-ID-Anbindung Schritt für Schritt',
      'Admin docs: connecting Entra ID step by step'
    ),
    s: 'b',
    p: 'm',
    a: ['lukas'],
    due: 12,
    start: 5,
    dependsOn: ['r43-sso'],
  },
  {
    key: 'r43-audit',
    project: 'r43',
    t: T(
      'Audit-Log-Export (CSV und SIEM-Schnittstelle)',
      'Audit log export (CSV and SIEM interface)'
    ),
    s: 'r',
    p: 'h',
    a: ['felix', 'david'],
    start: -10,
    due: 1,
    points: 5,
    tags: ['compliance', 'feature'],
  },
  {
    key: 'r43-bug-login',
    project: 'r43',
    t: T(
      'Bug: Login-Schleife nach Passwort-Reset in Safari',
      'Bug: login loop after password reset in Safari'
    ),
    s: 'p',
    p: 'u',
    a: ['david'],
    by: 'tobias',
    due: -1,
    points: 3,
    tags: ['bug'],
    age: 3,
  },
  {
    key: 'r43-bug-pdf',
    project: 'r43',
    t: T(
      'Bug: PDF-Export schneidet breite Tabellen ab',
      'Bug: PDF export cuts off wide tables'
    ),
    s: 'b',
    p: 'h',
    a: ['felix'],
    by: 'tobias',
    due: 4,
    points: 2,
    tags: ['bug'],
    companies: ['donautal'],
    age: 5,
  },
  {
    key: 'r43-bug-tz',
    project: 'r43',
    t: T(
      'Bug: Falsche Zeitzone bei Einsätzen über Mitternacht',
      'Bug: wrong time zone for jobs past midnight'
    ),
    s: 'r',
    p: 'm',
    a: ['david'],
    by: 'tobias',
    due: 0,
    points: 2,
    tags: ['bug'],
    age: 8,
  },
  {
    key: 'r43-qa',
    project: 'r43',
    t: T(
      'QA-Runde Release 4.3 (Regressionstests)',
      'Release 4.3 QA round (regression tests)'
    ),
    s: 'b',
    p: 'h',
    a: ['tobias'],
    by: 'max',
    start: 25,
    due: 38,
    effort: 'L',
    dependsOn: ['r43-sso', 'r43-audit', 'r43-offline'],
  },
  {
    key: 'r43-notes',
    project: 'r43',
    t: T(
      'Release Notes 4.3 schreiben (DE/EN)',
      'Write the 4.3 release notes (DE/EN)'
    ),
    s: 'b',
    p: 'm',
    a: ['lukas', 'katharina'],
    start: 39,
    due: 44,
    dependsOn: ['r43-qa'],
  },
  {
    key: 'r43-perf',
    project: 'r43',
    t: T(
      'Performance: Einsatzplan lädt in unter 1 Sekunde',
      'Performance: schedule loads in under 1 second'
    ),
    s: 'p',
    p: 'm',
    a: ['felix'],
    start: -3,
    due: 9,
    points: 5,
    tags: ['feature'],
  },
  {
    key: 'r43-review',
    project: 'r43',
    t: T('Sprint-Review 48 vorbereiten', 'Prepare sprint review 48'),
    s: 'b',
    p: 'm',
    a: ['lena', 'max'],
    by: 'max',
    due: 4,
    tags: ['intern'],
  },
  {
    key: 'r43-pentest',
    project: 'r43',
    t: T(
      'Externen Penetrationstest beauftragen',
      'Commission an external penetration test'
    ),
    s: 'd',
    p: 'h',
    a: ['max'],
    due: -14,
    tags: ['compliance'],
    age: 40,
  },
  {
    key: 'r43-pg17',
    project: 'r43',
    t: T(
      'Datenbankmigration auf PostgreSQL 17 testen',
      'Test the database migration to PostgreSQL 17'
    ),
    s: 'b',
    p: 'm',
    a: ['david'],
    start: 12,
    due: 16,
    points: 5,
  },

  // --- Expansion Deutschland 2027 -------------------------------------------------
  {
    key: 'exp-office',
    project: 'exp27',
    t: T(
      'Büro München: Mietvertrag Leopoldstraße prüfen',
      'Munich office: review the Leopoldstraße lease'
    ),
    s: 'r',
    p: 'h',
    a: ['lena', 'anna'],
    by: 'sophie',
    due: 2,
    tags: ['vertrieb'],
    md: T(
      '## Eckdaten\n\n| Punkt | Wert |\n| --- | --- |\n| Fläche | 185 m², 3. OG |\n| Miete | 4.070 € netto/Monat |\n| Laufzeit | 5 Jahre, Option +3 |\n| Bezug | 1. März 2027 |\n\n## Zu prüfen\n\n- [x] Indexklausel (VPI)\n- [ ] Sonderkündigungsrecht nach 36 Monaten\n- [ ] Untervermietung an Partner erlaubt?',
      '## Key facts\n\n| Item | Value |\n| --- | --- |\n| Space | 185 m², 3rd floor |\n| Rent | €4,070 net/month |\n| Term | 5 years, option +3 |\n| Move-in | 1 March 2027 |\n\n## To check\n\n- [x] Index clause (CPI)\n- [ ] Special termination right after 36 months\n- [ ] Subletting to partners allowed?'
    ),
  },
  {
    key: 'exp-office-it',
    project: 'exp27',
    t: T(
      'IT-Ausstattung Büro München bestellen',
      'Order IT equipment for the Munich office'
    ),
    s: 'b',
    p: 'm',
    a: ['felix'],
    by: 'sophie',
    start: 14,
    due: 20,
    dependsOn: ['exp-office'],
  },
  {
    key: 'exp-partner',
    project: 'exp27',
    t: T(
      'Partnerprogramm: Konditionen und Provisionsmodell',
      'Partner program: terms and commission model'
    ),
    s: 'p',
    p: 'h',
    a: ['sophie'],
    start: -10,
    due: 6,
    tags: ['vertrieb'],
  },
  {
    key: 'exp-partner-vertrag',
    project: 'exp27',
    t: T(
      'Partnervertrag von Kanzlei Pichler & Partner prüfen lassen',
      'Have Kanzlei Pichler & Partner review the partner contract'
    ),
    s: 'b',
    p: 'm',
    a: ['lena'],
    by: 'sophie',
    due: 10,
    companies: ['pichler'],
    dependsOn: ['exp-partner'],
  },
  {
    key: 'exp-messe',
    project: 'exp27',
    t: T(
      'Messe „Hannover/Wien“: Standfläche buchen',
      'Trade fair “Hanover/Vienna”: book the stand'
    ),
    s: 'd',
    p: 'h',
    a: ['katharina'],
    due: -20,
    tags: ['marketing'],
    age: 30,
  },
  {
    key: 'exp-messe-material',
    project: 'exp27',
    t: T(
      'Messematerial: Roll-ups, Flyer und Demo-Tablets',
      'Fair materials: roll-ups, flyers and demo tablets'
    ),
    s: 'p',
    p: 'm',
    a: ['katharina'],
    start: -2,
    due: 11,
    tags: ['marketing'],
    dependsOn: ['exp-messe'],
  },
  {
    key: 'exp-messe-termine',
    project: 'exp27',
    t: T(
      '20 Kundentermine für die Messe vereinbaren',
      'Book 20 customer meetings for the fair'
    ),
    s: 'b',
    p: 'h',
    a: ['sophie', 'jonas'],
    due: 18,
    tags: ['vertrieb'],
  },
  {
    key: 'exp-preisliste',
    project: 'exp27',
    t: T(
      'Preisliste DE 2027 finalisieren (inkl. USt.-Logik)',
      'Finalize the 2027 German price list (incl. VAT logic)'
    ),
    s: 'r',
    p: 'u',
    a: ['anna', 'sophie'],
    due: -2,
    tags: ['vertrieb'],
  },
  {
    key: 'exp-playbook',
    project: 'exp27',
    t: T(
      'Vertriebsplaybook DACH aktualisieren',
      'Update the DACH sales playbook'
    ),
    s: 'p',
    p: 'm',
    a: ['sophie'],
    start: -5,
    due: 8,
    tags: ['vertrieb'],
  },
  {
    key: 'exp-donautal',
    project: 'exp27',
    t: T(
      'Angebot Donautal Logistik: Flottenmodul, 120 Lizenzen',
      'Donautal Logistik offer: fleet module, 120 licenses'
    ),
    s: 'p',
    p: 'u',
    a: ['sophie', 'lena'],
    due: 1,
    tags: ['kunde', 'vertrieb'],
    companies: ['donautal'],
    points: 3,
    md: T(
      '## Angebot\n\n- **Flottenmodul** für 120 Fahrzeuge und Disponenten\n- Business-Plan, 79 € pro Nutzer und Monat\n- Jahreswert: **113.760 €**\n\n## Rückfragen von Markus Ebner\n\n1. Telematik-Schnittstelle zu bestehendem Anbieter\n2. Rabatt bei 3-Jahres-Laufzeit\n3. Rechenzentrum in Deutschland? → Rechenzentrum Süd, Nürnberg\n\n## Nächste Schritte\n\n- [ ] Rabattstaffel mit Lena abstimmen\n- [ ] Angebot bis morgen versenden',
      '## Offer\n\n- **Fleet module** for 120 vehicles and dispatchers\n- Business plan, €79 per user and month\n- Annual value: **€113,760**\n\n## Questions from Markus Ebner\n\n1. Telematics interface to their current provider\n2. Discount for a 3-year term\n3. Data center in Germany? → Rechenzentrum Süd, Nuremberg\n\n## Next steps\n\n- [ ] Agree the discount tiers with Lena\n- [ ] Send the offer by tomorrow'
    ),
  },
  {
    key: 'exp-donautal-call',
    project: 'exp27',
    t: T(
      'Follow-up-Call mit Markus Ebner (Donautal) vorbereiten',
      'Prepare the follow-up call with Markus Ebner (Donautal)'
    ),
    s: 'b',
    p: 'h',
    a: ['sophie'],
    due: 0,
    tags: ['kunde'],
    companies: ['donautal'],
  },
  {
    key: 'exp-hofmann',
    project: 'exp27',
    t: T(
      'Workshop Wartungsportal bei Hofmann Maschinenbau in Stuttgart',
      'Maintenance portal workshop at Hofmann Maschinenbau in Stuttgart'
    ),
    s: 'b',
    p: 'h',
    a: ['sophie', 'lukas'],
    start: 8,
    due: 9,
    tags: ['kunde'],
    companies: ['hofmann'],
  },
  {
    key: 'exp-nordlicht',
    project: 'exp27',
    t: T(
      'Nordlicht Energie: Messekontakt qualifizieren',
      'Nordlicht Energie: qualify the trade fair lead'
    ),
    s: 'b',
    p: 'm',
    a: ['jonas'],
    by: 'sophie',
    due: 5,
    tags: ['vertrieb'],
    companies: ['nordlicht'],
  },
  {
    key: 'exp-recruiting',
    project: 'exp27',
    t: T(
      'Stellenausschreibung Account Executive München',
      'Job posting: Account Executive Munich'
    ),
    s: 'p',
    p: 'm',
    a: ['miriam'],
    by: 'sophie',
    due: 3,
  },
  {
    key: 'exp-gewerbe',
    project: 'exp27',
    t: T(
      'Gewerbeanmeldung Zweigniederlassung München',
      'Register the Munich branch office'
    ),
    s: 'd',
    p: 'm',
    a: ['anna'],
    due: -8,
    age: 25,
  },

  // --- ISO/IEC 27001 & NIS2 -------------------------------------------------------------
  {
    key: 'iso-gap',
    project: 'iso',
    t: T(
      'Gap-Analyse ISO 27001:2022 abschließen',
      'Complete the ISO 27001:2022 gap analysis'
    ),
    s: 'd',
    p: 'h',
    a: ['max'],
    by: 'lena',
    start: -50,
    due: -21,
    tags: ['compliance'],
    age: 60,
  },
  {
    key: 'iso-scope',
    project: 'iso',
    t: T(
      'Geltungsbereich (Scope) des ISMS festlegen',
      'Define the scope of the ISMS'
    ),
    s: 'd',
    p: 'h',
    a: ['lena'],
    start: -45,
    due: -30,
    tags: ['compliance'],
    age: 58,
  },
  {
    key: 'iso-risk',
    project: 'iso',
    t: T(
      'Risikoanalyse und Risikobehandlungsplan',
      'Risk assessment and risk treatment plan'
    ),
    s: 'p',
    p: 'u',
    a: ['max', 'lena'],
    by: 'lena',
    start: -20,
    due: 4,
    tags: ['compliance'],
    effort: 'L',
    dependsOn: ['iso-gap'],
    md: T(
      '## Vorgehen\n\n1. Assets erfassen (Kundendaten, Quellcode, Infrastruktur)\n2. Bedrohungen und Schwachstellen je Asset bewerten\n3. Maßnahmen aus Anhang A zuordnen\n\n## Top-Risiken\n\n| Risiko | Bewertung | Maßnahme |\n| --- | --- | --- |\n| Kompromittierte Admin-Konten | hoch | MFA-Pflicht, Hardware-Keys |\n| Ausfall Rechenzentrum | mittel | Zweiter Standort, Restore-Tests |\n| Datenabfluss über Laptops | mittel | Festplattenverschlüsselung, MDM |',
      '## Approach\n\n1. List assets (customer data, source code, infrastructure)\n2. Rate threats and vulnerabilities per asset\n3. Map controls from Annex A\n\n## Top risks\n\n| Risk | Rating | Control |\n| --- | --- | --- |\n| Compromised admin accounts | high | Mandatory MFA, hardware keys |\n| Data center outage | medium | Second site, restore tests |\n| Data leaking through laptops | medium | Disk encryption, MDM |'
    ),
  },
  {
    key: 'iso-policies',
    project: 'iso',
    t: T(
      'Informationssicherheitsrichtlinie freigeben',
      'Approve the information security policy'
    ),
    s: 'r',
    p: 'h',
    a: ['lena'],
    by: 'max',
    due: -1,
    tags: ['compliance'],
  },
  {
    key: 'iso-mfa',
    project: 'iso',
    t: T(
      'Richtlinie Passwörter und MFA ausrollen',
      'Roll out the password and MFA policy'
    ),
    s: 'p',
    p: 'h',
    a: ['tobias'],
    start: -4,
    due: 7,
    tags: ['compliance'],
    dependsOn: ['iso-policies'],
  },
  {
    key: 'iso-vvt',
    project: 'iso',
    t: T(
      'Verarbeitungsverzeichnis (DSGVO Art. 30) aktualisieren',
      'Update the record of processing activities (GDPR Art. 30)'
    ),
    s: 'p',
    p: 'h',
    a: ['anna'],
    by: 'lena',
    due: 3,
    tags: ['compliance'],
  },
  {
    key: 'iso-avv',
    project: 'iso',
    t: T(
      'AVV-Vorlage für Kunden überarbeiten',
      'Revise the data processing agreement template for customers'
    ),
    s: 'b',
    p: 'm',
    a: ['lena'],
    due: 12,
    tags: ['compliance'],
    companies: ['pichler'],
  },
  {
    key: 'iso-avv-rz',
    project: 'iso',
    t: T(
      'AVV mit Rechenzentrum Süd unterschreiben',
      'Sign the DPA with Rechenzentrum Süd'
    ),
    s: 'r',
    p: 'h',
    a: ['anna'],
    by: 'lena',
    due: 0,
    tags: ['compliance'],
    companies: ['rzsued'],
  },
  {
    key: 'iso-audit1',
    project: 'iso',
    t: T(
      'Internes Audit 1: Zugriffskontrollen',
      'Internal audit 1: access controls'
    ),
    s: 'b',
    p: 'h',
    a: ['tobias'],
    by: 'lena',
    start: 10,
    due: 20,
    tags: ['compliance'],
    dependsOn: ['iso-mfa'],
  },
  {
    key: 'iso-audit2',
    project: 'iso',
    t: T(
      'Internes Audit 2: Lieferantenmanagement',
      'Internal audit 2: supplier management'
    ),
    s: 'b',
    p: 'm',
    a: ['anna'],
    by: 'lena',
    start: 21,
    due: 35,
    tags: ['compliance'],
    dependsOn: ['iso-audit1'],
  },
  {
    key: 'iso-nis2',
    project: 'iso',
    t: T(
      'NIS2-Betroffenheit prüfen und Meldewege festlegen',
      'Assess NIS2 applicability and define reporting channels'
    ),
    s: 'p',
    p: 'h',
    a: ['max'],
    by: 'lena',
    start: -7,
    due: 9,
    tags: ['compliance'],
  },
  {
    key: 'iso-schulung',
    project: 'iso',
    t: T(
      'Security-Awareness-Schulung für alle Mitarbeitenden',
      'Security awareness training for all staff'
    ),
    s: 'b',
    p: 'm',
    a: ['miriam'],
    by: 'lena',
    start: 18,
    due: 25,
    tags: ['compliance'],
  },
  {
    key: 'iso-backup',
    project: 'iso',
    t: T(
      'Backup-Wiederherstellungstest Q4 dokumentieren',
      'Document the Q4 backup restore test'
    ),
    s: 'b',
    p: 'h',
    a: ['felix'],
    by: 'max',
    due: -3,
    tags: ['compliance'],
  },
  {
    key: 'iso-zert',
    project: 'iso',
    t: T(
      'Zertifizierungsaudit mit TÜV terminieren',
      'Schedule the certification audit with TÜV'
    ),
    s: 'b',
    p: 'm',
    a: ['lena'],
    start: 30,
    due: 40,
    tags: ['compliance'],
    dependsOn: ['iso-audit2'],
  },
  {
    key: 'iso-incident',
    project: 'iso',
    t: T(
      'Incident-Response-Plan nach Login-Störung ergänzen',
      'Extend the incident response plan after the login outage'
    ),
    s: 'd',
    p: 'h',
    a: ['tobias'],
    by: 'max',
    due: -12,
    tags: ['compliance'],
    age: 22,
  },

  // --- Kundenportal Relaunch -----------------------------------------------------------
  {
    key: 'portal-interviews',
    project: 'portal',
    t: T(
      'Nutzerinterviews mit 8 Bestandskunden',
      'User interviews with 8 existing customers'
    ),
    s: 'd',
    p: 'h',
    a: ['elif'],
    by: 'lukas',
    start: -40,
    due: -18,
    age: 45,
  },
  {
    key: 'portal-insights',
    project: 'portal',
    t: T(
      'Interview-Erkenntnisse clustern (Affinity Map)',
      'Cluster interview insights (affinity map)'
    ),
    s: 'd',
    p: 'm',
    a: ['elif'],
    start: -18,
    due: -12,
    dependsOn: ['portal-interviews'],
  },
  {
    key: 'portal-proto',
    project: 'portal',
    t: T('Klickprototyp Kundenportal', 'Clickable customer portal prototype'),
    s: 'r',
    p: 'h',
    a: ['elif'],
    start: -11,
    due: 1,
    tags: ['feature'],
    dependsOn: ['portal-insights'],
    points: 8,
  },
  {
    key: 'portal-usertest',
    project: 'portal',
    t: T(
      'Usability-Test des Prototyps mit Brauerei Kaltenbach',
      'Usability test of the prototype with Brauerei Kaltenbach'
    ),
    s: 'b',
    p: 'h',
    a: ['elif', 'jonas'],
    by: 'lukas',
    start: 6,
    due: 8,
    tags: ['kunde'],
    companies: ['kaltenbach'],
    dependsOn: ['portal-proto'],
  },
  {
    key: 'portal-bfsg',
    project: 'portal',
    t: T(
      'Barrierefreiheit nach BFSG und WCAG 2.2 AA prüfen',
      'Check accessibility against the EAA and WCAG 2.2 AA'
    ),
    s: 'p',
    p: 'u',
    a: ['elif'],
    by: 'lukas',
    start: -6,
    due: 6,
    tags: ['compliance'],
    effort: 'M',
  },
  {
    key: 'portal-kontrast',
    project: 'portal',
    parent: 'portal-bfsg',
    t: T(
      'Farbkontraste und Fokuszustände korrigieren',
      'Fix color contrast and focus states'
    ),
    s: 'b',
    p: 'h',
    a: ['david'],
    start: 4,
    due: 10,
    tags: ['compliance'],
  },
  {
    key: 'portal-screenreader',
    project: 'portal',
    parent: 'portal-bfsg',
    t: T(
      'Screenreader-Test mit NVDA und VoiceOver',
      'Screen reader test with NVDA and VoiceOver'
    ),
    s: 'b',
    p: 'm',
    a: ['tobias'],
    start: 8,
    due: 12,
    tags: ['compliance'],
  },
  {
    key: 'portal-api',
    project: 'portal',
    t: T(
      'API für den Rechnungsdownload im Portal',
      'API for invoice downloads in the portal'
    ),
    s: 'p',
    p: 'm',
    a: ['david'],
    by: 'lukas',
    start: -2,
    due: 15,
    points: 5,
    tags: ['feature'],
  },
  {
    key: 'portal-tickets',
    project: 'portal',
    t: T(
      'Ticketübersicht mit Statusfilter',
      'Ticket overview with status filter'
    ),
    s: 'b',
    p: 'm',
    a: ['felix'],
    by: 'lukas',
    start: 15,
    due: 22,
    points: 5,
    tags: ['feature'],
  },
  {
    key: 'portal-texte',
    project: 'portal',
    t: T(
      'Microcopy und Hilfetexte überarbeiten',
      'Revise microcopy and help texts'
    ),
    s: 'b',
    p: 'l',
    a: ['katharina'],
    by: 'lukas',
    due: 26,
  },
  {
    key: 'portal-launch',
    project: 'portal',
    t: T(
      'Go-Live-Plan und Kundenkommunikation',
      'Go-live plan and customer communication'
    ),
    s: 'b',
    p: 'm',
    a: ['lukas', 'jonas'],
    start: 50,
    due: 60,
  },
  {
    key: 'portal-feedback',
    project: 'portal',
    t: T(
      'Feedback der Stadtwerke Feldkirch zum Rechnungsbereich einarbeiten',
      'Work in Stadtwerke Feldkirch’s feedback on the invoice area'
    ),
    s: 'b',
    p: 'h',
    a: ['lukas'],
    due: 4,
    tags: ['kunde'],
    companies: ['feldkirch'],
  },

  // --- Jahresabschluss 2026 ------------------------------------------------------------
  {
    key: 'ja-belege',
    project: 'ja26',
    t: T(
      'Belege Dezember vollständig erfassen',
      'Record all December receipts'
    ),
    s: 'b',
    p: 'h',
    a: ['anna'],
    start: 2,
    due: 36,
  },
  {
    key: 'ja-inventur',
    project: 'ja26',
    t: T(
      'Inventur Büro Wien (IT-Geräte)',
      'Inventory of the Vienna office (IT equipment)'
    ),
    s: 'b',
    p: 'm',
    a: ['felix'],
    by: 'anna',
    start: 28,
    due: 32,
  },
  {
    key: 'ja-rueck',
    project: 'ja26',
    t: T(
      'Rückstellungen für Urlaube und Prämien berechnen',
      'Calculate provisions for leave and bonuses'
    ),
    s: 'b',
    p: 'h',
    a: ['anna'],
    start: 33,
    due: 45,
  },
  {
    key: 'ja-moser',
    project: 'ja26',
    t: T(
      'Termin mit Moser Steuerberatung zur Bilanzbesprechung',
      'Meeting with Moser Steuerberatung on the balance sheet'
    ),
    s: 'p',
    p: 'm',
    a: ['anna', 'lena'],
    by: 'anna',
    due: 6,
    companies: ['moser'],
  },
  {
    key: 'ja-ust',
    project: 'ja26',
    t: T('Umsatzsteuervoranmeldung November', 'November VAT return'),
    s: 'p',
    p: 'u',
    a: ['anna'],
    due: 17,
  },
  {
    key: 'ja-forderungen',
    project: 'ja26',
    t: T(
      'Offene Forderungen prüfen (Mahnlauf)',
      'Check open receivables (dunning run)'
    ),
    s: 'r',
    p: 'h',
    a: ['anna'],
    due: -2,
  },
  {
    key: 'ja-budget',
    project: 'ja26',
    t: T(
      'Budget 2027 mit der Geschäftsführung abstimmen',
      'Agree the 2027 budget with management'
    ),
    s: 'b',
    p: 'h',
    a: ['lena', 'anna'],
    by: 'anna',
    due: 14,
    tags: ['intern'],
  },
  {
    key: 'ja-praemien',
    project: 'ja26',
    t: T('Mitarbeiterprämien 2026 freigeben', 'Approve the 2026 staff bonuses'),
    s: 'b',
    p: 'm',
    a: ['lena'],
    by: 'anna',
    due: 18,
    tags: ['intern'],
  },
  {
    key: 'ja-afa',
    project: 'ja26',
    t: T(
      'Anlagenverzeichnis und AfA aktualisieren',
      'Update the asset register and depreciation'
    ),
    s: 'b',
    p: 'l',
    a: ['anna'],
    start: 35,
    due: 40,
  },

  // --- Onboarding Brauerei Kaltenbach (done) -------------------------------------------
  {
    key: 'kalt-kickoff',
    project: 'kalt',
    t: T(
      'Kick-off mit der Brauerei Kaltenbach',
      'Kick-off with Brauerei Kaltenbach'
    ),
    s: 'd',
    p: 'm',
    a: ['jonas'],
    due: -40,
    companies: ['kaltenbach'],
    tags: ['kunde'],
    age: 50,
  },
  {
    key: 'kalt-import',
    project: 'kalt',
    t: T(
      'Stammdatenimport (45 Nutzer, 12 Standorte)',
      'Master data import (45 users, 12 sites)'
    ),
    s: 'd',
    p: 'h',
    a: ['felix'],
    by: 'jonas',
    due: -33,
    companies: ['kaltenbach'],
    age: 45,
  },
  {
    key: 'kalt-schulung',
    project: 'kalt',
    t: T(
      'Schulung der Disponenten (2 Termine)',
      'Dispatcher training (2 sessions)'
    ),
    s: 'd',
    p: 'm',
    a: ['jonas'],
    due: -25,
    companies: ['kaltenbach'],
    age: 40,
  },
  {
    key: 'kalt-abnahme',
    project: 'kalt',
    t: T(
      'Abnahmeprotokoll unterschreiben lassen',
      'Get the acceptance report signed'
    ),
    s: 'd',
    p: 'h',
    a: ['jonas', 'lena'],
    by: 'jonas',
    due: -15,
    companies: ['kaltenbach'],
    tags: ['kunde'],
    age: 30,
  },

  // --- Kampagne Q1 2027 ----------------------------------------------------------------------
  {
    key: 'mkt-brief',
    project: 'mkt',
    t: T(
      'Kampagnenbriefing „Einsatzplanung ohne Zettelwirtschaft“',
      'Campaign brief “Scheduling without paperwork”'
    ),
    s: 'p',
    p: 'm',
    a: ['katharina'],
    start: -3,
    due: 5,
    tags: ['marketing'],
  },
  {
    key: 'mkt-case',
    project: 'mkt',
    t: T(
      'Case Study Bäckerei Steinbauer (Linz) schreiben',
      'Write the Bäckerei Steinbauer (Linz) case study'
    ),
    s: 'b',
    p: 'm',
    a: ['katharina'],
    start: 8,
    due: 16,
    tags: ['marketing', 'kunde'],
    companies: ['steinbauer'],
    dependsOn: ['mkt-brief'],
  },
  {
    key: 'mkt-webinar',
    project: 'mkt',
    t: T(
      'Webinar für Stadtwerke planen',
      'Plan the webinar for municipal utilities'
    ),
    s: 'b',
    p: 'm',
    a: ['katharina', 'sophie'],
    start: 20,
    due: 30,
    tags: ['marketing'],
  },
  {
    key: 'mkt-linkedin',
    project: 'mkt',
    t: T('LinkedIn-Redaktionsplan Q1', 'Q1 LinkedIn content plan'),
    s: 'b',
    p: 'l',
    a: ['katharina'],
    due: 12,
    tags: ['marketing'],
  },
  {
    key: 'mkt-newsletter',
    project: 'mkt',
    t: T(
      'Newsletter Dezember: Release-Highlights',
      'December newsletter: release highlights'
    ),
    s: 'r',
    p: 'm',
    a: ['katharina'],
    due: 2,
    tags: ['marketing'],
  },

  // --- Without project ------------------------------------------------------------------------
  {
    key: 'jourfixe',
    t: T(
      'Feedback zum Jour-fixe-Protokoll geben',
      'Give feedback on the jour fixe minutes'
    ),
    s: 'b',
    p: 'l',
    a: ['lena'],
    by: 'max',
    due: 1,
    tags: ['intern'],
  },
  {
    key: 'urlaub',
    t: T(
      'Urlaubs- und Vertretungsplan Weihnachten bestätigen',
      'Confirm the Christmas leave and cover plan'
    ),
    s: 'b',
    p: 'h',
    a: ['lena'],
    by: 'miriam',
    due: 0,
    tags: ['intern'],
  },
  {
    key: 'feier',
    t: T(
      'Weihnachtsfeier: Location in Wien buchen',
      'Christmas party: book a venue in Vienna'
    ),
    s: 'p',
    p: 'm',
    a: ['miriam'],
    due: 3,
    tags: ['intern'],
  },
  {
    key: 'clara',
    t: T(
      'Onboarding Clara Neumann vorbereiten (Laptop, Zugänge)',
      'Prepare Clara Neumann’s onboarding (laptop, accounts)'
    ),
    s: 'p',
    p: 'h',
    a: ['miriam', 'felix'],
    by: 'miriam',
    due: 2,
    tags: ['intern'],
  },
  {
    key: 'support-4711',
    t: T(
      'Support-Ticket #4711: Exportfehler bei Bergwerk Outdoor',
      'Support ticket #4711: export error at Bergwerk Outdoor'
    ),
    s: 'p',
    p: 'h',
    a: ['tobias'],
    due: 0,
    tags: ['bug', 'kunde'],
    companies: ['bergwerk'],
    age: 2,
  },
  {
    key: 'weber',
    t: T(
      'DSGVO-Rückfragen der Praxisgemeinschaft Dr. Weber beantworten',
      'Answer the GDPR questions from Praxisgemeinschaft Dr. Weber'
    ),
    s: 'b',
    p: 'h',
    a: ['jonas', 'lena'],
    by: 'jonas',
    due: -1,
    tags: ['kunde', 'compliance'],
    companies: ['weber'],
  },
  {
    key: 'zirbenholz',
    t: T(
      'Zirbenholz: Lost-Deal-Analyse dokumentieren',
      'Zirbenholz: document the lost deal analysis'
    ),
    s: 'd',
    p: 'l',
    a: ['sophie'],
    due: -5,
    tags: ['vertrieb'],
    companies: ['zirbenholz'],
  },
  {
    key: 'steinbauer',
    t: T(
      'Bäckerei Steinbauer: Upgrade auf Business anbieten',
      'Bäckerei Steinbauer: offer the upgrade to Business'
    ),
    s: 'b',
    p: 'm',
    a: ['jonas'],
    due: 4,
    tags: ['vertrieb', 'kunde'],
    companies: ['steinbauer'],
  },
  {
    key: 'feldkirch',
    t: T(
      'Stadtwerke Feldkirch: Ausschreibungsunterlagen einreichen',
      'Stadtwerke Feldkirch: submit the tender documents'
    ),
    s: 'p',
    p: 'u',
    a: ['sophie', 'lena'],
    by: 'sophie',
    due: 2,
    tags: ['kunde', 'vertrieb'],
    companies: ['feldkirch'],
    points: 5,
  },
  {
    key: 'investor',
    t: T('Investor-Update Q4 vorbereiten', 'Prepare the Q4 investor update'),
    s: 'b',
    p: 'h',
    a: ['lena'],
    due: 6,
  },
  {
    key: invoice.key,
    t: T(
      `Brauerei Kaltenbach: Rechnung ${invoice.number} klären`,
      `Brauerei Kaltenbach: clarify invoice ${invoice.number}`
    ),
    s: 'r',
    p: 'm',
    a: ['anna'],
    by: 'jonas',
    due: 1,
    companies: ['kaltenbach'],
    md: T(
      `Theresa Aigner braucht die Bestellnummer **${invoice.order}** für die Zahlungsfreigabe. Die Rechnung umfasst ${invoice.seats} Lizenzen, sie meldet ${invoice.requested}.

- [ ] ${invoice.order} auf der Rechnung ergänzen.
- [ ] Mit Lena klären, ob die ${invoice.requested - invoice.seats} zusätzlichen Plätze in der Nachbestellung ${invoice.extension.number} für Hallein enthalten sind.
- [ ] Die bestätigte Anzahl hier festhalten und erst dann die Abrechnung anpassen.`,
      `Theresa Aigner needs **${invoice.order}** to release payment. The invoice lists ${invoice.seats} seats and she reports ${invoice.requested}.

- [ ] Add ${invoice.order} to the invoice.
- [ ] Ask Lena whether order ${invoice.extension.number} for Hallein covers the ${invoice.requested - invoice.seats} additional seats.
- [ ] Record the confirmed number here before adjusting the invoice.`
    ),
  },
  {
    key: 'leasing',
    t: T('Firmenwagen-Leasing verlängern', 'Renew the company car lease'),
    s: 'b',
    p: 'l',
    a: ['anna'],
    due: 20,
  },
  {
    key: 'bewerbungen',
    t: T(
      'Bewerbungsgespräche Senior Developer koordinieren',
      'Coordinate the senior developer interviews'
    ),
    s: 'p',
    p: 'm',
    a: ['miriam'],
    due: 3,
    tags: ['intern'],
  },
  {
    key: 'okr',
    t: T(
      'OKR-Check-in Q4 mit den Teamleads',
      'Q4 OKR check-in with the team leads'
    ),
    s: 'b',
    p: 'm',
    a: ['lena'],
    due: 5,
    tags: ['intern'],
  },
  {
    key: 'partner-tag',
    t: T(
      'Wettbewerbsanalyse Einsatzplanung (3 Anbieter)',
      'Competitor analysis for scheduling (3 vendors)'
    ),
    s: 'b',
    p: 'l',
    a: ['lena'],
    due: 11,
  },
  {
    key: 'canceled-fax',
    t: T(
      'Faxanbindung für Bestandskunden',
      'Fax integration for existing customers'
    ),
    s: 'x',
    p: 'l',
    a: ['tobias'],
    due: -9,
    age: 30,
  },
  // --- Board and timeline: subtasks, finished and canceled work per project --------
  // Appended, so the numbers (ALP-n) of the tasks above stay the same.
  {
    key: 'r43-sso-saml',
    project: 'r43',
    parent: 'r43-sso',
    t: T(
      'SAML-Metadaten von Entra ID importieren',
      'Import the SAML metadata from Entra ID'
    ),
    s: 'd',
    p: 'h',
    a: ['max'],
    start: -12,
    due: -3,
    tags: ['feature'],
  },
  {
    key: 'r43-sso-oidc',
    project: 'r43',
    parent: 'r43-sso',
    t: T(
      'OIDC-Anmeldung mit Testkonten prüfen',
      'Test the OIDC sign-in with test accounts'
    ),
    s: 'p',
    p: 'h',
    a: ['david'],
    start: -2,
    due: 2,
    tags: ['feature'],
  },
  {
    key: 'r43-sso-scim',
    project: 'r43',
    parent: 'r43-sso',
    t: T('Benutzer-Provisionierung per SCIM', 'User provisioning via SCIM'),
    s: 'b',
    p: 'm',
    a: ['felix'],
    due: 8,
    tags: ['feature'],
  },
  {
    key: 'r43-crash',
    project: 'r43',
    t: T(
      'Bug: Absturz beim Foto-Upload über 20 MB',
      'Bug: crash when uploading photos over 20 MB'
    ),
    s: 'd',
    p: 'h',
    a: ['felix'],
    start: -7,
    due: -4,
    tags: ['bug'],
    age: 9,
  },
  {
    key: 'r43-changelog',
    project: 'r43',
    t: T(
      'Changelog-Vorlage auf die neuen Kategorien umstellen',
      'Switch the changelog template to the new categories'
    ),
    s: 'd',
    p: 'l',
    a: ['lukas'],
    start: -14,
    due: -9,
    age: 16,
  },
  {
    key: 'r43-design',
    project: 'r43',
    t: T(
      'Design-Review des Offline-Hinweises',
      'Design review of the offline notice'
    ),
    s: 'd',
    p: 'm',
    a: ['elif', 'lena'],
    start: -12,
    due: -10,
    age: 14,
  },
  {
    key: 'r43-ie11',
    project: 'r43',
    t: T(
      'Unterstützung für Internet Explorer 11 prüfen',
      'Evaluate support for Internet Explorer 11'
    ),
    s: 'x',
    p: 'l',
    a: ['tobias'],
    due: -5,
    age: 20,
  },
  {
    key: 'exp-partner-modell',
    project: 'exp27',
    parent: 'exp-partner',
    t: T(
      'Provisionsmodell mit drei Stufen entwerfen',
      'Draft a three-tier commission model'
    ),
    s: 'd',
    p: 'h',
    a: ['sophie'],
    start: -10,
    due: -4,
    tags: ['vertrieb'],
  },
  {
    key: 'exp-partner-seite',
    project: 'exp27',
    parent: 'exp-partner',
    t: T('Anmeldeseite für Partner texten', 'Write the partner sign-up page'),
    s: 'p',
    p: 'm',
    a: ['katharina'],
    start: -2,
    due: 4,
    tags: ['marketing'],
  },
  {
    key: 'exp-partner-recht',
    project: 'exp27',
    parent: 'exp-partner',
    t: T(
      'Konditionen rechtlich prüfen lassen',
      'Have the terms reviewed by legal'
    ),
    s: 'r',
    p: 'h',
    a: ['lena'],
    due: 5,
    tags: ['vertrieb'],
  },
  {
    key: 'exp-markt',
    project: 'exp27',
    t: T(
      'Marktanalyse Bayern und Baden-Württemberg abschließen',
      'Finish the market analysis for Bavaria and Baden-Württemberg'
    ),
    s: 'd',
    p: 'h',
    a: ['sophie'],
    start: -28,
    due: -15,
    tags: ['vertrieb'],
    age: 32,
  },
  {
    key: 'exp-impressum',
    project: 'exp27',
    t: T(
      'Impressum und AGB für Deutschland anpassen',
      'Adapt the imprint and terms for Germany'
    ),
    s: 'd',
    p: 'm',
    a: ['anna'],
    start: -12,
    due: -6,
    tags: ['compliance'],
    age: 15,
  },
  {
    key: 'exp-konto',
    project: 'exp27',
    t: T(
      'Geschäftskonto für die Niederlassung München eröffnen',
      'Open a business account for the Munich branch'
    ),
    s: 'd',
    p: 'm',
    a: ['anna'],
    start: -14,
    due: -10,
    age: 18,
  },
  {
    key: 'exp-berlin',
    project: 'exp27',
    t: T('Zweites Büro in Berlin prüfen', 'Evaluate a second office in Berlin'),
    s: 'x',
    p: 'm',
    a: ['sophie'],
    due: -3,
    age: 25,
  },
  {
    key: 'iso-risk-katalog',
    project: 'iso',
    parent: 'iso-risk',
    t: T(
      'Bedrohungskatalog übernehmen und anpassen',
      'Adopt and adapt the threat catalogue'
    ),
    s: 'd',
    p: 'h',
    a: ['max'],
    start: -20,
    due: -8,
    tags: ['compliance'],
  },
  {
    key: 'iso-risk-bewertung',
    project: 'iso',
    parent: 'iso-risk',
    t: T(
      'Risiken bewerten (Eintritt × Auswirkung)',
      'Rate the risks (likelihood × impact)'
    ),
    s: 'p',
    p: 'u',
    a: ['lena'],
    start: -5,
    due: 2,
    tags: ['compliance'],
  },
  {
    key: 'iso-risk-massnahmen',
    project: 'iso',
    parent: 'iso-risk',
    t: T(
      'Maßnahmen und Verantwortliche festlegen',
      'Set the measures and their owners'
    ),
    s: 'b',
    p: 'h',
    a: ['lena', 'max'],
    due: 6,
    tags: ['compliance'],
  },
  {
    key: 'iso-assets',
    project: 'iso',
    t: T(
      'Inventar der Informationswerte erstellen',
      'Create the information asset inventory'
    ),
    s: 'd',
    p: 'h',
    a: ['tobias'],
    start: -30,
    due: -16,
    tags: ['compliance'],
    age: 35,
  },
  {
    key: 'iso-rollen',
    project: 'iso',
    t: T(
      'Rollen und Verantwortlichkeiten im ISMS festlegen',
      'Define the roles and responsibilities in the ISMS'
    ),
    s: 'd',
    p: 'm',
    a: ['max'],
    start: -35,
    due: -24,
    tags: ['compliance'],
    age: 40,
  },
  {
    key: 'iso-grc',
    project: 'iso',
    t: T('Eigenes GRC-Werkzeug evaluieren', 'Evaluate a dedicated GRC tool'),
    s: 'x',
    p: 'l',
    a: ['felix'],
    due: -7,
    age: 30,
  },
  {
    key: 'portal-alt',
    project: 'portal',
    parent: 'portal-bfsg',
    t: T(
      'Alternativtexte für alle Grafiken ergänzen',
      'Add alternative texts to all images'
    ),
    s: 'd',
    p: 'm',
    a: ['katharina'],
    start: -6,
    due: -1,
    tags: ['compliance'],
  },
  {
    key: 'portal-tastatur',
    project: 'portal',
    parent: 'portal-bfsg',
    t: T(
      'Tastaturbedienung aller Formulare prüfen',
      'Check keyboard use of every form'
    ),
    s: 'p',
    p: 'h',
    a: ['elif'],
    start: -3,
    due: 3,
    tags: ['compliance'],
  },
  {
    key: 'portal-cookie',
    project: 'portal',
    t: T(
      'Cookie-Banner und Datenschutzhinweise abstimmen',
      'Agree on the cookie banner and privacy notices'
    ),
    s: 'p',
    p: 'h',
    a: ['katharina', 'lena'],
    due: -1,
    tags: ['compliance'],
  },
  {
    key: 'portal-start',
    project: 'portal',
    t: T('Entwürfe der Startseite freigeben', 'Sign off the home page drafts'),
    s: 'r',
    p: 'h',
    a: ['lukas'],
    due: 0,
    tags: ['feature'],
  },
  {
    key: 'portal-styleguide',
    project: 'portal',
    t: T(
      'Styleguide für die Komponenten abstimmen',
      'Agree on the component style guide'
    ),
    s: 'd',
    p: 'm',
    a: ['elif'],
    start: -14,
    due: -8,
    age: 18,
  },
  {
    key: 'portal-hosting',
    project: 'portal',
    t: T(
      'Hosting-Umgebung für das Portal bereitstellen',
      'Provision the hosting environment for the portal'
    ),
    s: 'd',
    p: 'h',
    a: ['tobias'],
    start: -10,
    due: -5,
    age: 12,
  },
  {
    key: 'portal-altlogin',
    project: 'portal',
    t: T(
      'Anmeldung über Kundenkonten des Altsystems',
      'Sign-in with the legacy system’s customer accounts'
    ),
    s: 'x',
    p: 'm',
    a: ['david'],
    due: -2,
    age: 22,
  },
  {
    key: 'ja-lohn',
    project: 'ja26',
    t: T('Lohnabrechnung Dezember freigeben', 'Approve the December payroll'),
    s: 'p',
    p: 'h',
    a: ['lena', 'anna'],
    due: 0,
  },
  {
    key: 'ja-kasse',
    project: 'ja26',
    t: T('Kassenbuch November abschließen', 'Close the November cash book'),
    s: 'd',
    p: 'm',
    a: ['anna'],
    start: -6,
    due: -4,
    age: 8,
  },
  {
    key: 'ja-bank',
    project: 'ja26',
    t: T(
      'Bankabstimmung Oktober und November',
      'Bank reconciliation for October and November'
    ),
    s: 'd',
    p: 'h',
    a: ['anna'],
    start: -5,
    due: -2,
    age: 7,
  },
  {
    key: 'ja-reise',
    project: 'ja26',
    t: T(
      'Reisekostenabrechnungen Q4 einsammeln',
      'Collect the Q4 travel expense reports'
    ),
    s: 'd',
    p: 'l',
    a: ['felix'],
    start: -7,
    due: -1,
    age: 9,
  },
  {
    key: 'ja-software',
    project: 'ja26',
    t: T(
      'Wechsel der Buchhaltungssoftware prüfen',
      'Evaluate a switch of accounting software'
    ),
    s: 'x',
    p: 'l',
    a: ['anna'],
    due: -3,
    age: 12,
  },
];

/** Days between start and due of an open task without its own start date. */
function leadDays(key: string): number {
  return 2 + (key.length % 4);
}

/**
 * Every open task has a start date, so the timeline shows a bar for it: it
 * starts two to five days before it is due, and a task already in progress
 * or in review started yesterday at the latest.
 */
export function withStartDate(task: TaskSeed): TaskSeed {
  if (task.start !== undefined || task.due === undefined) return task;
  if (task.s === 'd' || task.s === 'x') return task;
  const start = task.due - leadDays(task.key);
  return { ...task, start: task.s === 'b' ? start : Math.min(start, -1) };
}

export const TASKS: TaskSeed[] = LISTED_TASKS.map(withStartDate);
