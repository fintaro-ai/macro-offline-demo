import type {
  TimeGrouping,
  TimeSummaryInput,
} from '@service-storage/graphql/generated/graphql';
import type { DemoGraphqlContext as Context } from '../../graphql/resolvers';
import { teamMembers, teamOf } from '../auth/model';
import { descriptionAccess, projectTaskIds } from './initiatives';
import { initiativesTable } from './initiatives-model';
import {
  canRead,
  entries,
  taskResult,
  validDay,
  viewer,
  type Entry,
} from './time-entry';

function groupId(entry: Entry, by: TimeGrouping) {
  switch (by) {
    case 'DAY':
      return entry.date;
    case 'PERSON':
      return entry.userId;
    case 'TASK':
      return entry.taskId;
  }
}
function buckets(rows: Entry[], by: TimeGrouping, people: string[] = []) {
  const groups = new Map<
    string,
    { id: string; minutes: number; rows: Entry[] }
  >();
  if (by === 'PERSON')
    for (const id of people) groups.set(id, { id, minutes: 0, rows: [] });
  for (const row of rows) {
    const id = groupId(row, by),
      group = groups.get(id) ?? { id, minutes: 0, rows: [] };
    group.minutes += row.minutes;
    group.rows.push(row);
    groups.set(id, group);
  }
  return [...groups.values()].sort((a, b) =>
    by === 'DAY'
      ? a.id.localeCompare(b.id)
      : b.minutes - a.minutes || a.id.localeCompare(b.id)
  );
}
function key(ctx: Context, by: TimeGrouping, id: string) {
  return {
    by,
    userId: by === 'PERSON' ? id : null,
    date: by === 'DAY' ? id : null,
    taskId: by === 'TASK' ? id : null,
    task: by === 'TASK' ? taskResult(ctx, id) : null,
  };
}
export function summary(ctx: Context, input: TimeSummaryInput) {
  const userId = viewer(ctx),
    { scope, groupBy, thenBy, from, to } = input;
  if (
    !validDay(from) ||
    !validDay(to) ||
    to < from ||
    Date.parse(to) - Date.parse(from) > 365 * 86400000 ||
    groupBy === thenBy
  )
    throw Error('Invalid time report period or grouping');
  if ((scope === 'PROJECT') !== (input.projectId != null))
    throw Error('Choose a project only for project reports');
  const team = teamOf(ctx.store, userId);
  let people: string[] = [];
  let projectTasks: Set<string> | undefined;
  if (scope === 'TEAM') {
    if (!team) throw Error('Team not found');
    people = teamMembers(ctx.store)
      .list((r) => r.team_id === team.id)
      .map((r) => r.user_id);
  } else if (scope === 'PROJECT') {
    const id = String(input.projectId),
      project = initiativesTable(ctx.store).get(id);
    if (!descriptionAccess(ctx.store, project, userId))
      throw Error('Project not found');
    projectTasks = new Set(
      projectTaskIds(ctx.store, id).filter((id) => canRead(ctx, id))
    );
  }
  const allowed = new Set(people);
  const rows = entries(ctx).list(
    (row) =>
      row.date >= from &&
      row.date <= to &&
      Boolean(canRead(ctx, row.taskId)) &&
      (scope === 'MINE'
        ? row.userId === userId
        : scope === 'TEAM'
          ? allowed.has(row.userId)
          : projectTasks!.has(row.taskId))
  );
  const taskCount = (list: Entry[]) => new Set(list.map((e) => e.taskId)).size;
  const totals = (list: Entry[], by: TimeGrouping, people: string[] = []) =>
    buckets(list, by, people).map((b) => ({
      key: key(ctx, by, b.id),
      minutes: b.minutes,
    }));
  return {
    from,
    to,
    totalMinutes: rows.reduce((sum, r) => sum + r.minutes, 0),
    taskCount: taskCount(rows),
    scopeTaskCount: projectTasks?.size ?? null,
    complete: true,
    groups: buckets(rows, groupBy, people).map((b) => ({
      key: key(ctx, groupBy, b.id),
      minutes: b.minutes,
      taskCount: taskCount(b.rows),
      rows: thenBy ? totals(b.rows, thenBy) : [],
    })),
    thenTotals: thenBy ? totals(rows, thenBy, people) : [],
  };
}
