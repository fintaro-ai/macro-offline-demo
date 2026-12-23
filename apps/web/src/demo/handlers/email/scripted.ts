/**
 * Live moments: a customer answers a few seconds after Lena writes to them
 * (an offer gets its own answer, asking for the contract), and with the demo
 * tools on a new inquiry lands in the shared sales inbox once per world. Each
 * arrival is pushed as it would be by the real backend (a `refresh_email`
 * frame and a `new_email` notification).
 */

import { detach, scheduleDemoEvent } from '../../runtime/timing';
import { kiraDay } from '../../seed/kira-day';
import {
  DEMO_COMPANIES,
  DEMO_DOMAIN,
  DEMO_PACK,
  DEMO_PEOPLE,
  type DemoCompanyRow,
  type DemoPersonRow,
} from '../../seed/world';
import { createRewriter } from '../../seed/world/rewrite';
import { getDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { DEMO_TOOLS } from '../../tools';
import {
  EMAIL_KV,
  type EmailContact,
  type EmailSendRow,
  emailTables,
  escapeHtml,
  paragraphsHtml,
} from './model';
import {
  deliverInbound,
  emitRefreshEmail,
  nowIso,
  publishNewEmail,
  setReplyScript,
} from './ops';

/** How long a customer or colleague takes to answer. */
export const REPLY_DELAY_MS = 20_000;
const INQUIRY_DELAY_MS = 90_000;

export type Known = {
  contact: EmailContact;
  internal: boolean;
  formal: string;
};

/**
 * The colleague or CRM contact behind an address, read from the live world:
 * a contact the booking link or the CRM added answers like a seeded one. The
 * seed constants stand in only for a world without those tables.
 */
export function knownContact(
  store: DemoStore,
  email: string
): Known | undefined {
  const address = email.trim().toLowerCase();
  const people = store.table<DemoPersonRow>('people').list();
  const person = (people.length ? people : DEMO_PEOPLE).find(
    (candidate) => candidate.email.toLowerCase() === address
  );
  if (person) {
    return {
      contact: {
        email: person.email,
        name: person.name,
        photoUrl: person.avatarUrl,
      },
      internal: true,
      formal: person.firstName,
    };
  }
  const live = store.table<DemoCompanyRow>('companies').list();
  for (const company of live.length ? live : DEMO_COMPANIES) {
    const contact = company.contacts.find(
      (candidate) => candidate.email.toLowerCase() === address
    );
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

/** What a sent mail is about, as far as the scripted answer cares. */
export type ReplyTopic = 'general' | 'offer';

const OFFER_WORDS =
  /\b(angebot\w*|offer\w*|quote|quotation|kostenvoranschlag)\b/i;

/** An offer gets its own answer, even in a thread that was answered before. */
export function replyTopic(text: string): ReplyTopic {
  return OFFER_WORDS.test(text) ? 'offer' : 'general';
}

/**
 * The sentence every scripted answer to an offer carries, so a chapter can
 * wait for it on screen (`agent/scripts/gesamter-ablauf.ts`).
 */
export function offerAnswerLine(locale: string, internal = false): string {
  const de = locale === 'de';
  if (internal) {
    return de
      ? 'das Angebot passt so, schick es gern raus.'
      : 'the offer looks good, go ahead and send it.';
  }
  return de
    ? 'Bitte schicken Sie uns den Vertrag zur Unterschrift.'
    : 'Please send us the contract for signature.';
}

/** How the customer greets the person who wrote. */
export function salutation(store: DemoStore, senderName: string): string {
  const de = store.locale === 'de';
  // The signed-in person of the world is the one customers know by name.
  const known = DEMO_PEOPLE[0];
  if (known && senderName === known.name) {
    // Another pack's person may go by first name alone, and need not be a "Frau".
    if (DEMO_PACK.rewrite || !known.lastName) {
      return de ? `Guten Tag ${known.name}` : `Hello ${known.name}`;
    }
    return de
      ? `Sehr geehrte Frau ${known.lastName}`
      : `Dear Ms ${known.lastName}`;
  }
  return de ? `Guten Tag ${senderName}` : `Dear ${senderName}`;
}

function replyHtml(
  store: DemoStore,
  known: Known,
  senderName: string,
  topic: ReplyTopic
): string {
  const firstName = escapeHtml(senderName.split(' ')[0] ?? senderName);
  const signed = escapeHtml(known.formal);
  const de = store.locale === 'de';
  const greeting = escapeHtml(salutation(store, senderName));
  let body: string;
  if (known.internal) {
    body =
      topic === 'offer'
        ? de
          ? `<p>Hallo ${firstName},</p><p>danke dir – ${offerAnswerLine('de', true)}</p><p>LG ${signed}</p>`
          : `<p>Hi ${firstName},</p><p>thanks – ${offerAnswerLine('en', true)}</p><p>Cheers, ${signed}</p>`
        : de
          ? `<p>Hallo ${firstName},</p><p>danke dir – passt so, ich kümmere mich darum und melde mich bis morgen.</p><p>LG ${signed}</p>`
          : `<p>Hi ${firstName},</p><p>thanks – that works for me. I'll take care of it and get back to you by tomorrow.</p><p>Cheers, ${signed}</p>`;
  } else {
    body =
      topic === 'offer'
        ? de
          ? `<p>${greeting},</p><p>vielen Dank für Ihr Angebot. Wir haben es intern besprochen und sind einverstanden. ${offerAnswerLine('de')} Wir unterschreiben ihn gleich nach Eingang.</p><p>Mit freundlichen Grüßen<br>${signed}</p>`
          : `<p>${greeting},</p><p>thank you for your offer. We have discussed it internally and agree. ${offerAnswerLine('en')} We will sign it as soon as it arrives.</p><p>Kind regards<br>${signed}</p>`
        : de
          ? `<p>${greeting},</p><p>vielen Dank für Ihre Nachricht. Ich habe sie an die Kolleginnen und Kollegen weitergegeben und melde mich bis morgen mit einer ausführlichen Rückmeldung.</p><p>Mit freundlichen Grüßen<br>${signed}</p>`
          : `<p>${greeting},</p><p>thank you for your message. I have passed it on to my colleagues and will get back to you by tomorrow with a detailed answer.</p><p>Kind regards<br>${signed}</p>`;
  }
  return `<div dir="ltr">${body}</div>`;
}

/** What an example day's customer answers in their own thread, whatever the topic. */
function dayAnswer(store: DemoStore, threadId: string): string | undefined {
  const replies = Object.entries(kiraDay(DEMO_PACK)?.replies ?? {});
  const [, reply] =
    replies.find(([key]) => ids.uuid(`email-thread:${key}`) === threadId) ?? [];
  const words = reply?.answer[store.locale];
  // In this world's names, as the thread's own mail.
  return words && createRewriter(DEMO_PACK, store.locale)?.text(words);
}

/**
 * The scripted answer to a sent mail: the first known recipient (a
 * colleague or a CRM contact) answers in the same thread after
 * `REPLY_DELAY_MS`, once per thread and topic. The answer is delivered as
 * the backend would (`deliverInbound`), so it shows in the inbox, raises a
 * new-mail notification, and appears on the company's and the contact's CRM
 * record through their domain and address.
 */
export async function scriptReply(
  store: DemoStore,
  send: EmailSendRow
): Promise<void> {
  const message = emailTables(store).messages.get(send.messageId);
  if (!message) return;
  const recipient = message.to
    .map((contact) => knownContact(store, contact.email))
    .find(Boolean);
  if (!recipient) return;
  const topic = replyTopic(
    `${message.subject ?? ''} ${message.bodyText ?? ''}`
  );
  const answer = recipient.internal
    ? undefined
    : dayAnswer(store, send.threadId);
  const key =
    answer || topic === 'general'
      ? `reply:${send.threadId}`
      : `reply:${send.threadId}:${topic}`;
  if (!markScripted(store, key)) return;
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
      html: answer
        ? `<div dir="ltr">${paragraphsHtml(answer)}</div>`
        : replyHtml(
            store,
            recipient,
            message.from?.name ?? DEMO_PEOPLE[0]?.name ?? '',
            topic
          ),
      replyingToId: message.id,
    });
  });
}

setReplyScript(scriptReply);

/** A new inquiry to the shared sales inbox, once per world. */
function deliverInquiry(store: DemoStore): void {
  const tables = emailTables(store);
  const link = tables.links.list(
    (row) => row.email_address === `vertrieb@${DEMO_DOMAIN}`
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
  const from = {
    email: 'n.kraus@pfeiffer-aufzug.example',
    name: 'Natalie Kraus',
    photoUrl: null,
  };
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
    to: [
      {
        email: link.email_address,
        name: link.demo?.displayName ?? null,
        photoUrl: null,
      },
    ],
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
    bodyText: html
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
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

// The inquiry is a demo moment, not part of the original app: only with the
// demo tools on.
if (DEMO_TOOLS) {
  scheduleDemoEvent(INQUIRY_DELAY_MS, async () => {
    const store = getDemoStore();
    await store.ready;
    detach(Promise.resolve(deliverInquiry(store)), 'email inquiry');
  });
}
