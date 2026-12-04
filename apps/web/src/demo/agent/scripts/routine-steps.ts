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
  moveTo,
  navigate,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, type TargetSpec } from '../core/target';
import { newConversationSteps, openAgentsSteps } from './agent-request-steps';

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

/** How often the way to Routines is taken, and how long the page may take to show. */
const OPEN_ATTEMPTS = 3;
const PAGE_SHOWS_MS = 5000;

/**
 * Opens Routines the way a visitor would: Agents, then its Routines page.
 * From an open conversation that entry changes the address and leaves the
 * conversation on screen (with a visitor's own click too), so the way there
 * starts a new, empty conversation first; that is also the way out of that
 * state.
 */
export function openRoutines(context: ScriptContext): AgentStep[] {
  const routines = byRole('button', context.t('agentWork.routines'));
  const blank = newConversationSteps(context);
  const list = byRole('region', context.t('routinesList.listLabel'));
  const agents = openAgentsSteps(context);

  /** Whether a Routines page is on screen: the list, or one routine. */
  const shows = async (screen: CallContext): Promise<boolean> => {
    if (!screen.route().startsWith('/routines')) return false;
    if (screen.find(BACK)) return true;
    try {
      await screen.perform(waitFor({ target: list, timeoutMs: PAGE_SHOWS_MS }));
      return true;
    } catch {
      return Boolean(screen.find(BACK));
    }
  };

  /** The agents' sidebar is on screen, but not at the view's own address. */
  const inConversation = (screen: CallContext) =>
    Boolean(screen.find(routines)) && screen.route() !== '/agents';

  /**
   * Leaves the conversation for a new, empty one, which is the view's own
   * address; by that address when the menu did not get there.
   */
  const leaveConversation = async (screen: CallContext) => {
    try {
      for (const step of blank) {
        await screen.perform({ ...step, timeoutMs: PAGE_SHOWS_MS });
      }
      await screen.perform(
        waitFor({ route: /^\/agents$/, timeoutMs: PAGE_SHOWS_MS })
      );
    } catch {
      await screen.perform(navigate('/agents', { timeoutMs: 15_000 }));
    }
  };

  return [
    call(
      async (screen) => {
        for (let attempt = 0; attempt < OPEN_ATTEMPTS; attempt += 1) {
          if (await shows(screen)) return;
          if (inConversation(screen)) await leaveConversation(screen);
          else for (const step of agents) await screen.perform(step);
          await screen.perform(click(routines, { label: 'open Routines' }));
          try {
            await screen.perform(
              waitFor({ route: '/routines', timeoutMs: PAGE_SHOWS_MS })
            );
          } catch {
            // The next round looks again.
          }
        }
        if (!(await shows(screen))) {
          throw new Error('the Routines page did not show');
        }
      },
      { label: 'open Routines', timeoutMs: 90_000 }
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

/** The newest run in the routine's history. */
const FIRST_RUN = byRole('listitem', undefined, { within: RUN_LIST, nth: 0 });

/**
 * "Run now" while it takes no press: the page still saves the routine, or a
 * run is under way. A press on the disabled button does nothing.
 */
const RUN_BLOCKED = byData('disabled', undefined, {
  within: byRole('group', /^(Run routine|Routine ausführen)$/),
});

/** How often the runs are opened, and how long each press and wait may take. */
const RUNS_ATTEMPTS = 5;
const PRESS_MS = 4000;
const RUN_SHOWS_MS = 6000;

/**
 * Opens the runs and waits for the new one. The tab is drawn again when its
 * count changes (the run starts, the run ends), which can take it from under
 * the cursor: it is pressed again then.
 */
function openRuns(): AgentStep {
  const closed = (screen: CallContext) =>
    screen.find(RUNS_TAB)?.getAttribute('aria-selected') !== 'true';

  return call(
    async (screen) => {
      for (let attempt = 0; attempt < RUNS_ATTEMPTS; attempt += 1) {
        try {
          await screen.perform(
            click(RUNS_TAB, {
              label: 'open the runs',
              timeoutMs: PRESS_MS,
              when: closed,
            })
          );
          await screen.perform(
            waitFor({ target: FIRST_RUN, timeoutMs: RUN_SHOWS_MS })
          );
          return;
        } catch {
          // The tab was drawn again, or the run is not listed yet.
        }
      }
      throw new Error('the run did not show in the history');
    },
    { label: 'open the runs', timeoutMs: 60_000 }
  );
}

/** Runs the routine on screen once and shows the run in its history. */
export function runRoutineSteps(
  narrate: { run?: AgentStep } = {}
): AgentStep[] {
  return [
    ...(narrate.run ? [narrate.run] : []),
    waitFor({
      gone: RUN_BLOCKED,
      label: 'the routine can run',
      timeoutMs: 20_000,
    }),
    click(RUN_NOW, { label: 'run the routine now' }),
    openRuns(),
    moveTo(FIRST_RUN),
  ];
}
