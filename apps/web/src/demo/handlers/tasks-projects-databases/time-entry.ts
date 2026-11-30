import { emitGateway } from '../../runtime/ws/gateway';
import type { DemoGraphqlContext as Context } from '../../graphql/resolvers';
import { teamOf } from '../auth/model';
import { SYS, TPD, TPD_KV } from './model';
import { V, putValue } from './properties';
import { tasksTable, toTaskEntity } from './tasks';

export type Entry = {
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
export type Timer = { id: string; taskId: string; startedAt: string };
export const entries = (ctx: Context) =>
  ctx.store.table<Entry>(TPD.timeEntries);
export const timerKey = (ctx: Context) => TPD_KV.timer + ':' + ctx.viewerId;
export const timer = (ctx: Context) => ctx.store.kv.get<Timer>(timerKey(ctx));
export function viewer(ctx: Context) {
  if (!ctx.store.session.signedIn || ctx.store.session.userId !== ctx.viewerId)
    throw Error('Sign in to track time');
  return ctx.viewerId;
}
export function canRead(ctx: Context, id: string) {
  const task = tasksTable(ctx.store).get(id);
  return task &&
    !task.deletedAt &&
    (task.ownerId === viewer(ctx) ||
      (task.teamId && task.teamId === teamOf(ctx.store, ctx.viewerId)?.id))
    ? task
    : undefined;
}
export function taskResult(ctx: Context, id: string) {
  const task = canRead(ctx, id);
  if (!task) throw Error('Task not found');
  return toTaskEntity(ctx.store, task, ctx.viewerId);
}
export function validDay(value: string) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function present(ctx: Context, row: Entry) {
  return { ...row, canEdit: row.userId === ctx.viewerId };
}
export function put(ctx: Context, row: Entry) {
  const latest = new Date(ctx.now);
  latest.setUTCFullYear(latest.getUTCFullYear() + 1);
  if (row.date < '2000-01-01' || row.date > latest.toISOString().slice(0, 10))
    throw Error('Work day outside the allowed range');
  if (
    !validDay(row.date) ||
    !Number.isInteger(row.minutes) ||
    row.minutes < 1 ||
    row.minutes > 1440
  )
    throw Error('Invalid work day or number of minutes');
  if (
    (row.startedAt === null) !== (row.endedAt === null) ||
    (row.startedAt !== null &&
      !(Date.parse(row.startedAt) < Date.parse(row.endedAt!)))
  )
    throw Error('Invalid time span');
  row.note = row.note?.trim() || null;
  if (row.note && [...row.note].length > 2000)
    throw Error('Time note is too long');
  entries(ctx).upsert(row);
  updateTotal(ctx, row.taskId);
  return present(ctx, row);
}
export function updateTotal(ctx: Context, taskId: string) {
  const total = entries(ctx)
    .list((e) => e.taskId === taskId)
    .reduce((sum, e) => sum + e.minutes, 0);
  putValue(ctx.store, 'DOCUMENT', taskId, SYS.TIME_LOGGED, V.number(total));
  emitGateway({
    type: 'time_tracking_changed',
    data: { timer: false, taskId },
  });
}
export function tracking(ctx: Context) {
  const userId = viewer(ctx),
    running = timer(ctx);
  return {
    id: userId,
    serverNow: ctx.now.toISOString(),
    runningTimer: running
      ? { ...running, task: taskResult(ctx, running.taskId) }
      : null,
  };
}
