/**
 * Performs script steps on the page: finds the target, flies the cursor
 * there, and clicks, types and presses with real DOM events. The runner
 * (`core/runner.ts`) decides what runs when; this module is its hands.
 */
import { whenDemoIdle } from '../../runtime/activity';
import {
  type AgentDriver,
  AgentStepError,
  type StepEnv,
  sayHoldMs,
} from '../core/runner';
import type {
  AgentStep,
  AssertStep,
  CallContext,
  ScriptContext,
  WaitForStep,
} from '../core/script';
import { describeTarget, type Target, type TargetSpec } from '../core/target';
import {
  deleteSelection,
  focusedHasText,
  hover,
  type PointerKind,
  pressKey,
  pressPointer,
  restoreCaretInFocused,
  selectAllInFocused,
  typeCharacter,
  unhover,
} from './events';
import type { FocusIntent, Stage } from './stage';
import {
  AGENT_UI_ATTRIBUTE,
  aimPoint,
  findTarget,
  hitElement,
  resolveLazy,
  waitUntil,
} from './targets';

/** The cursor rests on its target for a moment before it presses. */
const HOVER_PAUSE_MS = 240;
const PRESS_HOLD_MS = 90;
const AFTER_CLICK_MS = 160;
const TYPE_DELAY_MS = 42;
/** Punctuation and spaces take a little longer, like a person typing. */
const TYPE_BREAK_MS = 90;
const IDLE_QUIET_MS = 250;
const IDLE_TIMEOUT_MS = 8000;
const SETTLE_ATTEMPTS = 4;
const SETTLE_WAIT_MS = 260;

/** What a half-finished scene can leave open above the page. */
const OPEN_LAYERS = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  '[role="listbox"]',
  '[data-corvu-drawer-content][data-open]',
].join(', ');

/** A real pause, also while skipping ahead: the page needs it to catch up. */
function tick(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException('aborted', 'AbortError'));
    };
    signal.addEventListener('abort', abort, { once: true });
  });
}

function currentRoute(): string {
  const hash = location.hash.replace(/^#/, '');
  return hash.split('?')[0] || '/';
}

function routeMatches(route: string | RegExp): boolean {
  const current = currentRoute();
  if (route instanceof RegExp) return route.test(current);
  return current === route || current.startsWith(`${route}/`);
}

function openLayer(): Element | undefined {
  return [...document.querySelectorAll(OPEN_LAYERS)].find((element) => {
    if (element.closest(`[${AGENT_UI_ATTRIBUTE}]`)) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

export type DriverOptions = {
  stage: Stage;
  context: ScriptContext;
  pointer: PointerKind;
  /** The remark shown when a step was skipped. */
  skippedNote: (label: string) => string;
};

export function createDriver(options: DriverOptions): AgentDriver {
  const { stage, context, pointer } = options;

  /** Waits for the target to show; the step's timeout ends the wait. */
  const locate = async (target: Target, env: StepEnv): Promise<Element> => {
    const spec = resolveLazy(target);
    try {
      return await waitUntil(() => findTarget(spec), env.signal);
    } catch {
      throw new AgentStepError(`${describeTarget(spec)} did not show`);
    }
  };

  /** Scrolls the element into view and waits until nothing covers it. */
  const reach = async (
    element: Element,
    spec: TargetSpec,
    env: StepEnv
  ): Promise<Element> => {
    if (!hitElement(element)) {
      element.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
    try {
      return await waitUntil(() => hitElement(element), env.signal);
    } catch {
      const gone = element.isConnected ? 'is covered' : 'went away';
      throw new AgentStepError(`${describeTarget(spec)} ${gone}`);
    }
  };

  /** Flies to the target; returns what a press there reaches. */
  const approach = async (
    target: Target,
    env: StepEnv,
    intent: FocusIntent = 'point'
  ) => {
    const spec = resolveLazy(target);
    const element = await locate(spec, env);
    await reach(element, spec, env);
    stage.focus(element, intent);
    await stage.moveTo(aimPoint(element), env);

    // The page may have moved under the flight (a list loading above).
    const hit = await reach(element, spec, env);
    const point = aimPoint(element);
    stage.focus(element, intent);
    await stage.moveTo(point, env);
    if (pointer === 'mouse') hover(hit, point);
    return { hit, point };
  };

  const clickTarget = async (target: Target, env: StepEnv) => {
    const { hit, point } = await approach(target, env, 'press');
    await env.sleep(HOVER_PAUSE_MS);

    stage.press();
    const release = pressPointer(hit, point, pointer);
    await tick(PRESS_HOLD_MS, env.signal);
    release();
    // What was pressed may be gone or elsewhere now.
    stage.focus(undefined);
    await env.sleep(AFTER_CLICK_MS);
  };

  const typeCharacters = async (text: string, env: StepEnv) => {
    let typed = 0;
    for (const character of text) {
      if (!typeCharacter(character)) {
        throw new AgentStepError('nothing that takes text has the focus');
      }
      typed += 1;
      const pauseMs = /[\s.,:;!?]/.test(character)
        ? TYPE_BREAK_MS
        : TYPE_DELAY_MS;
      await env.sleep(pauseMs);
      // Skipping ahead still lets the page render now and then.
      if (env.instant() && typed % 12 === 0) await tick(0, env.signal);
    }
  };

  const typeText = async (
    step: Extract<AgentStep, { kind: 'type' }>,
    env: StepEnv
  ) => {
    if (step.target) {
      const spec = resolveLazy(step.target);
      const element = await locate(spec, env);
      const focused =
        document.activeElement === element ||
        element.contains(document.activeElement);
      if (!focused) await clickTarget(spec, env);
    }

    if (step.clear && focusedHasText()) {
      selectAllInFocused();
      // Editors read the new selection on the next task.
      await tick(40, env.signal);
      deleteSelection();
      await tick(40, env.signal);
    }

    // Editors read a restored caret on the next task, like a new selection.
    if (restoreCaretInFocused()) await tick(40, env.signal);

    const text = typeof step.text === 'function' ? step.text() : step.text;
    stage.focus(document.activeElement ?? undefined);
    stage.typing(true);
    try {
      await typeCharacters(text, env);
    } finally {
      stage.typing(false);
      stage.focus(undefined);
    }
    await tick(30, env.signal);
  };

  const waitForStep = async (step: WaitForStep, env: StepEnv) => {
    if (step.target) await locate(step.target, env);

    if (step.gone) {
      const spec = resolveLazy(step.gone);
      try {
        await waitUntil(
          () => (findTarget(spec) ? undefined : true),
          env.signal
        );
      } catch {
        throw new AgentStepError(`${describeTarget(spec)} is still there`);
      }
    }

    const { route } = step;
    if (route !== undefined) {
      try {
        await waitUntil(
          () => (routeMatches(route) ? true : undefined),
          env.signal
        );
      } catch {
        throw new AgentStepError(
          `the route is ${currentRoute()}, expected ${String(route)}`
        );
      }
    }

    if (step.idle) await whenDemoIdle(IDLE_QUIET_MS, IDLE_TIMEOUT_MS);
  };

  const assertStep = async (step: AssertStep, env: StepEnv) => {
    try {
      if (step.target) await locate(step.target, env);
      if (step.absent) {
        const spec = resolveLazy(step.absent);
        await waitUntil(
          () => (findTarget(spec) ? undefined : true),
          env.signal
        );
      }
    } catch {
      throw new AgentStepError(`expected ${step.message}`);
    }

    if (!step.check) return;
    const verdict = step.check(callContext(env));
    if (verdict === true) return;
    const detail = typeof verdict === 'string' ? ` (${verdict})` : '';
    throw new AgentStepError(`expected ${step.message}${detail}`);
  };

  const perform = async (step: AgentStep, env: StepEnv): Promise<void> => {
    if (step.kind === 'navigate') {
      stage.focus(undefined);
      if (!routeMatches(step.route)) location.hash = `#${step.route}`;
      await waitForStep(
        { kind: 'waitFor', route: step.route, idle: true },
        env
      );
      return;
    }
    if (step.kind === 'waitFor') return waitForStep(step, env);
    if (step.kind === 'moveTo') {
      await approach(step.target, env);
      return;
    }
    if (step.kind === 'click') return clickTarget(step.target, env);
    if (step.kind === 'type') return typeText(step, env);
    if (step.kind === 'press') {
      const element = step.target ? await locate(step.target, env) : undefined;
      pressKey(step.key, element);
      await env.sleep(AFTER_CLICK_MS);
      return;
    }
    if (step.kind === 'say') {
      stage.say(step.text);
      await env.sleep(step.holdMs ?? sayHoldMs(step.text));
      return;
    }
    if (step.kind === 'pause') return env.sleep(step.ms);
    if (step.kind === 'assert') return assertStep(step, env);
    await step.run(callContext(env));
  };

  /**
   * A step performed from inside a `call`: left out when its `when` says no,
   * and given up after its own `timeoutMs`, if it has one, so the call can
   * try something else. Without one the call's time bounds it.
   */
  const performNested = async (step: AgentStep, env: StepEnv) => {
    if (step.when && !step.when(readContext)) return;
    if (step.timeoutMs === undefined) return perform(step, env);

    const limit = new AbortController();
    const abort = () => limit.abort();
    env.signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, step.timeoutMs);
    try {
      await perform(step, { ...env, signal: limit.signal });
    } finally {
      clearTimeout(timer);
      env.signal.removeEventListener('abort', abort);
    }
  };

  function callContext(env: StepEnv): CallContext {
    return {
      ...context,
      find: findTarget,
      perform: (step) => performNested(step, env),
      route: currentRoute,
    };
  }

  /** `when` reads the screen but performs nothing. */
  const readContext: CallContext = {
    ...context,
    find: findTarget,
    perform: () =>
      Promise.reject(new AgentStepError('a condition cannot perform steps')),
    route: currentRoute,
  };

  const settle = async (env: StepEnv) => {
    unhover();
    // Escape closes one layer at a time, as it does for a person.
    for (let attempt = 0; attempt < SETTLE_ATTEMPTS; attempt++) {
      if (!openLayer()) return;
      pressKey('Escape');
      await tick(SETTLE_WAIT_MS, env.signal);
    }
  };

  return {
    perform,
    applies: (step) => step.when?.(readContext) ?? true,
    settle,
    noteSkipped: (label) => stage.note(options.skippedNote(label)),
  };
}
