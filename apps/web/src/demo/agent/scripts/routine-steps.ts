/**
 * The steps that create a routine from one of the templates of "New
 * routine" and run it once. The chapter "routinen" and the command "create
 * routine" share them. The routine pages are not translated in the app:
 * their controls are matched in English, with the German a translation
 * would give.
 */
import {
  type AgentStep,
  type CallContext,
  call,
  click,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import { byRole, type TargetSpec } from '../core/target';
import { openAgentsSteps } from './agent-request-steps';

const NAME_FIELD = byRole('textbox', /^(Routine name|Name der Routine)$/);
const CREATE = byRole('button', /^(Create routine|Routine erstellen)$/);
const RUN_NOW = byRole('button', /^(Run now|Jetzt ausführen)$/);
const RUNS_TAB = byRole('tab', /^(Runs|Läufe|Ausführungen)/);
const RUN_LIST = byRole('list', /^(Routine runs|Läufe der Routine)$/);
const BACK = byRole('button', /^(Back to routines|Zurück zu den Routinen)$/);

/** The trigger a new routine shows, e.g. "Mondays at 8:00 AM". */
export const ROUTINE_TRIGGER = byRole(
  'button',
  /^(Edit .+ trigger|Auslöser .+ bearbeiten)$/,
  { nth: 0 }
);

/** A routine's own page, new or saved: `/routines/<id>`. */
const ROUTINE_PAGE = /^\/routines\/.+/;

/** A regular expression source that matches `text` literally. */
function literal(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A routine's card in the list; the first one when several share the name. */
export function routineCard(context: ScriptContext, name: string): TargetSpec {
  // The list is a region of its own, apart from the conversations beside it.
  const list = byRole('region', context.t('routinesList.listLabel'));
  return byRole('button', name, { within: list, nth: 0 });
}

/** Whether the page on screen is the page of the routine called `name`. */
export function onRoutinePage(screen: CallContext, name: string): boolean {
  if (!ROUTINE_PAGE.test(screen.route())) return false;
  const field = screen.find(NAME_FIELD);
  return field instanceof HTMLInputElement && field.value === name;
}

/** Leaves a routine's page for the list; nothing to do on the list itself. */
export function showRoutineList(): AgentStep[] {
  return [
    click(BACK, {
      label: 'back to the list',
      when: (screen) => ROUTINE_PAGE.test(screen.route()),
    }),
    waitFor({ route: /^\/routines$/, idle: true }),
  ];
}

/** Opens Routines the way a visitor would: Agents, then its Routines page. */
export function openRoutines(context: ScriptContext): AgentStep[] {
  const routines = byRole('button', context.t('agentWork.routines'));
  const agents = openAgentsSteps();

  return [
    call(
      async (screen) => {
        if (screen.route().startsWith('/routines')) return;
        for (const step of agents) await screen.perform(step);
        await screen.perform(click(routines, { label: 'open Routines' }));
      },
      { label: 'open Routines', timeoutMs: 45_000 }
    ),
    waitFor({ route: '/routines', idle: true }),
    ...showRoutineList(),
  ];
}

/**
 * Creates a routine from a template: New, the template, optionally another
 * name, Create. Starts on the list and ends on the new routine's page.
 */
export function createRoutineSteps(
  context: ScriptContext,
  draft: { template: string; name?: string },
  narrate: {
    templates?: AgentStep;
    trigger?: AgentStep;
    create?: AgentStep;
  } = {}
): AgentStep[] {
  const template = byRole(
    'button',
    new RegExp(
      `^(Start a routine from|Routine starten aus) ${literal(draft.template)}$`
    )
  );

  return [
    click(byRole('button', context.t('routinesList.create')), {
      label: 'open New routine',
    }),
    waitFor({ target: template }),
    ...(narrate.templates ? [narrate.templates] : []),
    click(template, { label: `start from ${draft.template}` }),
    waitFor({ route: '/routines/new', target: NAME_FIELD }),
    ...(draft.name
      ? [type(draft.name, { target: NAME_FIELD, clear: true })]
      : []),
    ...(narrate.trigger ? [narrate.trigger] : []),
    ...(narrate.create ? [narrate.create] : []),
    click(CREATE, { label: 'create the routine' }),
    // The new routine gets its own address once it is saved.
    waitFor({ route: /^\/routines\/(?!new$)[^/]+$/, idle: true }),
  ];
}

/** Runs the routine on screen once and shows the run in its history. */
export function runRoutineSteps(
  narrate: { run?: AgentStep } = {}
): AgentStep[] {
  return [
    ...(narrate.run ? [narrate.run] : []),
    click(RUN_NOW, { label: 'run the routine now' }),
    waitFor({ idle: true }),
    click(RUNS_TAB, { label: 'open the runs' }),
    waitFor({
      target: byRole('listitem', undefined, { within: RUN_LIST, nth: 0 }),
      timeoutMs: 20_000,
      label: 'the run is in the history',
    }),
  ];
}
