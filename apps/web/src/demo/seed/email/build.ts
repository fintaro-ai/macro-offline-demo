/**
 * Turns the authored mail (`ThreadSpec`s in this folder) into store rows:
 * messages with HTML bodies (quotes, signatures, newsletters), attachments,
 * calendar invitations, labels, Focus, reminders and shares. Times are
 * business hours in Vienna relative to the demo's now; nothing lands in the
 * future.
 */
import { emailDocumentFilename } from '../../assets/email/documents';
import { EMAIL_IMAGES, emailImageUrl } from '../../assets/email/images';
import type {
  EmailAttachmentRow,
  EmailContact,
  EmailFocusRow,
  EmailMessageRow,
  EmailThreadRow,
} from '../../handlers/email/model';
import {
  escapeHtml,
  htmlToText,
  snippetOf,
  toBase64,
} from '../../handlers/email/model';
import type { DemoSeedContext } from '../registry';
import { DEMO_COMPANIES, DEMO_PACK, type DemoText, demoPerson } from '../world';
import { KIRA_PACK } from '../world/kira';

export type T = DemoText;

/** When a message arrived: `d` days before today at `t` (Vienna), or minutes ago. */
export type When = { d: number; t: string } | { ago: number };

export type AttachmentSpec =
  | { pdf: string; driveKey?: string }
  | { image: string; name: T }
  | { ics: true; name?: string }
  | { file: T; mime: string; size: number };

export type InvitationSpec = {
  key: string;
  method: 'request' | 'reply' | 'cancel' | 'counter' | 'publish';
  title: T;
  organizer: string;
  attendees: { party: string; status?: string }[];
  /** Days from today and local start/end time, or an all-day span. */
  start: { d: number; t: string } | { day: number };
  end: { d: number; t: string } | { day: number };
  location?: T;
  description?: T;
  comment?: T;
  recurrence?: string[];
  sequence?: number;
};

export type MessageSpec = {
  from: string;
  to: string[];
  cc?: string[];
  at: When;
  /** Paragraphs separated by blank lines; `- ` lines become a list. */
  body?: T;
  /** Ready HTML (newsletters); the text version is derived. */
  html?: T;
  /** `reply` (default after the first message), `forward` or `none`. */
  prefix?: 'reply' | 'forward' | 'none';
  subject?: T;
  attachments?: AttachmentSpec[];
  invitation?: InvitationSpec;
  read?: boolean;
  starred?: boolean;
  /** Provider category: Primary/Focused (true) or Updates/Promotions. */
  primary?: boolean;
  labels?: string[];
  draft?: boolean;
  /** A draft that sends itself later (Scheduled tab). */
  scheduled?: When | { inDays: number; t: string };
  /** Tracked opens of a sent message. */
  opens?: number;
  /** Leave out the quoted previous message. */
  noQuote?: boolean;
  /** Leave out the sender's signature. */
  noSignature?: boolean;
};

export type ThreadSpec = {
  key: string;
  /** Whose inbox: `lena`, `vertrieb` (shared inbox), or a teammate (shared thread). */
  mailbox: 'lena' | 'vertrieb' | 'sophie' | 'jonas' | 'max';
  subject: T;
  /** Default provider category of inbound mail. */
  noise?: boolean;
  labels?: string[];
  /** Unread inbound messages at the end of the thread (true = the last one). */
  unread?: boolean | number;
  /** Done: archived out of the inbox. */
  done?: boolean;
  junk?: boolean;
  trash?: boolean;
  /** Starred by the mailbox owner; the seeded favorites are `storage-drive-projects/favorites.ts`. */
  favorite?: boolean;
  focus?: Omit<EmailFocusRow, 'isFocus' | 'classifiedAt' | 'dueOn'> & {
    dueInDays?: number;
  };
  reminder?: { inDays?: number; t?: string; returnedAgo?: number };
  /** Shared with Lena by the mailbox owner. */
  shareAccess?: 'VIEW' | 'COMMENT' | 'EDIT';
  messages: MessageSpec[];
};

// --- parties ------------------------------------------------------------------------

type Party = {
  name: string;
  email: string;
  photoUrl: string | null;
  /** Signature lines (role, company, address, phone). */
  signature?: T;
  logo?: string;
  /** Formal address for greetings in generated text. */
  company?: string;
};

const COMPANY_ADDRESSES: Record<string, string> = {
  donautal: 'Hafenstraße 12 · 93055 Regensburg',
  feldkirch: 'Leusbündtweg 49 · 6800 Feldkirch',
  kaltenbach: 'Brauhausgasse 3 · 5020 Salzburg',
  hofmann: 'Siemensstraße 140 · 70469 Stuttgart',
  steinbauer: 'Landstraße 88 · 4020 Linz',
  nordlicht: 'Am Sandtorkai 41 · 20457 Hamburg',
  zirbenholz: 'Innsbrucker Straße 7 · 6130 Schwaz',
  weber: 'Herrengasse 16 · 8010 Graz',
  bergwerk: 'Maria-Theresien-Straße 22 · 6020 Innsbruck',
  pichler: 'Schottenring 14 · 1010 Wien',
  moser: 'Josefstädter Straße 21 · 1080 Wien',
  rzsued: 'Am Tullnaupark 8 · 90402 Nürnberg',
};

const COMPANY_LOGOS: Record<string, string> = {
  donautal: 'logo-donautal',
  feldkirch: 'logo-feldkirch',
  kaltenbach: 'logo-kaltenbach',
  hofmann: 'logo-hofmann',
  rzsued: 'logo-rzsued',
};

/** People outside the world file: newsletters, vendors, prospects, spam. */
const EXTERNAL: Record<string, { name: string; email: string; signature?: T }> =
  {
    vertrieb: {
      name: 'Alpenblick Vertrieb',
      email: 'vertrieb@alpenblick.example',
    },
    rechnung: {
      name: 'Alpenblick Buchhaltung',
      email: 'rechnung@alpenblick.example',
    },
    'news.logistik': {
      name: 'Logistik Digital',
      email: 'redaktion@logistik-digital.example',
    },
    'news.saas': {
      name: 'SaaS-Monitor DACH',
      email: 'newsletter@saas-monitor.example',
    },
    'news.security': {
      name: 'IT-Sicherheit kompakt',
      email: 'briefing@it-sicherheit-kompakt.example',
    },
    'news.moser': {
      name: 'Moser Steuerberatung',
      email: 'newsletter@moser-steuerberatung.example',
    },
    messe: {
      name: 'Digital Business Wien',
      email: 'aussteller@digital-business-wien.example',
    },
    'rzsued.billing': {
      name: 'Rechenzentrum Süd – Buchhaltung',
      email: 'rechnung@rechenzentrum-sued.example',
    },
    'rzsued.noc': {
      name: 'RZ Süd Network Operations',
      email: 'noc@rechenzentrum-sued.example',
    },
    monitoring: {
      name: 'Alpenblick Cloud Monitoring',
      email: 'monitoring@status.alpenblick.example',
    },
    buero: {
      name: 'Bürobedarf Alpen',
      email: 'bestellung@buerobedarf-alpen.example',
    },
    bahn: { name: 'Alpenbahn Reisen', email: 'tickets@alpenbahn.example' },
    hotel: {
      name: 'Hotel Isarblick München',
      email: 'reservierung@hotel-isarblick.example',
    },
    westufer: {
      name: 'Papierhaus Westufer',
      email: 'rechnung@papierhaus-westufer.example',
    },
    talbach: {
      name: 'Gemeindewerke Talbach',
      email: 'office@gemeindewerke-talbach.example',
    },
    bank: { name: 'Bergland Bank', email: 'service@bergland-bank.example' },
    alpenhost: {
      name: 'AlpenHost Domains',
      email: 'billing@alpenhost.example',
    },
    druck: {
      name: 'Druckerei Wienerwald',
      email: 'auftrag@druckerei-wienerwald.example',
    },
    paket: {
      name: 'Paketdienst Express',
      email: 'benachrichtigung@paketdienst-express.example',
    },
    webinar: {
      name: 'Field Service Forum',
      email: 'events@fieldservice-forum.example',
    },
    netzwerk: {
      name: 'Branchentreff Mittelstand',
      email: 'digest@branchentreff-mittelstand.example',
    },
    spesen: { name: 'Spesen-Tool', email: 'noreply@spesen.alpenblick.example' },
    karriere: {
      name: 'Alpenblick Karriereportal',
      email: 'noreply@karriere.alpenblick.example',
    },
    poelzl: {
      name: 'Gerhard Pölzl',
      email: 'g.poelzl@poelzl-haustechnik.example',
      signature: {
        de: 'Geschäftsführer\nPölzl Haustechnik GmbH · Conrad-von-Hötzendorf-Straße 120 · 8010 Graz\nTel. +43 316 555 7812',
        en: 'Managing Director\nPölzl Haustechnik GmbH · Conrad-von-Hötzendorf-Straße 120 · 8010 Graz, Austria\nPhone +43 316 555 7812',
      },
    },
    wimmer: {
      name: 'Klaus Wimmer',
      email: 'klaus.wimmer@wimmer-elektro.example',
      signature: {
        de: 'Wimmer Elektrotechnik GmbH\nWiener Straße 210 · 4020 Linz\nTel. +43 732 555 3390',
        en: 'Wimmer Elektrotechnik GmbH\nWiener Straße 210 · 4020 Linz, Austria\nPhone +43 732 555 3390',
      },
    },
    traunsee: {
      name: 'Andrea Eder',
      email: 'a.eder@traunsee-it.example',
      signature: {
        de: 'Partnermanagement\nTraunsee IT Solutions GmbH · Gmunden\nTel. +43 7612 555 401',
        en: 'Partner Management\nTraunsee IT Solutions GmbH · Gmunden, Austria\nPhone +43 7612 555 401',
      },
    },
    bludenz: {
      name: 'Elisabeth Fritz',
      email: 'e.fritz@gemeindewerke-bludenz.example',
      signature: {
        de: 'Leiterin Technik\nGemeindewerke Bludenz\nTel. +43 5552 555 260',
        en: 'Head of Engineering\nGemeindewerke Bludenz\nPhone +43 5552 555 260',
      },
    },
    frigotec: {
      name: 'Martina Lang',
      email: 'm.lang@frigotec.example',
      signature: {
        de: 'Serviceleitung\nFrigotec Kältetechnik GmbH · Wels\nTel. +43 7242 555 118',
        en: 'Head of Service\nFrigotec Kältetechnik GmbH · Wels, Austria\nPhone +43 7242 555 118',
      },
    },
    'spam.gewinn': {
      name: 'Gewinnbenachrichtigung',
      email: 'gewinn@gluecksrad-24.example',
    },
    'spam.postfach': {
      name: 'Postfach-Service',
      email: 'admin@mailbox-sicherheit.example',
    },
    'spam.krypto': {
      name: 'Krypto Chance',
      email: 'info@krypto-chance.example',
    },
    'spam.seo': {
      name: 'Top Ranking Agentur',
      email: 'office@top-ranking-agentur.example',
    },
    'spam.job': {
      name: 'Remote Jobs Now',
      email: 'hr@remote-jobs-now.example',
    },
  };

function personParty(key: string): Party | undefined {
  const person = demoPerson(key);
  if (!person) return undefined;
  return {
    name: person.name,
    email: person.email,
    photoUrl: person.avatarUrl,
    signature: {
      de: `${person.role.de}\n${DEMO_PACK.signatureFooter.de}\nT ${person.phone}`,
      en: `${person.role.en}\n${DEMO_PACK.signatureFooter.en}\nT ${person.phone}`,
    },
    logo: DEMO_PACK.mailLogo ? 'logo-alpenblick' : undefined,
  };
}

function contactParty(key: string): Party | undefined {
  const [companyKey, contactKey] = key.split('.');
  const company = DEMO_COMPANIES.find((entry) => entry.key === companyKey);
  const contact = company?.contacts.find((entry) => entry.key === contactKey);
  if (!company || !contact) return undefined;
  const address = COMPANY_ADDRESSES[company.key] ?? company.city;
  return {
    name: contact.name,
    email: contact.email,
    photoUrl: null,
    company: company.name,
    signature: {
      de: `${contact.role.de}\n${company.name} · ${address}\nTel. ${contact.phone}`,
      en: `${contact.role.en}\n${company.name} · ${address}\nPhone ${contact.phone}`,
    },
    logo: COMPANY_LOGOS[company.key],
  };
}

export function party(key: string): Party {
  const found =
    personParty(key) ??
    contactParty(key) ??
    (EXTERNAL[key] ? { ...EXTERNAL[key], photoUrl: null } : undefined);
  if (!found) throw new Error(`[demo] unknown mail party ${key}`);
  return found;
}

function contactOf(key: string): EmailContact {
  const found = party(key);
  // Mail clients show the name without the academic title ("Eva Hartl").
  const name = found.name.replace(/^(Dr\.|Mag\.|DI)\s+/u, '');
  return { email: found.email, name, photoUrl: found.photoUrl };
}

// --- time ----------------------------------------------------------------------------

/** Vienna is UTC+1 in winter; the demo shows late-autumn mail. */
const VIENNA_OFFSET_MINUTES = 60;

/** Midnight (Vienna) of the day `daysAgo` before now, in UTC ms. */
function viennaMidnight(now: Date, daysAgo: number): number {
  const local = new Date(now.getTime() + VIENNA_OFFSET_MINUTES * 60_000);
  const midnight = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() - daysAgo
  );
  return midnight - VIENNA_OFFSET_MINUTES * 60_000;
}

function clock(t: string): number {
  const [hours = '9', minutes = '0'] = t.split(':');
  return (Number(hours) * 60 + Number(minutes)) * 60_000;
}

export type Clock = {
  /** An ISO time for `when`; past times only, spread within the last hours. */
  past(when: When): string;
  /** An ISO time `inDays` days ahead at `t` (Vienna). */
  future(inDays: number, t: string): string;
  /** A calendar day `YYYY-MM-DD` `inDays` from today (Vienna). */
  day(inDays: number): string;
  now: Date;
};

export function createClock(now: Date): Clock {
  let pushed = 0;
  return {
    now,
    past(when) {
      if ('ago' in when) {
        return new Date(now.getTime() - when.ago * 60_000).toISOString();
      }
      const time = viennaMidnight(now, when.d) + clock(when.t);
      if (time < now.getTime() - 60_000) return new Date(time).toISOString();
      // Later today than now: keep it just before now, in order.
      pushed += 1;
      return new Date(
        now.getTime() - (40 - Math.min(pushed, 35)) * 60_000
      ).toISOString();
    },
    future(inDays, t) {
      const time = viennaMidnight(now, -inDays) + clock(t);
      const floor = now.getTime() + 30 * 60_000;
      return new Date(Math.max(time, floor)).toISOString();
    },
    day(inDays) {
      return new Date(viennaMidnight(now, -inDays) + 12 * 3_600_000)
        .toISOString()
        .slice(0, 10);
    },
  };
}

// --- HTML ----------------------------------------------------------------------------

function paragraphsToHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split('\n');
      if (lines.every((line) => line.startsWith('- '))) {
        return `<ul>${lines
          .map((line) => `<li>${escapeHtml(line.slice(2))}</li>`)
          .join('')}</ul>`;
      }
      return `<p>${lines.map(escapeHtml).join('<br>')}</p>`;
    })
    .join('\n');
}

/**
 * Role and company as they stand, and in most worlds the address and phone
 * number too. The Kira world is shown to people who may take an invented one
 * for real, so there a line ends before its address (after the first " · "),
 * and one with a number in it is left out.
 */
function signatureLines(signature: T, locale: 'de' | 'en'): string[] {
  const lines = signature[locale].split('\n');
  if (DEMO_PACK.id !== KIRA_PACK.id) return lines;
  return lines
    .map((line) => line.split(' · ')[0]!)
    .filter((line) => !/\d/.test(line));
}

function signatureHtml(found: Party, locale: 'de' | 'en'): string {
  if (!found.signature) return '';
  const lines = signatureLines(found.signature, locale).map(escapeHtml);
  const logo =
    found.logo && EMAIL_IMAGES[found.logo]
      ? `<br><img src="${emailImageUrl(found.logo)}" width="150" height="36" alt="${escapeHtml(found.company ?? 'Alpenblick')}">`
      : '';
  return `<div class="signature" style="margin-top:16px;color:#5f6b7a;font-size:12px;line-height:1.5">--<br><b>${escapeHtml(found.name)}</b><br>${lines.join('<br>')}${logo}</div>`;
}

function signatureText(found: Party, locale: 'de' | 'en'): string {
  if (!found.signature) return '';
  const lines = signatureLines(found.signature, locale).join('\n');
  return `\n\n--\n${found.name}\n${lines}`;
}

function quoteAttribution(previous: Party, locale: 'de' | 'en'): string {
  const who = `${previous.name} &lt;${escapeHtml(previous.email)}&gt;`;
  return locale === 'de' ? `${who} schrieb:` : `${who} wrote:`;
}

// --- attachments --------------------------------------------------------------------

/** Images and documents are written on request from `asset` keys. */
export type SeededAttachment = EmailAttachmentRow;

function attachmentRows(
  specs: readonly AttachmentSpec[],
  messageKey: string,
  ctx: DemoSeedContext,
  createdAt: string,
  calendar?: Uint8Array
): SeededAttachment[] {
  return specs.map((spec, index) => {
    const id = ctx.ids.uuid(`email-attachment:${messageKey}:${index}`);
    const base = {
      id,
      providerId: `att-${id.slice(0, 8)}`,
      contentId: null,
      dataUrl: null,
      createdAt,
    };
    if ('pdf' in spec) {
      return {
        ...base,
        filename:
          emailDocumentFilename(spec.pdf, ctx.locale) ?? `${spec.pdf}.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: 38_000 + ((index * 7919) % 90_000),
        asset: `pdf:${spec.pdf}`,
        documentId: spec.driveKey
          ? ctx.ids.uuid(`doc:${spec.driveKey}`)
          : undefined,
      };
    }
    if ('image' in spec) {
      const key =
        `${spec.image}-${ctx.locale}` in EMAIL_IMAGES
          ? `${spec.image}-${ctx.locale}`
          : spec.image;
      return {
        ...base,
        filename: ctx.text(spec.name),
        mimeType: 'image/png',
        sizeBytes: Math.round(((EMAIL_IMAGES[key]?.length ?? 4000) * 3) / 4),
        asset: `png:${key}`,
      };
    }
    if ('ics' in spec) {
      return {
        ...base,
        filename: spec.name ?? 'invite.ics',
        mimeType: 'text/calendar',
        dataUrl: calendar
          ? 'data:text/calendar;base64,' + toBase64(calendar)
          : null,
        sizeBytes: calendar?.byteLength ?? 0,
        asset: `ics:${messageKey}`,
      };
    }
    return {
      ...base,
      filename: ctx.text(spec.file),
      mimeType: spec.mime,
      sizeBytes: spec.size,
      asset: `file:${messageKey}:${index}`,
    };
  });
}

// --- invitations ----------------------------------------------------------------------

function invitationTime(value: InvitationSpec['start'], clockOf: Clock) {
  if ('day' in value) return { kind: 'date', value: clockOf.day(value.day) };
  return {
    kind: 'zoned',
    value: clockOf.future(value.d, value.t),
    time_zone: 'Europe/Vienna',
  };
}

function invitationSnapshot(
  spec: InvitationSpec,
  ctx: DemoSeedContext,
  clockOf: Clock
) {
  const organizer = party(spec.organizer);
  return {
    id: ctx.ids.uuid(`email-invitation:${spec.key}:${spec.method}`),
    uid: `${spec.key}@alpenblick.example`,
    method: spec.method,
    sequence: spec.sequence ?? 0,
    status: spec.method === 'cancel' ? 'CANCELLED' : null,
    title: ctx.text(spec.title),
    organizer: { email: organizer.email, name: organizer.name },
    attendees: spec.attendees.map((attendee) => {
      const found = party(attendee.party);
      return {
        email: found.email,
        name: found.name,
        participation_status: attendee.status ?? null,
      };
    }),
    comment: spec.comment ? ctx.text(spec.comment) : null,
    location: spec.location ? ctx.text(spec.location) : null,
    description: spec.description ? ctx.text(spec.description) : null,
    start: invitationTime(spec.start, clockOf),
    end: invitationTime(spec.end, clockOf),
    recurrence: spec.recurrence ?? [],
    conference_url: null,
  };
}

function invitationBytes(
  invite: ReturnType<typeof invitationSnapshot>,
  timestamp: string
) {
  const encoder = new TextEncoder();
  const utc = (value: string) =>
    new Date(value)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
  const text = (value: string) =>
    value
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/([,;])/g, '\\$1');
  const time = (name: string, date: typeof invite.start) =>
    date.kind === 'date'
      ? name + ';VALUE=DATE:' + date.value.replace(/-/g, '')
      : name + ':' + utc(date.value);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Alpenblick//Demo//DE',
    'METHOD:' + invite.method.toUpperCase(),
    'BEGIN:VEVENT',
    'UID:' + invite.uid,
    'DTSTAMP:' + utc(timestamp),
    time('DTSTART', invite.start),
    time('DTEND', invite.end),
    'SEQUENCE:' + invite.sequence,
    'SUMMARY:' + text(invite.title),
    'ORGANIZER:mailto:' + invite.organizer.email,
    ...invite.attendees.map(
      (a) =>
        'ATTENDEE' +
        (a.participation_status ? ';PARTSTAT=' + a.participation_status : '') +
        ':mailto:' +
        a.email
    ),
    ...(invite.description ? ['DESCRIPTION:' + text(invite.description)] : []),
    ...(invite.location ? ['LOCATION:' + text(invite.location)] : []),
    ...(invite.comment ? ['COMMENT:' + text(invite.comment)] : []),
    ...(invite.status ? ['STATUS:' + invite.status] : []),
    ...invite.recurrence,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  // Fold on character boundaries since the 75-octet limit also covers UTF-8 text.
  const folded: string[] = [];
  for (const line of lines) {
    let part = '',
      size = 0;
    for (const ch of line) {
      const n = encoder.encode(ch).length;
      if (size + n > 75) {
        folded.push(part);
        part = ' ';
        size = 1;
      }
      part += ch;
      size += n;
    }
    folded.push(part);
  }
  return encoder.encode(folded.join('\r\n') + '\r\n');
}

// --- threads --------------------------------------------------------------------------

export type MailboxInfo = {
  linkId: string;
  ownerId: string;
  /** The address mail to this inbox goes to. */
  address: string;
};

export type BuiltThread = {
  thread: EmailThreadRow;
  messages: (EmailMessageRow & { attachments: SeededAttachment[] })[];
  share?: { access: 'VIEW' | 'COMMENT' | 'EDIT'; by: string };
  reminder?: { remindAt: string; returnedAt: string | null };
};

function prefixed(
  subject: string,
  prefix: MessageSpec['prefix'],
  locale: 'de' | 'en'
): string {
  if (prefix === 'reply') return `${locale === 'de' ? 'AW' : 'Re'}: ${subject}`;
  if (prefix === 'forward')
    return `${locale === 'de' ? 'WG' : 'Fwd'}: ${subject}`;
  return subject;
}

/** Lena's (or a teammate's) signature HTML from the inbox settings. */
export type SignatureLookup = (fromKey: string) => string | null;

export function buildThread(
  spec: ThreadSpec,
  ctx: DemoSeedContext,
  clockOf: Clock,
  mailbox: MailboxInfo,
  labelIdOf: (key: string) => string | undefined,
  signatureOf: SignatureLookup
): BuiltThread {
  const locale = ctx.locale;
  const threadId = ctx.ids.uuid(`email-thread:${spec.key}`);
  const subject = ctx.text(spec.subject);
  const ownAddress = mailbox.address.toLowerCase();
  const messages: BuiltThread['messages'] = [];
  const unreadCount =
    spec.unread === true
      ? 1
      : typeof spec.unread === 'number'
        ? spec.unread
        : 0;

  // Inbound messages that end the thread stay unread.
  const inboundIndexes = spec.messages
    .map((message, index) => ({ message, index }))
    .filter(
      ({ message }) =>
        party(message.from).email.toLowerCase() !== ownAddress && !message.draft
    )
    .map(({ index }) => index);
  const unreadIndexes = new Set(
    inboundIndexes.slice(-unreadCount || undefined)
  );
  if (!unreadCount) unreadIndexes.clear();

  let previous: { party: Party; html: string; text: string } | undefined;
  spec.messages.forEach((messageSpec, index) => {
    const messageKey = `${spec.key}:${index}`;
    const id = ctx.ids.uuid(`email-message:${messageKey}`);
    const sender = party(messageSpec.from);
    const fromOwn = sender.email.toLowerCase() === ownAddress;
    const isDraft = Boolean(messageSpec.draft);
    const time = clockOf.past(messageSpec.at);
    const prefix = messageSpec.prefix ?? (index === 0 ? 'none' : 'reply');
    const messageSubject = messageSpec.subject
      ? ctx.text(messageSpec.subject)
      : prefixed(subject, prefix, locale);

    let mainHtml: string;
    let mainText: string;
    if (messageSpec.html) {
      mainHtml = ctx.text(messageSpec.html);
      mainText = htmlToText(mainHtml);
    } else {
      const body = messageSpec.body ? ctx.text(messageSpec.body) : '';
      const ownSignature = fromOwn ? signatureOf(messageSpec.from) : null;
      const signature = messageSpec.noSignature
        ? ''
        : (ownSignature ?? signatureHtml(sender, locale));
      mainHtml = `<div dir="ltr">${paragraphsToHtml(body)}${signature ? `\n${signature}` : ''}</div>`;
      mainText = `${body.trim()}${
        messageSpec.noSignature
          ? ''
          : ownSignature
            ? `\n\n${htmlToText(ownSignature)}`
            : signatureText(sender, locale)
      }`;
    }

    const quote =
      previous && !messageSpec.noQuote && !messageSpec.html
        ? `\n<div class="gmail_quote"><div dir="ltr" class="gmail_attr">${quoteAttribution(previous.party, locale)}<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex">${previous.html}</blockquote></div>`
        : '';
    const quoteText =
      quote && previous
        ? `\n\n${previous.party.name} <${previous.party.email}> ${locale === 'de' ? 'schrieb' : 'wrote'}:\n${previous.text
            .split('\n')
            .map((line) => `> ${line}`)
            .join('\n')}`
        : '';

    const invitation = messageSpec.invitation
      ? invitationSnapshot(messageSpec.invitation, ctx, clockOf)
      : null;
    const attachments = attachmentRows(
      [
        ...(messageSpec.attachments ?? []),
        ...(messageSpec.invitation ? [{ ics: true as const }] : []),
      ],
      messageKey,
      ctx,
      time,
      invitation ? invitationBytes(invitation, time) : undefined
    );
    const labelIds = [
      ...new Set(
        [...(spec.labels ?? []), ...(messageSpec.labels ?? [])]
          .map(labelIdOf)
          .filter((value): value is string => Boolean(value))
      ),
    ];
    const systemLabels = isDraft
      ? ['DRAFT']
      : fromOwn
        ? ['SENT']
        : [
            'INBOX',
            (messageSpec.primary ?? !spec.noise)
              ? 'CATEGORY_PERSONAL'
              : 'CATEGORY_UPDATES',
          ];
    const scheduledAt = messageSpec.scheduled
      ? 'inDays' in messageSpec.scheduled
        ? clockOf.future(messageSpec.scheduled.inDays, messageSpec.scheduled.t)
        : clockOf.past(messageSpec.scheduled)
      : null;

    messages.push({
      id,
      threadId,
      linkId: mailbox.linkId,
      providerId: `msg-${id.slice(0, 13)}`,
      subject: messageSubject,
      snippet: snippetOf(mainText),
      from: contactOf(messageSpec.from),
      to: messageSpec.to.map(contactOf),
      cc: (messageSpec.cc ?? []).map(contactOf),
      bcc: [],
      internalDateTs: isDraft ? null : time,
      sentAt: fromOwn && !isDraft ? time : null,
      isRead:
        isDraft || fromOwn
          ? true
          : (messageSpec.read ?? !unreadIndexes.has(index)),
      isStarred: Boolean(messageSpec.starred),
      isSent: fromOwn && !isDraft,
      isDraft,
      draftGeneration: isDraft ? 1 : 0,
      providerIsPrimary: messageSpec.primary ?? !spec.noise,
      inJunk: Boolean(spec.junk),
      inTrash: Boolean(spec.trash),
      labelIds: [...systemLabels, ...labelIds],
      bodyHtml: `${mainHtml}${quote}`,
      bodyText: `${mainText}${quoteText}`,
      bodyReplyless: mainHtml,
      bodyMacro: null,
      attachments,
      attachmentsDraft: [],
      attachmentsForwarded: [],
      calendarInvitations: invitation ? [invitation] : [],
      scheduledSendTime: scheduledAt,
      scheduledSendStatus: scheduledAt ? 'PENDING' : null,
      replyingToId:
        index > 0 && messages[index - 1] ? messages[index - 1]!.id : null,
      macroDraft: isDraft,
      readReceipt:
        messageSpec.opens !== undefined && fromOwn && !isDraft
          ? {
              openCount: messageSpec.opens,
              firstOpenedAt: messageSpec.opens
                ? new Date(Date.parse(time) + 42 * 60_000).toISOString()
                : null,
              lastOpenedAt: messageSpec.opens
                ? new Date(Date.parse(time) + 5 * 3_600_000).toISOString()
                : null,
            }
          : null,
      createdAt: time,
      updatedAt: time,
    });
    previous = { party: sender, html: mainHtml, text: mainText };
  });

  const times = messages.map((message) => message.createdAt).sort();
  const first = times[0] ?? clockOf.past({ ago: 60 });
  const last = times.at(-1) ?? first;
  const hasInbound = messages.some(
    (message) => !message.isSent && !message.isDraft
  );
  const reminder = spec.reminder
    ? spec.reminder.returnedAgo !== undefined
      ? {
          remindAt: clockOf.past({ ago: spec.reminder.returnedAgo }),
          returnedAt: clockOf.past({ ago: spec.reminder.returnedAgo }),
        }
      : {
          remindAt: clockOf.future(
            spec.reminder.inDays ?? 1,
            spec.reminder.t ?? '08:00'
          ),
          returnedAt: null,
        }
    : undefined;

  const thread: EmailThreadRow = {
    id: threadId,
    linkId: mailbox.linkId,
    ownerId: mailbox.ownerId,
    providerId: `thr-${threadId.slice(0, 13)}`,
    projectId: null,
    inboxVisible:
      hasInbound && !spec.done && !(reminder && !reminder.returnedAt),
    reminderReturnedAt: reminder?.returnedAt ?? null,
    viewedAt: messages.every((message) => message.isRead) ? last : null,
    favorited: Boolean(spec.favorite),
    focus: spec.focus
      ? {
          isFocus: true,
          category: spec.focus.category,
          importance: spec.focus.importance,
          needsReply: spec.focus.needsReply,
          needsFollowUp: spec.focus.needsFollowUp,
          importanceTrend: spec.focus.importanceTrend,
          classifiedAt: last,
          dueOn:
            spec.focus.dueInDays !== undefined
              ? clockOf.day(spec.focus.dueInDays)
              : null,
        }
      : null,
    createdAt: first,
    updatedAt: last,
  };

  return {
    thread,
    messages,
    share: spec.shareAccess
      ? { access: spec.shareAccess, by: spec.mailbox }
      : undefined,
    reminder,
  };
}
