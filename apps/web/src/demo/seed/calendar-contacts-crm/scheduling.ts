/**
 * Booking links. Lena's own: „Erstgespräch 30 min“, a product demo that
 * needs confirmation, a support slot from the Berlin support desk, a coffee
 * chat and a customer check-in draft. The team's: a round-robin demo over
 * three salespeople, a collective conversation with Lena and Jonas (every
 * day 10:30–22:00 Vienna time, so starts run until 21:00, and closed from
 * 24 December to 6 January), a collective project kick-off and an internal
 * interview link. Schedules in Vienna and Berlin keep the public holidays
 * of Austria and Germany (Berlin) as days off, except the conversation
 * hours, which are open every day outside the closure. Bookings: hand-written ones
 * over the last and the coming weeks (pending, cancelled, no-shows,
 * rescheduled), plus a quarter of history so Insights has real numbers.
 */
import type {
  AvailabilitySchedule,
  BookingAttendance,
  EventType,
} from '@app/features/scheduling/core/types';
import {
  CALENDAR_TABLES,
  type CalendarEventRow,
} from '../../handlers/calendar-contacts-crm/calendar/model';
import {
  holidayRegion,
  holidaysOf,
  withHolidays,
} from '../../handlers/calendar-contacts-crm/scheduling/holidays';
import {
  type BookingRow,
  bookingEventRow,
  bookingLocation,
  type ProfileRow,
  SCHEDULING_TABLES,
} from '../../handlers/calendar-contacts-crm/scheduling/model';
import {
  applyScheduleRule,
  isClosureDay,
  SCHEDULE_RULES_KV,
  type ScheduleRule,
  type ScheduleRules,
} from '../../handlers/calendar-contacts-crm/scheduling/schedule-rules';
import {
  addDays,
  type DayNumber,
  DEMO_TIME_ZONE,
  daysBetween,
  isoDate,
  minutesOf,
  mondayOf,
  timeOfMinutes,
  todayIn,
  weekdayOf,
} from '../../handlers/calendar-contacts-crm/shared/time';
import { hashString } from '../../runtime/timing';
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import type { DemoText } from '../world';
import { CALENDAR_IDS } from './calendar';
import { bookingHistory, type HistoryGuest } from './scheduling-history';

const BERLIN = 'Europe/Berlin';

const weekly = (windows: Record<number, [string, string][]>) =>
  [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    windows: (windows[day] ?? []).map(([start, end]) => ({ start, end })),
  }));

type EventKey =
  | 'intro'
  | 'demo'
  | 'support'
  | 'coffee'
  | 'teamDemo'
  | 'talk'
  | 'kickoff'
  | 'interview';

type BookingSeed = {
  key: string;
  type: EventKey;
  name: string;
  email: string;
  week: number;
  weekday: number;
  start: string;
  status: BookingRow['status'];
  attendance?: BookingAttendance;
  rescheduled?: number;
  answers?: Record<string, DemoText | string>;
  /** Team links: who took it (a person key); round robin has one host. */
  host?: string;
  guestTimeZone?: string;
};

const BOOKINGS: BookingSeed[] = [
  {
    key: 'thiessen',
    type: 'coffee',
    name: 'Ole Thiessen',
    email: 'ole.thiessen@elbe-kaeltetechnik.example',
    week: -4,
    weekday: 2,
    start: '08:30',
    status: 'confirmed',
    attendance: 'attended',
  },
  {
    key: 'netzer',
    type: 'coffee',
    name: 'Christoph Netzer',
    email: 'christoph.netzer@alpenrhein-seilbahn.example',
    week: -3,
    weekday: 5,
    start: '10:30',
    status: 'confirmed',
    attendance: 'guestNoShow',
  },
  {
    key: 'reinisch',
    type: 'intro',
    name: 'Herbert Reinisch',
    email: 'herbert.reinisch@murtal-elektro.example',
    week: -3,
    weekday: 3,
    start: '11:00',
    status: 'confirmed',
    attendance: 'attended',
    answers: {
      company: 'Murtal Elektro Service GmbH',
      topic: {
        de: 'Wartungsverträge und Prüfprotokolle digitalisieren',
        en: 'Digitising maintenance contracts and inspection reports',
      },
    },
  },
  {
    key: 'brandl',
    type: 'demo',
    name: 'Andrea Brandl',
    email: 'andrea.brandl@brandl-kuehltechnik.example',
    week: -2,
    weekday: 4,
    start: '10:00',
    status: 'confirmed',
    attendance: 'attended',
    rescheduled: 1,
    answers: { company: 'Kühltechnik Brandl GmbH', team: '48' },
  },
  {
    key: 'pirker',
    type: 'intro',
    name: 'DI Markus Pirker',
    email: 'markus.pirker@seenland-wasser.example',
    week: -2,
    weekday: 2,
    start: '14:30',
    status: 'confirmed',
    attendance: 'attended',
    answers: {
      company: 'Seenland Wasserversorgung GmbH',
      topic: {
        de: 'Instandhaltungsplanung für 2.300 km Leitungsnetz',
        en: 'Maintenance planning for a 2,300 km network',
      },
    },
  },
  {
    key: 'eberle',
    type: 'intro',
    name: 'Simon Eberle',
    email: 'simon.eberle@schwaben-solartechnik.example',
    week: -1,
    weekday: 2,
    start: '11:00',
    status: 'confirmed',
    attendance: 'attended',
    answers: {
      company: 'Schwaben Solartechnik GmbH',
      topic: {
        de: 'Montageplanung für 30 Monteure',
        en: 'Installation planning for 30 fitters',
      },
    },
  },
  {
    key: 'auer',
    type: 'intro',
    name: 'Wolfgang Auer',
    email: 'wolfgang.auer@auer-gebaeudetechnik.example',
    week: -1,
    weekday: 5,
    start: '11:00',
    status: 'cancelled',
    answers: {
      company: 'Gebäudetechnik Auer GmbH',
      topic: { de: 'Mobile Zeiterfassung', en: 'Mobile time tracking' },
    },
  },
  {
    key: 'gruber',
    type: 'support',
    name: 'Sabine Gruber',
    email: 'sabine.gruber@rheinland-aufzuege.example',
    week: -1,
    weekday: 3,
    start: '09:15',
    status: 'confirmed',
    attendance: 'attended',
    answers: {
      customer: 'AB-20417',
      issue: {
        de: 'Wartungsplan wird in der App nicht synchronisiert',
        en: 'Maintenance plan does not sync in the app',
      },
    },
  },
  {
    key: 'lindqvist',
    type: 'support',
    name: 'Erik Lindqvist',
    email: 'erik.lindqvist@ostsee-hafentechnik.example',
    week: -2,
    weekday: 1,
    start: '14:30',
    status: 'confirmed',
    attendance: 'hostNoShow',
    answers: {
      customer: 'AB-19822',
      issue: {
        de: 'Export der Prüfberichte als PDF',
        en: 'Exporting inspection reports as PDF',
      },
    },
  },
  {
    key: 'meier',
    type: 'demo',
    name: 'Lea Meier',
    email: 'lea.meier@hansa-facility.example',
    week: 0,
    weekday: 3,
    start: '14:00',
    status: 'confirmed',
    attendance: 'attended',
    answers: { company: 'Hansa Facility Services GmbH', team: '120' },
  },
  {
    key: 'schmidl',
    type: 'intro',
    name: 'Barbara Schmidl',
    email: 'barbara.schmidl@wachau-weinlogistik.example',
    week: 0,
    weekday: 4,
    start: '09:30',
    status: 'confirmed',
    attendance: 'unknown',
    answers: {
      company: 'Wachau Weinlogistik GmbH',
      topic: {
        de: 'Tourenplanung und Abholtermine',
        en: 'Route planning and pick-up slots',
      },
    },
  },
  {
    key: 'petersen',
    type: 'intro',
    name: 'Jan Petersen',
    email: 'jan.petersen@nordlicht-energie.example',
    week: 1,
    weekday: 1,
    start: '13:30',
    status: 'confirmed',
    answers: {
      company: 'Nordlicht Energie GmbH',
      topic: {
        de: 'Einsatzplanung für 60 Servicetechniker',
        en: 'Scheduling for 60 service technicians',
      },
    },
  },
  {
    key: 'koenig',
    type: 'support',
    name: 'Thomas König',
    email: 'thomas.koenig@spree-gebaeudeservice.example',
    week: 1,
    weekday: 2,
    start: '10:15',
    status: 'confirmed',
    answers: {
      customer: 'AB-21003',
      issue: {
        de: 'Neue Mitarbeitende im Kundenportal freischalten',
        en: 'Granting new staff access to the customer portal',
      },
    },
  },
  {
    key: 'hofer',
    type: 'demo',
    name: 'Johann Hofer',
    email: 'johann.hofer@innviertler-landmaschinen.example',
    week: 1,
    weekday: 4,
    start: '15:00',
    status: 'pending',
    answers: { company: 'Innviertler Landmaschinen KG', team: '12' },
  },
  {
    key: 'kraus',
    type: 'coffee',
    name: 'Natalie Kraus',
    email: 'natalie.kraus@pfeiffer-aufzugsservice.example',
    week: 1,
    weekday: 5,
    start: '10:30',
    status: 'confirmed',
  },
  {
    key: 'brunner',
    type: 'intro',
    name: 'Dr. Katrin Brunner',
    email: 'katrin.brunner@isartal-medtech.example',
    week: 2,
    weekday: 1,
    start: '14:00',
    status: 'confirmed',
    answers: {
      company: 'Isartal Medizintechnik Service GmbH',
      topic: {
        de: 'Prüfnachweise nach MPDG',
        en: 'Inspection records for medical devices',
      },
    },
  },
  {
    key: 'jensen',
    type: 'demo',
    name: 'Hauke Jensen',
    email: 'hauke.jensen@hansa-facility.example',
    week: 2,
    weekday: 1,
    start: '15:30',
    status: 'pending',
    answers: { company: 'Hansa Facility Services GmbH', team: '120' },
  },
  {
    key: 'walsh',
    type: 'demo',
    name: 'Oliver Walsh',
    email: 'oliver.walsh@thames-facilities.example',
    week: 2,
    weekday: 3,
    start: '10:00',
    status: 'pending',
    guestTimeZone: 'Europe/London',
    answers: { company: 'Thames Facilities Ltd', team: '35' },
  },
  {
    key: 'zach',
    type: 'coffee',
    name: 'Robert Zach',
    email: 'robert.zach@zach-consulting.example',
    week: 3,
    weekday: 2,
    start: '08:30',
    status: 'confirmed',
  },
  // The team's links.
  {
    key: 'rr-fuchs',
    type: 'teamDemo',
    host: 'jonas',
    name: 'Martina Fuchs',
    email: 'martina.fuchs@fuchs-heizungsbau.example',
    week: -3,
    weekday: 3,
    start: '09:30',
    status: 'cancelled',
    answers: { company: 'Fuchs Heizungsbau GmbH', team: '22' },
  },
  {
    key: 'rr-steiner',
    type: 'teamDemo',
    host: 'sophie',
    name: 'Paul Steiner',
    email: 'paul.steiner@steiner-brandschutz.example',
    week: -2,
    weekday: 2,
    start: '10:00',
    status: 'confirmed',
    attendance: 'attended',
    answers: { company: 'Steiner Brandschutz GmbH', team: '40' },
  },
  {
    key: 'rr-kogler',
    type: 'teamDemo',
    host: 'jonas',
    name: 'Eva Kogler',
    email: 'eva.kogler@kogler-reinigung.example',
    week: -1,
    weekday: 4,
    start: '14:00',
    status: 'confirmed',
    attendance: 'attended',
    answers: { company: 'Kogler Reinigung & Service', team: '75' },
  },
  {
    key: 'rr-haas',
    type: 'teamDemo',
    host: 'lena',
    name: 'Florian Haas',
    email: 'florian.haas@haas-sanitaer.example',
    week: -1,
    weekday: 1,
    start: '11:00',
    status: 'confirmed',
    attendance: 'guestNoShow',
    answers: { company: 'Haas Sanitär KG', team: '9' },
  },
  {
    key: 'rr-wagner',
    type: 'teamDemo',
    host: 'sophie',
    name: 'Claudia Wagner',
    email: 'claudia.wagner@bayern-klima.example',
    week: 0,
    weekday: 5,
    start: '09:00',
    status: 'confirmed',
    answers: { company: 'Bayern Klima Service GmbH', team: '64' },
  },
  {
    key: 'rr-ziegler',
    type: 'teamDemo',
    host: 'jonas',
    name: 'Michael Ziegler',
    email: 'michael.ziegler@ziegler-elektrotechnik.example',
    week: 1,
    weekday: 3,
    start: '13:00',
    status: 'confirmed',
    answers: { company: 'Ziegler Elektrotechnik GmbH', team: '18' },
  },
  {
    key: 'rr-baumann',
    type: 'teamDemo',
    host: 'lena',
    name: 'Ingrid Baumann',
    email: 'ingrid.baumann@baumann-gruenpflege.example',
    week: 1,
    weekday: 4,
    start: '10:00',
    status: 'confirmed',
    answers: { company: 'Baumann Grünpflege GmbH', team: '27' },
  },
  {
    key: 'rr-berger',
    type: 'teamDemo',
    host: 'sophie',
    name: 'Stefan Berger',
    email: 'stefan.berger@berger-dachtechnik.example',
    week: 2,
    weekday: 2,
    start: '15:00',
    status: 'confirmed',
    answers: { company: 'Berger Dachtechnik GmbH', team: '31' },
  },
  {
    key: 'kick-donautal',
    type: 'kickoff',
    name: 'Petra Ebner',
    email: 'petra.ebner@donautal-logistik.example',
    week: 1,
    weekday: 3,
    start: '14:00',
    status: 'confirmed',
    answers: {
      company: 'Donautal Logistik GmbH',
      goals: {
        de: 'Rollout Einsatzplanung an drei Standorten bis März',
        en: 'Roll out scheduling at three sites by March',
      },
    },
  },
  {
    key: 'talk-lindner',
    type: 'talk',
    name: 'Stefan Lindner',
    email: 'stefan.lindner@donautal-logistik.example',
    // After Jonas's leave early that week.
    week: 1,
    weekday: 4,
    start: '18:30',
    status: 'confirmed',
    guestTimeZone: BERLIN,
    answers: {
      'company-topic': {
        de: 'Donautal Logistik AG – Telematik-Schnittstelle',
        en: 'Donautal Logistik AG – telematics interface',
      },
    },
  },
  {
    key: 'kick-feldkirch',
    type: 'kickoff',
    name: 'Martin Fink',
    email: 'martin.fink@feldkirch-energie.example',
    week: -2,
    weekday: 5,
    start: '09:00',
    status: 'confirmed',
    attendance: 'attended',
    answers: {
      company: 'Stadtwerke Feldkirch',
      goals: {
        de: 'Wartungsplanung für 1.200 Anlagen migrieren',
        en: 'Migrate maintenance planning for 1,200 assets',
      },
    },
  },
  {
    key: 'iv-yilmaz',
    type: 'interview',
    name: 'Deniz Yılmaz',
    email: 'deniz.yilmaz@mail.example',
    week: -1,
    weekday: 2,
    start: '15:00',
    status: 'confirmed',
    attendance: 'attended',
    guestTimeZone: BERLIN,
    answers: {
      position: {
        de: 'Senior Product Designer',
        en: 'Senior Product Designer',
      },
    },
  },
  {
    key: 'iv-novak',
    type: 'interview',
    name: 'Jana Nováková',
    email: 'jana.novakova@mail.example',
    week: 0,
    weekday: 3,
    start: '10:00',
    status: 'cancelled',
    guestTimeZone: 'Europe/Prague',
    answers: {
      position: { de: 'Frontend-Entwicklerin', en: 'Frontend developer' },
    },
  },
  {
    key: 'iv-schulz',
    type: 'interview',
    name: 'Malte Schulz',
    email: 'malte.schulz@mail.example',
    week: 1,
    weekday: 3,
    start: '10:00',
    status: 'confirmed',
    guestTimeZone: BERLIN,
    answers: {
      position: { de: 'Produktmanager Mobile', en: 'Product Manager Mobile' },
      portfolio: 'https://portfolio.example/malte',
    },
  },
  {
    key: 'iv-weber',
    type: 'interview',
    name: 'Lisa Weber',
    email: 'lisa.weber@mail.example',
    week: 2,
    weekday: 4,
    start: '14:00',
    status: 'confirmed',
    guestTimeZone: BERLIN,
    answers: {
      position: {
        de: 'Senior Product Designer',
        en: 'Senior Product Designer',
      },
    },
  },
];

export const SCHEDULING_KEYS = {
  lenaProfile: 'scheduling-profile:lena',
  teamProfile: 'scheduling-profile:team',
} as const;

/** The next working day on or after `day` that is not a holiday where the schedule is. */
function workday(day: DayNumber, timeZone: string): DayNumber {
  const region = holidayRegion(timeZone);
  let next = day;
  for (let step = 0; step < 14; step++) {
    const weekday = weekdayOf(next);
    const holiday =
      region && holidaysOf(region, Math.floor(next / 10_000)).includes(next);
    if (weekday >= 1 && weekday <= 5 && !holiday) return next;
    next = addDays(next, 1);
  }
  return day;
}

export function seedScheduling(world: DemoWorld, ctx: DemoSeedContext): void {
  const viewer = ctx.people[0]!;
  const person = (key: string) =>
    ctx.people.find((entry) => entry.key === key)!;
  const sophie = person('sophie');
  const jonas = person('jonas');
  const lukas = person('lukas');
  const elif = person('elif');
  const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
  const today = todayIn(ctx.now);
  const monday = mondayOf(today);
  const holidaysFrom = addDays(monday, -7);
  const dayAt = (week: number, weekday: number): DayNumber =>
    addDays(monday, week * 7 + (weekday - 1));

  const workingHours: AvailabilitySchedule = withHolidays(
    {
      id: ctx.ids.uuid('scheduling-schedule:working-hours'),
      name: ctx.text({ de: 'Arbeitszeiten Wien', en: 'Working hours Vienna' }),
      timeZone: DEMO_TIME_ZONE,
      weekly: weekly({
        1: [
          ['09:00', '12:00'],
          ['13:00', '17:00'],
        ],
        2: [
          ['09:00', '12:00'],
          ['13:00', '17:00'],
        ],
        3: [
          ['09:00', '12:00'],
          ['13:00', '17:00'],
        ],
        4: [
          ['09:00', '12:00'],
          ['13:00', '17:00'],
        ],
        5: [['09:00', '13:00']],
      }),
      overrides: [
        // A trade fair: mornings only.
        {
          date: isoDate(workday(dayAt(1, 2), DEMO_TIME_ZONE)),
          windows: [{ start: '08:00', end: '11:00' }],
        },
        // Two days off.
        { date: isoDate(dayAt(2, 4)), windows: [] },
        { date: isoDate(dayAt(2, 5)), windows: [] },
      ],
    },
    holidaysFrom
  );
  const shortSlots: AvailabilitySchedule = withHolidays(
    {
      id: ctx.ids.uuid('scheduling-schedule:short-slots'),
      name: ctx.text({
        de: 'Kurztermine (Di, Do, Fr)',
        en: 'Short slots (Tue, Thu, Fri)',
      }),
      timeZone: DEMO_TIME_ZONE,
      weekly: weekly({
        2: [['08:00', '09:30']],
        4: [['16:30', '17:30']],
        5: [['10:30', '12:00']],
      }),
      overrides: [],
    },
    holidaysFrom
  );
  const supportDesk: AvailabilitySchedule = withHolidays(
    {
      id: ctx.ids.uuid('scheduling-schedule:support-berlin'),
      name: ctx.text({
        de: 'Support-Sprechstunde Berlin',
        en: 'Support desk Berlin',
      }),
      timeZone: BERLIN,
      weekly: weekly({
        1: [
          ['09:00', '12:00'],
          ['14:00', '16:00'],
        ],
        2: [
          ['09:00', '12:00'],
          ['14:00', '16:00'],
        ],
        3: [
          ['09:00', '12:00'],
          ['14:00', '16:00'],
        ],
        4: [
          ['09:00', '12:00'],
          ['14:00', '16:00'],
        ],
        5: [['09:00', '12:00']],
      }),
      overrides: [],
    },
    holidaysFrom
  );

  const questions = {
    company: {
      id: 'company',
      label: ctx.text({ de: 'Unternehmen', en: 'Company' }),
      required: true,
    },
    topic: {
      id: 'topic',
      label: ctx.text({
        de: 'Worum geht es?',
        en: 'What would you like to discuss?',
      }),
      required: false,
    },
    team: {
      id: 'team',
      label: ctx.text({
        de: 'Wie viele Mitarbeitende planen Sie ein?',
        en: 'How many people will you schedule?',
      }),
      required: true,
    },
    customer: {
      id: 'customer',
      label: ctx.text({ de: 'Kundennummer', en: 'Customer number' }),
      required: true,
    },
    issue: {
      id: 'issue',
      label: ctx.text({
        de: 'Kurze Beschreibung des Anliegens',
        en: 'Short description of the issue',
      }),
      required: true,
    },
    goals: {
      id: 'goals',
      label: ctx.text({ de: 'Ziele des Projekts', en: 'Project goals' }),
      required: false,
    },
    position: {
      id: 'position',
      label: ctx.text({
        de: 'Für welche Stelle bewerben Sie sich?',
        en: 'Which role are you applying for?',
      }),
      required: true,
    },
    portfolio: {
      id: 'portfolio',
      label: ctx.text({
        de: 'Link zu Portfolio oder Lebenslauf',
        en: 'Link to portfolio or CV',
      }),
      required: false,
    },
  };

  const base = {
    beforeMinutes: 0,
    afterMinutes: 10,
    noticeMinutes: 240,
    horizonDays: 45,
    intervalMinutes: 30,
    dailyLimit: null,
    emailLinkId: null,
  } satisfies Partial<EventType>;

  const intro: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:intro'),
    title: ctx.text({ de: 'Erstgespräch 30 min', en: 'Intro call 30 min' }),
    slug: ctx.text({ de: 'erstgespraech', en: 'intro-call' }),
    description: ctx.text({
      de: 'Lernen wir uns kennen: Sie erzählen von Ihren Abläufen im Außendienst, ich zeige Ihnen, wo Alpenblick Cloud hilft. Unverbindlich und kostenlos.',
      en: 'Let’s get to know each other: you tell me about your field service, I show you where Alpenblick Cloud helps. No strings attached.',
    }),
    durationMinutes: 30,
    location: '',
    macroCall: false,
    googleMeet: true,
    enabled: true,
    scheduleId: workingHours.id,
    mode: 'individual',
    hosts: [viewer.userId],
    requiresConfirmation: false,
    questions: [questions.company, questions.topic],
    beforeMinutes: 5,
  };
  const demo: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:demo'),
    title: ctx.text({ de: 'Produktdemo 45 min', en: 'Product demo 45 min' }),
    slug: ctx.text({ de: 'produktdemo', en: 'product-demo' }),
    description: ctx.text({
      de: 'Live-Demo von Alpenblick Cloud mit Ihren Anforderungen: Einsatzplanung, Wartung, Kundenportal. Wir bestätigen den Termin innerhalb eines Werktags.',
      en: 'A live demo of Alpenblick Cloud around your requirements: scheduling, maintenance, customer portal. We confirm the slot within one business day.',
    }),
    durationMinutes: 45,
    location: '',
    macroCall: true,
    googleMeet: false,
    enabled: true,
    scheduleId: workingHours.id,
    mode: 'individual',
    hosts: [viewer.userId],
    requiresConfirmation: true,
    questions: [questions.company, questions.team],
    noticeMinutes: 1440,
    horizonDays: 60,
    afterMinutes: 15,
    dailyLimit: 3,
  };
  const support: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:support'),
    title: ctx.text({
      de: 'Support-Termin 15 min',
      en: 'Support session 15 min',
    }),
    slug: ctx.text({ de: 'support-termin', en: 'support-session' }),
    description: ctx.text({
      de: 'Für Kundinnen und Kunden mit laufendem Vertrag: Wir schauen uns Ihr Anliegen gemeinsam am Bildschirm an. Sprechstunde aus Berlin, an deutschen Feiertagen geschlossen.',
      en: 'For customers with an active contract: we look at your issue together on screen. Run from Berlin, closed on German public holidays.',
    }),
    durationMinutes: 15,
    location: '',
    macroCall: true,
    googleMeet: false,
    enabled: true,
    scheduleId: supportDesk.id,
    mode: 'individual',
    hosts: [viewer.userId],
    requiresConfirmation: false,
    questions: [questions.customer, questions.issue],
    intervalMinutes: 15,
    afterMinutes: 5,
    noticeMinutes: 60,
    horizonDays: 14,
    dailyLimit: 8,
  };
  const coffee: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:coffee'),
    title: ctx.text({ de: 'Kaffee-Chat 15 min', en: 'Coffee chat 15 min' }),
    slug: ctx.text({ de: 'kaffee-chat', en: 'coffee-chat' }),
    description: ctx.text({
      de: 'Kurzer Austausch für Partner, Bewerberinnen und Netzwerkkontakte.',
      en: 'A short chat for partners, candidates and network contacts.',
    }),
    durationMinutes: 15,
    location: '',
    macroCall: false,
    googleMeet: true,
    enabled: true,
    scheduleId: shortSlots.id,
    mode: 'individual',
    hosts: [viewer.userId],
    requiresConfirmation: false,
    questions: [],
    intervalMinutes: 15,
    afterMinutes: 0,
  };
  const checkIn: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:check-in'),
    title: ctx.text({
      de: 'Kunden-Check-in 30 min',
      en: 'Customer check-in 30 min',
    }),
    slug: ctx.text({ de: 'kunden-check-in', en: 'customer-check-in' }),
    description: ctx.text({
      de: 'Für Bestandskunden: Fragen, Wünsche, nächste Schritte.',
      en: 'For existing customers: questions, wishes, next steps.',
    }),
    durationMinutes: 30,
    location: ctx.text({ de: 'Telefon', en: 'Phone' }),
    macroCall: false,
    googleMeet: false,
    enabled: false,
    scheduleId: workingHours.id,
    mode: 'individual',
    hosts: [viewer.userId],
    requiresConfirmation: false,
    questions: [questions.company],
  };

  const lenaProfile: ProfileRow = {
    id: ctx.ids.uuid(SCHEDULING_KEYS.lenaProfile),
    owner: viewer.userId,
    name: `${viewer.name} – Alpenblick Software GmbH`,
    description: ctx.text({
      de: 'Geschäftsführerin. Buchen Sie direkt einen Termin – die Einladung kommt sofort per E-Mail.',
      en: 'Managing Director. Book a slot directly – the invitation arrives by email right away.',
    }),
    schedules: [workingHours, shortSlots, supportDesk],
    defaultScheduleId: workingHours.id,
    eventTypes: [intro, demo, support, coffee, checkIn],
    revision: 7,
  };

  const teamSchedule: AvailabilitySchedule = {
    ...workingHours,
    id: ctx.ids.uuid('scheduling-schedule:team-hours'),
    name: ctx.text({ de: 'Vertriebszeiten DACH', en: 'Sales hours DACH' }),
    overrides: workingHours.overrides.filter(
      (override) => override.windows.length === 0
    ),
  };
  // Every day 10:30–22:00, so a 60-minute conversation starts by 21:00; no
  // holidays, but closed over Christmas and New Year.
  const talkRule: ScheduleRule = {
    closures: [{ from: '12-24', to: '01-06' }],
    holidays: false,
    closureDates: [],
  };
  const talkSchedule = applyScheduleRule(
    {
      id: ctx.ids.uuid('scheduling-schedule:talk-hours'),
      name: ctx.text({
        de: 'Gesprächszeiten Wien',
        en: 'Meeting hours Vienna',
      }),
      timeZone: DEMO_TIME_ZONE,
      weekly: weekly(
        Object.fromEntries(
          [0, 1, 2, 3, 4, 5, 6].map((day) => [day, [['10:30', '22:00']]])
        ) as Record<number, [string, string][]>
      ),
      overrides: [],
    } satisfies AvailabilitySchedule,
    talkRule,
    holidaysFrom
  );
  const interviewHours: AvailabilitySchedule = withHolidays(
    {
      id: ctx.ids.uuid('scheduling-schedule:interviews-berlin'),
      name: ctx.text({
        de: 'Interviewzeiten Berlin',
        en: 'Interview hours Berlin',
      }),
      timeZone: BERLIN,
      weekly: weekly({
        2: [
          ['10:00', '12:00'],
          ['14:00', '17:00'],
        ],
        3: [
          ['10:00', '12:00'],
          ['14:00', '17:00'],
        ],
        4: [
          ['10:00', '12:00'],
          ['14:00', '17:00'],
        ],
      }),
      overrides: [],
    },
    holidaysFrom
  );
  const teamDemo: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:team-demo'),
    title: ctx.text({
      de: 'Produktdemo mit dem Vertriebsteam',
      en: 'Product demo with the sales team',
    }),
    slug: ctx.text({ de: 'vertrieb-demo', en: 'sales-demo' }),
    description: ctx.text({
      de: 'Die nächste freie Person aus dem Vertrieb DACH zeigt Ihnen Alpenblick Cloud – Termine werden reihum verteilt.',
      en: 'The next available person from Sales DACH shows you Alpenblick Cloud – meetings are shared out in turn.',
    }),
    durationMinutes: 45,
    location: '',
    macroCall: true,
    googleMeet: false,
    enabled: true,
    scheduleId: teamSchedule.id,
    mode: 'roundRobin',
    hosts: [sophie.userId, jonas.userId, viewer.userId],
    requiresConfirmation: false,
    questions: [questions.company, questions.team],
    afterMinutes: 15,
  };
  const talk: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:talk'),
    title: ctx.text({
      de: 'Gespräch mit Lena und Jonas',
      en: 'Meeting with Lena and Jonas',
    }),
    slug: ctx.text({ de: 'lena-und-jonas', en: 'lena-and-jonas' }),
    description: ctx.text({
      de: 'Eine Stunde mit Lena Hofer (Vertrieb) und Jonas Berger (Customer Success) im Macro Call – auch abends. Beide sind dabei, Sie bekommen die Bestätigung sofort.',
      en: 'An hour with Lena Hofer (sales) and Jonas Berger (customer success) in a Macro Call – evenings too. Both join, and you get the confirmation right away.',
    }),
    durationMinutes: 60,
    location: '',
    macroCall: true,
    googleMeet: false,
    enabled: true,
    scheduleId: talkSchedule.schedule.id,
    mode: 'collective',
    hosts: [viewer.userId, jonas.userId],
    requiresConfirmation: false,
    questions: [
      {
        id: 'company-topic',
        label: ctx.text({ de: 'Firma / Thema', en: 'Company / topic' }),
        required: true,
      },
    ],
    beforeMinutes: 15,
    afterMinutes: 15,
    noticeMinutes: 1440,
    horizonDays: 60,
    intervalMinutes: 30,
    dailyLimit: 5,
  };
  const kickoff: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:kickoff'),
    title: ctx.text({
      de: 'Projekt-Kick-off 60 min',
      en: 'Project kick-off 60 min',
    }),
    slug: ctx.text({ de: 'projekt-kickoff', en: 'project-kickoff' }),
    description: ctx.text({
      de: 'Gemeinsamer Start mit Vertrieb, Customer Success und Geschäftsführung: Ziele, Zeitplan, Ansprechpersonen. Alle drei sind dabei.',
      en: 'A joint start with sales, customer success and management: goals, timeline, contacts. All three join.',
    }),
    durationMinutes: 60,
    location: '',
    macroCall: true,
    googleMeet: false,
    enabled: true,
    scheduleId: teamSchedule.id,
    mode: 'collective',
    hosts: [sophie.userId, jonas.userId, viewer.userId],
    requiresConfirmation: false,
    questions: [questions.company, questions.goals],
    beforeMinutes: 10,
    afterMinutes: 10,
    noticeMinutes: 2880,
    horizonDays: 60,
    intervalMinutes: 60,
    dailyLimit: 1,
  };
  const interview: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:interview'),
    title: ctx.text({
      de: 'Bewerbungsgespräch Produkt & Design (intern)',
      en: 'Interview product & design (internal)',
    }),
    slug: ctx.text({
      de: 'interview-produkt-design',
      en: 'interview-product-design',
    }),
    description: ctx.text({
      de: 'Nur für eingeladene Kandidatinnen und Kandidaten: 45 Minuten mit Produktmanagement, UX-Design und Geschäftsführung.',
      en: 'For invited candidates only: 45 minutes with product management, UX design and management.',
    }),
    durationMinutes: 45,
    location: '',
    macroCall: true,
    googleMeet: false,
    enabled: true,
    scheduleId: interviewHours.id,
    mode: 'collective',
    hosts: [lukas.userId, elif.userId, viewer.userId],
    requiresConfirmation: false,
    questions: [questions.position, questions.portfolio],
    beforeMinutes: 15,
    afterMinutes: 15,
    noticeMinutes: 1440,
    horizonDays: 30,
    intervalMinutes: 60,
    dailyLimit: 2,
  };
  const teamProfile: ProfileRow = {
    id: ctx.ids.uuid(SCHEDULING_KEYS.teamProfile),
    owner: `team:${teamId}`,
    name: ctx.team.name,
    description: ctx.text({
      de: 'Termine mit dem Team von Alpenblick Software: Vertrieb, Projektstart und Bewerbungsgespräche.',
      en: 'Meetings with the Alpenblick Software team: sales, project start and interviews.',
    }),
    schedules: [teamSchedule, talkSchedule.schedule, interviewHours],
    defaultScheduleId: teamSchedule.id,
    eventTypes: [teamDemo, talk, kickoff, interview],
    revision: 4,
  };
  world.tables[SCHEDULING_TABLES.profiles] = {
    [lenaProfile.id]: lenaProfile,
    [teamProfile.id]: teamProfile,
  };
  world.kv[SCHEDULE_RULES_KV] = {
    [talkSchedule.schedule.id]: talkSchedule.rule,
  } satisfies ScheduleRules;

  const types: Record<
    EventKey,
    { eventType: EventType; profile: ProfileRow; zone: string }
  > = {
    intro: {
      eventType: intro,
      profile: lenaProfile,
      zone: workingHours.timeZone,
    },
    demo: {
      eventType: demo,
      profile: lenaProfile,
      zone: workingHours.timeZone,
    },
    support: {
      eventType: support,
      profile: lenaProfile,
      zone: supportDesk.timeZone,
    },
    coffee: {
      eventType: coffee,
      profile: lenaProfile,
      zone: shortSlots.timeZone,
    },
    teamDemo: {
      eventType: teamDemo,
      profile: teamProfile,
      zone: teamSchedule.timeZone,
    },
    talk: {
      eventType: talk,
      profile: teamProfile,
      zone: talkSchedule.schedule.timeZone,
    },
    kickoff: {
      eventType: kickoff,
      profile: teamProfile,
      zone: teamSchedule.timeZone,
    },
    interview: {
      eventType: interview,
      profile: teamProfile,
      zone: interviewHours.timeZone,
    },
  };
  const bookings: Record<string, BookingRow> = {};
  const answersOf = (answers: Record<string, DemoText | string> | undefined) =>
    Object.fromEntries(
      Object.entries(answers ?? {}).map(([key, value]) => [
        key,
        typeof value === 'string' ? value : ctx.text(value),
      ])
    );
  const addBooking = (
    seed: Omit<BookingSeed, 'week' | 'weekday'> & { day: DayNumber }
  ) => {
    const { eventType, profile, zone } = types[seed.type];
    const id = ctx.ids.uuid(`booking:${seed.key}`);
    const hosts =
      eventType.mode === 'roundRobin'
        ? [person(seed.host ?? 'lena').userId]
        : eventType.hosts;
    const germanGuest =
      /hansa|nordlicht|elbe|schwaben|isartal|pfeiffer|rheinland|ostsee|spree|bayern/.test(
        seed.email
      );
    const createdDays = Math.min(-1, daysBetween(today, seed.day) - 6);
    bookings[id] = {
      id,
      profileId: profile.id,
      eventTypeId: eventType.id,
      title: eventType.title,
      name: seed.name,
      email: seed.email,
      day: seed.day,
      start: seed.start,
      end: timeOfMinutes(minutesOf(seed.start) + eventType.durationMinutes),
      timeZone: zone,
      guestTimeZone:
        seed.guestTimeZone ?? (germanGuest ? BERLIN : DEMO_TIME_ZONE),
      hosts,
      status: seed.status,
      attendance: seed.attendance ?? 'unknown',
      rescheduleCount: seed.rescheduled ?? 0,
      rescheduledAt: seed.rescheduled
        ? ctx.at({ days: createdDays + 2 })
        : null,
      location: bookingLocation(eventType, id),
      answers: answersOf(seed.answers),
      questionLabels: Object.fromEntries(
        eventType.questions.map((question) => [question.id, question.label])
      ),
      token: ctx.ids.uuid(`booking-token:${seed.key}`),
      // Jan Petersen's call is on the calendar already (calendar seed).
      calendarEventId:
        seed.key === 'petersen'
          ? ctx.ids.uuid('calendar-event:nordlicht-intro')
          : null,
      createdAt: ctx.at({ days: createdDays }),
    };
    return bookings[id]!;
  };

  const handWritten = new Set<string>();
  const handWrittenIds = new Set<string>();
  for (const seed of BOOKINGS) {
    const { zone } = types[seed.type];
    let day = dayAt(seed.week, seed.weekday);
    // Coming bookings never fall on a holiday or weekend where the schedule
    // is, nor into a closure.
    if (day >= today) day = workday(day, zone);
    if (seed.type === 'talk')
      while (isClosureDay(talkRule.closures, day)) day = addDays(day, 7);
    handWrittenIds.add(addBooking({ ...seed, day }).id);
    if (types[seed.type].profile === lenaProfile) {
      handWritten.add(`${seed.week}:${seed.weekday}:${seed.start}`);
    }
  }

  // A quarter of history before (and around) the hand-written bookings, up
  // to yesterday, so the last seven days are never nearly empty.
  const guests: HistoryGuest[] = ctx.companies.flatMap((company) =>
    company.contacts.map((contact) => ({
      name: contact.name,
      email: contact.email,
      company: company.name,
    }))
  );
  const historyAnswers = (
    key: EventKey,
    guest: HistoryGuest,
    seed: string
  ): BookingSeed['answers'] => {
    if (key === 'support')
      return {
        customer: `AB-${18000 + (hashString(seed) % 3000)}`,
        issue: {
          de: 'Frage zur Einsatzplanung',
          en: 'Question about scheduling',
        },
      };
    if (key === 'coffee') return {};
    if (key === 'demo' || key === 'teamDemo')
      return {
        company: guest.company,
        team: String(8 + (hashString(seed) % 140)),
      };
    return { company: guest.company };
  };
  const history = [
    ...bookingHistory({
      prefix: 'lena',
      weeks: 12,
      perWeek: [4, 7],
      types: [
        { key: 'intro', durationMinutes: 30, weight: 45 },
        { key: 'demo', durationMinutes: 45, weight: 25 },
        { key: 'support', durationMinutes: 15, weight: 22 },
        { key: 'coffee', durationMinutes: 15, weight: 8 },
      ],
      guests,
      taken: handWritten,
      currentWeek: true,
    }),
    ...bookingHistory({
      prefix: 'team',
      weeks: 12,
      perWeek: [2, 4],
      types: [{ key: 'teamDemo', durationMinutes: 45, weight: 1 }],
      guests,
      currentWeek: true,
    }),
  ];
  const teamHosts = ['sophie', 'jonas', 'lena'];
  for (const entry of history) {
    const key = entry.type as EventKey;
    const day = dayAt(entry.week, entry.weekday);
    if (day >= today || workday(day, types[key].zone) !== day) continue;
    addBooking({
      key: `history:${entry.key}`,
      type: key,
      name: entry.guest.name,
      email: entry.guest.email,
      day,
      start: entry.start,
      status: entry.status,
      attendance: entry.attendance,
      rescheduled: entry.rescheduled,
      answers: historyAnswers(key, entry.guest, entry.key),
      host: teamHosts[hashString(entry.key) % teamHosts.length],
    });
  }
  world.tables[SCHEDULING_TABLES.bookings] = bookings;

  // Hand-written bookings with Lena as a host sit on her calendar, as the
  // service puts them there; the history stays in the booking list.
  world.tables[CALENDAR_TABLES.events] ??= {};
  const events = world.tables[CALENDAR_TABLES.events] as Record<
    string,
    CalendarEventRow
  >;
  const calendarId = ctx.ids.uuid(CALENDAR_IDS.lena);
  for (const row of Object.values(bookings)) {
    if (row.calendarEventId || row.status === 'cancelled') continue;
    if (!row.hosts.includes(viewer.userId)) continue;
    if (!handWrittenIds.has(row.id)) continue;
    const id = ctx.ids.uuid(`calendar-event:booking:${row.id}`);
    events[id] = bookingEventRow(row, {
      id,
      calendarId,
      host: { userId: viewer.userId, email: viewer.email, name: viewer.name },
      now: row.createdAt,
    });
    row.calendarEventId = id;
  }
}
