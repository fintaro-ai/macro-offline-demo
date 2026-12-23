/**
 * The task chapters and the create-task command share the same review.
 * Only the visitor submits the app’s composer.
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
    click(
      byRole(
        'button',
        labelled(
          [context.t('docEditor.createAny'), context.t('docEditor.createSome')],
          /^New task, subtask/
        )
      ),
      { label: 'open New' }
    ),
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

/** Fill an empty composer and point out the native submit button. */
export function createTaskSteps(
  context: ScriptContext,
  draft: TaskDraft,
  options: {
    urgent?: AgentStep;
    assignee?: AgentStep;
    due?: AgentStep;
    create?: AgentStep;
  } = {}
): AgentStep[] {
  const within = composer(context);
  const title = byRole(
    'textbox',
    labelled([context.t('docEditor.taskTitle')], /^Title$/),
    { within }
  );
  const clear = byRole(
    'button',
    labelled(
      [context.t('docEditor.clear'), context.t('docEditor.clearDraft')],
      /^Clear( Draft)?$/
    ),
    { within }
  );
  const submit = byRole('button', context.t('create.taskCreate'), { within });
  const assignee =
    draft.assignee && draft.assignee.userId !== DEMO_VIEWER.userId
      ? draft.assignee
      : undefined;

  return [
    ...openComposer(context),
    waitFor({ target: title }),
    // Description-only drafts have a blank title, but still offer Clear.
    assert({
      check: ({ find }) => find(title)?.textContent === '' && !find(clear),
      message: 'an empty task draft',
      retries: 0,
    }),
    type(draft.title, { target: title, label: 'write the title', retries: 0 }),
    ...(draft.urgent && options.urgent ? [options.urgent] : []),
    ...(draft.urgent ? urgentSteps(context) : []),
    ...(assignee && options.assignee ? [options.assignee] : []),
    ...(assignee ? assignSteps(context, assignee) : []),
    ...(draft.due && options.due ? [options.due] : []),
    ...(draft.due ? dueSteps(context, draft.due) : []),
    ...(options.create ? [options.create] : []),
    moveTo(submit, {
      label: 'review the task',
      callout: context.t('demo.agentCalloutTaskCreate'),
      retries: 0,
    }),
  ];
}

/** A tour can continue without submitting. Direct requests leave the draft open. */
export function closeTaskPreview(context: ScriptContext): AgentStep[] {
  const dialog = composer(context);
  return [
    press('Escape', { target: dialog, retries: 0 }),
    waitFor({ gone: dialog, idle: true, retries: 0 }),
  ];
}
