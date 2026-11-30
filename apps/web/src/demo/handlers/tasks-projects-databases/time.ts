/**
 * Time tracking: entries per task, the running timer, the Time logged
 * property (always the sum of a task's entries) and the week/team/project
 * summaries. Writes push `time_tracking_changed`.
 */
import { registerResolvers, type DemoGraphqlContext } from '../../graphql/resolvers';
import { emitGateway } from '../../runtime/ws/gateway';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { recordActivity } from './activity';
import { projectTaskIds } from './initiatives';
import { isRecord, OWNER, SYS, TPD, TPD_KV } from './model';
import { putValue, V } from './properties';
import { setTimeEntryPage, tasksTable, toTaskEntity } from './tasks';
import { DEMO_PEOPLE } from '../../seed/world';

export type TimeEntryRow = {
  id: string;
  taskId: string;
  userId: string;
  date: string;
  minutes: number;
  note: string | null;
  startedAt: string | null;
  endedAt: string | null;
  source: 'MANUAL' | 'TIMER';
  createdAt: string;
  updatedAt: string;
};

type Timer = { id: string; taskId: string; userId: string; startedAt: string } | null;

export function timeEntries(store: DemoStore) {
  return store.table<TimeEntryRow>(TPD.timeEntries);
}

function toEntry(entry: TimeEntryRow, viewer: string) {
  return { __typename: 'GraphqlTimeEntry', ...entry, canEdit: entry.userId === viewer };
}

function entriesOf(store: DemoStore, taskId: string) {
  return timeEntries(store)
    .list((entry) => entry.taskId === taskId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

/** Time logged = the sum of the task's entries. */
export function refreshTimeLogged(store: DemoStore, taskId: string) {
  const minutes = entriesOf(store, taskId).reduce((sum, entry) => sum + entry.minutes, 0);
  putValue(store, 'DOCUMENT', taskId, SYS.TIME_LOGGED, minutes ? V.number(minutes) : null);
}

setTimeEntryPage((context, taskId, args) => {
  const all = entriesOf(context.store, taskId);
  const offset = Number(args.after ?? 0) || 0;
  const limit = typeof args.limit === 'number' ? args.limit : 50;
  const next = offset + limit;
  return {
    entries: all.slice(offset, next).map((entry) => toEntry(entry, context.viewerId)),
    nextCursor: next < all.length ? String(next) : null,
  };
});

function timerKey(viewer: string) {
  return `${TPD_KV.timer}:${viewer}`;
}

function task(context: DemoGraphqlContext, taskId: string) {
  const row = tasksTable(context.store).get(taskId);
  return row ? toTaskEntity(context.store, row, context.viewerId) : null;
}

function timeTracking(context: DemoGraphqlContext) {
  const timer = context.store.kv.get<Timer>(timerKey(context.viewerId)) ?? null;
  return {
    __typename: 'GraphqlTimeTracking',
    id: `time-tracking:${context.viewerId}`,
    serverNow: new Date().toISOString(),
    runningTimer: timer
      ? { __typename: 'GraphqlRunningTimer', id: timer.id, taskId: timer.taskId, startedAt: timer.startedAt, task: task(context, timer.taskId) }
      : null,
  };
}

function localDate(instant: string | Date, timeZone?: string | null) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant));
  } catch {
    return new Date(instant).toISOString().slice(0, 10);
  }
}

function changed(taskId: string | null, timer: boolean) {
  emitGateway({ type: 'time_tracking_changed', data: { timer, taskId } });
}

function logEntry(context: DemoGraphqlContext, entry: TimeEntryRow) {
  timeEntries(context.store).upsert(entry);
  refreshTimeLogged(context.store, entry.taskId);
  recordActivity(context.store, {
    actorId: context.viewerId,
    entityType: 'DOCUMENT',
    entityId: entry.taskId,
    action: { __typename: 'GraphqlActivityTimeLogged', minutes: entry.minutes, entryDate: entry.date, source: entry.source },
  });
  changed(entry.taskId, false);
}

function stopTimer(context: DemoGraphqlContext, endedAt: string, timeZone?: string | null) {
  const timer = context.store.kv.get<Timer>(timerKey(context.viewerId)) ?? null;
  if (!timer) return null;
  context.store.kv.delete(timerKey(context.viewerId));
  const minutes = Math.max(1, Math.round((Date.parse(endedAt) - Date.parse(timer.startedAt)) / 60_000));
  const now = new Date().toISOString();
  const entry: TimeEntryRow = {
    id: timer.id,
    taskId: timer.taskId,
    userId: context.viewerId,
    date: localDate(timer.startedAt, timeZone),
    minutes,
    note: null,
    startedAt: timer.startedAt,
    endedAt,
    source: 'TIMER',
    createdAt: now,
    updatedAt: now,
  };
  logEntry(context, entry);
  return entry;
}

type Range = { from: string; to: string };

function summary(context: DemoGraphqlContext, input: Record<string, unknown>) {
  const store = context.store;
  const scope = String(input.scope ?? 'MINE');
  const range: Range = { from: String(input.from), to: String(input.to) };
  const groupBy = String(input.groupBy ?? 'DAY');
  const thenBy = typeof input.thenBy === 'string' ? input.thenBy : null;
  const team = new Set(DEMO_PEOPLE.map((person) => person.userId));
  const projectTasks = scope === 'PROJECT' && typeof input.projectId === 'string' ? new Set(projectTaskIds(store, input.projectId)) : null;
  const entries = timeEntries(store).list(
    (entry) =>
      entry.date >= range.from.slice(0, 10) &&
      entry.date <= range.to.slice(0, 10) &&
      (scope === 'MINE' ? entry.userId === context.viewerId : scope === 'TEAM' ? team.has(entry.userId) : projectTasks?.has(entry.taskId) ?? false)
  );
  const keyOf = (by: string, entry: TimeEntryRow) => {
    if (by === 'PERSON') return { id: entry.userId, key: { __typename: 'GraphqlTimeGroupKey', by, userId: entry.userId, taskId: null, task: null, date: null } };
    if (by === 'TASK') return { id: entry.taskId, key: { __typename: 'GraphqlTimeGroupKey', by, userId: null, taskId: entry.taskId, task: task(context, entry.taskId), date: null } };
    return { id: entry.date, key: { __typename: 'GraphqlTimeGroupKey', by, userId: null, taskId: null, task: null, date: entry.date } };
  };
  const groups = new Map<string, { key: unknown; minutes: number; tasks: Set<string>; rows: Map<string, { key: unknown; minutes: number }> }>();
  const then = new Map<string, { key: unknown; minutes: number }>();
  for (const entry of entries) {
    const group = keyOf(groupBy, entry);
    const current = groups.get(group.id) ?? { key: group.key, minutes: 0, tasks: new Set(), rows: new Map() };
    current.minutes += entry.minutes;
    current.tasks.add(entry.taskId);
    if (thenBy) {
      const row = keyOf(thenBy, entry);
      const existing = current.rows.get(row.id) ?? { key: row.key, minutes: 0 };
      existing.minutes += entry.minutes;
      current.rows.set(row.id, existing);
      const total = then.get(row.id) ?? { key: row.key, minutes: 0 };
      total.minutes += entry.minutes;
      then.set(row.id, total);
    }
    groups.set(group.id, current);
  }
  return {
    from: range.from,
    to: range.to,
    totalMinutes: entries.reduce((sum, entry) => sum + entry.minutes, 0),
    taskCount: new Set(entries.map((entry) => entry.taskId)).size,
    scopeTaskCount: projectTasks ? projectTasks.size : null,
    complete: true,
    groups: [...groups.entries()]
      .sort(([a], [b]) => (groupBy === 'DAY' ? a.localeCompare(b) : 0))
      .map(([, group]) => ({
        key: group.key,
        minutes: group.minutes,
        taskCount: group.tasks.size,
        rows: [...group.rows.values()].sort((a, b) => b.minutes - a.minutes),
      })),
    thenTotals: [...then.values()].sort((a, b) => b.minutes - a.minutes),
  };
}

registerResolvers(
  {
    GraphqlUser: {
      timeTracking: (_source, _args, context) => timeTracking(context),
      timeSummary: (_source, args, context) => summary(context, isRecord(args.input) ? args.input : {}),
    },
    CompleteMutationRoot: {
      logTime: (_source, args, context) => {
        const input = args.input as Record<string, unknown>;
        const now = new Date().toISOString();
        const entry: TimeEntryRow = {
          id: String(input.id ?? ids.fresh()),
          taskId: String(input.taskId),
          userId: context.viewerId,
          date: String(input.date),
          minutes: Math.max(1, Number(input.minutes) || 1),
          note: (input.note as string | null) ?? null,
          startedAt: (input.startedAt as string | null) ?? null,
          endedAt: (input.endedAt as string | null) ?? null,
          source: 'MANUAL',
          createdAt: now,
          updatedAt: now,
        };
        logEntry(context, entry);
        return { entry: toEntry(entry, context.viewerId), task: task(context, entry.taskId) };
      },
      updateTimeEntry: (_source, args, context) => {
        const input = args.input as Record<string, unknown>;
        const current = timeEntries(context.store).get(String(input.id));
        if (!current) throw new Error('Time entry not found');
        const next = timeEntries(context.store).update(current.id, {
          date: typeof input.date === 'string' ? input.date : current.date,
          minutes: typeof input.minutes === 'number' ? Math.max(1, input.minutes) : current.minutes,
          note: 'note' in input ? ((input.note as string | null) ?? null) : current.note,
          startedAt: 'startedAt' in input ? ((input.startedAt as string | null) ?? null) : current.startedAt,
          endedAt: 'endedAt' in input ? ((input.endedAt as string | null) ?? null) : current.endedAt,
          updatedAt: new Date().toISOString(),
        })!;
        refreshTimeLogged(context.store, next.taskId);
        changed(next.taskId, false);
        return { entry: toEntry(next, context.viewerId), task: task(context, next.taskId) };
      },
      deleteTimeEntry: (_source, args, context) => {
        const input = args.input as Record<string, unknown>;
        timeEntries(context.store).remove(String(input.id));
        refreshTimeLogged(context.store, String(input.taskId));
        changed(String(input.taskId), false);
        return { deletedEntryId: String(input.id), task: task(context, String(input.taskId)) };
      },
      startTimer: (_source, args, context) => {
        const input = args.input as Record<string, unknown>;
        const startedAt = typeof input.startedAt === 'string' ? input.startedAt : new Date().toISOString();
        const stopped = stopTimer(context, startedAt, input.timeZone as string | null);
        context.store.kv.set(timerKey(context.viewerId), {
          id: String(input.id ?? ids.fresh()),
          taskId: String(input.taskId),
          userId: context.viewerId,
          startedAt,
        });
        changed(String(input.taskId), true);
        return {
          timeTracking: timeTracking(context),
          stoppedEntry: stopped ? toEntry(stopped, context.viewerId) : null,
          stoppedTask: stopped ? task(context, stopped.taskId) : null,
        };
      },
      stopTimer: (_source, args, context) => {
        const input = args.input as Record<string, unknown>;
        const entry = stopTimer(context, typeof input.endedAt === 'string' ? input.endedAt : new Date().toISOString(), input.timeZone as string | null);
        changed(entry?.taskId ?? null, true);
        return { timeTracking: timeTracking(context), entry: entry ? toEntry(entry, context.viewerId) : null, task: entry ? task(context, entry.taskId) : null };
      },
      discardTimer: (_source, _args, context) => {
        context.store.kv.delete(timerKey(context.viewerId));
        changed(null, true);
        return { timeTracking: timeTracking(context) };
      },
    },
  },
  OWNER
);
