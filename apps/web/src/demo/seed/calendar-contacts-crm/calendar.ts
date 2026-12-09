/**
 * Lena Hofer's calendars: her own, the team's, Sophie's „Vertrieb DACH“ and
 * the Austrian public holidays, with the meetings of six weeks before and
 * after the demo date (jour fixe, sprint reviews, customer meetings, the
 * tax advisor, interviews, the trade fair, the Christmas party), the
 * teammates' absences and a pending request to join.
 */
import type { AttendeeResponseStatus } from '@service-calendar/generated/schemas/attendeeResponseStatus';
import { holidayDays } from '../../handlers/calendar-contacts-crm/calendar/holidays';
import {
  type AttendeeRow,
  CALENDAR_KV,
  CALENDAR_TABLES,
  type CalendarEventRow,
  type CalendarRow,
  type CalendarTiming,
  defaultReminders,
  type JoinRequestRow,
  type TeamOutOfOfficeRow,
} from '../../handlers/calendar-contacts-crm/calendar/model';
import {
  addDays,
  type DayNumber,
  DEMO_TIME_ZONE,
  mondayOf,
  todayIn,
} from '../../handlers/calendar-contacts-crm/shared/time';
import { macroUserId } from '../../store/ids';
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import { type DemoText, demoPerson } from '../world';
import { demoMeetingUrl } from './meeting-link';

const DOMAIN = 'alpenblick.example';

/** `lena` → `lena.hofer@alpenblick.example`, as world.ts spells addresses. */
const TEAM_ADDRESSES: Record<string, string> = {
  lena: `lena.hofer@${DOMAIN}`,
  max: `max.gruber@${DOMAIN}`,
  sophie: `sophie.wagner@${DOMAIN}`,
  jonas: `jonas.berger@${DOMAIN}`,
  anna: `anna.steiner@${DOMAIN}`,
  lukas: `lukas.mayer@${DOMAIN}`,
  katharina: `katharina.huber@${DOMAIN}`,
  david: `david.novak@${DOMAIN}`,
  elif: `elif.yilmaz@${DOMAIN}`,
  tobias: `tobias.schmid@${DOMAIN}`,
  miriam: `miriam.kovac@${DOMAIN}`,
  felix: `felix.brandstaetter@${DOMAIN}`,
};

/**
 * A seed key's mailbox: the active cast's (a pack with fewer people maps
 * several keys onto one person), else the default cast's, else an outside address.
 */
function address(who: string): string {
  return demoPerson(who)?.email ?? TEAM_ADDRESSES[who] ?? who;
}

export const CALENDAR_IDS = {
  lena: 'calendar:lena',
  team: 'calendar:team',
  sales: 'calendar:sales',
  holidays: 'calendar:holidays-at',
} as const;

type Attendee =
  | string
  | {
      who: string;
      response?: AttendeeResponseStatus;
      optional?: boolean;
      comment?: string;
    };

type SeedEvent = {
  key: string;
  calendar: keyof typeof CALENDAR_IDS;
  title: DemoText;
  description?: DemoText;
  location?: DemoText | string;
  /** Week relative to the demo week (0) and ISO weekday (1 = Monday). */
  week: number;
  weekday: number;
  start?: string;
  end?: string;
  /** All-day events: number of days (exclusive end). */
  days?: number;
  recurrence?: string[];
  organizer: string;
  attendees?: Attendee[];
  /** The viewer's own answer (when she is not the organizer). */
  response?: AttendeeResponseStatus;
  conference?: 'meet' | 'teams' | 'macro';
  eventType?: CalendarEventRow['eventType'];
  transparency?: CalendarEventRow['transparency'];
  visibility?: CalendarEventRow['visibility'];
  companies?: string[];
  guestsCanInvite?: boolean;
};

const html = (paragraphs: string[]) =>
  paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join('');

const list = (title: string, items: string[]) =>
  `<p><strong>${title}</strong></p><ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;

const SEED_EVENTS: SeedEvent[] = [
  // --- recurring ------------------------------------------------------------
  {
    key: 'jour-fixe',
    calendar: 'lena',
    title: { de: 'Jour fixe Geschäftsführung', en: 'Management jour fixe' },
    description: {
      de:
        list('Tagesordnung', [
          'Zahlen der Woche (Umsatz, Pipeline, Liquidität)',
          'Release 4.3 „Gletscher“ – Status und Risiken',
          'Vertrieb DACH: Top-5-Deals',
          'Personal: offene Stellen und Onboarding',
          'Allfälliges',
        ]) + html(['Protokoll im Dokument „Protokoll Jour fixe“.']),
      en:
        list('Agenda', [
          'Numbers of the week (revenue, pipeline, cash)',
          'Release 4.3 “Gletscher” – status and risks',
          'Sales DACH: top 5 deals',
          'People: open roles and onboarding',
          'Any other business',
        ]) + html(['Minutes in the document “Jour fixe minutes”.']),
    },
    location: {
      de: 'Besprechungsraum Kahlenberg, Mariahilfer Straße 88, 1070 Wien',
      en: 'Kahlenberg meeting room, Mariahilfer Straße 88, 1070 Vienna',
    },
    week: -6,
    weekday: 1,
    start: '09:30',
    end: '10:30',
    recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO'],
    organizer: 'lena',
    attendees: [
      'max',
      'sophie',
      'anna',
      { who: 'miriam', response: 'tentative' },
    ],
    conference: 'macro',
  },
  {
    key: 'sprint-review',
    calendar: 'team',
    title: {
      de: 'Sprint-Review Release 4.3 „Gletscher“',
      en: 'Sprint review Release 4.3 “Gletscher”',
    },
    description: {
      de: html([
        'Demo der fertigen Stories aus dem Sprint: Offline-Modus der Techniker-App, SSO mit Entra ID, Audit-Log-Export.',
        'Bitte Feedback direkt im Projekt „Release 4.3“ als Aufgabe erfassen.',
      ]),
      en: html([
        'Demo of the stories finished this sprint: technician app offline mode, SSO with Entra ID, audit log export.',
        'Please file feedback as tasks in the “Release 4.3” project.',
      ]),
    },
    week: -6,
    weekday: 4,
    start: '14:00',
    end: '15:00',
    recurrence: ['RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TH'],
    organizer: 'lukas',
    attendees: ['max', 'david', 'elif', 'felix', 'tobias', 'jonas'],
    response: 'accepted',
    conference: 'meet',
  },
  {
    key: 'sales-weekly',
    calendar: 'sales',
    title: { de: 'Vertriebs-Weekly DACH', en: 'Sales weekly DACH' },
    description: {
      de: list('Ablauf', [
        'Forecast und Commit für das Quartal',
        'Neue Leads aus Messe und Website',
        'Angebote mit Ablaufdatum diese Woche',
        'Übergaben an Customer Success',
      ]),
      en: list('Agenda', [
        'Quarter forecast and commit',
        'New leads from the trade fair and the website',
        'Proposals expiring this week',
        'Handovers to Customer Success',
      ]),
    },
    week: -6,
    weekday: 2,
    start: '10:00',
    end: '10:45',
    recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=TU'],
    organizer: 'sophie',
    attendees: ['jonas', 'katharina'],
    response: 'accepted',
    conference: 'meet',
  },
  {
    key: 'one-on-one-max',
    calendar: 'lena',
    title: { de: '1:1 Lena / Maximilian', en: '1:1 Lena / Maximilian' },
    week: -5,
    weekday: 3,
    start: '16:00',
    end: '16:30',
    recurrence: ['RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=WE'],
    organizer: 'lena',
    attendees: ['max'],
    conference: 'macro',
    visibility: 'private',
  },
  {
    key: 'one-on-one-sophie',
    calendar: 'lena',
    title: { de: '1:1 Lena / Sophie', en: '1:1 Lena / Sophie' },
    week: -6,
    weekday: 3,
    start: '16:00',
    end: '16:30',
    recurrence: ['RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=WE'],
    organizer: 'lena',
    attendees: ['sophie'],
    conference: 'macro',
    visibility: 'private',
  },
  {
    key: 'focus-strategy',
    calendar: 'lena',
    title: { de: 'Fokuszeit: Strategie 2027', en: 'Focus time: strategy 2027' },
    week: -6,
    weekday: 5,
    start: '08:00',
    end: '10:00',
    recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=FR'],
    organizer: 'lena',
    eventType: 'focus_time',
  },
  {
    key: 'month-close',
    calendar: 'lena',
    title: {
      de: 'Monatsabschluss mit Finanzen',
      en: 'Month-end close with Finance',
    },
    description: {
      de: html([
        'Offene Posten, Rückstellungen, Liquiditätsvorschau für die nächsten 13 Wochen.',
      ]),
      en: html(['Open items, accruals, 13-week cash forecast.']),
    },
    week: -8,
    weekday: 2,
    start: '11:00',
    end: '12:00',
    recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=1TU'],
    organizer: 'anna',
    response: 'accepted',
    location: {
      de: 'Büro Anna Steiner, 3. OG',
      en: "Anna Steiner's office, 3rd floor",
    },
  },
  {
    key: 'all-hands',
    calendar: 'team',
    title: { de: 'All-Hands Alpenblick', en: 'Alpenblick all-hands' },
    description: {
      de: html([
        'Monatlicher Rückblick für alle 38 Kolleginnen und Kollegen in Wien, München und Berlin: Kunden, Produkt, Zahlen, Fragen an die Geschäftsführung.',
      ]),
      en: html([
        'Monthly review for all 38 colleagues in Vienna, Munich and Berlin: customers, product, numbers, questions for management.',
      ]),
    },
    week: -9,
    weekday: 5,
    start: '15:00',
    end: '16:00',
    recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=-1FR'],
    organizer: 'lena',
    attendees: [
      'max',
      'sophie',
      'jonas',
      'anna',
      'lukas',
      'katharina',
      'david',
      'elif',
      'tobias',
      'miriam',
      'felix',
    ],
    conference: 'macro',
  },
  // --- two weeks ago --------------------------------------------------------
  {
    key: 'kaltenbach-kickoff',
    calendar: 'sales',
    title: {
      de: 'Kickoff Brauerei Kaltenbach – Einführung Alpenblick Cloud',
      en: 'Kick-off Brauerei Kaltenbach – Alpenblick Cloud rollout',
    },
    description: {
      de: list('Ziele', [
        'Rollout-Plan für 45 Nutzerinnen und Nutzer abstimmen',
        'Schnittstelle zur Warenwirtschaft klären',
        'Schulungstermine für die Schichtleitungen fixieren',
      ]),
      en: list('Goals', [
        'Agree on the rollout plan for 45 users',
        'Clarify the interface to the ERP system',
        'Fix training dates for the shift leads',
      ]),
    },
    location: 'Brauerei Kaltenbach KG, Brauhausgasse 3, 5020 Salzburg',
    week: -2,
    weekday: 1,
    start: '10:00',
    end: '12:30',
    organizer: 'jonas',
    attendees: [
      'georg.kaltenbach@brauerei-kaltenbach.example',
      'theresa.aigner@brauerei-kaltenbach.example',
      'sophie',
    ],
    response: 'accepted',
    companies: ['kaltenbach'],
  },
  {
    key: 'pichler-avv',
    calendar: 'lena',
    title: {
      de: 'Partnergespräch Kanzlei Pichler – AVV-Prüfung',
      en: 'Partner call Kanzlei Pichler – DPA review',
    },
    description: {
      de: html([
        'Durchsicht der Auftragsverarbeitungsvereinbarung (AVV) für Enterprise-Kunden und der Anlage zu den technisch-organisatorischen Maßnahmen.',
      ]),
      en: html([
        'Review of the data processing agreement (DPA) for enterprise customers and the annex on technical and organisational measures.',
      ]),
    },
    week: -2,
    weekday: 3,
    start: '14:00',
    end: '15:00',
    organizer: 'lena',
    attendees: [
      'bernhard.pichler@pichler-partner.example',
      'eva.hartl@pichler-partner.example',
      'max',
    ],
    conference: 'meet',
    companies: ['pichler'],
  },
  {
    key: 'fair-planning-review',
    calendar: 'team',
    title: {
      de: 'Review Messeplanung Digital Service Wien',
      en: 'Trade fair planning review',
    },
    week: -2,
    weekday: 5,
    start: '11:00',
    end: '12:00',
    organizer: 'katharina',
    attendees: ['sophie', 'jonas'],
    response: 'accepted',
    conference: 'macro',
  },
  // --- last week ------------------------------------------------------------
  {
    key: 'interview-frontend',
    calendar: 'lena',
    title: {
      de: 'Bewerbungsgespräch Senior Frontend Developer – Nina Brunner',
      en: 'Interview Senior Frontend Developer – Nina Brunner',
    },
    description: {
      de: html([
        'Zweites Gespräch: Architektur-Übung (Offline-Sync der Techniker-App), Team-Fit, Gehaltsvorstellung.',
      ]),
      en: html([
        'Second round: architecture exercise (technician app offline sync), team fit, salary expectations.',
      ]),
    },
    week: -1,
    weekday: 1,
    start: '13:00',
    end: '14:00',
    organizer: 'miriam',
    attendees: ['elif', 'n.brunner@bewerbung.example'],
    response: 'accepted',
    conference: 'meet',
  },
  {
    key: 'bergwerk-demo',
    calendar: 'sales',
    title: {
      de: 'Produktdemo Bergwerk Outdoor – Filial-Einsatzplanung',
      en: 'Product demo Bergwerk Outdoor – store shift planning',
    },
    description: {
      de: html([
        'Demo für 9 Filialen in Tirol und Vorarlberg: Schichtplanung, Urlaubsanträge, Kundenportal für Reparaturaufträge.',
      ]),
      en: html([
        'Demo for 9 stores in Tyrol and Vorarlberg: shift planning, leave requests, customer portal for repair orders.',
      ]),
    },
    week: -1,
    weekday: 2,
    start: '15:00',
    end: '16:00',
    organizer: 'sophie',
    attendees: [
      'lisa.rainer@bergwerk-outdoor.example',
      'thomas.praxmarer@bergwerk-outdoor.example',
    ],
    response: 'accepted',
    conference: 'meet',
    companies: ['bergwerk'],
  },
  {
    key: 'hofmann-onsite',
    calendar: 'sales',
    title: {
      de: 'Vor-Ort-Workshop Hofmann Maschinenbau – Wartungsportal',
      en: 'On-site workshop Hofmann Maschinenbau – maintenance portal',
    },
    description: {
      de:
        list('Programm', [
          '09:00 Rundgang Montagehalle und Serviceabteilung',
          '10:30 Anforderungen an das Wartungsportal (Ersatzteile, Serviceverträge)',
          '13:00 Mittagessen in der Kantine',
          '14:00 Pilotumfang und Zeitplan',
        ]) + html(['Anreise: Flug VIE–STR 06:50, Rückflug 18:40.']),
      en:
        list('Schedule', [
          '09:00 Tour of the assembly hall and service department',
          '10:30 Maintenance portal requirements (spare parts, service contracts)',
          '13:00 Lunch in the canteen',
          '14:00 Pilot scope and timeline',
        ]) + html(['Travel: flight VIE–STR 06:50, return 18:40.']),
    },
    location: 'Hofmann Maschinenbau GmbH, Industriestraße 14, 70565 Stuttgart',
    week: -1,
    weekday: 4,
    start: '09:00',
    end: '16:00',
    organizer: 'sophie',
    attendees: [
      'ralf.hofmann@hofmann-maschinenbau.example',
      'julia.schreiber@hofmann-maschinenbau.example',
      'max',
    ],
    response: 'accepted',
    companies: ['hofmann'],
  },
  {
    key: 'lunch-pichler',
    calendar: 'lena',
    title: {
      de: 'Mittagessen mit Mag. Bernhard Pichler',
      en: 'Lunch with Bernhard Pichler',
    },
    location: 'Gasthaus Zur Linde, Lerchenfelder Straße 26, 1080 Wien',
    week: -1,
    weekday: 5,
    start: '12:30',
    end: '14:00',
    organizer: 'lena',
    attendees: ['bernhard.pichler@pichler-partner.example'],
    companies: ['pichler'],
  },
  // --- this week ------------------------------------------------------------
  {
    key: 'iso-gap',
    calendar: 'lena',
    title: {
      de: 'ISO 27001 & NIS2 – Abstimmung Gap-Analyse',
      en: 'ISO 27001 & NIS2 – gap analysis alignment',
    },
    description: {
      de: list('Themen', [
        'Ergebnisse der Gap-Analyse (37 Maßnahmen)',
        'Verantwortliche und Fristen bis zum internen Audit im März',
        'Verarbeitungsverzeichnis nach DSGVO aktualisieren',
      ]),
      en: list('Topics', [
        'Gap analysis results (37 measures)',
        'Owners and deadlines until the internal audit in March',
        'Update the GDPR record of processing activities',
      ]),
    },
    week: 0,
    weekday: 1,
    start: '14:00',
    end: '15:00',
    organizer: 'lena',
    attendees: ['max', 'anna', 'eva.hartl@pichler-partner.example'],
    conference: 'macro',
  },
  {
    key: 'tax-advisor',
    calendar: 'lena',
    title: {
      de: 'Steuerberatertermin Moser – Jahresabschluss 2026',
      en: 'Tax advisor meeting Moser – annual accounts 2026',
    },
    description: {
      de: list('Unterlagen mitbringen', [
        'Belege Q4 und Inventurliste',
        'Rückstellungen Urlaub und Prämien',
        'Investitionsfreibetrag Serverhardware',
      ]),
      en: list('Bring along', [
        'Q4 receipts and inventory list',
        'Accruals for leave and bonuses',
        'Investment allowance for server hardware',
      ]),
    },
    location: 'Moser Steuerberatung, Kärntner Ring 12, 1010 Wien',
    week: 0,
    weekday: 2,
    start: '11:00',
    end: '12:00',
    organizer: 'christine.moser@moser-steuerberatung.example',
    attendees: ['anna'],
    response: 'accepted',
    companies: ['moser'],
  },
  {
    key: 'donautal-offer',
    calendar: 'sales',
    title: {
      de: 'Kundentermin Donautal Logistik – Angebot Flottenmodul',
      en: 'Customer meeting Donautal Logistik – fleet module proposal',
    },
    description: {
      de: list('Agenda', [
        'Rückfragen zum Angebot (120 Lizenzen, 113.760 € pro Jahr)',
        'Datenmigration aus dem Altsystem',
        'Zeitplan Pilot ab Jänner',
      ]),
      en: list('Agenda', [
        'Questions on the proposal (120 licenses, €113,760 per year)',
        'Data migration from the legacy system',
        'Pilot timeline from January',
      ]),
    },
    week: 0,
    weekday: 3,
    start: '10:00',
    end: '11:00',
    organizer: 'sophie',
    attendees: [
      'markus.ebner@donautal-logistik.example',
      'claudia.reiter@donautal-logistik.example',
      {
        who: 'stefan.lindner@donautal-logistik.example',
        optional: true,
        response: 'tentative',
      },
    ],
    response: 'accepted',
    conference: 'meet',
    companies: ['donautal'],
  },
  {
    key: 'go-no-go-prep',
    calendar: 'team',
    title: {
      de: 'Release 4.3 – Go/No-Go-Vorbereitung',
      en: 'Release 4.3 – go/no-go preparation',
    },
    week: 0,
    weekday: 4,
    start: '16:00',
    end: '17:00',
    organizer: 'max',
    attendees: ['lukas', 'david', 'tobias'],
    response: 'accepted',
    conference: 'macro',
  },
  {
    key: 'customer-portal-interviews',
    calendar: 'team',
    title: {
      de: 'Kundenportal Relaunch – Auswertung Nutzerinterviews',
      en: 'Customer portal relaunch – user interview synthesis',
    },
    week: 0,
    weekday: 5,
    start: '13:00',
    end: '14:30',
    organizer: 'elif',
    attendees: ['lukas', 'jonas'],
    response: 'declined',
    conference: 'meet',
  },
  // --- next week ------------------------------------------------------------
  {
    key: 'nordlicht-intro',
    calendar: 'lena',
    title: {
      de: 'Erstgespräch Nordlicht Energie (Buchungslink)',
      en: 'Intro call Nordlicht Energie (booking link)',
    },
    description: {
      de: html([
        'Gebucht über den Buchungslink „Erstgespräch 30 min“.',
        'Notiz von Jan Petersen: „Wir suchen eine Einsatzplanung für 60 Servicetechniker in Norddeutschland.“',
      ]),
      en: html([
        'Booked through the booking link “Intro call 30 min”.',
        'Note from Jan Petersen: “We are looking for field scheduling for 60 service technicians in northern Germany.”',
      ]),
    },
    week: 1,
    weekday: 1,
    start: '13:30',
    end: '14:00',
    organizer: 'lena',
    attendees: ['jan.petersen@nordlicht-energie.example'],
    conference: 'meet',
    companies: ['nordlicht'],
  },
  {
    key: 'feldkirch-negotiation',
    calendar: 'lena',
    title: {
      de: 'Verhandlung Stadtwerke Feldkirch – Ausschreibung Einsatzplanung',
      en: 'Negotiation Stadtwerke Feldkirch – field scheduling tender',
    },
    description: {
      de: html([
        'Sehr geehrte Frau Hofer, wir laden Sie zur Verhandlungsrunde im Vergabeverfahren „Digitale Einsatzplanung Netze“ ein. Bitte bestätigen Sie Ihre Teilnahme.',
        'Mit freundlichen Grüßen, Sabine Moosbrugger, Vergabestelle',
      ]),
      en: html([
        'Dear Ms Hofer, we invite you to the negotiation round of the tender “Digital field scheduling for grid operations”. Please confirm your attendance.',
        'Kind regards, Sabine Moosbrugger, tender office',
      ]),
    },
    location: {
      de: 'Microsoft Teams-Besprechung',
      en: 'Microsoft Teams meeting',
    },
    week: 1,
    weekday: 2,
    start: '14:00',
    end: '15:30',
    organizer: 'sabine.moosbrugger@stadtwerke-feldkirch.example',
    attendees: [
      'martin.fink@stadtwerke-feldkirch.example',
      { who: 'sophie', response: 'accepted' },
    ],
    response: 'needs_action',
    conference: 'teams',
    companies: ['feldkirch'],
  },
  {
    key: 'weber-gdpr',
    calendar: 'sales',
    title: {
      de: 'DSGVO-Beratung Praxisgemeinschaft Dr. Weber',
      en: 'GDPR consultation Praxisgemeinschaft Dr. Weber',
    },
    week: 1,
    weekday: 3,
    start: '09:00',
    end: '09:45',
    organizer: 'jonas',
    attendees: [
      'helga.weber@praxis-weber.example',
      'petra.leitner@praxis-weber.example',
    ],
    response: 'tentative',
    conference: 'meet',
    companies: ['weber'],
  },
  {
    key: 'lunch-rz-sued',
    calendar: 'lena',
    title: {
      de: 'Mittagessen mit Andreas Wolf (Rechenzentrum Süd)',
      en: 'Lunch with Andreas Wolf (Rechenzentrum Süd)',
    },
    location: 'Gasthaus Wiedner Stube, Wiedner Hauptstraße 41, 1040 Wien',
    week: 1,
    weekday: 3,
    start: '12:00',
    end: '13:30',
    organizer: 'andreas.wolf@rechenzentrum-sued.example',
    response: 'tentative',
    companies: ['rzsued'],
  },
  {
    key: 'rz-sued-sla',
    calendar: 'lena',
    title: {
      de: 'Quartalsgespräch Rechenzentrum Süd – Hosting-SLA 2027',
      en: 'Quarterly review Rechenzentrum Süd – hosting SLA 2027',
    },
    description: {
      de: html([
        'Verfügbarkeit Q3/Q4 (99,97 %), Kapazitätsplanung 2027, zweites Rechenzentrum in Frankfurt für die Georedundanz.',
      ]),
      en: html([
        'Availability Q3/Q4 (99.97%), capacity planning 2027, second data centre in Frankfurt for geo-redundancy.',
      ]),
    },
    week: 1,
    weekday: 4,
    start: '10:00',
    end: '11:00',
    organizer: 'andreas.wolf@rechenzentrum-sued.example',
    attendees: ['max', 'kerstin.bauer@rechenzentrum-sued.example'],
    response: 'needs_action',
    conference: 'teams',
    companies: ['rzsued'],
  },
  {
    key: 'interview-design',
    calendar: 'lena',
    title: {
      de: 'Bewerbungsgespräch Product Designer – Raphael König',
      en: 'Interview Product Designer – Raphael König',
    },
    week: 1,
    weekday: 5,
    start: '11:00',
    end: '12:00',
    organizer: 'miriam',
    attendees: ['elif', 'r.koenig@bewerbung.example'],
    response: 'accepted',
    conference: 'meet',
  },
  // --- in two weeks ---------------------------------------------------------
  {
    key: 'hofmann-proposal',
    calendar: 'sales',
    title: {
      de: 'Angebotspräsentation Hofmann Maschinenbau',
      en: 'Proposal presentation Hofmann Maschinenbau',
    },
    week: 2,
    weekday: 1,
    start: '11:00',
    end: '12:30',
    organizer: 'sophie',
    attendees: [
      'ralf.hofmann@hofmann-maschinenbau.example',
      'julia.schreiber@hofmann-maschinenbau.example',
    ],
    response: 'accepted',
    conference: 'meet',
    companies: ['hofmann'],
  },
  {
    key: 'fair-setup',
    calendar: 'team',
    title: {
      de: 'Fachmesse Digital Service Wien – Standaufbau',
      en: 'Digital Service Vienna trade fair – booth setup',
    },
    location: 'Messegelände Wien, Halle C, Stand C-214',
    week: 2,
    weekday: 3,
    days: 1,
    organizer: 'katharina',
    attendees: ['sophie', 'jonas'],
    response: 'accepted',
  },
  {
    key: 'fair',
    calendar: 'team',
    title: {
      de: 'Fachmesse Digital Service Wien',
      en: 'Digital Service Vienna trade fair',
    },
    description: {
      de: html([
        'Stand C-214. Standdienst laut Plan im Dokument „Messeplanung“. Ziel: 40 qualifizierte Leads.',
      ]),
      en: html([
        'Booth C-214. Booth duty as planned in the “Trade fair planning” document. Goal: 40 qualified leads.',
      ]),
    },
    location: 'Messegelände Wien, Halle C, Stand C-214',
    week: 2,
    weekday: 4,
    days: 2,
    organizer: 'katharina',
    attendees: ['sophie', 'jonas', 'max'],
    response: 'accepted',
    transparency: 'transparent',
  },
  {
    key: 'board-q4',
    calendar: 'lena',
    title: {
      de: 'Beiratssitzung Q4 – Investor-Update',
      en: 'Advisory board Q4 – investor update',
    },
    description: {
      de: list('Tagesordnung', [
        'ARR und Netto-Umsatzbindung',
        'Expansion Deutschland 2027 (Büro München)',
        'Budget 2027 und Einstellungsplan',
      ]),
      en: list('Agenda', [
        'ARR and net revenue retention',
        'Expansion Germany 2027 (Munich office)',
        'Budget 2027 and hiring plan',
      ]),
    },
    week: 2,
    weekday: 5,
    start: '09:30',
    end: '11:30',
    organizer: 'lena',
    attendees: ['max', 'anna', 'k.lindqvist@northbeam.example'],
    conference: 'meet',
  },
  // --- in three weeks -------------------------------------------------------
  {
    key: 'donautal-signing',
    calendar: 'sales',
    title: {
      de: 'Vertragsunterzeichnung Donautal Logistik (geplant)',
      en: 'Contract signing Donautal Logistik (planned)',
    },
    location: 'Donautal Logistik AG, Hafenstraße 9, 93055 Regensburg',
    week: 3,
    weekday: 1,
    start: '15:00',
    end: '16:00',
    organizer: 'sophie',
    attendees: ['markus.ebner@donautal-logistik.example'],
    response: 'tentative',
    companies: ['donautal'],
  },
  {
    key: 'christmas-party',
    calendar: 'team',
    title: {
      de: 'Weihnachtsfeier Alpenblick – Heuriger in Grinzing',
      en: 'Alpenblick Christmas party – wine tavern in Grinzing',
    },
    description: {
      de: html(['Ab 18 Uhr, Tische sind reserviert. Plus-eins willkommen.']),
      en: html(['From 6 pm, tables are booked. Plus-ones welcome.']),
    },
    location: 'Heuriger Zum Weinberg, Cobenzlgasse 15, 1190 Wien',
    week: 3,
    weekday: 5,
    start: '18:00',
    end: '23:00',
    organizer: 'miriam',
    attendees: ['max', 'sophie', 'jonas', 'anna', 'lukas', 'katharina'],
    response: 'accepted',
  },
  {
    key: 'christmas-leave',
    calendar: 'lena',
    title: { de: 'Urlaub', en: 'Vacation' },
    week: 4,
    weekday: 3,
    days: 13,
    organizer: 'lena',
    eventType: 'out_of_office',
  },
];

/** Teammates' absences (team out-of-office chips). */
const TEAM_ABSENCES: {
  key: string;
  who: string;
  title: DemoText;
  week: number;
  weekday: number;
  days: number;
}[] = [
  {
    key: 'jonas-leave',
    who: 'jonas',
    title: { de: 'Urlaub', en: 'Vacation' },
    week: 1,
    weekday: 1,
    days: 3,
  },
  {
    key: 'tobias-training',
    who: 'tobias',
    title: { de: 'Fortbildung ITIL in Graz', en: 'ITIL training in Graz' },
    week: 0,
    weekday: 4,
    days: 2,
  },
  {
    key: 'katharina-leave',
    who: 'katharina',
    title: { de: 'Urlaub', en: 'Vacation' },
    week: 2,
    weekday: 1,
    days: 2,
  },
  {
    key: 'david-leave',
    who: 'david',
    title: { de: 'Urlaub', en: 'Vacation' },
    week: 3,
    weekday: 1,
    days: 5,
  },
  {
    key: 'anna-leave',
    who: 'anna',
    title: { de: 'Weihnachtsurlaub', en: 'Christmas vacation' },
    week: 4,
    weekday: 1,
    days: 9,
  },
  {
    key: 'lukas-off',
    who: 'lukas',
    title: { de: 'Zeitausgleich', en: 'Time off in lieu' },
    week: -1,
    weekday: 5,
    days: 1,
  },
  {
    key: 'elif-leave',
    who: 'elif',
    title: { de: 'Urlaub', en: 'Vacation' },
    week: 2,
    weekday: 4,
    days: 2,
  },
];

function attendeeRow(entry: Attendee): AttendeeRow {
  if (typeof entry === 'string') {
    return { email: address(entry), response: 'accepted' };
  }
  return {
    email: address(entry.who),
    response: entry.response ?? 'accepted',
    ...(entry.optional ? { optional: true } : {}),
    ...(entry.comment ? { comment: entry.comment } : {}),
  };
}

function conferenceOf(
  kind: SeedEvent['conference'],
  key: string,
  ctx: DemoSeedContext
): Pick<CalendarEventRow, 'conferenceUrl' | 'conferenceProvider'> {
  const code = ctx.ids.uuid(`calendar-conference:${key}`).replaceAll('-', '');
  if (kind === 'meet') {
    return {
      conferenceUrl: demoMeetingUrl(code.replace(/\d/g, '')),
      conferenceProvider: 'google_meet',
    };
  }
  if (kind === 'teams') {
    return {
      conferenceUrl: demoMeetingUrl(code.slice(12)),
      conferenceProvider: 'microsoft_teams',
    };
  }
  if (kind === 'macro') {
    return {
      conferenceUrl: `https://macro.com/app/meet/${code.slice(0, 20)}`,
      conferenceProvider: 'other',
    };
  }
  return { conferenceUrl: null, conferenceProvider: null };
}

export function seedCalendar(world: DemoWorld, ctx: DemoSeedContext): void {
  const viewer = ctx.people[0]!;
  const lenaId = viewer.userId;
  const monday = mondayOf(todayIn(ctx.now));
  const dayAt = (week: number, weekday: number): DayNumber =>
    addDays(monday, week * 7 + (weekday - 1));

  const calendars: CalendarRow[] = [
    {
      id: ctx.ids.uuid(CALENDAR_IDS.lena),
      ownerId: lenaId,
      name: viewer.name,
      color: '#4f6bed',
      customColor: null,
      provider: 'google',
      emailAddress: viewer.email,
      emailLinkKey: viewer.key,
      isPrimary: true,
      isSubscription: false,
      isWritable: true,
      contributesToAvailability: true,
      position: 0,
    },
    {
      id: ctx.ids.uuid(CALENDAR_IDS.sales),
      ownerId: lenaId,
      name: ctx.text({ de: 'Vertrieb DACH', en: 'Sales DACH' }),
      color: '#d9822b',
      customColor: null,
      provider: 'google',
      emailAddress: viewer.email,
      emailLinkKey: viewer.key,
      isPrimary: false,
      isSubscription: false,
      isWritable: true,
      contributesToAvailability: true,
      position: 1,
    },
    {
      id: ctx.ids.uuid(CALENDAR_IDS.team),
      ownerId: lenaId,
      name: ctx.text({ de: 'Alpenblick Team', en: 'Alpenblick team' }),
      color: '#2f9e6b',
      customColor: null,
      provider: 'google',
      emailAddress: viewer.email,
      emailLinkKey: viewer.key,
      isPrimary: false,
      isSubscription: false,
      isWritable: true,
      contributesToAvailability: false,
      position: 2,
    },
    {
      id: ctx.ids.uuid(CALENDAR_IDS.holidays),
      ownerId: lenaId,
      name: ctx.text({
        de: 'Feiertage in Österreich',
        en: 'Holidays in Austria',
      }),
      color: '#c2453d',
      customColor: null,
      provider: 'google',
      emailAddress: viewer.email,
      emailLinkKey: viewer.key,
      isPrimary: false,
      isSubscription: true,
      isWritable: false,
      contributesToAvailability: false,
      position: 3,
    },
  ];
  world.tables[CALENDAR_TABLES.calendars] = Object.fromEntries(
    calendars.map((row) => [row.id, row])
  );

  const events: Record<string, CalendarEventRow> = {};
  for (const seed of SEED_EVENTS) {
    const id = ctx.ids.uuid(`calendar-event:${seed.key}`);
    const startDay = dayAt(seed.week, seed.weekday);
    const timing: CalendarTiming = seed.days
      ? {
          allDay: true,
          startDay,
          endDay: addDays(startDay, seed.days),
          startTime: '00:00',
          endTime: '00:00',
          timeZone: DEMO_TIME_ZONE,
        }
      : {
          allDay: false,
          startDay,
          endDay: startDay,
          startTime: seed.start ?? '09:00',
          endTime: seed.end ?? '10:00',
          timeZone: DEMO_TIME_ZONE,
        };
    const organizerEmail = address(seed.organizer);
    const others = (seed.attendees ?? []).map(attendeeRow);
    const organizerIsViewer = organizerEmail === viewer.email;
    const listed: AttendeeRow[] =
      others.length || !organizerIsViewer
        ? [
            { email: organizerEmail, organizer: true, response: 'accepted' },
            ...(organizerIsViewer
              ? []
              : [
                  {
                    email: viewer.email,
                    response: seed.response ?? 'needs_action',
                  } satisfies AttendeeRow,
                ]),
            ...others.filter((entry) => entry.email !== viewer.email),
          ]
        : [];
    // Two keys that one person stands in for list that person once.
    const attendees = listed.filter(
      (entry, index) =>
        listed.findIndex((other) => other.email === entry.email) === index
    );
    const location =
      typeof seed.location === 'string'
        ? seed.location
        : seed.location
          ? ctx.text(seed.location)
          : null;
    const conference = conferenceOf(seed.conference, seed.key, ctx);
    const createdAt = ctx.at({ days: Math.min(-1, seed.week * 7 - 14) });
    events[id] = {
      id,
      calendarId: ctx.ids.uuid(CALENDAR_IDS[seed.calendar]),
      ownerId: lenaId,
      title: ctx.text(seed.title),
      description: seed.description ? ctx.text(seed.description) : null,
      location:
        location ??
        (seed.conference === 'teams'
          ? ctx.text({
              de: 'Microsoft Teams-Besprechung',
              en: 'Microsoft Teams meeting',
            })
          : null),
      timing,
      recurrence: seed.recurrence ?? [],
      attendees,
      organizerEmail,
      organizerName: null,
      creatorEmail: organizerEmail,
      ...conference,
      eventType: seed.eventType ?? 'default',
      status: 'confirmed',
      transparency:
        seed.transparency ??
        (seed.eventType === 'out_of_office' || !seed.days
          ? 'opaque'
          : 'transparent'),
      visibility: seed.visibility ?? 'default',
      guestPolicy: {
        canInviteOthers: seed.guestsCanInvite ?? true,
        canModify: false,
        canSeeOtherGuests: true,
      },
      reminders: defaultReminders(),
      readOnly: false,
      icalUid: `${id}@alpenblick.example`,
      sequence: 0,
      createdAt,
      updatedAt: createdAt,
      exceptions: {},
      ...(seed.companies
        ? {
            companyIds: seed.companies.map((key) =>
              ctx.ids.uuid(`company:${key}`)
            ),
          }
        : {}),
    };
  }

  // Teams skip their series on public holidays.
  const firstYear = Math.floor(dayAt(-10, 1) / 10_000);
  const holidays = new Set(
    [firstYear, firstYear + 1].flatMap((year) => holidayDays(year))
  );
  for (const event of Object.values(events)) {
    if (!event.recurrence.length) continue;
    for (let offset = -70; offset <= 70; offset++) {
      const day = addDays(monday, offset);
      if (holidays.has(day) && day >= event.timing.startDay) {
        event.exceptions[String(day)] = { cancelled: true };
      }
    }
  }

  // One moved and one cancelled jour fixe, as real series have.
  const jourFixe = events[ctx.ids.uuid('calendar-event:jour-fixe')];
  if (jourFixe) {
    const moved = dayAt(-3, 1);
    jourFixe.exceptions[String(moved)] = {
      timing: {
        ...jourFixe.timing,
        startDay: addDays(moved, 1),
        endDay: addDays(moved, 1),
        startTime: '08:30',
        endTime: '09:30',
      },
    };
    jourFixe.exceptions[String(dayAt(-5, 1))] = { cancelled: true };
  }
  world.tables[CALENDAR_TABLES.events] = events;

  const absences: Record<string, TeamOutOfOfficeRow> = {};
  for (const absence of TEAM_ABSENCES) {
    const id = ctx.ids.uuid(`calendar-ooo:${absence.key}`);
    const startDay = dayAt(absence.week, absence.weekday);
    absences[id] = {
      id,
      ownerId: macroUserId(address(absence.who)),
      title: ctx.text(absence.title),
      timing: {
        allDay: true,
        startDay,
        endDay: addDays(startDay, absence.days),
        startTime: '00:00',
        endTime: '00:00',
        timeZone: DEMO_TIME_ZONE,
      },
    };
  }
  world.tables[CALENDAR_TABLES.teamOutOfOffice] = absences;

  // Felix asks to join the go/no-go preparation.
  const request: JoinRequestRow = {
    id: ctx.ids.uuid('calendar-join-request:felix-go-no-go'),
    eventId: ctx.ids.uuid('calendar-event:go-no-go-prep'),
    requesterId: macroUserId(address('felix')),
    requesterEmail: address('felix'),
    status: 'pending',
    createdAt: ctx.at({ hours: -5 }),
  };
  world.tables[CALENDAR_TABLES.joinRequests] = { [request.id]: request };

  world.kv[CALENDAR_KV.weekAnchor] = monday;
  world.kv[CALENDAR_KV.teamSharing] = 'busy_only';
}
