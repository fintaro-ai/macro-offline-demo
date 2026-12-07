/**
 * What a booking sets off besides the calendar entry, as the service does:
 * the confirmation (or, for a link that needs approval, the request) arrives
 * in the host's inbox, the guest becomes or stays a CRM contact of their
 * company, and the host gets a follow-up task linked to that contact and
 * company. Only bookings the signed-in person hosts reach their workspace.
 */
import { SYSTEM_PROPERTY_IDS } from '@property/constants';
import { DEMO_PEOPLE, type DemoCompanyRow } from '../../../seed/world';
import { ids } from '../../../store/ids';
import type { DemoStore } from '../../../store/store';
import { emailTables, escapeHtml, primaryLink } from '../../email/model';
import { emitRefreshEmail, publishNewEmail } from '../../email/ops';
import { V } from '../../tasks-projects-databases/properties';
import { tasksTable } from '../../tasks-projects-databases/tasks';
import { createTask } from '../../tasks-projects-databases/tasks-rest';
import { viewerOf } from '../shared/people';
import { addDays, isoDate, localToUtcMs } from '../shared/time';
import type { BookingRow } from './model';

/** The sender of booking mail, as the service sends it. */
export const BOOKING_MAIL_SENDER = {
  email: 'buchungen@macro.com',
  name: 'Macro',
} as const;

export type BookingEffects = {
  threadId: string | null;
  contactId: string | null;
  companyId: string | null;
  taskId: string | null;
};

type Locale = 'de' | 'en';

function hostName(userId: string): string {
  return (
    DEMO_PEOPLE.find((person) => person.userId === userId)?.name ??
    userId.replace(/^macro\|/, '')
  );
}

function hostEmail(userId: string): string {
  return (
    DEMO_PEOPLE.find((person) => person.userId === userId)?.email ??
    userId.replace(/^macro\|/, '')
  );
}

/** `Di., 15. Dez. 2026, 18:30` in `timeZone`, in the world's language. */
export function bookingWhen(
  row: Pick<BookingRow, 'day' | 'start' | 'timeZone'>,
  timeZone: string,
  locale: Locale
): string {
  return new Intl.DateTimeFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(localToUtcMs(row.day, row.start, row.timeZone));
}

function zoneLabel(timeZone: string): string {
  return timeZone.replace(/^.*\//, '').replace(/_/g, ' ');
}

export function confirmationSubject(row: BookingRow, locale: Locale): string {
  const when = bookingWhen(row, row.timeZone, locale);
  if (row.status === 'pending')
    return locale === 'de'
      ? `Neue Anfrage: ${row.title} mit ${row.name} – ${when}`
      : `New request: ${row.title} with ${row.name} – ${when}`;
  return locale === 'de'
    ? `Bestätigt: ${row.title} mit ${row.name} – ${when}`
    : `Confirmed: ${row.title} with ${row.name} – ${when}`;
}

function confirmationHtml(row: BookingRow, locale: Locale): string {
  const de = locale === 'de';
  const when = `${bookingWhen(row, row.timeZone, locale)} (${zoneLabel(row.timeZone)})`;
  const guestWhen =
    row.guestTimeZone !== row.timeZone
      ? `<br>${de ? 'Ihre Zeit' : 'Your time'}: ${escapeHtml(
          `${bookingWhen(row, row.guestTimeZone, locale)} (${zoneLabel(row.guestTimeZone)})`
        )}`
      : '';
  const who = [...row.hosts.map(hostName), row.name].join(', ');
  const where = row.location.startsWith('https://')
    ? `<a href="${escapeHtml(row.location)}">${escapeHtml(row.location)}</a>`
    : escapeHtml(
        row.location || (de ? 'Wird noch bekannt gegeben' : 'To be announced')
      );
  const answers = Object.entries(row.answers)
    .filter(([, value]) => value.trim())
    .map(
      ([key, value]) =>
        `<strong>${escapeHtml(row.questionLabels[key] ?? key)}:</strong> ${escapeHtml(value)}`
    )
    .join('<br>');
  const intro =
    row.status === 'pending'
      ? de
        ? `${escapeHtml(row.name)} möchte einen Termin buchen. Bitte bestätigen oder ablehnen Sie die Anfrage unter Buchungslinks.`
        : `${escapeHtml(row.name)} would like to book a meeting. Approve or decline the request under Booking links.`
      : de
        ? `der Termin ist bestätigt und steht in den Kalendern aller Beteiligten.`
        : `the meeting is confirmed and on everyone's calendar.`;
  const greeting =
    row.status === 'pending'
      ? ''
      : `<p>${de ? 'Hallo' : 'Hello'} ${escapeHtml(row.name)},</p>`;
  return `<div dir="ltr">${greeting}<p>${intro}</p><p><strong>${
    de ? 'Was' : 'What'
  }:</strong> ${escapeHtml(row.title)}<br><strong>${
    de ? 'Wann' : 'When'
  }:</strong> ${escapeHtml(when)}${guestWhen}<br><strong>${
    de ? 'Wer' : 'Who'
  }:</strong> ${escapeHtml(who)}<br><strong>${
    de ? 'Wo' : 'Where'
  }:</strong> ${where}</p>${answers ? `<p>${answers}</p>` : ''}<p>${
    de
      ? 'Umbuchen oder absagen können Sie über den Link in Ihrer Einladung.'
      : 'You can reschedule or cancel with the link in your invitation.'
  }</p></div>`;
}

/** The confirmation in the signed-in host's inbox, as its own thread. */
function deliverConfirmation(
  store: DemoStore,
  row: BookingRow,
  viewer: { userId: string; email: string }
): string | null {
  const link = primaryLink(store, viewer.userId);
  if (!link) return null;
  const tables = emailTables(store);
  const threadId = ids.uuid(`email-thread:booking:${row.id}`);
  if (tables.threads.get(threadId)) return threadId;
  const locale: Locale = store.locale === 'de' ? 'de' : 'en';
  const at = new Date().toISOString();
  const html = confirmationHtml(row, locale);
  const text = html
    .replace(/<br>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
  tables.threads.insert({
    id: threadId,
    linkId: link.id,
    ownerId: link.macro_id,
    providerId: `thr-${threadId.slice(0, 13)}`,
    projectId: null,
    inboxVisible: true,
    reminderReturnedAt: null,
    viewedAt: null,
    favorited: false,
    focus: null,
    createdAt: at,
    updatedAt: at,
  });
  const messageId = ids.uuid(`email-message:booking:${row.id}`);
  const message = tables.messages.insert({
    id: messageId,
    threadId,
    linkId: link.id,
    providerId: `msg-${messageId.slice(0, 13)}`,
    subject: confirmationSubject(row, locale),
    snippet: text.slice(0, 160),
    from: { ...BOOKING_MAIL_SENDER, photoUrl: null },
    to: [{ email: row.email, name: row.name, photoUrl: null }],
    cc: row.hosts.map((userId) => ({
      email: userId === viewer.userId ? link.email_address : hostEmail(userId),
      name: hostName(userId),
      photoUrl: null,
    })),
    bcc: [],
    internalDateTs: at,
    sentAt: null,
    isRead: false,
    isStarred: false,
    isSent: false,
    isDraft: false,
    draftGeneration: 0,
    providerIsPrimary: true,
    inJunk: false,
    inTrash: false,
    labelIds: ['INBOX', 'CATEGORY_UPDATES'],
    bodyHtml: html,
    bodyText: text,
    bodyReplyless: html,
    bodyMacro: null,
    attachments: [],
    attachmentsDraft: [],
    attachmentsForwarded: [],
    calendarInvitations: [],
    scheduledSendTime: null,
    scheduledSendStatus: null,
    replyingToId: null,
    macroDraft: false,
    readReceipt: null,
    createdAt: at,
    updatedAt: at,
  });
  const thread = tables.threads.get(threadId);
  if (!thread) return null;
  emitRefreshEmail('upsert_message', link.id);
  publishNewEmail(thread, message, link.email_address);
  return threadId;
}

/**
 * The guest's CRM contact: the one with their address, else a new contact of
 * the company whose domain the address has. A guest from an unknown domain
 * gets none (contacts here always belong to a company).
 */
export function bookingContact(
  store: DemoStore,
  row: Pick<BookingRow, 'name' | 'email'>
): { contactId: string; companyId: string } | undefined {
  const email = row.email.trim().toLowerCase();
  const domain = email.split('@')[1] ?? '';
  const companies = store.table<DemoCompanyRow>('companies');
  for (const company of companies.list()) {
    const contact = company.contacts.find(
      (entry) => entry.email.toLowerCase() === email
    );
    if (contact)
      return {
        contactId: ids.uuid(`crm-contact:${company.key}:${contact.key}`),
        companyId: company.id,
      };
  }
  const company = companies.list((entry) => entry.domain === domain)[0];
  if (!company) return undefined;
  const key = `booking-${email.split('@')[0]?.replace(/[^a-z0-9]+/g, '-') ?? 'guest'}`;
  companies.upsert({
    ...company,
    contacts: [
      ...company.contacts,
      {
        key,
        name: row.name.trim() || email,
        email,
        role: { de: 'Über Buchungslink', en: 'Via booking link' },
        phone: '',
      },
    ],
  });
  return {
    contactId: ids.uuid(`crm-contact:${company.key}:${key}`),
    companyId: company.id,
  };
}

function followUpMarkdown(row: BookingRow, locale: Locale): string {
  const de = locale === 'de';
  const lines = [
    de
      ? `Gebucht über den Buchungslink „${row.title}“.`
      : `Booked through the booking link “${row.title}”.`,
    '',
    `- ${de ? 'Termin' : 'Meeting'}: ${bookingWhen(row, row.timeZone, locale)} (${zoneLabel(row.timeZone)})`,
    `- ${de ? 'Gast' : 'Guest'}: ${row.name} <${row.email}>`,
    ...Object.entries(row.answers)
      .filter(([, value]) => value.trim())
      .map(([key, value]) => `- ${row.questionLabels[key] ?? key}: ${value}`),
  ];
  if (row.location.startsWith('https://'))
    lines.push(`- ${de ? 'Call' : 'Call'}: ${row.location}`);
  return lines.join('\n');
}

/** The host's follow-up the day after the meeting, linked to the contact. */
function createFollowUp(
  store: DemoStore,
  row: BookingRow,
  ownerId: string,
  crm: { contactId: string; companyId: string } | undefined
): string {
  const locale: Locale = store.locale === 'de' ? 'de' : 'en';
  const id = ids.uuid(`task:booking-follow-up:${row.id}`);
  if (tasksTable(store).get(id)) return id;
  const task = createTask(store, {
    id,
    name:
      locale === 'de'
        ? `Nachfassen: ${row.title} mit ${row.name}`
        : `Follow up: ${row.title} with ${row.name}`,
    markdown: followUpMarkdown(row, locale),
    ownerId,
    propertyValues: [
      {
        definitionId: SYSTEM_PROPERTY_IDS.ASSIGNEES,
        value: V.refs('USER', ownerId),
      },
      {
        definitionId: SYSTEM_PROPERTY_IDS.DUE_DATE,
        value: V.date(isoDate(addDays(row.day, 1))),
      },
      ...(crm
        ? [
            {
              definitionId: SYSTEM_PROPERTY_IDS.CONTACTS,
              value: V.refs('CONTACT', crm.contactId),
            },
            {
              definitionId: SYSTEM_PROPERTY_IDS.COMPANIES,
              value: V.refs('COMPANY', crm.companyId),
            },
          ]
        : []),
    ],
  });
  return task.id;
}

/**
 * Runs a new booking's side effects. Each one stands alone: one that fails
 * leaves the booking and the others in place.
 */
export function applyBookingEffects(
  store: DemoStore,
  row: BookingRow
): BookingEffects {
  const effects: BookingEffects = {
    threadId: null,
    contactId: null,
    companyId: null,
    taskId: null,
  };
  const viewer = viewerOf(store);
  if (!viewer || !row.hosts.includes(viewer.userId)) return effects;
  const attempt = <T>(label: string, run: () => T): T | undefined => {
    try {
      return run();
    } catch (error) {
      console.error(`[demo] booking ${label} failed`, error);
      return undefined;
    }
  };
  effects.threadId =
    attempt('confirmation', () => deliverConfirmation(store, row, viewer)) ??
    null;
  const crm = attempt('CRM contact', () => bookingContact(store, row));
  effects.contactId = crm?.contactId ?? null;
  effects.companyId = crm?.companyId ?? null;
  effects.taskId =
    attempt('follow-up', () =>
      createFollowUp(store, row, viewer.userId, crm)
    ) ?? null;
  return effects;
}
