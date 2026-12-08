/**
 * What the pilot reads of the demo world: the figures its steps report,
 * counted from Macro's own data (open tasks and the calendar through
 * `createKitBackend`, unread mail from the frame's report). Pure counting
 * apart from `readWorld`'s two reads; the shell reads again whenever the
 * variant bridge applies a write.
 */
import type {
  MacroAgendaItem,
  MacroBackend,
  MacroTask,
} from '../kit/data/macro-backend';

/** The figures a step can report. */
export type PilotWorld = {
  openTasks: number;
  eventsToday: number;
  /** Events from the start of today through the next seven days. */
  eventsWeek: number;
  unreadMail: number;
};

export const EMPTY_WORLD: PilotWorld = {
  openTasks: 0,
  eventsToday: 0,
  eventsWeek: 0,
  unreadMail: 0,
};

const DAY_MS = 86_400_000;

/** How many days ahead "the week" reads. */
export const WEEK_DAYS = 7;

/** The local midnight that starts `now`'s day. */
export function dayStart(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** The figures, from what the demo world holds. */
export function worldFrom(input: {
  tasks: readonly Pick<MacroTask, 'done'>[];
  agenda: readonly Pick<MacroAgendaItem, 'start'>[];
  unreadMail: number;
  now: Date;
}): PilotWorld {
  const from = dayStart(input.now).getTime();
  const tomorrow = from + DAY_MS;
  const eventsToday = input.agenda.filter((item) => {
    const start = item.start.getTime();
    return start >= from && start < tomorrow;
  }).length;
  const eventsWeek = input.agenda.filter((item) => {
    const start = item.start.getTime();
    return start >= from && start < from + WEEK_DAYS * DAY_MS;
  }).length;
  return {
    openTasks: input.tasks.filter((task) => !task.done).length,
    eventsToday,
    eventsWeek,
    unreadMail: Math.max(0, Math.floor(input.unreadMail)),
  };
}

/** Reads the world through Macro's API (offline: the demo's handlers). */
export async function readWorld(
  backend: MacroBackend,
  unreadMail: number,
  now: Date
): Promise<PilotWorld> {
  const from = dayStart(now);
  const to = new Date(from.getTime() + WEEK_DAYS * DAY_MS);
  const [tasks, agenda] = await Promise.all([
    backend.listTasks(),
    backend.listAgenda(from, to),
  ]);
  return worldFrom({ tasks, agenda, unreadMail, now });
}
