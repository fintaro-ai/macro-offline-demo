/**
 * The steps that create an event through the calendar's own composer (title,
 * day, times, a guest by address) and find it again in the week grid. The
 * chapter "kalender" and the command "create event" share them.
 */
import { formatLocale } from '@app/lib/i18n';
import {
  type AgentStep,
  assert,
  type CallContext,
  call,
  click,
  moveTo,
  press,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import { byRole, byText, labelled, type TargetSpec } from '../core/target';

export type EventDraft = {
  title: string;
  /** The day, local time; only the calendar date counts. */
  day: Date;
  /** 24-hour, `10:00`. */
  start: string;
  end: string;
  /** Address of the guest to invite; none leaves the guest list empty. */
  guest?: string;
};

/** The menu of "New" that holds the event entry. */
const newMenu = ({ t }: ScriptContext) =>
  byRole(
    'button',
    labelled([t('calendar.createMenu')], /^(New event, task|Neu: Termin)/),
    { nth: 1 }
  );

/** The arrow to the next week, day or month, as the grid's view has it. */
const nextPeriod = ({ t }: ScriptContext) =>
  byRole(
    'button',
    labelled(
      [
        t('calendar.nextWeek'),
        t('calendar.nextDay'),
        t('calendar.nextThreeDays'),
        t('calendar.nextMonth'),
      ],
      /^(Next |Nächste)/
    )
  );

/** Back to the current week, from wherever an earlier visit left the grid. */
const todayButton = ({ t }: ScriptContext) =>
  byRole(
    'button',
    labelled([t('calendar.goToToday')], /^(Go to today|Zu heute springen)/)
  );

/** How many weeks the grid is moved to find a day at the most. */
const MAX_WEEKS = 10;

/** How long the grid may take to slide to another week. */
const WEEK_SLIDE_MS = 5000;

/** How often "today" is pressed before the step gives up. */
const TODAY_ATTEMPTS = 3;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** `2026-12-08`: what the grid's day columns carry as `data-date`. */
export function isoDay(day: Date): string {
  const month = String(day.getMonth() + 1).padStart(2, '0');
  const date = String(day.getDate()).padStart(2, '0');
  return `${day.getFullYear()}-${month}-${date}`;
}

/** The weekday (`1` is Monday … `7` is Sunday) of the week after this one. */
export function nextWeekDay(now: Date, weekday: number): Date {
  const today = now.getDay() === 0 ? 7 : now.getDay();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  day.setDate(day.getDate() + (8 - today) + (weekday - 1));
  return day;
}

/** A time as the dropdowns write it: `10:00` or `10:00 AM`. */
function timeOption(time: string): RegExp {
  const [hours = '0', minutes = '00'] = time.split(':');
  const hour = Number(hours);
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour < 12 ? 'AM' : 'PM';
  const wall = `${String(hour).padStart(2, '0')}:${minutes}`;
  return new RegExp(
    // The end list appends a duration with no space ("11:001h"), so no lookahead.
    `^(${wall}|${twelve}:${minutes}\\s*${suffix})`,
    'i'
  );
}

function composer(context: ScriptContext): TargetSpec {
  return byRole('dialog', context.t('calendar.newEvent'), { contains: true });
}

/** Opens the composer from the New menu, unless it is open already. */
function openComposerSteps(context: ScriptContext): AgentStep[] {
  const dialog = composer(context);
  return [
    click(newMenu(context), {
      label: 'open the New menu',
      when: (screen) => !screen.find(dialog),
    }),
    click(byRole('menuitem', context.t('create.eventLabel')), {
      label: 'choose Event',
      when: (screen) => !screen.find(dialog),
    }),
    waitFor({ target: dialog, label: 'the event composer' }),
  ];
}

/**
 * Chooses `day` in the date picker. The picker shows one month; its cells
 * repeat day numbers from the neighbouring months, so the cell is picked by
 * its position among those with the same number.
 */
function pickDaySteps(context: ScriptContext, day: Date): AgentStep[] {
  const picker = byRole('dialog', context.t('common.chooseDateRange'));
  // The picker (`WhenMonthGrid`) writes its month in this locale.
  const month = new Intl.DateTimeFormat(formatLocale(), {
    month: 'long',
    year: 'numeric',
  })
    .format(day)
    .toLowerCase();
  const shown = (screen: CallContext) =>
    [...(screen.find(picker)?.querySelectorAll('h2') ?? [])].some(
      (heading) => heading.textContent?.trim().toLowerCase() === month
    );
  const next = byRole('button', context.t('common.nextMonth'), {
    within: picker,
  });

  const startDate = byRole('button', /Startdatum|start date/i, {
    within: composer(context),
  });
  // The composer starts with its date folded into one summary row.
  const summary = byRole('button', /\d{1,2}:\d{2}/, {
    within: composer(context),
  });

  return [
    click(summary, {
      label: 'unfold the date',
      when: (screen) => !screen.find(startDate) && !!screen.find(summary),
    }),
    click(startDate, {
      label: 'open the start date',
    }),
    waitFor({ target: picker, label: 'the date picker' }),
    // A start in the last days of a month needs the next month first.
    click(next, { label: 'next month', when: (screen) => !shown(screen) }),
    click(next, { label: 'next month', when: (screen) => !shown(screen) }),
    call(
      async (screen) => {
        const root = screen.find(picker);
        if (!root) throw new Error('the date picker is not on screen');
        const cells = [...root.querySelectorAll('[role="gridcell"]')];
        const label = (cell: Element) => cell.textContent?.trim() ?? '';
        const first = cells.findIndex((cell) => label(cell) === '1');
        const wanted = String(day.getDate());
        const index = first + day.getDate() - 1;
        const before = cells
          .slice(0, index)
          .filter((cell) => label(cell) === wanted).length;
        await screen.perform(
          click(byRole('gridcell', wanted, { within: picker, nth: before }), {
            label: `choose day ${wanted}`,
          })
        );
      },
      { label: 'choose the day' }
    ),
    waitFor({ gone: picker, label: 'the date picker closes', onFail: 'skip' }),
  ];
}

function timeSteps(
  context: ScriptContext,
  field: 'startTime' | 'endTime',
  time: string
): AgentStep[] {
  const name = context.t(`calendar.${field}`);
  return [
    click(byRole('combobox', name, { within: composer(context) }), {
      label: `open ${field}`,
    }),
    click(
      byRole('option', timeOption(time), { within: byRole('listbox', name) }),
      {
        label: `choose ${time}`,
      }
    ),
  ];
}

/** How long the guest list may take to answer what was typed. */
const GUEST_LISTED_MS = 8000;

function guestSteps(context: ScriptContext, guest: string): AgentStep[] {
  const dialog = composer(context);
  const field = byRole('textbox', context.t('calendar.addGuests'));
  // The guest list is a popover of its own, beside the composer.
  const list = byRole('dialog', context.t('calendar.guests'));
  // A known contact is listed with the address; an unknown one is offered
  // as "Add <address>".
  const known = byText(guest, { within: list, contains: true });
  const unknown = byText(new RegExp(`^Add ${escapeRegExp(guest)}`), {
    contains: true,
  });

  return [
    click(
      byRole('button', context.t('calendar.guestSummaryEmpty'), {
        within: dialog,
        contains: true,
      }),
      {
        label: 'open the guest list',
        when: (screen) => !screen.find(field),
      }
    ),
    click(byRole('button', context.t('calendar.guests'), { within: dialog }), {
      label: 'focus the guest field',
      when: (screen) => !screen.find(field),
    }),
    type(guest, {
      target: field,
      clear: true,
      label: 'write the guest address',
    }),
    call(
      async (screen) => {
        const until = Date.now() + GUEST_LISTED_MS;
        while (
          !screen.find(known) &&
          !screen.find(unknown) &&
          Date.now() < until
        ) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        const entry = screen.find(known) ? known : unknown;
        await screen.perform(click(entry, { label: 'add the guest' }));
      },
      { label: 'add the guest', timeoutMs: 30_000 }
    ),
    // The list stays open for the next guest and lies over the composer.
    press('Escape', {
      label: 'close the guest list',
      when: (screen) => Boolean(screen.find(list)),
    }),
    waitFor({ gone: list, label: 'the guest list closes', onFail: 'skip' }),
  ];
}

/**
 * Creates the event in the composer, step by step. `narrate` hooks sit where
 * a chapter explains: after the title, after the guest, before it is created.
 */
export function createEventSteps(
  context: ScriptContext,
  draft: EventDraft,
  narrate: {
    title?: AgentStep;
    when?: AgentStep;
    guest?: AgentStep;
    create?: AgentStep;
  } = {}
): AgentStep[] {
  const dialog = composer(context);
  const pick = (step?: AgentStep) => (step ? [step] : []);
  return [
    ...openComposerSteps(context),
    type(draft.title, {
      target: byRole('textbox', context.t('calendar.composerTitle'), {
        within: dialog,
      }),
      clear: true,
      label: 'write the title',
    }),
    ...pick(narrate.title),
    ...pickDaySteps(context, draft.day),
    ...timeSteps(context, 'startTime', draft.start),
    ...timeSteps(context, 'endTime', draft.end),
    ...pick(narrate.when),
    ...(draft.guest ? guestSteps(context, draft.guest) : []),
    ...(draft.guest ? pick(narrate.guest) : []),
    ...pick(narrate.create),
    click(
      byRole('button', context.t('calendar.createEvent'), { within: dialog }),
      {
        label: 'create the event',
      }
    ),
    waitFor({ gone: dialog, idle: true, label: 'the composer closes' }),
  ];
}

/**
 * The week on screen, by its column headers. The grid keeps the weeks beside
 * it rendered off screen (and `data-date` marks the month grids too), so only
 * the live grid's own headers tell which week a visitor sees. While the grid
 * slides to another week it has no headers at all.
 */
function shownWeek(): string[] {
  return [...document.querySelectorAll<HTMLElement>('th[data-date]')].map(
    (header) => header.dataset.date ?? ''
  );
}

function weekShows(day: Date): boolean {
  return shownWeek().includes(isoDay(day));
}

/** Waits until `done` holds, at the most as long as a week takes to slide in. */
async function untilWeek(done: () => boolean): Promise<boolean> {
  const until = Date.now() + WEEK_SLIDE_MS;
  while (!done() && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  return done();
}

/** Waits until the grid shows a week: it has none while it loads or slides. */
function weekSettles(): Promise<boolean> {
  return untilWeek(() => shownWeek().length > 0);
}

/** What the grid shows, for a failure message. */
function shownWeekNote(): string {
  const week = shownWeek();
  return week.length > 0
    ? `the grid shows ${week[0]} to ${week.at(-1)}`
    : 'the grid shows no week';
}

/**
 * Presses "today" until the grid shows the current week. The press is
 * checked by its effect and repeated: once, in a tour on a loaded machine,
 * the grid stayed on the week an earlier chapter had left after the press
 * was reported done. Why is not established, so the step does not assume
 * that one press is enough.
 *
 * Ruled out on a desktop, each returning to this week every time: a press
 * 0 to 1200 ms after "next" while the grid slides (at normal speed and with
 * the processor slowed four times), after two quick "next", right after
 * coming back to a calendar that reopened on next week, during a sideways
 * wheel gesture, with a mouse button held in the grid, and after a
 * pointerdown in the grid that no pointerup followed. Read in the pager and
 * not reproduced: it ignores "today" while an event is dragged or resized
 * (the pager is locked), and while it counts a scroll as the visitor's own
 * it keeps the date for the moment the scroll settles and drops it when a
 * press in the grid cancels that.
 */
async function backToThisWeek(
  screen: CallContext,
  context: ScriptContext
): Promise<void> {
  const here = () => weekShows(context.now());
  await weekSettles();
  for (let attempt = 0; attempt < TODAY_ATTEMPTS && !here(); attempt++) {
    await screen.perform(
      click(todayButton(context), { label: 'back to this week' })
    );
    await untilWeek(here);
  }
}

/**
 * The event's block in the week on screen. The same title also stands in
 * the sidebar's upcoming list and in the weeks kept off screen, which are
 * not what "the event in the grid" means: the live grid's day columns are
 * its only grid cells that hold a title.
 */
export function eventInGrid(title: string): TargetSpec {
  const exact = escapeRegExp(title);
  return byText(new RegExp(`^${exact}$`), {
    within: byRole('gridcell', new RegExp(exact)),
  });
}

/**
 * Brings the grid back to the current week. An earlier visit (a run of this
 * chapter, another chapter, the visitor) may have left it on another one:
 * the rail's calendar entry reopens the week that was shown last.
 */
export function showThisWeekSteps(context: ScriptContext): AgentStep[] {
  return [
    waitFor({ idle: true, label: 'the calendar loads' }),
    call((screen) => backToThisWeek(screen, context), {
      label: 'back to this week',
    }),
    assert({
      check: () => weekShows(context.now()) || shownWeekNote(),
      message: 'this week in the grid',
    }),
  ];
}

/** Moves the week grid until it shows `day`, then points at the event. */
export function showEventSteps(
  context: ScriptContext,
  draft: Pick<EventDraft, 'title' | 'day'>
): AgentStep[] {
  const event = eventInGrid(draft.title);
  return [
    waitFor({ idle: true, label: 'the calendar loads' }),
    call(
      async (screen) => {
        await weekSettles();
        if (weekShows(draft.day)) return;
        // From this week on, one week at a time, as a visitor would page.
        await backToThisWeek(screen, context);
        for (let week = 0; week < MAX_WEEKS && !weekShows(draft.day); week++) {
          const [before] = shownWeek();
          await screen.perform(
            click(nextPeriod(context), { label: 'next week' })
          );
          // The headers leave while the grid slides and come back changed.
          await untilWeek(() => {
            const [first] = shownWeek();
            return first !== undefined && first !== before;
          });
        }
      },
      { label: 'the week of the event', timeoutMs: 60_000 }
    ),
    waitFor({ idle: true, label: 'the week loads' }),
    assert({
      check: () => weekShows(draft.day) || shownWeekNote(),
      message: `the week of ${isoDay(draft.day)} in the grid`,
    }),
    assert({
      target: event,
      message: `the event "${draft.title}" in the week grid`,
      retries: 3,
    }),
    moveTo(event, { label: 'point at the event' }),
  ];
}
