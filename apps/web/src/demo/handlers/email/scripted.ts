/**
 * Live moments: a customer answers a few seconds after Lena writes to them,
 * and a new inquiry lands in the shared sales inbox once per world. Each
 * arrival is pushed as it would be by the real backend (a `refresh_email`
 * frame and a `new_email` notification).
 */
import { getDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { detach, scheduleDemoEvent } from '../../runtime/timing';
import { DEMO_COMPANIES, DEMO_PEOPLE } from '../../seed/world';
import {
  EMAIL_KV,
  type EmailContact,
  type EmailSendRow,
  emailTables,
  escapeHtml,
} from './model';
import {
  deliverInbound,
  emitRefreshEmail,
  nowIso,
  publishNewEmail,
  setReplyScript,
} from './ops';

const REPLY_DELAY_MS = 20_000;
const INQUIRY_DELAY_MS = 90_000;

type Known = { contact: EmailContact; internal: boolean; formal: string };

function knownContact(email: string): Known | undefined {
  const address = email.toLowerCase();
  const person = DEMO_PEOPLE.find((candidate) => candidate.email === address);
  if (person) {
    return {
      contact: { email: person.email, name: person.name, photoUrl: person.avatarUrl },
      internal: true,
      formal: person.firstName,
    };
  }
  for (const company of DEMO_COMPANIES) {
    const contact = company.contacts.find((candidate) => candidate.email === address);
    if (contact) {
      return {
        contact: { email: contact.email, name: contact.name, photoUrl: null },
        internal: false,
        formal: contact.name,
      };
    }
  }
  return undefined;
}

function scripted(store: DemoStore): string[] {
  return store.kv.get<string[]>(EMAIL_KV.scripted) ?? [];
}

function markScripted(store: DemoStore, key: string): boolean {
  const done = scripted(store);
  if (done.includes(key)) return false;
  store.kv.set(EMAIL_KV.scripted, [...done, key]);
  return true;
}

function replyHtml(store: DemoStore, known: Known, senderName: string): string {
  const firstName = senderName.split(' ')[0] ?? senderName;
  const de = known.internal
    ? `<p>Hallo ${escapeHtml(firstName)},</p><p>danke dir – passt so, ich kümmere mich darum und melde mich bis morgen.</p><p>LG ${escapeHtml(known.formal)}</p>`
    : `<p>Sehr geehrte Frau Hofer,</p><p>vielen Dank für Ihre Nachricht. Ich habe sie an die Kolleginnen und Kollegen weitergegeben und melde mich bis morgen mit einer ausführlichen Rückmeldung.</p><p>Mit freundlichen Grüßen<br>${escapeHtml(known.formal)}</p>`;
  const en = known.internal
    ? `<p>Hi ${escapeHtml(firstName)},</p><p>thanks – that works for me. I'll take care of it and get back to you by tomorrow.</p><p>Cheers, ${escapeHtml(known.formal)}</p>`
    : `<p>Dear Ms Hofer,</p><p>thank you for your message. I have passed it on to my colleagues and will get back to you by tomorrow with a detailed answer.</p><p>Kind regards<br>${escapeHtml(known.formal)}</p>`;
  return `<div dir="ltr">${store.locale === 'de' ? de : en}</div>`;
}

// A reply from the first known recipient, once per thread.
setReplyScript(async (store: DemoStore, send: EmailSendRow) => {
  const message = emailTables(store).messages.get(send.messageId);
  if (!message) return;
  const recipient = message.to.map((contact) => knownContact(contact.email)).find(Boolean);
  if (!recipient) return;
  if (!markScripted(store, `reply:${send.threadId}`)) return;
  scheduleDemoEvent(REPLY_DELAY_MS, () => {
    const live = getDemoStore();
    if (live !== store) return;
    const subject = message.subject ?? '';
    const prefix = store.locale === 'de' ? 'AW: ' : 'Re: ';
    deliverInbound(store, {
      threadId: send.threadId,
      from: recipient.contact,
      to: [message.from ?? { email: '', name: null, photoUrl: null }],
      subject: subject.startsWith(prefix) ? subject : `${prefix}${subject}`,
      html: replyHtml(store, recipient, message.from?.name ?? 'Lena'),
      replyingToId: message.id,
    });
  });
});

/** A new inquiry to the shared sales inbox, once per world. */
function deliverInquiry(store: DemoStore): void {
  const tables = emailTables(store);
  const link = tables.links.list(
    (row) => row.email_address === 'vertrieb@alpenblick.example'
  )[0];
  if (!link || !markScripted(store, 'inquiry:auer')) return;
  const threadId = ids.uuid('email-thread:live-inquiry');
  if (tables.threads.get(threadId)) return;
  const at = nowIso();
  const de = store.locale === 'de';
  const subject = de
    ? 'Anfrage: Wartungsplanung für 60 Aufzüge in München'
    : 'Inquiry: maintenance planning for 60 lifts in Munich';
  const html = `<div dir="ltr">${
    de
      ? '<p>Sehr geehrte Damen und Herren,</p><p>wir betreuen rund 60 Aufzugsanlagen in München und Umgebung und suchen eine Lösung für die Planung der gesetzlichen Prüfungen und Störungseinsätze. Wäre ein Kennenlerntermin in den nächsten zwei Wochen möglich?</p><p>Mit freundlichen Grüßen<br>Natalie Kraus<br>Leiterin Service-Innendienst<br>Pfeiffer Aufzugstechnik GmbH · München<br>Tel. +49 89 555 4711</p>'
      : '<p>Dear Sir or Madam,</p><p>we maintain around 60 lift installations in and around Munich and are looking for a solution to plan the statutory inspections and call-outs. Would an introductory meeting in the next two weeks be possible?</p><p>Kind regards<br>Natalie Kraus<br>Head of Service Desk<br>Pfeiffer Aufzugstechnik GmbH · Munich<br>Phone +49 89 555 4711</p>'
  }</div>`;
  const from = { email: 'n.kraus@pfeiffer-aufzug.example', name: 'Natalie Kraus', photoUrl: null };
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
  const messageId = ids.uuid('email-message:live-inquiry:0');
  const message = tables.messages.insert({
    id: messageId,
    threadId,
    linkId: link.id,
    providerId: `msg-${messageId.slice(0, 13)}`,
    subject,
    snippet: de
      ? 'Sehr geehrte Damen und Herren, wir betreuen rund 60 Aufzugsanlagen in München und Umgebung …'
      : 'Dear Sir or Madam, we maintain around 60 lift installations in and around Munich …',
    from,
    to: [{ email: link.email_address, name: link.demo?.displayName ?? null, photoUrl: null }],
    cc: [],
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
    labelIds: ['INBOX', 'CATEGORY_PERSONAL', 'category-v-anfrage'],
    bodyHtml: html,
    bodyText: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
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
  if (!thread) return;
  emitRefreshEmail('upsert_message', link.id);
  publishNewEmail(thread, message, link.email_address);
}

scheduleDemoEvent(INQUIRY_DELAY_MS, async () => {
  const store = getDemoStore();
  await store.ready;
  detach(Promise.resolve(deliverInquiry(store)), 'email inquiry');
});
