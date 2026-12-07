/**
 * The steps that create a task through the app's own composer and find it in
 * the list again. The chapter "home-und-aufgabe" and the command "create
 * task" share them.
 */
import { DEMO_VIEWER, type DemoPerson } from '../../seed/world';
import {
  type AgentStep,
  assert,
  call,
  click,
  moveTo,
  press,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import {
  byData,
  byRole,
  byText,
  labelled,
  type TargetSpec,
} from '../core/target';

export type TaskDraft = {
  title: string;
  /** Urgent tasks lead the list, where the new task is then easy to find. */
  urgent?: boolean;
  /** Assigned beside the signed-in person, who creates the task. */
  assignee?: DemoPerson;
  due?: Date;
};

/**
 * The composer's date field reads English in every language: a month and a
 * day ("Dec 4") means the next such day.
 */
const DATE_FIELD_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
});

/** The composer: a dialog on desktop, a sheet on touch. */
function composer(context: ScriptContext): TargetSpec {
  const { t } = context;
  return byRole(
    'dialog',
    labelled(
      [t('tasksView.newTask'), t('viewMenus.newTask'), t('mobile.newTask')],
      /^(new task|neue aufgabe)$/i
    )
  );
}

/** The demo's task properties are named in the world's language. */
function propertyNames(context: ScriptContext) {
  return {
    priority: context.text({ de: 'Priorität', en: 'Priority' }),
    urgent: context.text({ de: 'Dringend', en: 'Urgent' }),
    assignees: context.text({ de: 'Zuständig', en: 'Assignees' }),
    due: context.text({ de: 'Fällig am', en: 'Due Date' }),
  };
}

function openComposer(context: ScriptContext): AgentStep[] {
  if (context.touch) {
    return [click(byRole('button', context.t('mobile.newTask')))];
  }
  return [
    // The view's New button; its name is not translated in the app.
    click(byRole('button', /^New task, subtask/), { label: 'open New' }),
    click(byRole('menuitem', context.t('create.taskLabel'))),
  ];
}

function urgentSteps(context: ScriptContext): AgentStep[] {
  const names = propertyNames(context);
  const option = byText(names.urgent, { within: byRole('menu') });

  return [
    click(byRole('button', names.priority, { within: composer(context) }), {
      label: 'open priority',
    }),
    // A click that lands while the menu is still arming (a busy machine) is
    // not taken: press the option again until the menu closes.
    call(
      async ({ find, perform }) => {
        for (let attempt = 0; attempt < 3 && find(option); attempt += 1) {
          await perform(click(option, { label: 'pick urgent' }));
          try {
            await perform(waitFor({ gone: option, timeoutMs: 2500 }));
          } catch {
            // Still open: the next attempt presses it again.
          }
        }
      },
      { label: 'pick urgent', timeoutMs: 30_000 }
    ),
    waitFor({ gone: option }),
  ];
}

function assignSteps(context: ScriptContext, person: DemoPerson): AgentStep[] {
  const names = propertyNames(context);
  const picker = byRole('textbox', new RegExp(names.assignees, 'i'));
  // The people are a menu on desktop and a sheet with Done on touch.
  const list = context.touch
    ? byRole('dialog', names.assignees)
    : byRole('menu');
  const close = context.touch
    ? click(byRole('button', context.t('mobile.done'), { within: list }))
    : press('Escape', { target: picker });

  return [
    // The pill shows who is assigned so far: the signed-in person.
    click(
      byRole('button', DEMO_VIEWER.firstName, { within: composer(context) }),
      {
        label: 'open assignees',
      }
    ),
    type(person.firstName, { target: picker }),
    // The row shows the name with the address beside it.
    click(byText(person.name, { within: list, contains: true }), {
      label: `assign ${person.firstName}`,
    }),
    close,
    waitFor({ gone: picker }),
  ];
}

function dueSteps(context: ScriptContext, due: Date): AgentStep[] {
  const names = propertyNames(context);
  const field = byRole('textbox', new RegExp(`^set ${names.due}`, 'i'));

  return [
    click(byRole('button', names.due, { within: composer(context) }), {
      label: 'open due date',
    }),
    type(DATE_FIELD_FORMAT.format(due), { target: field }),
    click(byData('date-index', '0'), { label: 'pick the date' }),
    waitFor({ gone: field }),
  ];
}

/** Opens the composer, fills it in and creates the task. */
export function createTaskSteps(
  context: ScriptContext,
  draft: TaskDraft,
  narrate: {
    urgent?: AgentStep;
    assignee?: AgentStep;
    due?: AgentStep;
    create?: AgentStep;
  } = {}
): AgentStep[] {
  const clearDraft = byRole('button', 'Clear Draft', {
    within: composer(context),
  });
  const assignee =
    draft.assignee && draft.assignee.userId !== DEMO_VIEWER.userId
      ? draft.assignee
      : undefined;

  return [
    ...openComposer(context),
    waitFor({ target: composer(context) }),
    // A draft from an earlier, unfinished run would add to what is typed.
    click(clearDraft, {
      label: 'clear an old draft',
      when: (screen) => Boolean(screen.find(clearDraft)),
      onFail: 'skip',
    }),
    type(draft.title, {
      target: byRole('textbox', 'Title', { within: composer(context) }),
      clear: true,
      label: 'write the title',
    }),
    ...(draft.urgent && narrate.urgent ? [narrate.urgent] : []),
    ...(draft.urgent ? urgentSteps(context) : []),
    ...(assignee && narrate.assignee ? [narrate.assignee] : []),
    ...(assignee ? assignSteps(context, assignee) : []),
    ...(draft.due && narrate.due ? [narrate.due] : []),
    ...(draft.due ? dueSteps(context, draft.due) : []),
    ...(narrate.create ? [narrate.create] : []),
    click(
      byRole('button', context.t('create.taskCreate'), {
        within: composer(context),
      }),
      { label: 'create the task' }
    ),
    waitFor({ gone: composer(context), idle: true }),
  ];
}

/** Points at the task's row in the list on screen. */
export function findTaskSteps(title: string): AgentStep[] {
  const row = byText(title, { within: byRole('grid'), contains: true });
  return [
    assert({ target: row, message: `the task "${title}" in the list` }),
    moveTo(row),
  ];
}

/** Opens the task from the notice the app shows once it is created. */
export function openCreatedTaskSteps(context: ScriptContext): AgentStep[] {
  const open = byRole('button', context.t('entityActions.open'), {
    within: byData('macro-toast'),
  });
  return [
    click(open, { label: 'open the new task' }),
    // The task opens under the list on desktop and as its own page on a phone.
    waitFor({ route: /^\/tasks?\/.+/, idle: true }),
  ];
}
