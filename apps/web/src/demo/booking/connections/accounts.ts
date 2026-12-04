/**
 * The calendar accounts a visitor can connect through the simulated sign-in
 * (`sign-in-view.tsx`): one Google and one Microsoft account, each with its
 * calendars and the events the first sync imports. Days are relative to the
 * current week (`week`, `weekday` 1 = Monday) in the account's zone, so the
 * import always lands in the weeks on screen. Addresses use `.example`
 * domains: nothing here names a real mailbox.
 */
import type { CalendarProvider } from '../../handlers/calendar-contacts-crm/calendar/model';
import type { DemoLocale } from '../../store/types';

/** The provider names the auth and email services use for an inbox. */
export type DemoProvider = 'GMAIL' | 'OUTLOOK';

type Text = Readonly<Record<DemoLocale, string>>;

export type ConnectedEventTemplate = {
  key: string;
  calendar: string;
  title: Text;
  week: number;
  weekday: number;
  start?: string;
  end?: string;
  /** All-day events last this many days. */
  days?: number;
  location?: Text;
  /** Weekly series (`RRULE:FREQ=WEEKLY;COUNT=n`). */
  weeklyCount?: number;
  /** Free time (not busy), e.g. birthdays. */
  free?: boolean;
  outOfOffice?: boolean;
};

export type ConnectedCalendarTemplate = {
  key: string;
  name: Text;
  color: string;
  primary?: boolean;
  /** Whether its events block booking links (the account's Busy switch). */
  busy: boolean;
};

/** A change a later sync finds at the provider (`Jetzt synchronisieren`). */
export type ConnectedDeltaStep =
  | { kind: 'move'; key: string; start: string; end: string; weekday?: number }
  | { kind: 'add'; event: ConnectedEventTemplate }
  | { kind: 'cancel'; key: string };

export type ConnectedAccountTemplate = {
  provider: DemoProvider;
  calendarProvider: CalendarProvider;
  /** Suggested on the sign-in page; any other address gets the same calendars. */
  address: string;
  displayName: Text;
  timeZone: string;
  calendars: readonly ConnectedCalendarTemplate[];
  events: readonly ConnectedEventTemplate[];
  /** One list of changes per later sync, in order; then nothing changes. */
  deltas: readonly (readonly ConnectedDeltaStep[])[];
};

const GOOGLE: ConnectedAccountTemplate = {
  provider: 'GMAIL',
  calendarProvider: 'google',
  address: 'lena.hofer@familie-hofer.example',
  displayName: { de: 'Lena Hofer (privat)', en: 'Lena Hofer (personal)' },
  timeZone: 'Europe/Vienna',
  calendars: [
    {
      key: 'private',
      name: { de: 'Privat', en: 'Personal' },
      color: '#0b8043',
      primary: true,
      busy: true,
    },
    {
      key: 'family',
      name: { de: 'Familie Hofer', en: 'Hofer family' },
      color: '#8e24aa',
      busy: false,
    },
  ],
  events: [
    {
      key: 'dentist',
      calendar: 'private',
      title: { de: 'Zahnarzt Dr. Brandl', en: 'Dentist, Dr. Brandl' },
      week: 0,
      weekday: 2,
      start: '08:00',
      end: '09:00',
      location: {
        de: 'Mariahilfer Straße 54, Wien',
        en: 'Mariahilfer Straße 54, Vienna',
      },
    },
    {
      key: 'physio',
      calendar: 'private',
      title: { de: 'Physiotherapie', en: 'Physiotherapy' },
      week: 0,
      weekday: 5,
      start: '12:00',
      end: '13:00',
      weeklyCount: 6,
    },
    {
      key: 'running',
      calendar: 'private',
      title: { de: 'Laufgruppe Prater', en: 'Running group, Prater' },
      week: 0,
      weekday: 4,
      start: '07:00',
      end: '08:00',
      weeklyCount: 8,
    },
    {
      key: 'pickup',
      calendar: 'private',
      title: { de: 'Kinder abholen', en: 'Pick up the kids' },
      week: 0,
      weekday: 3,
      start: '15:30',
      end: '16:30',
      weeklyCount: 8,
    },
    {
      key: 'tax-advisor',
      calendar: 'private',
      title: { de: 'Steuerberatung Mayr', en: 'Tax advisor, Mayr' },
      week: 1,
      weekday: 2,
      start: '10:00',
      end: '11:00',
      location: { de: 'Kanzlei Mayr, Linz', en: 'Mayr office, Linz' },
    },
    {
      key: 'parents-evening',
      calendar: 'family',
      title: {
        de: 'Elternabend Volksschule',
        en: 'Parents’ evening, primary school',
      },
      week: 1,
      weekday: 3,
      start: '18:00',
      end: '19:30',
    },
    {
      key: 'grandma',
      calendar: 'family',
      title: { de: 'Geburtstag Oma Traudl', en: 'Grandma Traudl’s birthday' },
      week: 1,
      weekday: 6,
      days: 1,
      free: true,
    },
    {
      key: 'carinthia',
      calendar: 'family',
      title: {
        de: 'Familienurlaub Kärnten',
        en: 'Family holiday in Carinthia',
      },
      week: 3,
      weekday: 1,
      days: 5,
      outOfOffice: true,
    },
  ],
  deltas: [
    [
      { kind: 'move', key: 'tax-advisor', start: '14:00', end: '15:00' },
      {
        kind: 'add',
        event: {
          key: 'car-service',
          calendar: 'private',
          title: { de: 'Autoservice (Werkstatt)', en: 'Car service (garage)' },
          week: 1,
          weekday: 4,
          start: '08:30',
          end: '09:30',
        },
      },
    ],
    [{ kind: 'cancel', key: 'dentist' }],
  ],
};

const MICROSOFT: ConnectedAccountTemplate = {
  provider: 'OUTLOOK',
  calendarProvider: 'outlook',
  address: 'lena.hofer@techhub-wien.example',
  displayName: {
    de: 'Lena Hofer (TechHub Wien)',
    en: 'Lena Hofer (TechHub Vienna)',
  },
  timeZone: 'Europe/Vienna',
  calendars: [
    {
      key: 'calendar',
      name: { de: 'Kalender', en: 'Calendar' },
      color: '#0f6cbd',
      primary: true,
      busy: true,
    },
    {
      key: 'board',
      name: { de: 'Beirat TechHub', en: 'TechHub advisory board' },
      color: '#c239b3',
      busy: true,
    },
  ],
  events: [
    {
      key: 'board-meeting',
      calendar: 'board',
      title: {
        de: 'Beiratssitzung TechHub',
        en: 'TechHub advisory board meeting',
      },
      week: 0,
      weekday: 2,
      start: '14:00',
      end: '16:00',
      location: {
        de: 'TechHub Wien, Raum Donau',
        en: 'TechHub Vienna, Danube room',
      },
    },
    {
      key: 'mentoring',
      calendar: 'calendar',
      title: {
        de: 'Mentoring: Start-up Bergwerk',
        en: 'Mentoring: Bergwerk start-up',
      },
      week: 0,
      weekday: 4,
      start: '10:00',
      end: '11:00',
      location: {
        de: 'Microsoft Teams-Besprechung',
        en: 'Microsoft Teams meeting',
      },
    },
    {
      key: 'pitch-night',
      calendar: 'board',
      title: { de: 'Jury: Pitch-Abend', en: 'Jury: pitch night' },
      week: 1,
      weekday: 3,
      start: '17:30',
      end: '20:00',
    },
    {
      key: 'webinar-prep',
      calendar: 'calendar',
      title: {
        de: 'Webinar-Vorbereitung „KI im Mittelstand“',
        en: 'Webinar prep: “AI for SMEs”',
      },
      week: 1,
      weekday: 5,
      start: '09:00',
      end: '10:30',
    },
    {
      key: 'office-hours',
      calendar: 'calendar',
      title: { de: 'Sprechstunde Gründer:innen', en: 'Founder office hours' },
      week: 0,
      weekday: 1,
      start: '13:00',
      end: '14:00',
      weeklyCount: 6,
    },
    {
      key: 'board-jour-fixe',
      calendar: 'board',
      title: { de: 'Beirat Jour fixe', en: 'Advisory board check-in' },
      week: 2,
      weekday: 2,
      start: '11:00',
      end: '12:00',
    },
  ],
  deltas: [
    [
      { kind: 'move', key: 'mentoring', start: '15:00', end: '16:00' },
      {
        kind: 'add',
        event: {
          key: 'press-call',
          calendar: 'calendar',
          title: {
            de: 'Pressegespräch Gründerszene',
            en: 'Press call: founder scene',
          },
          week: 1,
          weekday: 1,
          start: '09:30',
          end: '10:00',
          location: {
            de: 'Microsoft Teams-Besprechung',
            en: 'Microsoft Teams meeting',
          },
        },
      },
    ],
    [{ kind: 'cancel', key: 'board-jour-fixe' }],
  ],
};

export const CONNECTED_ACCOUNT_TEMPLATES: Readonly<
  Record<DemoProvider, ConnectedAccountTemplate>
> = { GMAIL: GOOGLE, OUTLOOK: MICROSOFT };

export function accountTemplate(
  provider: DemoProvider
): ConnectedAccountTemplate {
  return CONNECTED_ACCOUNT_TEMPLATES[provider];
}
