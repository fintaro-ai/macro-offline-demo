/**
 * The shared sales inbox vertrieb@alpenblick.example (Outlook): inquiries,
 * partner requests and orders that Lena, Sophie and Jonas answer together.
 */
import type { ThreadSpec } from './build';

export const VERTRIEB_THREADS: ThreadSpec[] = [
  {
    key: 'v-poelzl-anfrage',
    mailbox: 'vertrieb',
    subject: {
      de: 'Anfrage: Einsatzplanung für 35 Servicetechniker',
      en: 'Inquiry: field scheduling for 35 service technicians',
    },
    labels: ['v-anfrage'],
    unread: true,
    messages: [
      {
        from: 'poelzl',
        to: ['vertrieb'],
        at: { d: 0, t: '10:05' },
        body: {
          de: `Sehr geehrte Damen und Herren,

wir sind ein Installationsbetrieb in Graz mit 35 Servicetechnikerinnen und -technikern (Heizung, Sanitär, Lüftung). Derzeit planen wir unsere Einsätze mit einer Kombination aus Outlook-Kalender und Papier.

Wir suchen eine Lösung, die Wartungsverträge, Notdienst und Ersatzteile zusammenbringt. Könnten Sie uns Informationen und Preise schicken? Ein Termin vor Ort in Graz wäre ideal.

Mit freundlichen Grüßen
Gerhard Pölzl`,
          en: `Dear Sir or Madam,

we are a building services company in Graz with 35 service technicians (heating, plumbing, ventilation). Today we plan our jobs with a mix of Outlook calendars and paper.

We are looking for a solution that brings maintenance contracts, emergency service and spare parts together. Could you send us information and prices? A meeting on site in Graz would be ideal.

Kind regards
Gerhard Pölzl`,
        },
      },
    ],
  },
  {
    key: 'v-wimmer-preise',
    mailbox: 'vertrieb',
    subject: {
      de: 'Preisanfrage für 20 Nutzer',
      en: 'Price request for 20 users',
    },
    labels: ['v-anfrage', 'v-wartet'],
    unread: true,
    messages: [
      {
        from: 'wimmer',
        to: ['vertrieb'],
        at: { d: 1, t: '16:20' },
        body: {
          de: `Guten Tag,

was kostet Alpenblick Cloud für 20 Nutzer? Wir sind ein Elektrotechnik-Betrieb in Linz und brauchen vor allem die mobile App für unsere Monteure.

Danke und Grüße
Klaus Wimmer`,
          en: `Hello,

how much does Alpenblick Cloud cost for 20 users? We are an electrical contractor in Linz and mainly need the mobile app for our fitters.

Thanks and regards
Klaus Wimmer`,
        },
      },
      {
        from: 'vertrieb',
        to: ['wimmer'],
        at: { d: 1, t: '17:45' },
        body: {
          de: `Sehr geehrter Herr Wimmer,

vielen Dank für Ihre Anfrage! Für 20 Nutzer empfehlen wir den Business-Plan zu 79 € pro Nutzer und Monat (jährliche Abrechnung). Die mobile App für Ihre Monteure ist selbstverständlich enthalten, ebenso der Offline-Modus ab Jänner.

Gerne zeigen wir Ihnen die Lösung in einer 30-minütigen Online-Demo. Passt Ihnen Mittwoch oder Donnerstag?

Mit freundlichen Grüßen
Sophie Wagner
Alpenblick Vertrieb`,
          en: `Dear Mr Wimmer,

thank you for your inquiry! For 20 users we recommend the Business plan at €79 per user per month (billed annually). The mobile app for your fitters is of course included, as is offline mode from January.

We would be happy to show you the solution in a 30-minute online demo. Would Wednesday or Thursday suit you?

Kind regards
Sophie Wagner
Alpenblick Sales`,
        },
      },
      {
        from: 'wimmer',
        to: ['vertrieb'],
        at: { d: 0, t: '08:12' },
        body: {
          de: `Hallo Frau Wagner,

Donnerstag um 15:00 Uhr würde passen. Kann unser Bürochef auch dazukommen?

Grüße
Klaus Wimmer`,
          en: `Hello Ms Wagner,

Thursday at 15:00 would work. Can our office manager join too?

Regards
Klaus Wimmer`,
        },
      },
    ],
  },
  {
    key: 'v-traunsee-partner',
    mailbox: 'vertrieb',
    subject: {
      de: 'Partnerschaft: Systemhaus aus dem Salzkammergut',
      en: 'Partnership: IT systems house from the Salzkammergut',
    },
    labels: ['v-partner'],
    messages: [
      {
        from: 'traunsee',
        to: ['vertrieb'],
        at: { d: 2, t: '09:50' },
        body: {
          de: `Sehr geehrte Damen und Herren,

wir betreuen als Systemhaus rund 120 Handwerks- und Industriebetriebe in Oberösterreich und Salzburg. Viele unserer Kunden fragen nach einer modernen Einsatzplanung.

Gibt es bei Alpenblick ein Partnerprogramm für Wiederverkauf und Einführung? Wir würden uns über ein Kennenlernen freuen.

Mit freundlichen Grüßen
Andrea Eder`,
          en: `Dear Sir or Madam,

as an IT systems house we look after around 120 trade and industrial companies in Upper Austria and Salzburg. Many of our customers ask for modern field scheduling.

Does Alpenblick have a partner programme for resale and implementation? We would be glad to meet.

Kind regards
Andrea Eder`,
        },
      },
      {
        from: 'vertrieb',
        to: ['traunsee'],
        at: { d: 2, t: '11:20' },
        body: {
          de: `Sehr geehrte Frau Eder,

vielen Dank für Ihr Interesse! Unser Partnerprogramm startet im ersten Quartal 2027 – Sie wären genau die Art von Partner, die wir suchen. Ich schicke Ihnen gerne die Unterlagen und schlage einen Termin in Gmunden oder online vor.

Mit freundlichen Grüßen
Lena Hofer
Geschäftsführerin`,
          en: `Dear Ms Eder,

thank you for your interest! Our partner programme launches in the first quarter of 2027 – you are exactly the kind of partner we are looking for. I'll gladly send you the documents and suggest a meeting in Gmunden or online.

Kind regards
Lena Hofer
Managing Director`,
        },
      },
    ],
  },
  {
    key: 'v-bludenz-referenz',
    mailbox: 'vertrieb',
    subject: {
      de: 'Referenzanfrage Einsatzplanung Wasser und Strom',
      en: 'Reference request: field scheduling for water and power',
    },
    labels: ['v-anfrage', 'v-dringend'],
    unread: true,
    messages: [
      {
        from: 'bludenz',
        to: ['vertrieb'],
        at: { d: 2, t: '13:35' },
        body: {
          de: `Sehr geehrte Damen und Herren,

die Gemeindewerke Bludenz prüfen derzeit Lösungen für die Einsatzplanung in den Bereichen Wasser und Strom. Könnten Sie uns zwei Referenzkunden aus der Versorgungswirtschaft nennen, mit denen wir telefonieren dürfen?

Unsere Entscheidung fällt noch vor Weihnachten.

Mit freundlichen Grüßen
Elisabeth Fritz`,
          en: `Dear Sir or Madam,

Gemeindewerke Bludenz is currently evaluating field scheduling solutions for water and power. Could you name two reference customers from the utilities sector whom we may call?

We will decide before Christmas.

Kind regards
Elisabeth Fritz`,
        },
      },
    ],
  },
  {
    key: 'v-frigotec-demo',
    mailbox: 'vertrieb',
    subject: {
      de: 'Demo-Termin für unseren Kältetechnik-Service',
      en: 'Demo appointment for our refrigeration service',
    },
    labels: ['v-anfrage'],
    messages: [
      {
        from: 'frigotec',
        to: ['vertrieb'],
        at: { d: 3, t: '11:10' },
        body: {
          de: `Guten Tag,

wir warten Kühlanlagen im Lebensmittelhandel in ganz Oberösterreich. Für die Planung der gesetzlich vorgeschriebenen Dichtheitsprüfungen suchen wir eine Software mit Erinnerungen und Protokollen.

Ist eine Demo in den nächsten Tagen möglich?

Viele Grüße
Martina Lang`,
          en: `Hello,

we maintain refrigeration systems in food retail across Upper Austria. To plan the legally required leak tests we are looking for software with reminders and logs.

Would a demo in the next few days be possible?

Best regards
Martina Lang`,
        },
      },
      {
        from: 'vertrieb',
        to: ['frigotec'],
        at: { d: 3, t: '14:02' },
        body: {
          de: `Sehr geehrte Frau Lang,

sehr gerne! Wiederkehrende Prüfungen mit Erinnerungen und digitalen Protokollen sind eine Stärke von Alpenblick Cloud. Ich sende Ihnen eine Einladung für Montag, 10:00 Uhr.

Mit freundlichen Grüßen
Sophie Wagner
Alpenblick Vertrieb`,
          en: `Dear Ms Lang,

with pleasure! Recurring inspections with reminders and digital logs are one of Alpenblick Cloud's strengths. I'll send you an invitation for Monday at 10:00.

Kind regards
Sophie Wagner
Alpenblick Sales`,
        },
      },
      {
        from: 'frigotec',
        to: ['vertrieb'],
        at: { d: 2, t: '08:25' },
        body: {
          de: 'Danke, Montag 10:00 Uhr passt. Wir sind zu zweit.\n\nMartina Lang',
          en: "Thanks, Monday 10:00 works. There will be two of us.\n\nMartina Lang",
        },
      },
    ],
  },
  {
    key: 'v-nordlicht-sso',
    mailbox: 'vertrieb',
    subject: {
      de: 'Kontaktformular: Frage zu Single Sign-on',
      en: 'Contact form: question about single sign-on',
    },
    labels: ['v-anfrage'],
    messages: [
      {
        from: 'nordlicht.carstens',
        to: ['vertrieb'],
        at: { d: 4, t: '14:00' },
        body: {
          de: `Nachricht über das Kontaktformular:

Unterstützt Alpenblick Cloud Single Sign-on mit Microsoft Entra ID und die automatische Anlage von Benutzern (SCIM)? Diese Frage kommt aus unserer IT vor der Demo im Dezember.

Insa Carstens, Nordlicht Energie GmbH`,
          en: `Message from the contact form:

Does Alpenblick Cloud support single sign-on with Microsoft Entra ID and automatic user provisioning (SCIM)? This question comes from our IT ahead of the demo in December.

Insa Carstens, Nordlicht Energie GmbH`,
        },
      },
      {
        from: 'vertrieb',
        to: ['nordlicht.carstens'],
        at: { d: 4, t: '16:30' },
        body: {
          de: `Sehr geehrte Frau Carstens,

ja: SSO mit Entra ID ist ab Release 4.3 im Jänner verfügbar, SCIM folgt im zweiten Quartal 2027. In der Demo zeigen wir Ihnen gerne die Einrichtung.

Freundliche Grüße
Jonas Berger
Alpenblick Customer Success`,
          en: `Dear Ms Carstens,

yes: SSO with Entra ID is available from release 4.3 in January; SCIM follows in the second quarter of 2027. We'll gladly show you the setup in the demo.

Best regards
Jonas Berger
Alpenblick Customer Success`,
        },
      },
    ],
  },
  {
    key: 'v-steinbauer-lizenzen',
    mailbox: 'vertrieb',
    subject: {
      de: 'Bestellung: 5 zusätzliche Lizenzen',
      en: 'Order: 5 additional licences',
    },
    done: true,
    messages: [
      {
        from: 'steinbauer.steinbauer',
        to: ['vertrieb'],
        at: { d: 5, t: '06:45' },
        body: {
          de: 'Hiermit bestellen wir fünf weitere Lizenzen für unsere neue Filiale in Leonding.\n\nMonika Steinbauer',
          en: 'We hereby order five more licences for our new branch in Leonding.\n\nMonika Steinbauer',
        },
      },
      {
        from: 'vertrieb',
        to: ['steinbauer.steinbauer'],
        at: { d: 5, t: '09:15' },
        body: {
          de: `Sehr geehrte Frau Steinbauer,

vielen Dank für Ihre Bestellung! Die fünf Lizenzen sind freigeschaltet, die Rechnung folgt anteilig mit der nächsten Abrechnung.

Freundliche Grüße
Jonas Berger`,
          en: `Dear Ms Steinbauer,

thank you for your order! The five licences are active; the invoice follows pro rata with the next billing run.

Best regards
Jonas Berger`,
        },
      },
    ],
  },
  {
    key: 'v-messe-leads',
    mailbox: 'vertrieb',
    noise: true,
    subject: {
      de: 'Ihre Leads von der Messe Energie & Netze Hamburg',
      en: 'Your leads from the Energie & Netze trade fair in Hamburg',
    },
    messages: [
      {
        from: 'messe',
        to: ['vertrieb'],
        at: { d: 6, t: '09:30' },
        noSignature: true,
        attachments: [{ file: { de: 'Leads_Energie-und-Netze_2026.csv', en: 'Leads_Energie-und-Netze_2026.csv' }, mime: 'text/csv', size: 6_480 }],
        body: {
          de: `Sehr geehrte Ausstellerin, sehr geehrter Aussteller,

anbei die Kontakte, die an Ihrem Stand gescannt wurden (37 Leads). Bitte beachten Sie die Einwilligungen gemäß DSGVO.

Ihr Ausstellerservice`,
          en: `Dear exhibitor,

attached are the contacts scanned at your booth (37 leads). Please observe the GDPR consents.

Exhibitor services`,
        },
      },
    ],
  },
  {
    key: 'v-webinar',
    mailbox: 'vertrieb',
    noise: true,
    subject: {
      de: 'Webinar: Kundenportale im Mittelstand – jetzt anmelden',
      en: 'Webinar: customer portals for mid-sized companies – register now',
    },
    unread: true,
    messages: [
      {
        from: 'webinar',
        to: ['vertrieb'],
        at: { d: 1, t: '10:00' },
        noSignature: true,
        body: {
          de: `Am 10. Dezember um 11:00 Uhr zeigen drei Unternehmen aus Österreich und Bayern, wie sie mit Kundenportalen ihre Serviceanfragen um ein Drittel reduziert haben.

Die Teilnahme ist kostenlos.`,
          en: `On 10 December at 11:00, three companies from Austria and Bavaria show how customer portals cut their service requests by a third.

Participation is free of charge.`,
        },
      },
    ],
  },
];
