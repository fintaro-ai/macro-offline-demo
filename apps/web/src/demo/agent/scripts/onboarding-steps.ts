/**
 * The real onboarding, walked by the agent: when a link starts the demo in
 * it (`?demo-start=onboarding&demo-tour=onboarding`), the new colleague is on
 * its screens and nothing else of the app can be reached until they end. The
 * agent says what each step is for and takes the way a visitor would: the
 * step's own Continue, Skip for now where an account would be connected, Free
 * on the plan step (a trial leaves for checkout, which reloads the page and
 * ends the run), and the routines step's button into the workspace (in a
 * phone browser, then Continue in browser on the desktop hint).
 *
 * The steps are read from what is on screen, not counted: which steps show
 * depends on the account (an invitation, a licence, connected inboxes). The
 * plan and routines steps are English in the app itself, so their buttons
 * are found by the labels the app renders.
 */
import {
  type AgentStep,
  type CallContext,
  call,
  click,
  pause,
  type ScriptContext,
  say,
} from '../core/script';
import { byRole, type TargetSpec } from '../core/target';

/** The onboarding's own address (`features/onboarding`, `routes.ts`). */
export const ONBOARDING_ROUTE = /^\/onboarding(?:[/?]|$)/;

export function onOnboarding(route: string): boolean {
  return ONBOARDING_ROUTE.test(route);
}

/** How long the whole walk may take, waits for loading steps included. */
const WALK_MS = 4 * 60_000;
/** How long a step may take to give way to the next one. */
const STEP_CHANGE_MS = 8000;
const POLL_MS = 250;

type StepId =
  | 'welcome'
  | 'features'
  | 'security'
  | 'email'
  | 'tools'
  | 'team'
  | 'plan'
  | 'routines';

type OnboardingStep = {
  id: StepId;
  /** Shown only on this step. */
  marker: TargetSpec;
  /** What moves the step on, in order of preference. */
  forward: readonly TargetSpec[];
};

function stepsOf(context: ScriptContext): readonly OnboardingStep[] {
  const { t } = context;
  const button = (name: string | RegExp) => byRole('button', name);
  const heading = (name: string) => byRole('heading', name);
  const next = button(t('onboarding.continue'));
  // Rendered in English by the app (`components/team-panels.tsx`,
  // `views/plan-step.tsx`, `components/plan-comparison.tsx`,
  // `views/routines-step.tsx`).
  const free = button(/^Continue with Free$/);
  const join = button(/^Join$/);
  const workspace = button(/^(Continue to workspace|Turn on \d+ routines?)$/);
  const browser = button(/^Continue in browser$/);
  return [
    {
      id: 'welcome',
      marker: button(t('onboarding.getStarted')),
      forward: [button(t('onboarding.getStarted'))],
    },
    {
      id: 'features',
      marker: heading(t('onboarding.whichFeatures')),
      forward: [next],
    },
    {
      id: 'security',
      marker: heading(t('onboarding.trustTitle')),
      forward: [next],
    },
    {
      // The invitation to the team (before Skip for now, which it shows too).
      id: 'team',
      marker: join,
      forward: [join],
    },
    {
      // In the team: Continue goes on.
      id: 'team',
      marker: button(/^Copy invite link$/),
      forward: [button(/^Continue$/), next],
    },
    {
      // Work and personal inbox: the demo connects no real account.
      id: 'email',
      marker: button(t('onboarding.skipForNow')),
      forward: [button(t('onboarding.skipForNow'))],
    },
    {
      id: 'tools',
      marker: heading(t('onboarding.suggestedForYou')),
      forward: [next],
    },
    {
      // Free sits in the plan comparison below the offer; the agent scrolls to it.
      id: 'plan',
      marker: button(/^See more$/),
      forward: [free],
    },
    {
      id: 'routines',
      marker: workspace,
      forward: [workspace],
    },
    {
      // A phone browser ends on "… is better on desktop"
      // (`components/desktop-handoff.tsx`): the browser still goes on into
      // the workspace, which the routines caption already announced.
      id: 'routines',
      marker: browser,
      forward: [browser],
    },
  ];
}

const CAPTIONS = {
  welcome: 'demo.agentOnboardStepWelcome',
  features: 'demo.agentOnboardStepFeatures',
  security: 'demo.agentOnboardStepSecurity',
  email: 'demo.agentOnboardStepEmail',
  tools: 'demo.agentOnboardStepTools',
  team: 'demo.agentOnboardStepTeam',
  plan: 'demo.agentOnboardStepPlan',
  routines: 'demo.agentOnboardStepRoutines',
} as const;

/** A step this list does not know yet moves on by the flow's own buttons. */
function fallbackForward(context: ScriptContext): readonly TargetSpec[] {
  return [
    byRole('button', context.t('onboarding.getStarted')),
    byRole('button', context.t('onboarding.continue')),
  ];
}

function enabled(element: Element | undefined): boolean {
  return (
    element !== undefined &&
    !(element instanceof HTMLButtonElement && element.disabled)
  );
}

function shownStep(
  screen: CallContext,
  steps: readonly OnboardingStep[]
): OnboardingStep | undefined {
  return steps.find((step) => screen.find(step.marker));
}

/** Waits until `left` is no longer on screen, or the onboarding has ended. */
async function stepChanged(
  screen: CallContext,
  left: Element | undefined
): Promise<void> {
  for (let waited = 0; waited < STEP_CHANGE_MS; waited += POLL_MS) {
    if (!onOnboarding(screen.route())) return;
    if (!left?.isConnected) return;
    await screen.perform(pause(POLL_MS));
  }
}

/**
 * Walks the onboarding from the step on screen to the workspace, saying what
 * each step is for. Does nothing outside the onboarding; `onWalked` hears
 * that it went through it.
 */
export function walkOnboardingSteps(
  context: ScriptContext,
  onWalked: () => void
): AgentStep[] {
  const steps = stepsOf(context);
  const fallback = fallbackForward(context);
  return [
    say(context.t('demo.agentOnboardStepsIntro'), {
      when: (screen) => onOnboarding(screen.route()),
    }),
    call(
      async (screen) => {
        const said = new Set<StepId>();
        const deadline = Date.now() + WALK_MS;
        while (Date.now() < deadline && onOnboarding(screen.route())) {
          const step = shownStep(screen, steps);
          if (step && !said.has(step.id)) {
            said.add(step.id);
            await screen.perform(say(context.t(CAPTIONS[step.id])));
          }
          const forward = (step?.forward ?? fallback).find((target) =>
            enabled(screen.find(target))
          );
          if (!forward) {
            // Between two steps, or a button still disabled (a list loading).
            await screen.perform(pause(POLL_MS * 2));
            continue;
          }
          const left = screen.find(forward);
          await screen.perform(
            click(forward, {
              label: `onboarding: ${step?.id ?? 'next'}`,
              timeoutMs: STEP_CHANGE_MS,
            })
          );
          await stepChanged(screen, left);
        }
        if (!onOnboarding(screen.route())) onWalked();
      },
      {
        label: 'walk through the onboarding',
        when: (screen) => onOnboarding(screen.route()),
        timeoutMs: WALK_MS + 30_000,
      }
    ),
  ];
}
