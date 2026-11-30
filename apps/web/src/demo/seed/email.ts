/**
 * Mail for both worlds: Lena's Gmail inbox and the shared Outlook inbox
 * vertrieb@alpenblick.example (Lena, Sophie and Jonas are its delegates),
 * about 85 threads with labels, Signal/Noise, attachments, invitations,
 * drafts, scheduled sends, reminders, spam and trash. Content lives in
 * `seed/email/*`; ids are the same in German and English.
 */
import { emailImageUrl } from '../assets/email/images';
import {
  EMAIL_TABLES,
  type EmailBlockRow,
  type EmailFilterRow,
  type EmailLabelRow,
  type EmailLinkExtras,
  type EmailLinkRow,
  type EmailMessageRow,
  type EmailReminderRow,
  type EmailThreadRow,
  type EmailThreadShareRow,
} from '../handlers/email/model';
import type { DemoWorld } from '../store/types';
import { calendarEventIdFor } from '../handlers/email/invitations';
import { buildThread, createClock, type MailboxInfo } from './email/build';
import { CUSTOMER_THREADS } from './email/threads-customers';
import { OTHER_THREADS } from './email/threads-other';
import { TEAM_THREADS } from './email/threads-team';
import { VERTRIEB_THREADS } from './email/threads-vertrieb';
import { type DemoSeedContext, registerSeed } from './registry';
import { DEMO_PEOPLE, DEMO_NEW_HIRE } from './world';

/** Bump when the seeded mail changes (saved worlds are reseeded). */
export const EMAIL_SEED_VERSION = 2;

export const SHARED_INBOX_ADDRESS = 'vertrieb@alpenblick.example';

type LabelDef = {
  key: string;
  link: 'lena' | 'vertrieb';
  name: { de: string; en: string };
  hidden?: boolean;
};

const LABELS: LabelDef[] = [
  { key: 'kunden', link: 'lena', name: { de: 'Kunden', en: 'Customers' } },
  { key: 'kunden-donautal', link: 'lena', name: { de: 'Kunden/Donautal', en: 'Customers/Donautal' } },
  { key: 'kunden-feldkirch', link: 'lena', name: { de: 'Kunden/Stadtwerke Feldkirch', en: 'Customers/Stadtwerke Feldkirch' } },
  { key: 'kunden-kaltenbach', link: 'lena', name: { de: 'Kunden/Kaltenbach', en: 'Customers/Kaltenbach' } },
  { key: 'kunden-hofmann', link: 'lena', name: { de: 'Kunden/Hofmann', en: 'Customers/Hofmann' } },
  { key: 'angebote', link: 'lena', name: { de: 'Angebote', en: 'Proposals' } },
  { key: 'rechnungen', link: 'lena', name: { de: 'Rechnungen', en: 'Invoices' } },
  { key: 'vertraege', link: 'lena', name: { de: 'Verträge', en: 'Contracts' } },
  { key: 'finanzen', link: 'lena', name: { de: 'Finanzen', en: 'Finance' } },
  { key: 'partner', link: 'lena', name: { de: 'Partner', en: 'Partners' } },
  { key: 'intern', link: 'lena', name: { de: 'Intern', en: 'Internal' } },
  { key: 'messe', link: 'lena', name: { de: 'Messe 2027', en: 'Trade fair 2027' } },
  { key: 'recruiting', link: 'lena', name: { de: 'Recruiting', en: 'Recruiting' } },
  { key: 'newsletter', link: 'lena', name: { de: 'Newsletter', en: 'Newsletters' }, hidden: true },
  { key: 'v-anfrage', link: 'vertrieb', name: { de: 'Anfrage', en: 'Inquiry' } },
  { key: 'v-dringend', link: 'vertrieb', name: { de: 'Dringend', en: 'Urgent' } },
  { key: 'v-wartet', link: 'vertrieb', name: { de: 'Wartet auf Antwort', en: 'Waiting for reply' } },
  { key: 'v-partner', link: 'vertrieb', name: { de: 'Partneranfrage', en: 'Partner request' } },
];

const SYSTEM_LABELS = ['INBOX', 'SENT', 'DRAFT', 'IMPORTANT', 'CATEGORY_PERSONAL', 'CATEGORY_UPDATES', 'SPAM', 'TRASH'];

function person(key: string) {
  const found = DEMO_PEOPLE.find((candidate) => candidate.key === key);
  if (!found) throw new Error(`[demo] unknown person ${key}`);
  return found;
}

function lenaSignature(ctx: DemoSeedContext): string {
  const lena = person('lena');
  const role = ctx.text(lena.role);
  const address = ctx.text({
    de: 'Alpenblick Software GmbH · Mariahilfer Straße 47 · 1060 Wien',
    en: 'Alpenblick Software GmbH · Mariahilfer Straße 47 · 1060 Vienna, Austria',
  });
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#5f6b7a;line-height:1.5"><b style="color:#1f4e5f">Lena Hofer</b><br>${role}<br>${address}<br>T ${lena.phone} · <a href="https://alpenblick.example">alpenblick.example</a><br><img src="${emailImageUrl('logo-alpenblick')}" width="150" height="36" alt="Alpenblick"></div>`;
}

function vertriebSignature(ctx: DemoSeedContext): string {
  const line = ctx.text({
    de: 'Ihr Vertriebsteam · Alpenblick Software GmbH<br>vertrieb@alpenblick.example · +43 1 555 0100<br>Mariahilfer Straße 47 · 1060 Wien',
    en: 'Your sales team · Alpenblick Software GmbH<br>vertrieb@alpenblick.example · +43 1 555 0100<br>Mariahilfer Straße 47 · 1060 Vienna, Austria',
  });
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#5f6b7a;line-height:1.5"><b style="color:#1f4e5f">Alpenblick</b><br>${line}<br><img src="${emailImageUrl('logo-alpenblick')}" width="150" height="36" alt="Alpenblick"></div>`;
}

function linkRow(
  ctx: DemoSeedContext,
  key: string,
  values: Partial<EmailLinkRow> & Pick<EmailLinkRow, 'email_address' | 'macro_id'>,
  extras: EmailLinkExtras
): EmailLinkRow {
  const id = ctx.ids.uuid(`email-link:${key}`);
  return {
    id,
    fusionauth_user_id: ctx.ids.uuid(`fusionauth:${key}`),
    is_primary: true,
    provider: 'GMAIL',
    is_sync_active: true,
    sync_status: 'UP_TO_DATE',
    needs_reauth: false,
    needs_calendar_permission: false,
    calendar_disabled: false,
    has_calendar_data: false,
    photo_url: null,
    settings: { signature: null },
    created_at: ctx.at({ days: -400 }),
    updated_at: ctx.at({ hours: -2 }),
    ...values,
    demo: extras,
  };
}

function seedLinks(world: DemoWorld, ctx: DemoSeedContext) {
  const links = (world.tables[EMAIL_TABLES.links] ??= {}) as Record<string, EmailLinkRow>;
  const lena = person('lena');
  const lenaId = ctx.ids.uuid(`email-link:${lena.key}`);
  const existing = links[lenaId];
  links[lenaId] = {
    ...(existing ?? linkRow(ctx, lena.key, { email_address: lena.email, macro_id: lena.userId }, {} as EmailLinkExtras)),
    has_calendar_data: true,
    settings: {
      ...(existing?.settings ?? {}),
      signature: lenaSignature(ctx),
      signature_on_replies_forwards: true,
      read_receipts_enabled: true,
    },
    demo: {
      displayName: lena.name,
      sendAs: [
        { emailAddress: lena.email, displayName: lena.name },
        { emailAddress: 'l.hofer@alpenblick.example', displayName: lena.name },
      ],
      delegates: [],
      draftIsSignal: true,
      signatureOnRepliesForwards: true,
    },
  };

  const shared = linkRow(
    ctx,
    'vertrieb',
    {
      email_address: SHARED_INBOX_ADDRESS,
      macro_id: `macro|${SHARED_INBOX_ADDRESS}`,
      provider: 'OUTLOOK',
      created_at: ctx.at({ days: -220 }),
      settings: {
        signature: vertriebSignature(ctx),
        signature_on_replies_forwards: true,
        read_receipts_enabled: false,
      },
    },
    {
      displayName: ctx.text({ de: 'Alpenblick Vertrieb', en: 'Alpenblick Sales' }),
      sendAs: [
        {
          emailAddress: SHARED_INBOX_ADDRESS,
          displayName: ctx.text({ de: 'Alpenblick Vertrieb', en: 'Alpenblick Sales' }),
        },
      ],
      delegates: [
        person('lena').userId,
        person('sophie').userId,
        person('jonas').userId,
        DEMO_NEW_HIRE.userId,
      ],
      draftIsSignal: true,
      signatureOnRepliesForwards: true,
    }
  );
  links[shared.id] = shared;

  // Teammates' own inboxes: only the threads they shared with Lena show.
  for (const key of ['sophie', 'jonas', 'max']) {
    const owner = person(key);
    const row = linkRow(
      ctx,
      key,
      { email_address: owner.email, macro_id: owner.userId },
      {
        displayName: owner.name,
        sendAs: [{ emailAddress: owner.email, displayName: owner.name }],
        delegates: [],
        draftIsSignal: true,
        signatureOnRepliesForwards: false,
      }
    );
    links[row.id] = row;
  }

  return {
    lena: { linkId: lenaId, ownerId: lena.userId, address: lena.email },
    vertrieb: { linkId: shared.id, ownerId: shared.macro_id, address: SHARED_INBOX_ADDRESS },
    sophie: { linkId: ctx.ids.uuid('email-link:sophie'), ownerId: person('sophie').userId, address: person('sophie').email },
    jonas: { linkId: ctx.ids.uuid('email-link:jonas'), ownerId: person('jonas').userId, address: person('jonas').email },
    max: { linkId: ctx.ids.uuid('email-link:max'), ownerId: person('max').userId, address: person('max').email },
  } satisfies Record<string, MailboxInfo>;
}

type CalendarTiming = {
  allDay: boolean;
  startDay: number;
  endDay: number;
  startTime: string;
  endTime: string;
  timeZone: string;
};

function dayIso(day: number): string {
  const text = String(day);
  return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`;
}

/** Vienna wall time → UTC (winter time, as the demo's season). */
function localIso(day: number, time: string): string {
  const [hours = '0', minutes = '0'] = time.split(':');
  const utc = Date.parse(`${dayIso(day)}T00:00:00Z`) + (Number(hours) * 60 + Number(minutes) - 60) * 60_000;
  return new Date(utc).toISOString();
}

/**
 * Invitations whose event the calendar also holds show that event's time,
 * title and place, so the mail card and the calendar agree.
 */
function alignInvitations(world: DemoWorld, messages: Record<string, EmailMessageRow>) {
  const events = (world.tables.cal_events ?? {}) as Record<
    string,
    { title?: string; location?: string | null; timing?: CalendarTiming; recurrence?: string[] }
  >;
  for (const message of Object.values(messages)) {
    message.calendarInvitations = message.calendarInvitations.map((raw) => {
      const snapshot = raw as Record<string, unknown>;
      const eventId = calendarEventIdFor(String(snapshot.uid ?? ''));
      const event = eventId ? events[eventId] : undefined;
      const timing = event?.timing;
      if (!event || !timing) return raw;
      const recurring = (event.recurrence ?? []).length > 0;
      const start = timing.allDay
        ? { kind: 'date', value: dayIso(timing.startDay) }
        : { kind: 'zoned', value: localIso(timing.startDay, timing.startTime), time_zone: 'Europe/Vienna' };
      const end = timing.allDay
        ? { kind: 'date', value: dayIso(timing.endDay) }
        : { kind: 'zoned', value: localIso(timing.endDay, timing.endTime), time_zone: 'Europe/Vienna' };
      // A one-off event already past keeps the invitation's own (upcoming) time.
      if (!recurring && Date.parse(String((end as { value: string }).value)) < Date.now()) return raw;
      return {
        ...snapshot,
        title: event.title ?? snapshot.title,
        location: event.location ?? snapshot.location,
        start,
        end,
        recurrence: event.recurrence ?? snapshot.recurrence,
      };
    });
  }
}

registerSeed(
  'email',
  (world, ctx) => {
    const mailboxes = seedLinks(world, ctx);
    const clock = createClock(ctx.now);

    // Labels: Gmail user labels for Lena, Outlook categories for the shared inbox.
    const labels: Record<string, EmailLabelRow> = {};
    const labelIds = new Map<string, string>();
    LABELS.forEach((label, index) => {
      const linkId = mailboxes[label.link].linkId;
      const providerLabelId =
        label.link === 'lena' ? `Label_${index + 11}` : `category-${label.key}`;
      const id = ctx.ids.uuid(`email-label:${label.key}`);
      labels[id] = {
        id,
        linkId,
        providerLabelId,
        name: ctx.text(label.name),
        type: 'User',
        labelListVisibility: label.hidden ? 'LabelHide' : 'LabelShow',
        messageListVisibility: 'Show',
        createdAt: ctx.at({ days: -300 + index }),
      };
      labelIds.set(label.key, providerLabelId);
    });
    for (const [linkKey, mailbox] of Object.entries(mailboxes)) {
      if (linkKey !== 'lena' && linkKey !== 'vertrieb') continue;
      for (const system of SYSTEM_LABELS) {
        const id = ctx.ids.uuid(`email-label:${linkKey}:${system}`);
        labels[id] = {
          id,
          linkId: mailbox.linkId,
          providerLabelId: system,
          name: system,
          type: 'System',
          labelListVisibility: 'LabelHide',
          messageListVisibility: 'Hide',
          createdAt: ctx.at({ days: -400 }),
        };
      }
    }
    world.tables[EMAIL_TABLES.labels] = labels;

    const signatures: Record<string, string | null> = {
      lena: lenaSignature(ctx),
      vertrieb: vertriebSignature(ctx),
    };

    const threads: Record<string, EmailThreadRow> = {};
    const messages: Record<string, EmailMessageRow> = {};
    const shares: Record<string, EmailThreadShareRow> = {};
    const reminders: Record<string, EmailReminderRow> = {};
    const lenaId = person('lena').userId;

    for (const spec of [
      ...CUSTOMER_THREADS,
      ...TEAM_THREADS,
      ...VERTRIEB_THREADS,
      ...OTHER_THREADS,
    ]) {
      const built = buildThread(
        spec,
        ctx,
        clock,
        mailboxes[spec.mailbox],
        (key) => labelIds.get(key),
        (fromKey) => signatures[fromKey] ?? null
      );
      threads[built.thread.id] = built.thread;
      for (const message of built.messages) messages[message.id] = message;
      if (built.share) {
        const id = `${built.thread.id}:${lenaId}`;
        shares[id] = {
          id,
          threadId: built.thread.id,
          userId: lenaId,
          accessLevel: built.share.access,
          sharedBy: mailboxes[spec.mailbox].ownerId,
          createdAt: built.thread.updatedAt,
        };
      }
      if (built.reminder) {
        reminders[built.thread.id] = {
          id: built.thread.id,
          threadId: built.thread.id,
          userId: lenaId,
          remindAt: built.reminder.remindAt,
          returnedAt: built.reminder.returnedAt,
          note: null,
          createdAt: built.thread.updatedAt,
          updatedAt: built.thread.updatedAt,
        };
      }
    }
    alignInvitations(world, messages);
    world.tables[EMAIL_TABLES.threads] = threads;
    world.tables[EMAIL_TABLES.messages] = messages;
    world.tables[EMAIL_TABLES.shares] = shares;
    world.tables[EMAIL_TABLES.reminders] = reminders;

    // Sender rules Lena made: newsletters stay Noise, monitoring too.
    const filters: EmailFilterRow[] = [
      {
        id: ctx.ids.uuid('email-filter:logistik-digital'),
        linkId: mailboxes.lena.linkId,
        emailAddress: null,
        emailDomain: 'logistik-digital.example',
        isImportant: false,
        createdAt: ctx.at({ days: -60 }),
      },
      {
        id: ctx.ids.uuid('email-filter:monitoring'),
        linkId: mailboxes.lena.linkId,
        emailAddress: 'monitoring@status.alpenblick.example',
        emailDomain: null,
        isImportant: false,
        createdAt: ctx.at({ days: -45 }),
      },
      {
        id: ctx.ids.uuid('email-filter:donautal'),
        linkId: mailboxes.lena.linkId,
        emailAddress: null,
        emailDomain: 'donautal-logistik.example',
        isImportant: true,
        createdAt: ctx.at({ days: -20 }),
      },
    ];
    world.tables[EMAIL_TABLES.filters] = Object.fromEntries(
      filters.map((filter) => [filter.id, filter])
    );

    const blocks: EmailBlockRow[] = [
      {
        id: ctx.ids.uuid('email-block:krypto'),
        linkId: mailboxes.lena.linkId,
        emailAddress: 'info@krypto-chance.example',
        createdAt: ctx.at({ days: -3 }),
        junkedMessageIds: [],
      },
    ];
    world.tables[EMAIL_TABLES.blocks] = Object.fromEntries(
      blocks.map((block) => [block.id, block])
    );
    world.tables[EMAIL_TABLES.sends] = {};
    world.tables[EMAIL_TABLES.uploads] = {};
    world.kv['email:seeded-at'] = ctx.now.toISOString();
  },
  { version: EMAIL_SEED_VERSION }
);
