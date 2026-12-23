/**
 * The Dialpad phone calls of the demo's business line, as Macro imports
 * them (`docs/agent-guide/calls.md`, "Imported Dialpad calls"): a private
 * call titled after the caller's name or number, the connected user as a
 * Macro participant, the caller as a guest with a phone number, the
 * transcript, and Dialpad's recap with action items as the summary.
 *
 * The seed imports the calls made since the line was connected; reconnecting
 * with a backfill (`handlers/channels-calls-notifications/dialpad.ts`)
 * imports the older ones. Every number is a fictional 555 number.
 */
import type { CallRow } from '../../handlers/channels-calls-notifications/model';
import type { DemoIds } from '../../store/ids';
import type { DemoLocale } from '../../store/types';
import { kiraDay } from '../kira-day';
import type { DemoWorldPack } from '../world';
import { resolveSeedTime } from './shared';

/** The demo's business line, connected through Dialpad. */
export const DIALPAD_DEMO_LINE = '+43 1 555 0142';

/** When the seeded connection was made ("new calls only"). */
export const DIALPAD_CONNECTED_AT = 'd-3 09:00';

type Text = { de: string; en: string };

export type DialpadCallSpec = {
  key: string;
  /** `d-<days> HH:MM` or `m-<minutes>`, as the seeds write times. */
  at: string;
  minutes: number;
  direction: 'inbound' | 'outbound';
  /** The other side: Dialpad knows a name for most callers. */
  caller: { name?: string; phone: string };
  /** Who speaks: the viewer (`me`) or the caller. */
  lines: [speaker: 'me' | 'caller', de: string, en: string][];
  recap: Text;
  actions: Text[];
  /** Leaves the line with both numbers out of the summary. */
  withoutRoute?: boolean;
  /** Still to come when the world begins: its page opens, no list shows it. */
  unlisted?: boolean;
};

const DIALPAD_CALLS: readonly DialpadCallSpec[] = [
  {
    key: 'steinbauer-filialen',
    at: 'm-150',
    minutes: 6,
    direction: 'inbound',
    caller: { name: 'Monika Steinbauer', phone: '+43 664 555 7712' },
    lines: [
      [
        'caller',
        'Grüß Gott, Steinbauer hier. Ich rufe wegen der Ausweitung auf alle Filialen an.',
        'Hello, Steinbauer speaking. I am calling about rolling out to all branches.',
      ],
      [
        'me',
        'Schön, von Ihnen zu hören! Wie viele Filialen sollen dazukommen?',
        'Good to hear from you! How many branches should join?',
      ],
      [
        'caller',
        'Alle zwölf, ab Februar. Die Filialleitungen brauchen die Einsatzplanung auf dem Tablet.',
        'All twelve, from February. The branch managers need scheduling on their tablets.',
      ],
      [
        'me',
        'Das geht mit dem Business-Tarif. Ich schicke Ihnen bis Freitag ein Angebot.',
        'That works with the Business plan. I will send you a proposal by Friday.',
      ],
      [
        'caller',
        'Gerne. Und eine kurze Einschulung für die Filialleitungen wäre gut.',
        'Great. A short training for the branch managers would be good too.',
      ],
      [
        'me',
        'Machen wir, ich schlage Ihnen zwei Termine vor.',
        'We will, I will suggest two dates.',
      ],
    ],
    recap: {
      de: 'Bäckerei Steinbauer will ab Februar alle zwölf Filialen auf Macro bringen und braucht dafür den Business-Tarif und eine Einschulung.',
      en: 'Bäckerei Steinbauer wants all twelve branches on Macro from February and needs the Business plan and a training for it.',
    },
    actions: [
      {
        de: 'Angebot Business-Tarif für 12 Filialen bis Freitag senden',
        en: 'Send the Business plan proposal for 12 branches by Friday',
      },
      {
        de: 'Zwei Termine für die Einschulung der Filialleitungen vorschlagen',
        en: 'Suggest two dates for the branch manager training',
      },
    ],
  },
  {
    key: 'pfeiffer-rueckruf',
    at: 'd-1 10:20',
    minutes: 3,
    direction: 'outbound',
    caller: { phone: '+49 89 555 4710' },
    lines: [
      [
        'me',
        'Guten Tag, Hofer von Alpenblick. Ich rufe wegen Ihrer Anfrage zur Wartungsplanung zurück.',
        'Hello, this is Hofer from Alpenblick. I am returning your call about maintenance planning.',
      ],
      [
        'caller',
        'Danke für den Rückruf. Wir wollen die Serviceeinsätze in München digital planen.',
        'Thanks for calling back. We want to plan our service jobs in Munich digitally.',
      ],
      [
        'me',
        'Dann zeige ich Ihnen das gern in einer kurzen Demo. Passt Donnerstag um zehn?',
        'Then I would be happy to show you in a short demo. Does Thursday at ten work?',
      ],
      [
        'caller',
        'Donnerstag passt. Schicken Sie mir bitte eine Einladung.',
        'Thursday works. Please send me an invitation.',
      ],
    ],
    recap: {
      de: 'Rückruf zur Anfrage Wartungsplanung München; Demo am Donnerstag um 10 Uhr vereinbart.',
      en: 'Returned the call about maintenance planning in Munich; demo agreed for Thursday at 10 am.',
    },
    actions: [
      {
        de: 'Einladung zur Demo am Donnerstag, 10 Uhr senden',
        en: 'Send the invitation for the demo on Thursday at 10 am',
      },
    ],
  },
  {
    key: 'aigner-schulung',
    at: 'd-2 15:40',
    minutes: 4,
    direction: 'inbound',
    caller: { name: 'Theresa Aigner', phone: '+43 662 555 4121' },
    lines: [
      [
        'caller',
        'Hallo, Aigner von der Brauerei Kaltenbach. Können wir die Schulung um eine Woche verschieben?',
        'Hi, Aigner from Brauerei Kaltenbach. Can we move the training by a week?',
      ],
      [
        'me',
        'Natürlich. Geht der Dienstag darauf, gleiche Uhrzeit?',
        'Of course. Does the following Tuesday work, same time?',
      ],
      [
        'caller',
        'Ja, perfekt. Dann sind auch die zwei neuen Disponenten dabei.',
        'Yes, perfect. Then the two new dispatchers can join too.',
      ],
    ],
    recap: {
      de: 'Die Schulung bei der Brauerei Kaltenbach wird um eine Woche auf Dienstag verschoben; zwei neue Disponenten nehmen teil.',
      en: 'The Brauerei Kaltenbach training moves by a week to Tuesday; two new dispatchers will attend.',
    },
    actions: [
      {
        de: 'Schulungstermin auf Dienstag verschieben und Einladung anpassen',
        en: 'Move the training to Tuesday and update the invitation',
      },
    ],
  },
  // Before the line was connected: imported only by a backfill.
  {
    key: 'kaltenbach-lieferung',
    at: 'd-5 09:15',
    minutes: 5,
    direction: 'inbound',
    caller: { name: 'Georg Kaltenbach', phone: '+43 662 555 4120' },
    lines: [
      [
        'caller',
        'Morgen! Kaltenbach hier. Die Tablets für die Fahrer sind angekommen.',
        'Morning! Kaltenbach here. The tablets for the drivers have arrived.',
      ],
      [
        'me',
        'Sehr gut. Sollen wir die Geräte vorab einrichten?',
        'Very good. Shall we set the devices up in advance?',
      ],
      [
        'caller',
        'Ja bitte, am liebsten bis Ende der Woche.',
        'Yes please, ideally by the end of the week.',
      ],
    ],
    recap: {
      de: 'Die Fahrer-Tablets der Brauerei Kaltenbach sind angekommen und sollen bis Ende der Woche eingerichtet werden.',
      en: 'The Brauerei Kaltenbach driver tablets have arrived and should be set up by the end of the week.',
    },
    actions: [
      {
        de: 'Fahrer-Tablets bis Ende der Woche einrichten',
        en: 'Set up the driver tablets by the end of the week',
      },
    ],
  },
  {
    key: 'petersen-angebot',
    at: 'd-12 11:30',
    minutes: 8,
    direction: 'outbound',
    caller: { name: 'Jan Petersen', phone: '+49 40 555 6200' },
    lines: [
      [
        'me',
        'Hallo Herr Petersen, Hofer hier. Haben Sie unser Angebot erhalten?',
        'Hello Mr Petersen, Hofer here. Did you receive our proposal?',
      ],
      [
        'caller',
        'Ja, danke. Wir prüfen gerade die Anbindung an unser Netzleitsystem.',
        'Yes, thanks. We are checking the connection to our network control system.',
      ],
      [
        'me',
        'Dafür gibt es eine Schnittstelle, ich schicke Ihnen die Dokumentation.',
        'There is an interface for that, I will send you the documentation.',
      ],
    ],
    recap: {
      de: 'Nordlicht Energie prüft das Angebot und die Anbindung an das Netzleitsystem.',
      en: 'Nordlicht Energie is reviewing the proposal and the connection to its network control system.',
    },
    actions: [
      {
        de: 'Schnittstellendokumentation an Jan Petersen senden',
        en: 'Send the interface documentation to Jan Petersen',
      },
    ],
  },
];

/** A caller as Dialpad names them: the name, else the number. */
export function dialpadCallerLabel(spec: Pick<DialpadCallSpec, 'caller'>) {
  return spec.caller.name ?? spec.caller.phone;
}

function text(value: Text, locale: DemoLocale): string {
  return locale === 'de' ? value.de : value.en;
}

/** Dialpad's recap with action items, and the line the call went through. */
function summaryOf(
  spec: DialpadCallSpec,
  locale: DemoLocale,
  line: string
): string {
  const caller = spec.caller.phone;
  const route =
    locale === 'de'
      ? spec.direction === 'inbound'
        ? `Eingehender Anruf von ${caller} auf Ihrer Leitung ${line}.`
        : `Ausgehender Anruf von Ihrer Leitung ${line} an ${caller}.`
      : spec.direction === 'inbound'
        ? `Inbound call from ${caller} to your line ${line}.`
        : `Outbound call from your line ${line} to ${caller}.`;
  const heading = locale === 'de' ? '### Aufgaben' : '### Action items';
  const actions = spec.actions
    .map((action) => `- [ ] ${text(action, locale)}`)
    .join('\n');
  return [
    text(spec.recap, locale),
    ...(spec.withoutRoute ? [] : [route]),
    `${heading}\n${actions}`,
  ].join('\n\n');
}

export type DialpadImport = {
  ids: DemoIds;
  locale: DemoLocale;
  now: Date;
  viewer: string;
  /** The connected line, named in the summary. */
  line: string;
  /** A fixed id; the spec's own seed id when omitted. */
  id?: string;
  /** Overrides the spec's time, e.g. "a minute ago" for a live call. */
  startedAt?: string;
};

/** The spec's call id: the same in every locale and on every import. */
export function dialpadCallId(ids: DemoIds, key: string): string {
  return ids.uuid(`dialpad-call:${key}`);
}

/** The call record Macro's Dialpad import makes of one phone call. */
export function dialpadCallRow(
  spec: DialpadCallSpec,
  options: DialpadImport
): CallRow {
  const id = options.id ?? dialpadCallId(options.ids, spec.key);
  const startedAt =
    options.startedAt ?? resolveSeedTime(spec.at, { now: options.now });
  const start = Date.parse(startedAt);
  const end = start + spec.minutes * 60_000;
  const endedAt = new Date(end).toISOString();
  const guestId = `dialpad|${options.ids.uuid(`dialpad-caller:${id}`)}`;
  const label = dialpadCallerLabel(spec);
  const step = (spec.minutes * 60_000) / Math.max(spec.lines.length, 1);
  return {
    id,
    channelId: null,
    customName:
      options.locale === 'de' ? `Anruf mit ${label}` : `Call with ${label}`,
    createdBy: options.viewer,
    startedAt,
    endedAt,
    isActive: false,
    participants: [
      { userId: options.viewer, joinedAt: startedAt, leftAt: endedAt },
    ],
    guests: [
      {
        id: guestId,
        displayName: label,
        phone: spec.caller.phone,
        joinedAt: startedAt,
        leftAt: endedAt,
      },
    ],
    invitees: [],
    declinedBy: [],
    summary: summaryOf(spec, options.locale, options.line),
    transcript: spec.lines.map(([speaker, de, en], index) => ({
      transcriptId: options.ids.uuid(`dialpad-transcript:${id}:${index}`),
      sequenceNum: index,
      speakerId: speaker === 'me' ? options.viewer : guestId,
      content: options.locale === 'de' ? de : en,
      startedAt: new Date(start + index * step).toISOString(),
      endedAt: new Date(start + (index + 1) * step - 1500).toISOString(),
    })),
    shareWithTeam: false,
    discussion: 'call_chat',
    meetingId: null,
    recording: false,
    provider: 'dialpad',
    ...(spec.unlisted && { unlisted: true }),
  };
}

/** The line's calls in this world: the example day has its own. */
export function dialpadCalls(pack: DemoWorldPack): readonly DialpadCallSpec[] {
  const own = kiraDay(pack)?.call;
  if (!own) return DIALPAD_CALLS;
  return DIALPAD_CALLS.map((spec) =>
    spec.key === own.key ? { ...own, caller: spec.caller } : spec
  );
}

/** Calls made since `since` (ISO), oldest first. */
export function dialpadCallsSince(
  since: string,
  now: Date,
  pack: DemoWorldPack
) {
  const from = Date.parse(since);
  return dialpadCalls(pack).filter(
    (spec) => Date.parse(resolveSeedTime(spec.at, { now })) >= from
  );
}
