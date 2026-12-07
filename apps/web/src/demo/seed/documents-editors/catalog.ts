/**
 * The documents the documents domain seeds: names, owners, folders, dates,
 * authors and comment threads. Markdown bodies live in `content/<key>.ts`
 * and are built into collaborative content when a document is first opened.
 */
import type { DemoDocSpec } from './types';

const SALES = ['Vertrieb', 'Sales', 'Vertrieb DACH'];
const PRODUCT = [
  'Produkt & Entwicklung',
  'Product & Engineering',
  'Produkt',
  'Product',
  'Entwicklung',
  'Engineering',
];
const MANAGEMENT = ['Geschäftsführung', 'Management', 'Leadership'];
const MARKETING = ['Marketing'];
const PEOPLE = ['People', 'People & Recruiting', 'HR', 'Personal'];
const FINANCE = ['Finanzen', 'Finance', 'Buchhaltung'];
const SUCCESS = ['Customer Success & Support', 'Customer Success', 'Support'];
const COMPLIANCE = ['ISO 27001', 'Compliance', 'Datenschutz', 'Recht', 'Legal'];

export const DEMO_DOC_SPECS: readonly DemoDocSpec[] = [
  {
    key: 'okr-q1',
    fileType: 'md',
    name: { de: 'Q1-2027-OKRs', en: 'Q1 2027 OKRs' },
    owner: 'lena',
    folder: MANAGEMENT,
    createdDaysAgo: 19,
    updatedHoursAgo: 5,
    viewedHoursAgo: 2,
    history: [
      { person: 'lena', hoursAgo: 19 * 24, blocks: 8 },
      { person: 'max', hoursAgo: 6 * 24, blocks: 16 },
      { person: 'sophie', hoursAgo: 3 * 24, blocks: 24 },
      { person: 'lena', hoursAgo: 5 },
    ],
    comments: [
      {
        key: 'okr-arr',
        phrase: {
          de: 'ARR von 4,1 Mio. € auf 4,8 Mio. €',
          en: 'ARR from €4.1M to €4.8M',
        },
        author: 'anna',
        text: {
          de: 'Sind die 4,8 Mio. € inklusive Donautal? Dann sollten wir ein Szenario ohne den Abschluss danebenstellen.',
          en: 'Does the €4.8M include Donautal? If so, we should show a scenario without that deal next to it.',
        },
        hoursAgo: 30,
        replies: [
          {
            author: 'sophie',
            text: {
              de: 'Ja, Donautal ist mit 113.760 € drin. Ohne den Deal landen wir bei rund 4,69 Mio. € – ich ergänze die Zeile.',
              en: 'Yes, Donautal is in at €113,760. Without it we land at about €4.69M – I will add the row.',
            },
            hoursAgo: 26,
          },
          {
            author: 'lena',
            text: {
              de: 'Danke, bitte beide Szenarien in die Tabelle aufnehmen.',
              en: 'Thanks, please put both scenarios in the table.',
            },
            hoursAgo: 24,
          },
        ],
        reactions: [{ emoji: '👍', people: ['max', 'anna'] }],
      },
      {
        key: 'okr-nps',
        phrase: { de: 'NPS von 38 auf 45', en: 'NPS from 38 to 45' },
        author: 'jonas',
        text: {
          de: 'Wir messen NPS bisher nur halbjährlich. Schlage vor, wir stellen auf eine Umfrage nach jedem abgeschlossenen Ticket um.',
          en: 'We only measure NPS twice a year so far. I suggest a survey after every closed ticket.',
        },
        hoursAgo: 50,
        replies: [
          {
            author: 'tobias',
            text: {
              de: 'Passt, ich richte das im Support-Tool bis Monatsende ein.',
              en: 'Works for me, I will set it up in the support tool by the end of the month.',
            },
            hoursAgo: 47,
          },
        ],
      },
      {
        key: 'okr-hiring',
        phrase: {
          de: 'zwei Senior-Entwickler:innen',
          en: 'two senior developers',
        },
        author: 'miriam',
        text: {
          de: 'Die Stellen sind ausgeschrieben, erste Gespräche laufen. Realistisch ist ein Start im März.',
          en: 'Both roles are posted and first interviews are running. A March start is realistic.',
        },
        hoursAgo: 72,
        resolved: true,
      },
      {
        key: 'okr-discussion',
        author: 'max',
        text: {
          de: 'Vorschlag: Wir gehen die OKRs im Jour fixe am Montag einmal komplett durch und frieren sie danach ein. @lena passt das?',
          en: 'Proposal: we walk through the OKRs in Monday’s jour fixe and freeze them afterwards. @lena does that work?',
        },
        hoursAgo: 20,
        replies: [
          {
            author: 'lena',
            text: {
              de: 'Ja, so machen wir es. Bitte bis Freitag alle Kommentare einarbeiten.',
              en: 'Yes, let’s do that. Please work in all comments by Friday.',
            },
            hoursAgo: 18,
          },
        ],
      },
    ],
  },
  {
    key: 'roadmap-2027',
    fileType: 'md',
    name: { de: 'Produkt-Roadmap 2027', en: 'Product Roadmap 2027' },
    owner: 'lukas',
    folder: PRODUCT,
    createdDaysAgo: 41,
    updatedHoursAgo: 26,
    viewedHoursAgo: 20,
    history: [
      { person: 'lukas', hoursAgo: 41 * 24, blocks: 10 },
      { person: 'max', hoursAgo: 12 * 24, blocks: 20 },
      { person: 'elif', hoursAgo: 4 * 24, blocks: 28 },
      { person: 'lukas', hoursAgo: 26 },
    ],
    comments: [
      {
        key: 'roadmap-offline',
        phrase: {
          de: 'Offline-Modus für die Techniker-App',
          en: 'Offline mode for the technician app',
        },
        author: 'david',
        text: {
          de: 'Die Synchronisation ist der aufwendigste Teil. Bitte zwei Wochen Puffer für die Konfliktauflösung einplanen.',
          en: 'Sync is the hardest part. Please plan two weeks of buffer for conflict resolution.',
        },
        hoursAgo: 60,
        replies: [
          {
            author: 'lukas',
            text: {
              de: 'Eingeplant – der Puffer liegt in KW 2 und 3.',
              en: 'Planned – the buffer sits in weeks 2 and 3.',
            },
            hoursAgo: 55,
          },
        ],
      },
      {
        key: 'roadmap-bfsg',
        phrase: {
          de: 'Barrierefreiheit nach BFSG',
          en: 'Accessibility under the BFSG',
        },
        author: 'elif',
        text: {
          de: 'Audit-Termin mit der Prüfstelle ist fixiert, Ergebnisse kommen vor dem Relaunch.',
          en: 'The audit date with the testing body is fixed, results arrive before the relaunch.',
        },
        hoursAgo: 90,
        resolved: true,
      },
    ],
  },
  {
    key: 'angebot-donautal',
    fileType: 'md',
    name: {
      de: 'Angebot Donautal Logistik – Flottenmodul',
      en: 'Proposal Donautal Logistik – Fleet Module',
    },
    owner: 'sophie',
    folder: SALES,
    createdDaysAgo: 9,
    updatedHoursAgo: 3,
    viewedHoursAgo: 1,
    history: [
      { person: 'sophie', hoursAgo: 9 * 24, blocks: 10 },
      { person: 'anna', hoursAgo: 4 * 24, blocks: 18 },
      { person: 'sophie', hoursAgo: 3 },
    ],
    comments: [
      {
        key: 'donautal-rabatt',
        phrase: { de: 'Mengenrabatt von 12 %', en: 'volume discount of 12%' },
        author: 'anna',
        text: {
          de: '12 % liegen über unserer Freigabegrenze von 10 %. @lena bitte kurz freigeben.',
          en: '12% is above our 10% approval limit. @lena please approve.',
        },
        hoursAgo: 28,
        replies: [
          {
            author: 'lena',
            text: {
              de: 'Freigegeben – bei 36 Monaten Laufzeit ist das vertretbar.',
              en: 'Approved – with a 36-month term that is justifiable.',
            },
            hoursAgo: 25,
          },
        ],
        reactions: [{ emoji: '✅', people: ['sophie', 'anna'] }],
      },
      {
        key: 'donautal-sla',
        phrase: {
          de: 'Reaktionszeit von 4 Stunden',
          en: 'response time of 4 hours',
        },
        author: 'tobias',
        text: {
          de: 'Für Prio-1-Störungen schaffen wir 4 Stunden nur mit Rufbereitschaft am Wochenende. Das sollten wir separat bepreisen.',
          en: 'We only manage 4 hours for priority-1 incidents with weekend on-call. We should price that separately.',
        },
        hoursAgo: 8,
      },
    ],
  },
  {
    // The sales team's neutral offer template: a new offer starts as its
    // copy (agent chapter "gesamter-ablauf").
    key: 'angebot-vorlage',
    fileType: 'md',
    name: { de: 'Vorlage Angebot', en: 'Offer template' },
    owner: 'sophie',
    folder: SALES,
    createdDaysAgo: 58,
    updatedHoursAgo: 21 * 24,
    history: [{ person: 'sophie', hoursAgo: 58 * 24 }],
  },
  {
    key: 'jour-fixe',
    fileType: 'md',
    name: {
      de: 'Protokoll Jour fixe – Geschäftsführung',
      en: 'Jour fixe minutes – management team',
    },
    owner: 'lena',
    folder: MANAGEMENT,
    createdDaysAgo: 3,
    updatedHoursAgo: 46,
    viewedHoursAgo: 4,
    history: [
      { person: 'lena', hoursAgo: 72, blocks: 12 },
      { person: 'max', hoursAgo: 50 },
    ],
    comments: [
      {
        key: 'jf-messe',
        phrase: {
          de: 'Standfläche von 24 m²',
          en: 'booth area of 24 m²',
        },
        author: 'katharina',
        text: {
          de: 'Der Veranstalter hat noch eine Eckfläche mit 30 m² frei, Aufpreis 2.900 €. Sollen wir zugreifen?',
          en: 'The organiser still has a 30 m² corner space, €2,900 extra. Shall we take it?',
        },
        hoursAgo: 40,
        replies: [
          {
            author: 'sophie',
            text: {
              de: 'Ja, unbedingt – Eckstand bringt deutlich mehr Laufkundschaft.',
              en: 'Yes, definitely – a corner booth brings much more foot traffic.',
            },
            hoursAgo: 38,
          },
        ],
      },
    ],
  },
  {
    key: 'dsgvo-verzeichnis',
    fileType: 'md',
    name: {
      de: 'DSGVO-Verarbeitungsverzeichnis',
      en: 'GDPR Record of Processing Activities',
    },
    owner: 'max',
    folder: COMPLIANCE.concat(MANAGEMENT),
    createdDaysAgo: 120,
    updatedHoursAgo: 4 * 24,
    viewedHoursAgo: 6 * 24,
    history: [
      { person: 'max', hoursAgo: 120 * 24, blocks: 10 },
      { person: 'lena', hoursAgo: 30 * 24, blocks: 18 },
      { person: 'max', hoursAgo: 4 * 24 },
    ],
    teamAccess: 'comment',
    comments: [
      {
        key: 'dsgvo-avv',
        phrase: {
          de: 'AVV mit Rechenzentrum Süd',
          en: 'DPA with Rechenzentrum Süd',
        },
        author: 'lena',
        text: {
          de: 'Die Kanzlei Pichler prüft die neue AVV-Fassung bis Ende der Woche.',
          en: 'Kanzlei Pichler reviews the new DPA version by the end of the week.',
        },
        hoursAgo: 5 * 24,
      },
    ],
  },
  {
    key: 'onboarding-checkliste',
    fileType: 'md',
    name: {
      de: 'Onboarding-Checkliste neue Mitarbeitende',
      en: 'Onboarding checklist for new hires',
    },
    owner: 'miriam',
    folder: PEOPLE,
    createdDaysAgo: 200,
    updatedHoursAgo: 2 * 24,
    viewedHoursAgo: 3 * 24,
    history: [
      { person: 'miriam', hoursAgo: 200 * 24, blocks: 14 },
      { person: 'max', hoursAgo: 40 * 24, blocks: 22 },
      { person: 'miriam', hoursAgo: 48 },
    ],
  },
  {
    key: 'preisliste-2027',
    fileType: 'md',
    name: { de: 'Preisliste 2027', en: 'Price List 2027' },
    owner: 'sophie',
    folder: SALES.concat(FINANCE),
    createdDaysAgo: 25,
    updatedHoursAgo: 6 * 24,
    viewedHoursAgo: 4 * 24,
    history: [
      { person: 'sophie', hoursAgo: 25 * 24, blocks: 10 },
      { person: 'anna', hoursAgo: 6 * 24 },
    ],
    teamAccess: 'comment',
  },
  {
    key: 'vertriebsplaybook',
    fileType: 'md',
    name: { de: 'Vertriebsplaybook DACH', en: 'Sales Playbook DACH' },
    owner: 'sophie',
    folder: SALES,
    createdDaysAgo: 95,
    updatedHoursAgo: 10 * 24,
    viewedHoursAgo: 9 * 24,
    history: [
      { person: 'sophie', hoursAgo: 95 * 24, blocks: 16 },
      { person: 'jonas', hoursAgo: 20 * 24, blocks: 26 },
      { person: 'sophie', hoursAgo: 10 * 24 },
    ],
  },
  {
    key: 'release-notes-4-2',
    fileType: 'md',
    name: { de: 'Release Notes 4.2 „Firn“', en: 'Release Notes 4.2 “Firn”' },
    owner: 'lukas',
    folder: PRODUCT,
    createdDaysAgo: 34,
    updatedHoursAgo: 28 * 24,
    viewedHoursAgo: 14 * 24,
    history: [
      { person: 'lukas', hoursAgo: 34 * 24, blocks: 12 },
      { person: 'david', hoursAgo: 30 * 24, blocks: 20 },
      { person: 'lukas', hoursAgo: 28 * 24 },
    ],
  },
  {
    key: 'postmortem-login',
    fileType: 'md',
    name: {
      de: 'Incident-Postmortem „Login-Störung“',
      en: 'Incident postmortem: login outage',
    },
    owner: 'max',
    folder: PRODUCT.concat(SUCCESS),
    createdDaysAgo: 12,
    updatedHoursAgo: 9 * 24,
    viewedHoursAgo: 8 * 24,
    history: [
      { person: 'david', hoursAgo: 12 * 24, blocks: 12 },
      { person: 'tobias', hoursAgo: 11 * 24, blocks: 20 },
      { person: 'max', hoursAgo: 9 * 24 },
    ],
    comments: [
      {
        key: 'pm-alert',
        phrase: {
          de: 'Alarmierung erst nach 23 Minuten',
          en: 'alerting only after 23 minutes',
        },
        author: 'tobias',
        text: {
          de: 'Der Support hatte die ersten Tickets schon nach 6 Minuten. Wir brauchen einen synthetischen Login-Check.',
          en: 'Support had the first tickets after 6 minutes. We need a synthetic login check.',
        },
        hoursAgo: 10 * 24,
        replies: [
          {
            author: 'david',
            text: {
              de: 'Ist als Maßnahme 2 aufgenommen, läuft seit gestern alle 60 Sekunden.',
              en: 'Added as action 2, running every 60 seconds since yesterday.',
            },
            hoursAgo: 9 * 24,
          },
        ],
        resolved: true,
      },
    ],
  },
  {
    key: 'messeplanung',
    fileType: 'md',
    name: {
      de: 'Messeplanung „Instandhaltung Wien 2027“',
      en: 'Trade fair plan “Instandhaltung Wien 2027”',
    },
    owner: 'katharina',
    folder: MARKETING.concat(SALES),
    createdDaysAgo: 30,
    updatedHoursAgo: 20,
    viewedHoursAgo: 30,
    history: [
      { person: 'katharina', hoursAgo: 30 * 24, blocks: 12 },
      { person: 'sophie', hoursAgo: 5 * 24, blocks: 20 },
      { person: 'katharina', hoursAgo: 20 },
    ],
  },
  {
    key: 'urlaubsplan',
    fileType: 'md',
    name: {
      de: 'Urlaubs- und Vertretungsplan Weihnachten',
      en: 'Christmas holiday and cover plan',
    },
    owner: 'miriam',
    folder: PEOPLE,
    createdDaysAgo: 16,
    updatedHoursAgo: 7,
    viewedHoursAgo: 26,
    history: [
      { person: 'miriam', hoursAgo: 16 * 24, blocks: 8 },
      { person: 'tobias', hoursAgo: 3 * 24, blocks: 14 },
      { person: 'jonas', hoursAgo: 7 },
    ],
    comments: [
      {
        key: 'urlaub-support',
        phrase: {
          de: 'Rufbereitschaft zwischen den Feiertagen',
          en: 'on-call between the holidays',
        },
        author: 'tobias',
        text: {
          de: 'Ich übernehme 27.–30.12., @david bitte 2.–3.1.',
          en: 'I take 27–30 Dec, @david please take 2–3 Jan.',
        },
        hoursAgo: 70,
        replies: [
          {
            author: 'david',
            text: { de: 'Passt für mich.', en: 'Works for me.' },
            hoursAgo: 66,
          },
        ],
      },
    ],
  },
  {
    key: 'leitfaden-stadtwerke',
    fileType: 'md',
    name: {
      de: 'Leitfaden Kundengespräch Stadtwerke',
      en: 'Call guide: municipal utilities',
    },
    owner: 'sophie',
    folder: SALES,
    createdDaysAgo: 60,
    updatedHoursAgo: 14 * 24,
    viewedHoursAgo: 5 * 24,
    history: [
      { person: 'sophie', hoursAgo: 60 * 24, blocks: 14 },
      { person: 'jonas', hoursAgo: 14 * 24 },
    ],
  },
  {
    key: 'brand-guidelines',
    fileType: 'md',
    name: {
      de: 'Brand-Guidelines (Kurzfassung)',
      en: 'Brand guidelines (short)',
    },
    owner: 'katharina',
    folder: MARKETING,
    createdDaysAgo: 150,
    updatedHoursAgo: 21 * 24,
    viewedHoursAgo: 12 * 24,
    history: [
      { person: 'katharina', hoursAgo: 150 * 24, blocks: 12 },
      { person: 'elif', hoursAgo: 21 * 24 },
    ],
  },
  {
    key: 'snippet-signatur',
    fileType: 'md',
    subType: 'snippet',
    name: { de: 'E-Mail-Signatur Vertrieb', en: 'Sales email signature' },
    owner: 'sophie',
    folder: SALES,
    createdDaysAgo: 80,
    updatedHoursAgo: 40 * 24,
    history: [{ person: 'sophie', hoursAgo: 80 * 24 }],
  },
  {
    key: 'snippet-angebotsanfrage',
    fileType: 'md',
    subType: 'snippet',
    name: {
      de: 'Antwort auf Angebotsanfrage',
      en: 'Reply to a quote request',
    },
    owner: 'sophie',
    folder: SALES,
    createdDaysAgo: 70,
    updatedHoursAgo: 15 * 24,
    history: [{ person: 'sophie', hoursAgo: 70 * 24 }],
  },
  {
    key: 'snippet-wochenstatus',
    fileType: 'md',
    subType: 'snippet',
    name: { de: 'Wochenstatus Projekt', en: 'Weekly project status' },
    owner: 'lukas',
    folder: PRODUCT,
    createdDaysAgo: 50,
    updatedHoursAgo: 12 * 24,
    history: [{ person: 'lukas', hoursAgo: 50 * 24 }],
  },
  {
    key: 'skill-angebote-pruefen',
    fileType: 'md',
    subType: 'skill',
    name: { de: 'Angebote prüfen', en: 'Review proposals' },
    owner: 'lena',
    folder: SALES,
    createdDaysAgo: 45,
    updatedHoursAgo: 9 * 24,
    history: [{ person: 'lena', hoursAgo: 45 * 24 }],
    skillDescription: {
      de: 'Use when: ein Angebot oder eine Preisfreigabe vor dem Versand geprüft werden soll.',
      en: 'Use when a proposal or a price approval needs a check before it is sent.',
    },
  },
  {
    key: 'skill-protokoll',
    fileType: 'md',
    subType: 'skill',
    name: {
      de: 'Besprechungsprotokoll erstellen',
      en: 'Write meeting minutes',
    },
    owner: 'lena',
    folder: MANAGEMENT,
    createdDaysAgo: 38,
    updatedHoursAgo: 20 * 24,
    history: [{ person: 'lena', hoursAgo: 38 * 24 }],
    skillDescription: {
      de: 'Use when: aus Notizen oder einem Transkript ein Protokoll mit Beschlüssen und Aufgaben entstehen soll.',
      en: 'Use when notes or a transcript should become minutes with decisions and action items.',
    },
  },
  {
    key: 'systemarchitektur',
    fileType: 'canvas',
    name: {
      de: 'Systemarchitektur Alpenblick Cloud',
      en: 'Alpenblick Cloud system architecture',
    },
    owner: 'max',
    folder: PRODUCT,
    createdDaysAgo: 70,
    updatedHoursAgo: 3 * 24,
    viewedHoursAgo: 2 * 24,
  },
  {
    key: 'umsatzplanung-2027',
    fileType: 'spreadsheet',
    name: { de: 'Umsatzplanung 2027', en: 'Revenue plan 2027' },
    owner: 'anna',
    folder: FINANCE,
    createdDaysAgo: 28,
    updatedHoursAgo: 30,
    viewedHoursAgo: 28,
  },
  {
    key: 'agb-2027',
    fileType: 'pdf',
    name: { de: 'AGB 2027.pdf', en: 'Terms and Conditions 2027.pdf' },
    owner: 'anna',
    folder: COMPLIANCE.concat(SALES),
    createdDaysAgo: 22,
    updatedHoursAgo: 22 * 24,
    viewedHoursAgo: 3 * 24,
  },
  {
    key: 'angebot-donautal-pdf',
    fileType: 'pdf',
    name: {
      de: 'Angebot Donautal Logistik AG (Entwurf).pdf',
      en: 'Proposal Donautal Logistik AG (draft).pdf',
    },
    owner: 'sophie',
    folder: SALES,
    createdDaysAgo: 2,
    updatedHoursAgo: 2 * 24,
    viewedHoursAgo: 20,
  },
  {
    key: 'investor-update-q4',
    fileType: 'pptx',
    name: {
      de: 'Investor-Update Q4 2026.pptx',
      en: 'Investor Update Q4 2026.pptx',
    },
    owner: 'lena',
    folder: MANAGEMENT,
    createdDaysAgo: 6,
    updatedHoursAgo: 30,
    viewedHoursAgo: 25,
  },
  {
    key: 'avv-vorlage',
    fileType: 'docx',
    name: {
      de: 'Auftragsverarbeitungsvertrag (AVV) – Vorlage.docx',
      en: 'Data Processing Agreement (DPA) – template.docx',
    },
    owner: 'lena',
    folder: COMPLIANCE.concat(MANAGEMENT),
    createdDaysAgo: 33,
    updatedHoursAgo: 8 * 24,
    viewedHoursAgo: 7 * 24,
  },

  {
    key: 'messestand-entwurf',
    fileType: 'png',
    name: { de: 'Messestand-Entwurf.png', en: 'Trade fair booth draft.png' },
    owner: 'katharina',
    folder: MARKETING,
    createdDaysAgo: 8,
    updatedHoursAgo: 8 * 24,
    viewedHoursAgo: 6 * 24,
  },
];

/** The spec for a document key. */
export function demoDocSpec(key: string): DemoDocSpec | undefined {
  return DEMO_DOC_SPECS.find((spec) => spec.key === key);
}
