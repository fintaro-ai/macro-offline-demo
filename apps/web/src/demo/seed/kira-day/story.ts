/**
 * The example day as it happens. The seeds end where Kira waits for the
 * viewer's decision; a show goes back to the morning and lets everything
 * happen at its moment, so nobody sees the answer before the question.
 */

import { askForApproval } from '../../handlers/channels-calls-notifications/agent-approvals';
import {
  holdAnswers,
  typing,
} from '../../handlers/channels-calls-notifications/live';
import {
  emitActivity,
  postMessage,
} from '../../handlers/channels-calls-notifications/messages';
import {
  type ActivityRow,
  type AgentApprovalRow,
  COMMS_TABLES,
  callAgentUserId,
  commsTables,
  type MessageRow,
  nowIso,
  viewerId,
} from '../../handlers/channels-calls-notifications/model';
import { DOCS_TABLES } from '../../handlers/documents-editors/model';
import { EMAIL_TABLES } from '../../handlers/email/model';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import type {
  DemoLocale,
  DemoRow,
  DemoRows,
  DemoWorld,
} from '../../store/types';
import { loadDemoSeeds, seedWorld } from '..';
import {
  DIALPAD_DEMO_LINE,
  dialpadCallRow,
  dialpadCalls,
} from '../channels-calls-notifications/dialpad';
import type { DemoDocMessage, DemoDocThread } from '../documents-editors/rows';
import { DEMO_PACK, type DemoText, demoPerson } from '../world';
import {
  DAY_ACTIVITY,
  dayApprovalId,
  ownApproval,
  ownApprovalId,
} from './approval';
import { DAY_CALL, DAY_CALL_SUMMARY } from './call';
import { DAY_DOCUMENTS } from './document';
import { expectQuestion } from './expected';
import { DAY_REPLIES } from './replies';
import { DAY_CHANNEL } from './team';

/** What a show takes back and says itself, in the order of `DAY_CHANNEL`. */
const LATER = ['st2', 'st3', 'st4'] as const;
type LaterMessage = (typeof LATER)[number];

const MINUTE_MS = 60 * 1000;
const HOURS_20_MS = 20 * 60 * MINUTE_MS;

function minutesAgo(minutes: number, now: Date): string {
  return new Date(now.getTime() - minutes * MINUTE_MS).toISOString();
}

export function dayChannelId(): string {
  return ids.uuid(`channel:${DAY_CHANNEL.key}`);
}

function messageId(key: string): string {
  return ids.uuid(`channel:${DAY_CHANNEL.key}:message:${key}`);
}

/** The rows of the day that come later, as the seeds write them. */
type DayRows = {
  messages: ReadonlyMap<LaterMessage, MessageRow>;
  approval: AgentApprovalRow;
  activity: ActivityRow;
};

let rows: DayRows | undefined;

function rowsOf(tables: DemoWorld['tables']): DayRows | undefined {
  // The world is untyped JSON; each row is of the table it is read from.
  const row = <T>(table: string, id: string) =>
    tables[table]?.[id] as T | undefined;
  const approval = row<AgentApprovalRow>(
    COMMS_TABLES.agentApprovals,
    dayApprovalId(ids)
  );
  const activity = row<ActivityRow>(
    COMMS_TABLES.activities,
    ids.uuid(DAY_ACTIVITY)
  );
  const messages = new Map<LaterMessage, MessageRow>();
  for (const key of LATER) {
    const message = row<MessageRow>(COMMS_TABLES.messages, messageId(key));
    if (message) messages.set(key, message);
  }
  if (approval?.status !== 'open' || !activity) return undefined;
  if (messages.size < LATER.length) return undefined;
  return structuredClone({ messages, approval, activity });
}

/** A world in which the day has been played already is read from its seeds. */
async function seededRows(locale: DemoLocale): Promise<DayRows | undefined> {
  await loadDemoSeeds();
  return rowsOf(seedWorld(locale, new Date()).tables);
}

const dayMailIds = () =>
  new Set(
    Object.keys(DAY_REPLIES).map((key) => ids.uuid(`email-thread:${key}`))
  );

/** The two customers' mails in one of the mail tables, by row id. */
function dayMails(tables: DemoRows, table: string): Record<string, DemoRow> {
  const threads = dayMailIds();
  // Mails and sends name their thread; a thread is known by its own id.
  const isDays = ([id, row]: [string, DemoRow]) =>
    threads.has('threadId' in row ? String(row.threadId) : id);
  return Object.fromEntries(Object.entries(tables[table] ?? {}).filter(isDays));
}

/**
 * The world's rows with the day's mails as the seeds write them, whatever the
 * visitor has done with them: sent, deleted, or answered the request in them.
 */
export async function withFreshMails(
  { world }: DemoStore,
  tables: DemoRows
): Promise<DemoRows> {
  await loadDemoSeeds();
  // The seeds write into an untyped world; all they write are rows.
  const seeded = seedWorld(world.locale, new Date()).tables as DemoRows;
  const fresh = [
    EMAIL_TABLES.threads,
    EMAIL_TABLES.messages,
    EMAIL_TABLES.sends,
  ].map((table) => {
    const theirs = dayMails(tables, table);
    const others = Object.entries(tables[table] ?? {}).filter(
      ([id]) => !(id in theirs)
    );
    const rows = { ...Object.fromEntries(others), ...dayMails(seeded, table) };
    return [table, rows];
  });
  return { ...tables, ...Object.fromEntries(fresh) };
}

/** The morning: the channel holds only what was there the day before. */
export async function startDay(store: DemoStore): Promise<void> {
  rows ??= rowsOf(store.world.tables) ?? (await seededRows(store.world.locale));
  const { messages, agentApprovals, activities } = commsTables(store);
  const channelId = dayChannelId();
  const kept = new Set(
    DAY_CHANNEL.messages
      .filter(({ key }) => !LATER.some((later) => later === key))
      .map(({ key }) => messageId(key))
  );
  for (const row of messages.list(({ parentId }) => parentId === channelId)) {
    if (!kept.has(row.id)) messages.remove(row.id);
  }
  agentApprovals.remove(dayApprovalId(ids));
  activities.remove(ids.uuid(DAY_ACTIVITY));
  holdAnswers(channelId, true);
  expectQuestion(undefined);
}

/** The visitor's channel answers by itself again. */
export function endDay(): void {
  holdAnswers(dayChannelId(), false);
  expectQuestion(undefined);
}

function say(
  store: DemoStore,
  senderId: string,
  key: string,
  content: string,
  ago = 0
): void {
  const parent = { type: 'channel', id: dayChannelId() };
  typing(parent.id, senderId, false, null);
  postMessage(store, {
    parent,
    senderId,
    content,
    id: messageId(key),
    createdAt: minutesAgo(ago, new Date()),
    notificationPolicy: 'Silent',
  });
}

function post(
  store: DemoStore,
  senderId: string,
  key: LaterMessage,
  ago = 0
): void {
  const content = rows?.messages.get(key)?.content;
  if (content) say(store, senderId, key, content, ago);
}

/**
 * Later that morning: the question was passed on, and its answer is there.
 * The viewer has agreed to the start; `assistantAsks` opens that question
 * anew where a lesson is about it.
 */
export async function untilAnswered(store: DemoStore): Promise<void> {
  await startDay(store);
  if (rows) {
    commsTables(store).agentApprovals.upsert({
      ...rows.approval,
      status: 'approved',
      answeredBy: viewerId(store),
      answeredAt: nowIso(),
    });
  }
  const technician = demoPerson('technik');
  if (!technician) return;
  post(store, viewerId(store), 'st2', 45);
  post(store, technician.userId, 'st3', 20);
}

export function technicianTypes(): void {
  const technician = demoPerson('technik');
  if (technician) typing(dayChannelId(), technician.userId, true, null);
}

export function technicianAnswers(store: DemoStore): void {
  const technician = demoPerson('technik');
  if (technician) post(store, technician.userId, 'st3');
}

/** A request for a decision arrives, with its card in the channel. */
function request(
  store: DemoStore,
  approval: AgentApprovalRow,
  activity: ActivityRow
): void {
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + HOURS_20_MS).toISOString();
  askForApproval(store, { ...approval, createdAt, expiresAt });
  const row: ActivityRow = {
    ...activity,
    occurredAt: createdAt,
    payload: { ...activity.payload, expires_at: expiresAt },
  };
  commsTables(store).activities.upsert(row);
  emitActivity(row);
}

/** The house AI asks for the decision, and its card follows. */
export function assistantAsks(store: DemoStore): void {
  const personaId = DEMO_PACK.houseAi?.personaId;
  if (!rows || !personaId) return;
  post(store, callAgentUserId(personaId), 'st4');
  request(store, rows.approval, rows.activity);
}

/** Another request, for a tutorial's viewer to answer alone. */
export function assistantAsksAgain(store: DemoStore): void {
  if (!rows) return;
  const text = (choice: DemoText) => choice[store.locale];
  const approval = ownApproval(rows.approval, ids, text);
  request(store, approval, {
    ...rows.activity,
    id: ids.uuid(`channel-activity:${approval.id}`),
    payload: {
      ...rows.activity.payload,
      request_id: approval.id,
      purpose: approval.purpose,
      // Its picture shows the first request's own values.
      screenshot: undefined,
    },
  });
}

/** What the viewer decided about it; undefined while it is open. */
export function ownDecision(
  store: DemoStore
): 'approved' | 'declined' | undefined {
  const row = commsTables(store).agentApprovals.get(ownApprovalId(ids));
  if (row?.status === 'approved') return 'approved';
  return row?.status === 'declined' ? 'declined' : undefined;
}

/** The customer has just hung up: the call's record says when it was. */
export function callEnds(store: DemoStore): void {
  const spec = dialpadCalls(DEMO_PACK).find(({ key }) => key === DAY_CALL.key);
  if (!spec) return;
  const now = new Date();
  const startedAt = minutesAgo(spec.minutes + 2, now);
  commsTables(store).calls.upsert(
    dialpadCallRow(spec, {
      ids,
      locale: store.locale,
      now,
      viewer: viewerId(store),
      line: DIALPAD_DEMO_LINE,
      startedAt,
    })
  );
}

/** The house AI has just written its comment in the guide. */
export function assistantComments(store: DemoStore): void {
  const [guide] = DAY_DOCUMENTS;
  const at = minutesAgo(6, new Date());
  const written = { created_at: at, updated_at: at };
  for (const comment of guide?.comments ?? []) {
    const id = ids.uuid(`doc-comment:${guide?.key}:${comment.key}`);
    store.table<DemoDocMessage>(DOCS_TABLES.messages).update(id, written);
    store.table<DemoDocThread>(DOCS_TABLES.threads).update(id, written);
  }
}

/** The house AI sums the call up for everyone in the channel. */
export function assistantSumsUp(store: DemoStore): void {
  const personaId = DEMO_PACK.houseAi?.personaId;
  if (!personaId) return;
  const summary = DAY_CALL_SUMMARY[store.locale];
  say(store, callAgentUserId(personaId), 'call-summary', summary);
}
