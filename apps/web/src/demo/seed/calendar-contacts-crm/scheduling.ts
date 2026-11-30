/**
 * Lena's booking links („Erstgespräch 30 min“, a product demo that needs
 * confirmation, a coffee chat, a customer check-in draft), the team's
 * round-robin demo link, the working-hours schedules and two dozen
 * bookings over the last and the coming weeks.
 */
import type {
  AvailabilitySchedule,
  BookingAttendance,
  EventType,
} from '@app/features/scheduling/core/types';
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import type { DemoText } from '../world';
import {
  CALENDAR_TABLES,
  type CalendarEventRow,
} from '../../handlers/calendar-contacts-crm/calendar/model';
import {
  bookingEventRow,
  type BookingRow,
  type ProfileRow,
  SCHEDULING_TABLES,
} from '../../handlers/calendar-contacts-crm/scheduling/model';
import { CALENDAR_IDS } from './calendar';
import {
  addDays,
  type DayNumber,
  DEMO_TIME_ZONE,
  isoDate,
  minutesOf,
  mondayOf,
  timeOfMinutes,
  todayIn,
} from '../../handlers/calendar-contacts-crm/shared/time';

const weekly = (windows: Record<number, [string, string][]>) =>
  [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    windows: (windows[day] ?? []).map(([start, end]) => ({ start, end })),
  }));

type BookingSeed = {
  key: string;
  type: 'intro' | 'demo' | 'coffee';
  name: string;
  email: string;
  week: number;
  weekday: number;
  start: string;
  status: BookingRow['status'];
  attendance?: BookingAttendance;
  rescheduled?: number;
  answers?: Record<string, DemoText | string>;
};

const BOOKINGS: BookingSeed[] = [
  { key: 'thiessen', type: 'coffee', name: 'Ole Thiessen', email: 'ole.thiessen@elbe-kaeltetechnik.example', week: -4, weekday: 2, start: '08:30', status: 'confirmed', attendance: 'attended' },
  { key: 'netzer', type: 'coffee', name: 'Christoph Netzer', email: 'christoph.netzer@alpenrhein-seilbahn.example', week: -3, weekday: 5, start: '10:30', status: 'confirmed', attendance: 'guestNoShow' },
  { key: 'reinisch', type: 'intro', name: 'Herbert Reinisch', email: 'herbert.reinisch@murtal-elektro.example', week: -3, weekday: 3, start: '11:00', status: 'confirmed', attendance: 'attended', answers: { company: 'Murtal Elektro Service GmbH', topic: { de: 'Wartungsverträge und Prüfprotokolle digitalisieren', en: 'Digitising maintenance contracts and inspection reports' } } },
  { key: 'brandl', type: 'demo', name: 'Andrea Brandl', email: 'andrea.brandl@brandl-kuehltechnik.example', week: -2, weekday: 4, start: '10:00', status: 'confirmed', attendance: 'attended', rescheduled: 1, answers: { company: 'Kühltechnik Brandl GmbH', team: '48' } },
  { key: 'pirker', type: 'intro', name: 'DI Markus Pirker', email: 'markus.pirker@seenland-wasser.example', week: -2, weekday: 2, start: '14:30', status: 'confirmed', attendance: 'attended', answers: { company: 'Seenland Wasserversorgung GmbH', topic: { de: 'Instandhaltungsplanung für 2.300 km Leitungsnetz', en: 'Maintenance planning for a 2,300 km network' } } },
  { key: 'eberle', type: 'intro', name: 'Simon Eberle', email: 'simon.eberle@schwaben-solartechnik.example', week: -1, weekday: 2, start: '11:00', status: 'confirmed', attendance: 'attended', answers: { company: 'Schwaben Solartechnik GmbH', topic: { de: 'Montageplanung für 30 Monteure', en: 'Installation planning for 30 fitters' } } },
  { key: 'auer', type: 'intro', name: 'Wolfgang Auer', email: 'wolfgang.auer@auer-gebaeudetechnik.example', week: -1, weekday: 5, start: '11:00', status: 'cancelled', answers: { company: 'Gebäudetechnik Auer GmbH', topic: { de: 'Mobile Zeiterfassung', en: 'Mobile time tracking' } } },
  { key: 'meier', type: 'demo', name: 'Lea Meier', email: 'lea.meier@hansa-facility.example', week: 0, weekday: 3, start: '14:00', status: 'confirmed', attendance: 'attended', answers: { company: 'Hansa Facility Services GmbH', team: '120' } },
  { key: 'schmidl', type: 'intro', name: 'Barbara Schmidl', email: 'barbara.schmidl@wachau-weinlogistik.example', week: 0, weekday: 4, start: '09:30', status: 'confirmed', attendance: 'unknown', answers: { company: 'Wachau Weinlogistik GmbH', topic: { de: 'Tourenplanung und Abholtermine', en: 'Route planning and pick-up slots' } } },
  { key: 'petersen', type: 'intro', name: 'Jan Petersen', email: 'jan.petersen@nordlicht-energie.example', week: 1, weekday: 1, start: '13:30', status: 'confirmed', answers: { company: 'Nordlicht Energie GmbH', topic: { de: 'Einsatzplanung für 60 Servicetechniker', en: 'Scheduling for 60 service technicians' } } },
  { key: 'hofer', type: 'demo', name: 'Johann Hofer', email: 'johann.hofer@innviertler-landmaschinen.example', week: 1, weekday: 4, start: '15:00', status: 'pending', answers: { company: 'Innviertler Landmaschinen KG', team: '12' } },
  { key: 'kraus', type: 'coffee', name: 'Natalie Kraus', email: 'natalie.kraus@pfeiffer-aufzugsservice.example', week: 1, weekday: 5, start: '10:30', status: 'confirmed' },
  { key: 'brunner', type: 'intro', name: 'Dr. Katrin Brunner', email: 'katrin.brunner@isartal-medtech.example', week: 2, weekday: 1, start: '14:00', status: 'confirmed', answers: { company: 'Isartal Medizintechnik Service GmbH', topic: { de: 'Prüfnachweise nach MPDG', en: 'Inspection records for medical devices' } } },
  { key: 'jensen', type: 'demo', name: 'Hauke Jensen', email: 'hauke.jensen@hansa-facility.example', week: 2, weekday: 1, start: '15:30', status: 'pending', answers: { company: 'Hansa Facility Services GmbH', team: '120' } },
  { key: 'zach', type: 'coffee', name: 'Robert Zach', email: 'robert.zach@gmail.com', week: 3, weekday: 2, start: '08:30', status: 'confirmed' },
];

export const SCHEDULING_KEYS = {
  lenaProfile: 'scheduling-profile:lena',
  teamProfile: 'scheduling-profile:team',
} as const;

export function seedScheduling(world: DemoWorld, ctx: DemoSeedContext): void {
  const viewer = ctx.people[0]!;
  const sophie = ctx.people.find((person) => person.key === 'sophie')!;
  const jonas = ctx.people.find((person) => person.key === 'jonas')!;
  const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
  const monday = mondayOf(todayIn(ctx.now));
  const dayAt = (week: number, weekday: number): DayNumber =>
    addDays(monday, week * 7 + (weekday - 1));

  const workingHours: AvailabilitySchedule = {
    id: ctx.ids.uuid('scheduling-schedule:working-hours'),
    name: ctx.text({ de: 'Arbeitszeiten', en: 'Working hours' }),
    timeZone: DEMO_TIME_ZONE,
    weekly: weekly({
      1: [['09:00', '12:00'], ['13:00', '17:00']],
      2: [['09:00', '12:00'], ['13:00', '17:00']],
      3: [['09:00', '12:00'], ['13:00', '17:00']],
      4: [['09:00', '12:00'], ['13:00', '17:00']],
      5: [['09:00', '13:00']],
    }),
    overrides: [
      { date: isoDate(dayAt(2, 4)), windows: [] },
      { date: isoDate(dayAt(2, 5)), windows: [] },
    ],
  };
  const focusMornings: AvailabilitySchedule = {
    id: ctx.ids.uuid('scheduling-schedule:short-slots'),
    name: ctx.text({ de: 'Kurztermine (Di & Do)', en: 'Short slots (Tue & Thu)' }),
    timeZone: DEMO_TIME_ZONE,
    weekly: weekly({
      2: [['08:00', '09:30']],
      4: [['16:30', '17:30']],
      5: [['10:30', '12:00']],
    }),
    overrides: [],
  };

  const questions = {
    company: {
      id: 'company',
      label: ctx.text({ de: 'Unternehmen', en: 'Company' }),
      required: true,
    },
    topic: {
      id: 'topic',
      label: ctx.text({ de: 'Worum geht es?', en: 'What would you like to discuss?' }),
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
  };
  const demo: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:demo'),
    title: ctx.text({ de: 'Produktdemo Alpenblick Cloud (45 min)', en: 'Alpenblick Cloud product demo (45 min)' }),
    slug: ctx.text({ de: 'produktdemo', en: 'product-demo' }),
    description: ctx.text({
      de: 'Live-Demo mit Ihren Anforderungen: Einsatzplanung, Wartung, Kundenportal. Wir bestätigen den Termin innerhalb eines Werktags.',
      en: 'A live demo around your requirements: scheduling, maintenance, customer portal. We confirm the slot within one business day.',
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
    scheduleId: focusMornings.id,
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
    title: ctx.text({ de: 'Kunden-Check-in 30 min', en: 'Customer check-in 30 min' }),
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
    schedules: [workingHours, focusMornings],
    defaultScheduleId: workingHours.id,
    eventTypes: [intro, demo, coffee, checkIn],
    revision: 7,
  };

  const teamSchedule: AvailabilitySchedule = {
    ...workingHours,
    id: ctx.ids.uuid('scheduling-schedule:team-hours'),
    name: ctx.text({ de: 'Vertriebszeiten', en: 'Sales hours' }),
  };
  const teamDemo: EventType = {
    ...base,
    id: ctx.ids.uuid('scheduling-event:team-demo'),
    title: ctx.text({ de: 'Produktdemo mit dem Vertriebsteam', en: 'Product demo with the sales team' }),
    slug: ctx.text({ de: 'vertrieb-demo', en: 'sales-demo' }),
    description: ctx.text({
      de: 'Die nächste freie Person aus dem Vertrieb DACH zeigt Ihnen Alpenblick Cloud.',
      en: 'The next available person from Sales DACH shows you Alpenblick Cloud.',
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
  };
  const teamProfile: ProfileRow = {
    id: ctx.ids.uuid(SCHEDULING_KEYS.teamProfile),
    owner: `team:${teamId}`,
    name: ctx.team.name,
    description: ctx.text({
      de: 'Termine mit dem Vertrieb von Alpenblick Software.',
      en: 'Meetings with the Alpenblick Software sales team.',
    }),
    schedules: [teamSchedule],
    defaultScheduleId: teamSchedule.id,
    eventTypes: [teamDemo],
    revision: 3,
  };
  world.tables[SCHEDULING_TABLES.profiles] = {
    [lenaProfile.id]: lenaProfile,
    [teamProfile.id]: teamProfile,
  };

  const types = { intro, demo, coffee };
  const bookings: Record<string, BookingRow> = {};
  for (const seed of BOOKINGS) {
    const eventType = types[seed.type];
    const id = ctx.ids.uuid(`booking:${seed.key}`);
    const day = dayAt(seed.week, seed.weekday);
    const answers = Object.fromEntries(
      Object.entries(seed.answers ?? {}).map(([key, value]) => [
        key,
        typeof value === 'string' ? value : ctx.text(value),
      ])
    );
    bookings[id] = {
      id,
      profileId: lenaProfile.id,
      eventTypeId: eventType.id,
      title: eventType.title,
      name: seed.name,
      email: seed.email,
      day,
      start: seed.start,
      end: timeOfMinutes(minutesOf(seed.start) + eventType.durationMinutes),
      timeZone: DEMO_TIME_ZONE,
      guestTimeZone: seed.email.endsWith('.example') && /hansa|nordlicht|elbe|schwaben|isartal|pfeiffer/.test(seed.email)
        ? 'Europe/Berlin'
        : DEMO_TIME_ZONE,
      hosts: [viewer.userId],
      status: seed.status,
      attendance: seed.attendance ?? 'unknown',
      rescheduleCount: seed.rescheduled ?? 0,
      rescheduledAt: seed.rescheduled ? ctx.at({ days: seed.week * 7 - 3 }) : null,
      location:
        eventType.macroCall
          ? `https://macro.com/app/meet/${id.replaceAll('-', '').slice(0, 20)}`
          : `https://meet.google.com/${id.replace(/[^a-z]/g, '').padEnd(10, 'q').slice(0, 3)}-${id.replace(/[^a-z]/g, '').padEnd(10, 'q').slice(3, 7)}-${id.replace(/[^a-z]/g, '').padEnd(10, 'q').slice(7, 10)}`,
      answers,
      questionLabels: Object.fromEntries(
        eventType.questions.map((question) => [question.id, question.label])
      ),
      token: ctx.ids.uuid(`booking-token:${seed.key}`),
      // Jan Petersen's call is on the calendar already (calendar seed).
      calendarEventId:
        seed.key === 'petersen' ? ctx.ids.uuid('calendar-event:nordlicht-intro') : null,
      createdAt: ctx.at({ days: seed.week * 7 - 6 }),
    };
  }
  world.tables[SCHEDULING_TABLES.bookings] = bookings;

  // Upcoming bookings sit on Lena's calendar, as the service puts them there.
  const events = (world.tables[CALENDAR_TABLES.events] ??= {}) as Record<
    string,
    CalendarEventRow
  >;
  const calendarId = ctx.ids.uuid(CALENDAR_IDS.lena);
  for (const row of Object.values(bookings)) {
    if (row.calendarEventId || row.status === 'cancelled') continue;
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
