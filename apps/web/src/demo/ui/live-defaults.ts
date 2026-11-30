/**
 * The three live events the demo controls offer, played through the owning
 * domains' own write paths, so each lands in the data (and survives a
 * reload) and reaches the page the way the backend would push it:
 *
 * - Sophie writes in #vertrieb: the channels domain's presenter hook
 *   (`__MACRO_DEMO__.comms.post`), which stores the message, pushes it and
 *   files the mention.
 * - Donautal replies by email: `deliverInbound` of the email domain, in the
 *   thread with Donautal (a `refresh_email` frame and a `new_email`
 *   notification).
 * - Max assigns a task: the assignee property through the tasks domain's
 *   `setValue` (activity and list refresh) and a `task_assigned`
 *   notification through the notifications domain.
 *
 * Each is available only when its domain has the data it needs.
 */
import { focusRoute } from '../guide/focus';
import { notify } from '../handlers/channels-calls-notifications/notify';
import type { EmailContact, EmailMessageRow } from '../handlers/email/model';
import { emailTables } from '../handlers/email/model';
import { deliverInbound } from '../handlers/email/ops';
import { SYS } from '../handlers/tasks-projects-databases/model';
import {
  valueOf as propertyValue,
  referenceIds,
  setValue,
  V,
} from '../handlers/tasks-projects-databases/properties';
import {
  isTaskDone,
  type TaskRow,
  tasksTable,
} from '../handlers/tasks-projects-databases/tasks';
import { DEMO_COMPANIES, DEMO_PEOPLE, type DemoPerson } from '../seed/world';
import { getDemoStore } from '../store/current';
import type { DemoStore } from '../store/store';
import type { DemoLocale } from '../store/types';
import type { DemoLiveEventResult } from './extensions';

type CommsHooks = {
  post(
    channelName: string,
    personKey: string,
    text: string,
    mention?: boolean
  ): string | undefined;
};

function signedInStore(): DemoStore | undefined {
  try {
    const store = getDemoStore();
    return store.session.signedIn && store.session.userId ? store : undefined;
  } catch {
    return undefined;
  }
}

function person(key: string): DemoPerson | undefined {
  return DEMO_PEOPLE.find((candidate) => candidate.key === key);
}

/* ------------------------------------------------------------- message */

const SALES_CHANNEL = /^#?(vertrieb|sales)$/i;
const SALES_CHANNEL_NAMES = ['vertrieb', 'sales'];

const SOPHIE_UPDATE: Record<DemoLocale, string> = {
  de: 'kurzes Update: Donautal hat das Angebot intern freigegeben 🎉 Herr Ebner schickt den unterschriebenen Auftrag bis Freitag. Können wir den Kick-off für KW 2 einplanen?',
  en: 'quick update: Donautal approved the offer internally 🎉 Mr Ebner will send the signed order by Friday. Can we plan the kick-off for week 2?',
};

function commsHooks(): CommsHooks | undefined {
  const api = window.__MACRO_DEMO__ as unknown as
    | { comms?: Partial<CommsHooks> }
    | undefined;
  const post = api?.comms?.post;
  return typeof post === 'function'
    ? { post: (...args) => post.apply(api?.comms, args) }
    : undefined;
}

export function messageEventAvailable(): boolean {
  return Boolean(signedInStore() && commsHooks());
}

export function playMessageEvent(): DemoLiveEventResult | undefined {
  const store = signedInStore();
  const hooks = commsHooks();
  if (!store || !hooks) return undefined;
  const text = SOPHIE_UPDATE[store.locale];
  const posted = SALES_CHANNEL_NAMES.some(
    (name) => hooks.post(name, 'sophie', text, true) !== undefined
  );
  if (!posted) throw new Error('the sales channel has no Sophie');
  return {
    route: focusRoute({ kind: 'channel', name: SALES_CHANNEL }) ?? '/channels',
  };
}

/* --------------------------------------------------------------- email */

const DONAUTAL = DEMO_COMPANIES.find((company) => company.key === 'donautal');

function isDonautal(contact: EmailContact | null | undefined): boolean {
  return Boolean(
    DONAUTAL && contact?.email.toLowerCase().endsWith(`@${DONAUTAL.domain}`)
  );
}

/** The latest message of the viewer's thread with Donautal. */
function donautalMessage(store: DemoStore): EmailMessageRow | undefined {
  const tables = emailTables(store);
  const viewer = store.session.userId;
  return tables.messages
    .list(
      (message) =>
        !message.isDraft &&
        !message.inTrash &&
        (isDonautal(message.from) || message.to.some(isDonautal)) &&
        tables.threads.get(message.threadId)?.ownerId === viewer
    )
    .sort((a, b) =>
      (b.internalDateTs ?? b.createdAt).localeCompare(
        a.internalDateTs ?? a.createdAt
      )
    )[0];
}

function donautalReply(locale: DemoLocale, contactName: string): string {
  const de = `<p>Sehr geehrte Frau Hofer,</p><p>vielen Dank für das überarbeitete Angebot. Wir haben es heute in der Geschäftsleitung besprochen und möchten mit dem Flottenmodul für 120 Lizenzen starten.</p><p>Könnten Sie uns bis Freitag den Vertragsentwurf und die Vereinbarung zur Auftragsverarbeitung (AVV) senden? Für den Kick-off passt uns die zweite Januarwoche.</p><p>Mit freundlichen Grüßen<br>${contactName}<br>Leiter Fuhrpark · Donautal Logistik AG<br>Tel. +49 941 555 2101</p>`;
  const en = `<p>Dear Ms Hofer,</p><p>thank you for the revised offer. We discussed it with the management board today and would like to start with the fleet module for 120 licences.</p><p>Could you send us the draft contract and the data processing agreement (DPA) by Friday? The second week of January works for the kick-off.</p><p>Kind regards<br>${contactName}<br>Head of Fleet · Donautal Logistik AG<br>Phone +49 941 555 2101</p>`;
  return `<div dir="ltr">${locale === 'de' ? de : en}</div>`;
}

export function emailEventAvailable(): boolean {
  const store = signedInStore();
  return Boolean(store && DONAUTAL && donautalMessage(store));
}

export function playEmailEvent(): DemoLiveEventResult | undefined {
  const store = signedInStore();
  const contact = DONAUTAL?.contacts[0];
  const last = store ? donautalMessage(store) : undefined;
  if (!store || !contact || !last) return undefined;
  const viewer = emailTables(store).links.get(last.linkId);
  const prefix = store.locale === 'de' ? 'AW: ' : 'Re: ';
  const subject = last.subject ?? '';
  const delivered = deliverInbound(store, {
    threadId: last.threadId,
    from: { email: contact.email, name: contact.name, photoUrl: null },
    to: [
      {
        email: viewer?.email_address ?? '',
        name: 'Lena Hofer',
        photoUrl: null,
      },
    ],
    subject: subject.startsWith(prefix) ? subject : `${prefix}${subject}`,
    html: donautalReply(store.locale, contact.name),
    replyingToId: last.id,
  });
  if (!delivered) throw new Error('the Donautal thread is gone');
  return { route: `/mail/${encodeURIComponent(last.threadId)}` };
}

/* ---------------------------------------------------------------- task */

/** Tasks a CTO would hand over, best first. */
const TASK_PREFERENCE = [
  /release notes/i,
  /qa/i,
  /audit/i,
  /sso|entra/i,
  /offline/i,
];

function assigneesOf(store: DemoStore, task: TaskRow): string[] {
  return referenceIds(propertyValue(store, task.id, SYS.ASSIGNEES));
}

/** An open task the viewer is not on yet, one the CTO would delegate. */
function delegatedTask(store: DemoStore): TaskRow | undefined {
  const viewer = store.session.userId ?? '';
  const open = tasksTable(store).list(
    (task) =>
      !task.deletedAt &&
      !isTaskDone(store, task.id) &&
      !assigneesOf(store, task).includes(viewer)
  );
  for (const pattern of TASK_PREFERENCE) {
    const found = open.find((task) => pattern.test(task.name));
    if (found) return found;
  }
  return open[0];
}

export function taskEventAvailable(): boolean {
  const store = signedInStore();
  return Boolean(store && person('max') && delegatedTask(store));
}

export function playTaskEvent(): DemoLiveEventResult | undefined {
  const store = signedInStore();
  const max = person('max');
  const task = store ? delegatedTask(store) : undefined;
  const viewer = store?.session.userId;
  if (!store || !max || !task || !viewer) return undefined;
  setValue(
    store,
    'DOCUMENT',
    task.id,
    SYS.ASSIGNEES,
    V.refs('USER', ...assigneesOf(store, task), viewer),
    max.userId
  );
  tasksTable(store).update(task.id, {
    unreadFor: [...new Set([...(task.unreadFor ?? []), viewer])],
  });
  notify(store, {
    userId: viewer,
    eventType: 'task_assigned',
    entityType: 'DOCUMENT',
    targetEntityType: 'DOCUMENT',
    entityId: task.id,
    senderId: max.userId,
    metadata: {
      __typename: 'GraphqlTaskAssignedMetadata',
      taskId: task.id,
      taskName: task.name,
      subType: 'TASK',
      assignedBy: max.userId,
      senderProfilePictureUrl: max.avatarUrl,
    },
  });
  return { route: `/tasks/${encodeURIComponent(task.id)}` };
}
