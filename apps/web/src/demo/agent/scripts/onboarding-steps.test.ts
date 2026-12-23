import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import de from '../../../lib/i18n/locales/de';
import en from '../../../lib/i18n/locales/en/demo';
import type {
  AgentStep,
  CallContext,
  CallStep,
  ScriptContext,
} from '../core/script';
import { findTarget, resolveLazy } from '../runtime/targets';
import { ONBOARDING_CHAPTER } from './onboarding';
import { onOnboarding, walkOnboardingSteps } from './onboarding-steps';

/** Labels as the app renders them, by key; the walk reads them through `t`. */
const LABELS: Record<string, string> = {
  'onboarding.getStarted': 'Get started',
  'onboarding.continue': 'Continue',
  'onboarding.skipForNow': 'Skip for now',
  'onboarding.whichFeatures': 'Which features do you want to try first?',
  'onboarding.trustTitle': 'A workspace built to earn your trust.',
  'onboarding.suggestedForYou': 'Suggested for you',
};

const translate: ScriptContext['t'] = (key) => LABELS[key] ?? key;

function context(): ScriptContext {
  return {
    locale: 'en',
    language: 'en',
    touch: false,
    t: translate,
    worldT: translate,
    text: (choice) => choice.en,
    store: undefined as never,
    brands: { activeId: 'kit', kits: [] },
    now: () => new Date(2026, 11, 7, 10, 30),
  };
}

/** The real flow's steps as a visitor sees them, Clara's way through. */
const SCREENS = [
  '<button>Get started</button>',
  '<h1>Which features do you want to try first?</h1><button aria-label="Continue">Continue</button>',
  '<h1 class="sr-only">A workspace built to earn your trust.</h1><button aria-label="Continue">Continue</button>',
  '<span>Lena invited you to their team</span><button>Join</button><button>Skip for now</button>',
  '<button>Copy invite link</button><button aria-label="Continue">Continue</button>',
  '<h1>Connect your work email</h1><button>Skip for now</button>',
  '<h1>Connect your personal email</h1><button>Skip for now</button>',
  '<h2>Suggested for you</h2><button aria-label="Continue">Continue</button>',
  '<button aria-label="Start 30 day trial">Start 30 day trial</button><button>See more</button><button>Continue with Free</button>',
  '<button aria-label="Continue to workspace">Continue to workspace</button>',
];

let screen = 0;
let route = '/onboarding';

function show(index: number): void {
  screen = index;
  if (index >= SCREENS.length) {
    route = '/';
    document.body.innerHTML = '<main>Home</main>';
    return;
  }
  document.body.innerHTML = `<main>${SCREENS[index]}</main>`;
}

function walk(): {
  said: string[];
  clicked: string[];
  run: () => Promise<void>;
} {
  const said: string[] = [];
  const clicked: string[] = [];
  const steps = walkOnboardingSteps(context(), () => said.push('walked'));
  const screenContext: CallContext = {
    ...context(),
    find: findTarget,
    route: () => route,
    animate: async () => {},
    unmark: () => {},
    perform: async (step: AgentStep) => {
      if (step.kind === 'say') said.push(step.text);
      if (step.kind !== 'click') return;
      const element = findTarget(resolveLazy(step.target));
      if (!element) throw new Error(`no ${step.label}`);
      clicked.push(element.textContent ?? '');
      // A trial would leave for checkout and end the run.
      expect(element.textContent).not.toMatch(/trial/i);
      show(screen + 1);
    },
  };
  const walker = steps.find((step): step is CallStep => step.kind === 'call');
  return {
    said,
    clicked,
    run: async () => walker?.run(screenContext),
  };
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(10, 10, 100, 20)
  );
  // jsdom has no hit testing: every match counts as shown, none as covered.
  document.elementsFromPoint = () => [];
  route = '/onboarding';
  show(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('walkOnboardingSteps', () => {
  it('takes every step into the workspace, the way a visitor would', async () => {
    const { said, clicked, run } = walk();
    await run();

    expect(clicked).toEqual([
      'Get started',
      'Continue',
      'Continue',
      'Join',
      'Continue',
      'Skip for now',
      'Skip for now',
      'Continue',
      'Continue with Free',
      'Continue to workspace',
    ]);
    expect(route).toBe('/');
    // One caption per kind of step, then the end of the walk.
    expect(said).toEqual([
      'demo.agentOnboardStepWelcome',
      'demo.agentOnboardStepFeatures',
      'demo.agentOnboardStepSecurity',
      'demo.agentOnboardStepTeam',
      'demo.agentOnboardStepEmail',
      'demo.agentOnboardStepTools',
      'demo.agentOnboardStepPlan',
      'demo.agentOnboardStepRoutines',
      'walked',
    ]);
  });

  it('goes on in the browser from the desktop hint a phone ends on', async () => {
    SCREENS.push(
      '<h1>Macro is better on desktop.</h1><a href="https://apps.apple.com/">Download mobile app</a><button>Continue in browser</button>'
    );
    try {
      show(9);
      const { said, clicked, run } = walk();
      await run();

      expect(clicked).toEqual(['Continue to workspace', 'Continue in browser']);
      expect(route).toBe('/');
      // The routines caption already says where the walk goes.
      expect(said).toEqual(['demo.agentOnboardStepRoutines', 'walked']);
    } finally {
      SCREENS.pop();
    }
  });

  it('starts at the step on screen after a reload in the middle', async () => {
    show(7);
    const { clicked, run } = walk();
    await run();

    expect(clicked).toEqual([
      'Continue',
      'Continue with Free',
      'Continue to workspace',
    ]);
  });

  it('is left out outside the onboarding', () => {
    const steps = walkOnboardingSteps(context(), () => undefined);
    const readOnly = { route: () => '/' } as CallContext;
    expect(steps.every((step) => step.when?.(readOnly) === false)).toBe(true);
  });

  it('knows the onboarding by its address', () => {
    expect(onOnboarding('/onboarding')).toBe(true);
    expect(onOnboarding('/onboarding?step=plan')).toBe(true);
    expect(onOnboarding('/onboarding-guide')).toBe(false);
    expect(onOnboarding('/')).toBe(false);
  });
});

describe('the onboarding chapter', () => {
  it('walks the onboarding first, then shows Home', () => {
    const scenes = ONBOARDING_CHAPTER.build(context());
    expect(scenes.map((scene) => scene.id)).toEqual([
      'steps',
      'home',
      'team',
      'clara',
    ]);
  });

  it('says every step in English and German', () => {
    const keys = [
      'agentOnboardSceneSteps',
      'agentOnboardStepsIntro',
      'agentOnboardStepWelcome',
      'agentOnboardStepFeatures',
      'agentOnboardStepSecurity',
      'agentOnboardStepEmail',
      'agentOnboardStepTools',
      'agentOnboardStepTeam',
      'agentOnboardStepPlan',
      'agentOnboardStepRoutines',
      'agentOnboardWalked',
    ] as const;
    const german = de.demo as Record<string, unknown>;
    for (const key of keys) {
      expect(en[key], key).toBeTruthy();
      expect(german[key], key).toBeTruthy();
    }
  });
});
