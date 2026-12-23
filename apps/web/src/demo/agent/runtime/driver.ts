/**
 * Performs script steps on the page: finds the target, flies the cursor
 * there, and clicks, types and presses with real DOM events. The runner
 * (`core/runner.ts`) decides what runs when; this module is its hands.
 */
import { whenDemoIdle } from '../../runtime/activity';
import { detach } from '../../runtime/timing';
import {
  type AgentDriver,
  AgentStepError,
  type StepEnv,
  sayHoldMs,
} from '../core/runner';
import {
  type AgentStep,
  type AssertStep,
  type CallContext,
  type ExplainableStep,
  isExplainable,
  type ScriptContext,
  type WaitForStep,
} from '../core/script';
import { describeTarget, type Target, type TargetSpec } from '../core/target';
import { calloutLeftMs } from '../fx/callout-timing';
import {
  fieldTakesSlips,
  type Keystroke,
  planMiss,
  planTyping,
  type TypingPace,
} from '../fx/human';
import {
  deleteBackward,
  deleteBackwardByInput,
  deleteSelection,
  focusedFieldTraits,
  focusedHasText,
  focusedText,
  hover,
  type Point,
  type PointerKind,
  pressKey,
  pressPointer,
  restoreCaretInFocused,
  selectAllInFocused,
  typeCharacter,
  unhover,
} from './events';
import type { Hands } from './hands';
import { atSpeed } from './speed';
import {
  type FocusIntent,
  nextFrame,
  prefersReducedMotion,
  type Stage,
} from './stage';
import {
  AGENT_UI_ATTRIBUTE,
  aimPoint,
  findTarget,
  hitElement,
  resolveLazy,
  waitUntil,
} from './targets';

/** The cursor rests on its target for a moment before it presses. */
const HOVER_PAUSE_MS = 110;
/** Before a press that sends, creates or confirms, the hand waits a moment longer. */
const HESITATION_MS = 190;
const PRESS_HOLD_MS = 80;
const AFTER_CLICK_MS = 90;
/** The spotlight is on the target this long before the pointer sets off on a long way. */
const EYE_LEAD_MS = 60;
const LONG_WAY = 200;
/** Words nobody waited for (the reply to a request) keep this share of their reading time. */
const UNHELD_READING_SHARE = 0.6;

/** A step that shows nothing for this long has the cursor show that it waits. */
const STILL_MS = 240;
const WATCH_MS = 70;
/** Waiting this long, the agent says what for. */
const WAIT_NOTE_MS = 650;
/** A waiting hand moves in small, slow legs around where it rests. */
const ROAM_LEG_MS = { from: 520, span: 260 };
const ROAM_REACH = { x: 22, y: 12 };
const ROAM_LEASH = 46;
/** Far from where the work goes on, it travels there first: this share of the way. */
const ROAM_FAR = 140;
const ROAM_SHARE = 0.4;
const ROAM_LONGEST = 220;
/** An animation goes on from here after a frame that took longer. */
const LONGEST_FRAME_MS = 90;
/** A correction that leaves more than this to repair is given up. */
const MOST_REPAIRED_CHARACTERS = 6;

/** Pressing one of these sends, creates, confirms or removes something. */
const CONSEQUENTIAL = [
  '[data-variant="primary"]',
  '[data-variant="accent"]',
  '[data-variant="danger"]',
  '[data-variant="destructive"]',
  'button[type="submit"]',
  'input[type="submit"]',
].join(', ');

/** Where the app's work shows: a waiting hand turns there. */
const WORK_AREAS = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  '[role="listbox"]',
  'main',
  '[role="main"]',
].join(', ');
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

export function openLayer(): Element | undefined {
  return [...document.querySelectorAll(OPEN_LAYERS)].find((element) => {
    if (element.closest(`[${AGENT_UI_ATTRIBUTE}]`)) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

/** What the agent waits for: a page, something it can name, or the app. */
export type Awaited =
  | { kind: 'page' }
  | { kind: 'named'; name: string }
  | { kind: 'app' };

export type DriverOptions = {
  stage: Stage;
  context: ScriptContext;
  pointer: PointerKind;
  /** How human the hands are in this run, and what they played. */
  hands: Hands;
  /** The remark shown when a step was skipped. */
  skippedNote: (label: string) => string;
  /** The remark shown while the agent waits. */
  waitingNote: (awaited: Awaited) => string;
};

export type Driver = AgentDriver & {
  /** How long the words on screen still need to be read, at speed 1. */
  readingLeftMs: () => number;
};

/** The name a person would call the target by, when the script gives one. */
function nameOf(spec: TargetSpec): string | undefined {
  if (spec.by === 'role' && typeof spec.name === 'string') return spec.name;
  if (spec.by === 'text' && typeof spec.text === 'string') return spec.text;
  return undefined;
}

function awaitedBy(step: AgentStep): Awaited {
  if (step.kind === 'navigate') return { kind: 'page' };
  const target =
    step.kind === 'moveTo' || step.kind === 'click' ? step.target : undefined;
  const name = target ? nameOf(resolveLazy(target)) : undefined;
  return name ? { kind: 'named', name } : { kind: 'app' };
}

function centreOf(element: Element): Point {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export function createDriver(options: DriverOptions): Driver {
  const { stage, context, pointer, hands } = options;

  /** Approaches since the pointer last landed beside its target. */
  let sinceLastMiss = 2;
  /** The cursor rests on purpose (a caption is read, a press is weighed): no waiting. */
  let resting = false;
  /** Reading time the words on screen are still owed, and since when. */
  let owed = { ms: 0, since: 0, speed: 1 };

  /** A pause that belongs to the motion: the watch leaves the cursor alone. */
  const rest = async (ms: number, env: StepEnv) => {
    const before = resting;
    resting = true;
    try {
      await env.sleep(ms);
    } finally {
      resting = before;
    }
  };

  const readingLeftMs = () => {
    const passed = (performance.now() - owed.since) * owed.speed;
    return Math.max(owed.ms - passed, 0);
  };

  /** The callout of the step under way, and since when it shows beside its target. */
  let callout: { text: string; since: number | undefined } | undefined;

  /** The spotlight is on the step's target: its callout shows from now. */
  const calloutShown = () => {
    if (callout && callout.since === undefined) {
      callout.since = performance.now();
    }
  };

  /**
   * Waits until the step's callout has been read, before the agent presses,
   * types or moves on; at a higher speed sooner, skipping ahead not at all.
   */
  const readCallout = async (env: StepEnv) => {
    if (!callout || env.instant()) return;
    const since = callout.since ?? performance.now();
    const left = calloutLeftMs(
      callout.text,
      performance.now() - since,
      env.speed()
    );
    if (left > 0) await rest(left, env);
  };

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
    // The eye is there first: the spotlight, then the hand.
    stage.focus(element, intent);
    calloutShown();

    const random = hands.next();
    const aim = aimPoint(element);
    const rect = element.getBoundingClientRect();
    const targetSize = Math.min(rect.width, rect.height);
    const from = { x: stage.state.x, y: stage.state.y };
    if (Math.hypot(aim.x - from.x, aim.y - from.y) > LONG_WAY) {
      await rest(EYE_LEAD_MS, env);
    }

    // Now and then the hand lands beside a small target and corrects. Only
    // the pointer goes there: nothing is hovered or pressed beside the target.
    const miss = hands.mistakes(env)
      ? planMiss({
          from,
          aim,
          target: {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          },
          sinceLastMiss,
          random,
        })
      : undefined;
    sinceLastMiss = miss ? 0 : sinceLastMiss + 1;
    if (miss) {
      hands.record.misses += 1;
      await stage.moveTo(miss.point, env, {
        targetSize,
        random,
        overshoot: false,
      });
      await rest(miss.noticeMs, env);
    }
    await stage.moveTo(aim, env, { targetSize, random });

    // The page may have moved under the flight (a list loading above).
    const hit = await reach(element, spec, env);
    const point = aimPoint(element);
    stage.focus(element, intent);
    await stage.moveTo(point, env);
    if (pointer === 'mouse') hover(hit, point);
    return { hit, point };
  };

  /**
   * `keepFocus` leaves the spotlight on what was pressed: the field a `type`
   * step clicks into before it types there, so its callout stays.
   */
  const clickTarget = async (
    target: Target,
    env: StepEnv,
    keepFocus = false
  ) => {
    const { hit, point } = await approach(target, env, 'press');
    const hesitates = hit.closest(CONSEQUENTIAL) !== null;
    await rest(HOVER_PAUSE_MS + (hesitates ? HESITATION_MS : 0), env);
    await readCallout(env);

    stage.press();
    stage.hold(true);
    const release = pressPointer(hit, point, pointer);
    try {
      // Real time, so the app sees the press, but as short as the speed says.
      await tick(atSpeed(PRESS_HOLD_MS, env.speed()), env.signal);
    } finally {
      stage.hold(false);
    }
    release();
    // What was pressed may be gone or elsewhere now.
    if (!keepFocus) stage.focus(undefined);
    await env.sleep(AFTER_CLICK_MS);
  };

  /**
   * One Backspace that is checked: when the editor did not take the key back
   * (a touch layout's editor reads the input event instead), the browser's
   * own delete does. False when the field still holds what it held.
   */
  const backspace = async (env: StepEnv): Promise<boolean> => {
    const held = focusedText();
    deleteBackward();
    // Editors show a change on the next task.
    await tick(0, env.signal);
    if (focusedText() !== held) return true;
    deleteBackwardByInput();
    await tick(0, env.signal);
    return focusedText() !== held;
  };

  const typeKey = (character: string) => {
    if (!typeCharacter(character)) {
      throw new AgentStepError('nothing that takes text has the focus');
    }
    stage.touch();
  };

  /**
   * Makes the field hold `wanted` again after a correction that did not: it
   * takes back what differs before the caret and types what is missing.
   */
  const repair = async (wanted: string, env: StepEnv): Promise<boolean> => {
    const held = focusedText() ?? '';
    let same = 0;
    while (same < held.length && held[same] === wanted[same]) same += 1;
    const extra = [...held.slice(same)].length;
    const missing = wanted.slice(same);
    if (extra + [...missing].length > MOST_REPAIRED_CHARACTERS) return false;

    for (let count = 0; count < extra; count++) {
      if (!(await backspace(env))) return false;
      await tick(30, env.signal);
    }
    for (const character of missing) {
      typeKey(character);
      await tick(30, env.signal);
    }
    return focusedText() === wanted;
  };

  /** A wrong key, noticed and taken back; the field then holds what it held. */
  const playSlip = async (
    slip: Extract<Keystroke, { kind: 'slip' }>,
    env: StepEnv
  ) => {
    // Editors show a key on the next task: read what is there after it.
    await tick(0, env.signal);
    const before = focusedText();
    const slipped = [...(slip.wrong + slip.carried)];

    for (const character of slipped) {
      typeKey(character);
      await env.sleep(slip.keyMs);
    }
    hands.record.slips += 1;
    stage.slip();
    await env.sleep(slip.noticeMs);
    for (let count = 0; count < slipped.length; count++) {
      await backspace(env);
      stage.touch();
      await env.sleep(slip.backspaceMs);
    }

    await tick(30, env.signal);
    if (before === undefined || focusedText() === before) return;
    if (await repair(before, env)) return;
    // The text is not what it was: no more mistakes in this run.
    hands.record.unverified += 1;
    hands.giveUp();
  };

  const typeCharacters = async (
    text: string,
    env: StepEnv,
    pace: TypingPace | undefined
  ) => {
    const traits = focusedFieldTraits();
    const slips =
      hands.mistakes(env) && traits !== undefined && fieldTakesSlips(traits);
    const plan = planTyping(text, {
      random: hands.next(),
      slips,
      layout: hands.layout,
      pace,
    });

    let typed = 0;
    for (const stroke of plan) {
      if (stroke.kind === 'slip') {
        // Skipping ahead, or a faster speed chosen meanwhile, leaves it out.
        if (hands.mistakes(env)) await playSlip(stroke, env);
        continue;
      }
      typeKey(stroke.character);
      typed += 1;
      await env.sleep(stroke.afterMs);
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
      if (!focused) await clickTarget(spec, env, callout !== undefined);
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
    calloutShown();
    await readCallout(env);
    stage.typing(true);
    try {
      await typeCharacters(text, env, step.pace);
    } finally {
      stage.typing(false);
      stage.focus(undefined);
    }
    await tick(30, env.signal);
    hands.noteTyped(step.label ?? 'type', text, focusedText() ?? '');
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

  /** Where a waiting hand turns: what is worked on, else where the app's work shows. */
  const workPlace = (): Point => {
    const focused = stage.state.focus ? stage.focused() : undefined;
    if (focused?.isConnected) return centreOf(focused);
    const areas = [...document.querySelectorAll(WORK_AREAS)].filter(
      (element) => {
        if (element.closest(`[${AGENT_UI_ATTRIBUTE}]`)) return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      }
    );
    const area = areas[0];
    if (area) return centreOf(area);
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  };

  /** One slow leg of a waiting hand: towards the work, then around where it rests. */
  const roam = async (home: Point, env: StepEnv) => {
    const at = { x: stage.state.x, y: stage.state.y };
    const place = workPlace();
    const away = Math.hypot(place.x - at.x, place.y - at.y);
    let to: Point;
    if (away > ROAM_FAR) {
      const share = Math.min(ROAM_SHARE, ROAM_LONGEST / away);
      to = {
        x: at.x + (place.x - at.x) * share,
        y: at.y + (place.y - at.y) * share,
      };
      home.x = to.x;
      home.y = to.y;
    } else {
      to = {
        x: at.x + (hands.roam() * 2 - 1) * ROAM_REACH.x,
        y: at.y + (hands.roam() * 2 - 1) * ROAM_REACH.y,
      };
      const strayed = Math.hypot(to.x - home.x, to.y - home.y);
      if (strayed > ROAM_LEASH) {
        to = {
          x: home.x + ((to.x - home.x) / strayed) * ROAM_LEASH,
          y: home.y + ((to.y - home.y) / strayed) * ROAM_LEASH,
        };
      }
    }
    await stage.moveTo(to, env, {
      durationMs: ROAM_LEG_MS.from + hands.roam() * ROAM_LEG_MS.span,
      overshoot: false,
    });
  };

  /**
   * Watches a step for stillness: when it shows nothing for a moment (the app
   * loads, a list fills) the cursor says that it waits and what for, and its
   * hand stays alive until the step goes on. Returns the function that ends
   * the watch.
   */
  const keepAlive = (step: AgentStep, env: StepEnv): (() => void) => {
    let over = false;
    const watch = async () => {
      let stillSince: number | undefined;
      let home: Point | undefined;
      /** When the watch itself last moved the cursor: that is no progress. */
      let ownAt = -1;
      const goOn = () => {
        if (stillSince === undefined) return;
        stillSince = undefined;
        home = undefined;
        stage.wait(undefined);
      };

      while (!over && !env.signal.aborted) {
        // Script time: the watch rests with the run while it is paused.
        await (env.instant()
          ? tick(WATCH_MS, env.signal)
          : env.sleep(WATCH_MS));
        if (over) return;

        const now = performance.now();
        const at = stage.activeAt();
        const working =
          env.instant() ||
          resting ||
          stage.state.typing ||
          stage.state.pressing ||
          stage.state.moving ||
          (at !== ownAt && now - at < STILL_MS);
        if (working) {
          goOn();
          continue;
        }

        stillSince ??= now;
        home ??= { x: stage.state.x, y: stage.state.y };
        const note =
          now - stillSince >= WAIT_NOTE_MS
            ? options.waitingNote(awaitedBy(step))
            : '';
        if (stage.state.waiting !== note) stage.wait(note);
        if (prefersReducedMotion()) continue;

        await roam(home, env);
        // A flight still under way is the step's own: it found its target.
        if (stage.state.moving) goOn();
        else ownAt = stage.activeAt();
      }
    };
    const watching = async () => {
      try {
        await watch();
      } catch {
        // The step ended or was aborted under the watch: its own to report.
      }
    };
    detach(watching(), 'the live agent watching a step');
    return () => {
      over = true;
      stage.wait(undefined);
    };
  };

  /** Steps that are being watched; a step inside a `call` shares its watch. */
  let watched = 0;

  const perform = async (step: AgentStep, env: StepEnv): Promise<void> => {
    if (watched > 0 || step.kind === 'say' || step.kind === 'pause') {
      return act(step, env);
    }
    watched += 1;
    const unwatch = keepAlive(step, env);
    try {
      await act(step, env);
    } finally {
      watched -= 1;
      unwatch();
    }
  };

  /** Points at, clicks, types into or presses a key on the step's target. */
  const actOnTarget = async (
    step: ExplainableStep,
    env: StepEnv
  ): Promise<void> => {
    if (step.kind === 'moveTo') {
      await approach(step.target, env);
      await readCallout(env);
      return;
    }
    if (step.kind === 'click') return clickTarget(step.target, env);
    if (step.kind === 'type') return typeText(step, env);
    const element = step.target ? await locate(step.target, env) : undefined;
    // A key with a callout marks the element it goes to while it is read.
    const marked = callout !== undefined && element !== undefined;
    if (marked) {
      stage.focus(element, 'press');
      calloutShown();
      await readCallout(env);
    }
    pressKey(step.key, element);
    if (marked) stage.focus(undefined);
    await env.sleep(AFTER_CLICK_MS);
  };

  const act = async (step: AgentStep, env: StepEnv): Promise<void> => {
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
    if (isExplainable(step) && step.callout) {
      // The callout stays beside the target for the whole step.
      callout = { text: step.callout, since: undefined };
      stage.explain(step.callout);
      try {
        await actOnTarget(step, env);
      } finally {
        callout = undefined;
        stage.explain(undefined);
      }
      return;
    }
    if (isExplainable(step)) return actOnTarget(step, env);
    if (step.kind === 'say') {
      const holdMs = step.holdMs ?? sayHoldMs(step.text);
      // The words before these get the rest of their time first.
      await rest(readingLeftMs(), env);
      stage.say(step.text);
      await rest(holdMs, env);
      // Words the run does not stop for are read while it goes on.
      const unheld = Math.max(sayHoldMs(step.text) - holdMs, 0);
      owed = {
        ms: unheld * UNHELD_READING_SHARE,
        since: performance.now(),
        speed: env.speed(),
      };
      return;
    }
    if (step.kind === 'pause') return rest(step.ms, env);
    if (step.kind === 'assert') return assertStep(step, env);
    await step.run(callContext(env));
  };

  /** Aborts `limit` once a nested step has had its `ms`. */
  const expire = async (ms: number, limit: AbortController, env: StepEnv) => {
    try {
      await env.elapse(ms, limit.signal);
    } catch {
      // The run was stopped or sent elsewhere, which ends the step as well.
    }
    limit.abort();
  };

  /**
   * A step performed from inside a `call`: left out when its `when` says no,
   * and given up after its own `timeoutMs`, if it has one, so the call can
   * try something else. Without one the call's time bounds it. None begins
   * while the run is held, nor once the call itself is over.
   */
  const performNested = async (step: AgentStep, env: StepEnv) => {
    await env.sleep(0);
    if (step.when && !step.when(readContext)) return;
    if (step.timeoutMs === undefined) return perform(step, env);

    const limit = new AbortController();
    const abort = () => limit.abort();
    env.signal.addEventListener('abort', abort, { once: true });
    detach(expire(step.timeoutMs, limit, env), 'the limit of a nested step');
    try {
      await perform(step, { ...env, signal: limit.signal });
    } finally {
      abort();
      env.signal.removeEventListener('abort', abort);
    }
  };

  /** `CallContext.animate`: frame by frame, on the run's own clock. */
  const animate = async (
    ms: number,
    frame: ((p: number) => void) | undefined,
    env: StepEnv
  ) => {
    let passed = 0;
    let last = performance.now();
    frame?.(ms > 0 ? 0 : 1);
    while (passed < ms && !env.instant()) {
      await nextFrame();
      const now = performance.now();
      // A frame the browser was busy for does not make the picture jump.
      passed += Math.min(now - last, LONGEST_FRAME_MS) * env.speed();
      // Held here while the run is paused; that time does not count.
      await env.sleep(0);
      last = performance.now();
      stage.touch();
      frame?.(Math.min(passed / ms, 1));
    }
    if (env.instant()) frame?.(1);
    if (env.signal.aborted) throw new DOMException('aborted', 'AbortError');
  };

  function callContext(env: StepEnv): CallContext {
    return {
      ...context,
      find: findTarget,
      perform: (step) => performNested(step, env),
      route: currentRoute,
      animate: (ms, frame) => animate(ms, frame, env),
      unmark: () => stage.focus(undefined),
    };
  }

  /** `when` reads the screen but performs nothing. */
  const readContext: CallContext = {
    ...context,
    find: findTarget,
    perform: () =>
      Promise.reject(new AgentStepError('a condition cannot perform steps')),
    route: currentRoute,
    animate: () =>
      Promise.reject(new AgentStepError('a condition cannot animate')),
    unmark: () => undefined,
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
    readingLeftMs,
  };
}
