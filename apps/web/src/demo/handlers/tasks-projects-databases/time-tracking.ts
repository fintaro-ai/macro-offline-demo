import { emitGateway } from '../../runtime/ws/gateway';
import type {
  LogTimeInput,
  UpdateTimeEntryInput,
  DeleteTimeEntryInput,
  StartTimerInput,
  StopTimerInput,
  TimeSummaryInput,
} from '@service-storage/graphql/generated/graphql';
import {
  registerResolvers,
  type DemoGraphqlContext as Context,
} from '../../graphql/resolvers';
import { OWNER } from './model';
import { setTimeEntryPage } from './tasks';
import {
  entries,
  present,
  put,
  taskResult,
  timer,
  timerKey,
  tracking,
  updateTotal,
  viewer,
  type Timer,
} from './time-entry';
import { summary } from './time-summary';

function owned(ctx: Context, id: unknown) {
  const row = entries(ctx).get(String(id));
  if (!row || row.userId !== viewer(ctx)) throw Error('Time entry not found');
  taskResult(ctx, row.taskId);
  return row;
}
function stop(
  ctx: Context,
  t: Timer,
  input: Pick<StopTimerInput, 'endedAt' | 'logAll' | 'timeZone'>
) {
  taskResult(ctx, t.taskId);
  const start = Date.parse(t.startedAt);
  const end = input.endedAt
    ? Date.parse(input.endedAt)
    : Math.max(start + 1, ctx.now.getTime());
  if (input.logAll && input.endedAt) throw Error('Choose one stop time');
  if (
    (!input.endedAt && !input.logAll && end - start > 8 * 3600000) ||
    !Number.isFinite(end) ||
    end <= start ||
    (input.endedAt && end > ctx.now.getTime())
  )
    throw Error('Choose a valid stop time');
  const date = new Intl.DateTimeFormat('sv-SE', {
    timeZone: input.timeZone ?? 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(start));
  const now = ctx.now.toISOString();
  const entry = put(ctx, {
    id: t.id,
    taskId: t.taskId,
    userId: viewer(ctx),
    date,
    minutes: Math.max(1, Math.round((end - start) / 60000)),
    note: null,
    startedAt: t.startedAt,
    endedAt: new Date(end).toISOString(),
    source: 'TIMER',
    createdAt: now,
    updatedAt: now,
  });
  ctx.store.kv.delete(timerKey(ctx));
  emitGateway({
    type: 'time_tracking_changed',
    data: { timer: true, taskId: t.taskId },
  });
  return entry;
}
setTimeEntryPage((ctx, taskId, args) => {
  taskResult(ctx, taskId);
  const sorted = entries(ctx)
    .list((e) => e.taskId === taskId)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.createdAt.localeCompare(a.createdAt) ||
        b.id.localeCompare(a.id)
    );
  const after =
    args.after == null ? -1 : sorted.findIndex((e) => e.id === args.after);
  if (args.after != null && after < 0) throw Error('Invalid time entry cursor');
  const limit = Number(args.limit ?? 50);
  if (!Number.isInteger(limit) || limit < 1 || limit > 200)
    throw Error('Invalid page size');
  const page = sorted.slice(after + 1, after + 1 + limit);
  return {
    entries: page.map((e) => present(ctx, e)),
    nextCursor:
      after + 1 + page.length < sorted.length ? page.at(-1)?.id : null,
  };
});
registerResolvers(
  {
    User: {
      timeTracking: (_s, _a, ctx) => tracking(ctx),
      timeSummary: (_s, args, ctx) =>
        summary(ctx, args.input as TimeSummaryInput),
    },
    Mutation: {
      logTime: (_s, args, ctx) => {
        const i = args.input as LogTimeInput,
          id = String(i.id),
          taskId = String(i.taskId);
        taskResult(ctx, taskId);
        const existing = entries(ctx).get(id),
          now = ctx.now.toISOString();
        if (
          existing &&
          (existing.userId !== viewer(ctx) || existing.taskId !== taskId)
        )
          throw Error('Entry id already used');
        const entry = existing
          ? present(ctx, existing)
          : put(ctx, {
              id,
              taskId,
              userId: viewer(ctx),
              date: i.date,
              minutes: i.minutes,
              note: i.note ?? null,
              startedAt: i.startedAt ?? null,
              endedAt: i.endedAt ?? null,
              source: 'MANUAL',
              createdAt: now,
              updatedAt: now,
            });
        return { entry, task: taskResult(ctx, taskId) };
      },
      updateTimeEntry: (_s, args, ctx) => {
        const i = args.input as UpdateTimeEntryInput,
          row = owned(ctx, i.id);
        const entry = put(ctx, {
          ...row,
          date: i.date ?? row.date,
          minutes: i.minutes ?? row.minutes,
          note: 'note' in i ? (i.note ?? null) : row.note,
          startedAt: 'startedAt' in i ? (i.startedAt ?? null) : row.startedAt,
          endedAt: 'endedAt' in i ? (i.endedAt ?? null) : row.endedAt,
          updatedAt: ctx.now.toISOString(),
        });
        return { entry, task: taskResult(ctx, row.taskId) };
      },
      deleteTimeEntry: (_s, args, ctx) => {
        const i = args.input as DeleteTimeEntryInput,
          taskId = String(i.taskId);
        taskResult(ctx, taskId);
        if (entries(ctx).get(String(i.id))) {
          const row = owned(ctx, i.id);
          if (row.taskId !== taskId) throw Error('Time entry not found');
          entries(ctx).remove(row.id);
          updateTotal(ctx, taskId);
        }
        return { deletedEntryId: String(i.id), task: taskResult(ctx, taskId) };
      },
      startTimer: (_s, args, ctx) => {
        const i = args.input as StartTimerInput,
          taskId = String(i.taskId),
          id = String(i.id);
        taskResult(ctx, taskId);
        const previous = timer(ctx);
        if (previous?.id === id) {
          if (previous.taskId !== taskId) throw Error('Timer id already used');
          return {
            timeTracking: tracking(ctx),
            stoppedEntry: null,
            stoppedTask: null,
          };
        }
        const startedAt = i.startedAt ?? ctx.now.toISOString(),
          start = Date.parse(startedAt);
        if (
          !Number.isFinite(start) ||
          start > ctx.now.getTime() ||
          ctx.now.getTime() - start > 86400000
        )
          throw Error('Invalid timer start');
        if (entries(ctx).get(id)) throw Error('Timer id already used');
        const stoppedEntry = previous
          ? stop(ctx, previous, { timeZone: i.timeZone })
          : null;
        ctx.store.kv.set(timerKey(ctx), { id, taskId, startedAt });
        emitGateway({
          type: 'time_tracking_changed',
          data: { timer: true, taskId: stoppedEntry?.taskId ?? null },
        });
        return {
          timeTracking: tracking(ctx),
          stoppedEntry,
          stoppedTask: stoppedEntry
            ? taskResult(ctx, stoppedEntry.taskId)
            : null,
        };
      },
      stopTimer: (_s, args, ctx) => {
        const i = args.input as StopTimerInput,
          running = timer(ctx);
        if (!running || running.id !== String(i.timerId)) {
          const previous = entries(ctx).get(String(i.timerId));
          if (
            !previous ||
            previous.userId !== viewer(ctx) ||
            previous.source !== 'TIMER'
          )
            return { timeTracking: tracking(ctx), entry: null, task: null };
          return {
            timeTracking: tracking(ctx),
            entry: present(ctx, previous),
            task: taskResult(ctx, previous.taskId),
          };
        }
        const entry = stop(ctx, running, i);
        return {
          timeTracking: tracking(ctx),
          entry,
          task: taskResult(ctx, entry.taskId),
        };
      },
      discardTimer: (_s, args, ctx) => {
        viewer(ctx);
        if (timer(ctx)?.id === String(args.timerId)) {
          ctx.store.kv.delete(timerKey(ctx));
          emitGateway({
            type: 'time_tracking_changed',
            data: { timer: true, taskId: null },
          });
        }
        return { timeTracking: tracking(ctx) };
      },
    },
  },
  OWNER
);
