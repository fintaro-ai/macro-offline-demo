/**
 * The live agent: plays chapters and commands with its own cursor, answers
 * requests, and holds what the controls show. One per page, created by the
 * demo shell (`ui/agent-layer.tsx`) and reached through its context and
 * through `window.__MACRO_DEMO__.agent`.
 */
import {
  inEnglish,
  interfaceLanguage,
  isLanguage,
  nativeLanguageName,
  t,
} from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { onCleanup } from 'solid-js';
import { createStore, reconcile, unwrap } from 'solid-js/store';
import { switchDemoLocale } from '../../lifecycle';
import { whenDemoIdle } from '../../runtime/activity';
import { delay, detach } from '../../runtime/timing';
import type { DemoPersonRow } from '../../seed/world';
import { demoCommandOffered } from '../../settings/access';
import { getDemoStore } from '../../store/current';
import { updateDemoMeta } from '../../store/meta';
import type { DemoLocale } from '../../store/types';
import { activePlanner, type LiveAgentPlanner } from '../backend/planner';
import { AGENT_COMMANDS, groupChoices } from '../commands';
import { languageChoices } from '../commands/languages';
import { commandPhrases, loadGermanPhrases } from '../commands/phrases';
import type {
  AgentCommand,
  Choice,
  CommandContext,
  CommandParams,
  CommandWorld,
} from '../core/catalogue';
import { type MatchResult, matchCommand, normalizeText } from '../core/matcher';
import {
  buildModelPrompt,
  commandAnswerSchema,
  readModelAnswer,
} from '../core/model';
import {
  type RunResult,
  type RunSnapshot,
  ScriptRunner,
  type StepOutcome,
} from '../core/runner';
import {
  type AgentScene,
  type AgentScript,
  type BrandsSnapshot,
  type ScriptContext,
  say,
} from '../core/script';
import { clearMarks, resetCues } from '../fx/cues';
import { endPractice, practiceState } from '../keys/practice';
import { settleShow } from '../keys/steps';
import type { KeyboardTestApi } from '../keys/test-hook';
import type { FintaroTestApi } from '../lessons/test-hook';
import {
  type AgentPersona,
  DEFAULT_PERSONA,
  personaParams,
} from '../persona/persona';
import {
  chaptersFor,
  lessonChapter,
  lessonScript,
  tourScenes,
} from '../scripts';
import { areaChoices } from '../scripts/areas';
import { caseBrokeOff } from '../show/practice/overview';
import { CHOICE_ID } from '../show/practice/scene-ids';
import { goOn, isPractising } from '../show/practice/turn';
import { finishLine } from '../show/state';
import { type Awaited, createDriver, type Driver } from './driver';
import { unhover } from './events';
import {
  createHands,
  DEFAULT_MOTION_SEED,
  type Hands,
  type HandsRecord,
  type MotionSettings,
} from './hands';
import { rememberAfterReload, takeResumeNote } from './resume';
import { rememberAgentSpeed, rememberedAgentSpeed } from './speed';
import { createStage, prefersReducedMotion, type Stage } from './stage';
import { watchTakeover } from './takeover';
import { setOpenLesson } from './tour-link';

/** The cursor leaves a moment after the last step, so its end is seen. */
const LEAVE_AFTER_MS = 1400;
const RESUME_WORDS_MS = 6000;
const MAX_SUGGESTIONS = 4;
/** A request shows as taken up for this long before the answer starts. */
const TAKEN_UP_MS = 120;
/** Where the cursor lifts off to at a request: towards the middle of the page. */
const LIFT_TO = { x: 0.5, y: 0.42 };
/** The tutorial among the chapters a request can name. */
const EXAMPLES = 'examples';

export type AgentMode = 'tour' | 'chapter' | 'lesson' | 'command';

export type AgentAnswer = {
  text: string;
  kind: MatchResult['kind'];
  commandId?: string;
  params?: CommandParams;
  /** What the agent said back. */
  reply: string;
  /** Requests it offers instead, when it did not understand or needs more. */
  suggestions: string[];
  /** A model chose the command (validated against the catalogue). */
  byModel: boolean;
  /** How the run went, when the command played scenes. */
  result?: RunResult;
};

export type TranscriptEntry = { from: 'visitor' | 'agent'; text: string };

export type SceneInfo = {
  id: string;
  title: string;
  chapterId?: string;
  chapterTitle?: string;
};

export type AgentViewState = {
  /** The run on screen: active, or finished and not yet dismissed. */
  run: RunSnapshot | undefined;
  mode: AgentMode | undefined;
  title: string;
  scenes: SceneInfo[];
  /** How often the cursor had pressed when the run began: its clicks count from here. */
  pressesBefore: number;
  speed: number;
  panelOpen: boolean;
  /** A model is choosing a command (`../backend/planner.ts`). */
  thinking: boolean;
  transcript: TranscriptEntry[];
  lastAnswer: AgentAnswer | undefined;
  /** What the agent picked up after a reload, for tests. */
  resumed: string | undefined;
};

export type RunOptions = {
  speed?: number;
  locale?: DemoLocale;
  /** A show as a tutorial: to see and then to do (`../show/practice`). */
  learn?: boolean;
  /** The act of a show to begin with. */
  act?: string;
};

/** How human the hands are, and what the last run played. */
export type MotionReport = MotionSettings & {
  /** Undefined before the first run. */
  played: HandsRecord | undefined;
};

export type LiveAgent = {
  state: AgentViewState;
  stage: Stage;
  chapters: () => { id: string; title: string; summary: string }[];
  /** The chapter to run with `learn`, where this page has a tutorial. */
  lesson: () => string | undefined;
  /** Example requests in the interface language. */
  suggestions: () => string[];
  runChapter: (chapterId: string, options?: RunOptions) => Promise<RunResult>;
  runTour: (options?: RunOptions) => Promise<RunResult>;
  /**
   * Plays scenes built elsewhere (a lesson the visitor taught, see
   * `lessons/`) with the same cursor, controls and takeover as a chapter.
   */
  runScript: (script: AgentScript, speed?: number) => Promise<RunResult>;
  ask: (text: string) => Promise<AgentAnswer>;
  /**
   * Sets whether small mistakes are played and the seed they come from, and
   * says what the last run played (`runtime/hands.ts`).
   */
  motion: (settings?: Partial<MotionSettings>) => MotionReport;
  /**
   * The catalogue as a request sees it right now: this layout's commands and
   * the context their `reply` and `build` get (`context.world` holds what the
   * choice parameters can name). The WebMCP tools are generated from it.
   */
  catalogue: () => {
    commands: readonly AgentCommand[];
    context: CommandContext;
  };
  /**
   * Plays a command with parameters that are already chosen (a choice's id,
   * an ISO day, the text), as `ask` does once it has matched a request.
   */
  perform: (commandId: string, params: CommandParams) => Promise<AgentAnswer>;
  pause: () => void;
  resume: () => void;
  next: () => void;
  previous: () => void;
  goToChapter: (chapterId: string) => void;
  /** Goes on with this scene (`SceneInfo.id`), also from a held run. */
  goToScene: (sceneId: string) => void;
  setSpeed: (speed: number) => void;
  stop: () => Promise<void>;
  /** Clears a finished run from the screen. */
  dismiss: () => void;
  openPanel: () => void;
  closePanel: () => void;
};

/** `window.__MACRO_DEMO__.agent`: what tests drive (src/demo/README.md). */
export type MacroDemoAgentApi = {
  /** Plays one chapter; resolves with how every step went. */
  run: (chapterId: string, options?: RunOptions) => Promise<RunResult>;
  /** Plays every chapter in tour order. */
  tour: (options?: RunOptions) => Promise<RunResult>;
  /** Asks like the panel's input; resolves once the command has played. */
  ask: (text: string) => Promise<AgentAnswer>;
  state: () => AgentViewState;
  /**
   * Sets the hands' settings and reads what the last run played: `mistakes:
   * false` plays none (the e2e default), `seed` chooses which ones.
   */
  motion: (settings?: Partial<MotionSettings>) => MotionReport;
  stop: () => Promise<void>;
  chapters: () => { id: string; title: string }[];
  commands: () => { id: string; examples: string[] }[];
  /** The persona and the training flow (`lessons/test-hook.ts`). */
  fintaro?: FintaroTestApi;
  /** The keyboard show's shortcuts and the practice (`keys/test-hook.ts`). */
  keyboard?: KeyboardTestApi;
};

function personChoices(): Choice[] {
  const people = getDemoStore().table<DemoPersonRow>('people').list();
  return people.map((person) => ({
    id: person.userId,
    label: person.firstName,
    names: [person.name, person.firstName],
  }));
}

/** A kit is named by its whole name, or by a word no other kit has. */
function brandChoices(brands: BrandsSnapshot): Choice[] {
  const words = brands.kits.map((kit) =>
    normalizeText(kit.name)
      .split(' ')
      .filter((word) => word.length >= 4)
  );
  return brands.kits.map((kit, index) => {
    const own = (words[index] ?? []).filter(
      (word) => !words.some((other, at) => at !== index && other.includes(word))
    );
    return { id: kit.id, label: kit.name, names: [kit.name, ...own] };
  });
}

/** A language by its own name ("Français"), as the language menu shows it. */
function languageLabel(code: string): string {
  return isLanguage(code) ? nativeLanguageName(code) : code;
}

export function createLiveAgent(options: {
  brands: () => BrandsSnapshot;
  persona?: () => AgentPersona;
}): LiveAgent {
  const stage = createStage();
  const [state, setState] = createStore<AgentViewState>({
    run: undefined,
    mode: undefined,
    title: '',
    scenes: [],
    pressesBefore: 0,
    // The speed this viewer picked last (`speed.ts`).
    speed: rememberedAgentSpeed(),
    panelOpen: false,
    thinking: false,
    transcript: [],
    lastAnswer: undefined,
    resumed: undefined,
  });

  let runner: ScriptRunner | undefined;
  let running: Promise<RunResult> | undefined;
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;
  const motion: MotionSettings = { mistakes: true, seed: DEFAULT_MOTION_SEED };
  /** The hands of the newest run, for what they played. */
  let hands: Hands | undefined;

  /** Who the agent is right now, and its name for every title (`{{name}}`). */
  const persona = () => options.persona?.() ?? DEFAULT_PERSONA;
  const named = () => personaParams(persona());

  const scriptContext = (): ScriptContext => {
    const store = getDemoStore();
    const { locale } = store;
    const language = interfaceLanguage();
    return {
      locale,
      language,
      touch: isTouchDevice(),
      t,
      // Typed content follows the world: English data under a French
      // interface, German data under a German one.
      worldT: (key, params) =>
        locale === 'en' && language !== 'en'
          ? inEnglish(() => t(key, params))
          : t(key, params),
      text: (choice) => choice[locale],
      store,
      brands: options.brands(),
      now: () => new Date(),
      persona: persona(),
    };
  };

  const lesson = () => lessonChapter(isTouchDevice())?.id;

  /** What requests call the tutorial; none where this page has none. */
  const exampleChoices = (): Choice[] => {
    if (!lesson()) return [];
    const label = t('demo.learnMenuItem');
    const names = [label, 'beispiele', 'examples', 'tutorial*'];
    return [{ id: EXAMPLES, label, names }];
  };

  const world = (context: ScriptContext): CommandWorld => ({
    ...groupChoices(context),
    areas: areaChoices(),
    people: personChoices(),
    brands: brandChoices(context.brands),
    locales: languageChoices(context.language),
    chapters: [
      ...chaptersFor(context.touch).map((chapter) => ({
        id: chapter.id,
        label: t(chapter.titleKey, named()),
        names: [
          t(chapter.titleKey, named()),
          chapter.id,
          ...(chapter.names ?? []),
        ],
      })),
      ...exampleChoices(),
    ],
  });

  const commandContext = (): CommandContext => {
    const context = scriptContext();
    const choices = world(context);
    return {
      ...context,
      world: choices,
      label: (source, id) =>
        choices[source]?.find((choice) => choice.id === id)?.label ?? id ?? '',
    };
  };

  // A command that needs a part the demo hides (../../settings) is not offered.
  const commands = (touch: boolean): AgentCommand[] =>
    AGENT_COMMANDS.filter(
      (command) => (command.touch || !touch) && demoCommandOffered(command.id)
    );

  const leave = () => {
    unhover();
    stage.hide();
  };

  const waitingNote = (awaited: Awaited): string => {
    if (awaited.kind === 'page') return t('demo.agentWaitingPage');
    if (awaited.kind === 'named') {
      return t('demo.agentWaitingFor', { name: awaited.name });
    }
    return t('demo.agentWaitingApp');
  };

  /**
   * A request was understood: before anything else the panel makes way and
   * the cursor lifts off, thinking, so the visitor sees at once that it was
   * taken up. A run in progress ends first.
   */
  const takeUp = async (touch: boolean) => {
    await stop();
    resetCues();
    setState({ run: undefined, mode: 'command', scenes: [], panelOpen: false });
    stage.show(touch ? 'touch' : 'mouse');
    stage.say(undefined);
    stage.think(true);
    if (!prefersReducedMotion()) {
      stage.glide({
        x: window.innerWidth * LIFT_TO.x,
        y: window.innerHeight * LIFT_TO.y,
      });
    }
    await delay(TAKEN_UP_MS);
  };

  const stop = async () => {
    clearTimeout(leaveTimer);
    runner?.stop();
    await running;
  };

  /** Plays a script; a run in progress is stopped first. */
  const play = async (
    script: AgentScript,
    mode: AgentMode,
    speed: number | undefined,
    startAt = 0
  ): Promise<RunResult> => {
    await stop();
    if (script.scenes.length === 0) {
      return { status: 'failed', outcomes: [], error: 'nothing to play' };
    }
    // The practice holds the person's keys back and tidies the page between
    // its lessons: it would fight the run, so a run ends it.
    if (practiceState.active) await endPractice();

    const context = scriptContext();
    const pointer = context.touch ? 'touch' : 'mouse';
    const playing = createHands({
      settings: { ...motion },
      scriptId: script.id,
      locale: context.locale,
    });
    hands = playing;
    const driver: Driver = createDriver({
      stage,
      context,
      pointer,
      hands: playing,
      skippedNote: (label) => t('demo.agentStepSkipped', { step: label }),
      waitingNote,
    });
    // A new run starts with no card, recap or highlight left from the last.
    resetCues();
    setState({
      mode,
      title: script.title,
      pressesBefore: stage.state.presses,
      scenes: script.scenes.map((entry) => ({
        id: entry.id,
        title: entry.title,
        chapterId: entry.chapterId,
        chapterTitle: entry.chapterTitle,
      })),
      speed: speed ?? state.speed,
      panelOpen: false,
    });
    stage.think(false);
    stage.show(pointer);
    // Input in the agent's own panel (typing, Escape or a press outside to
    // close it) talks to the agent; it does not take the run over.
    // In a tutorial the page is the visitor's to work on.
    const unwatch = watchTakeover(() => {
      if (!state.panelOpen && !isPractising()) runner?.pause('takeover');
    });

    // A step that cannot be done ends a tutorial's case, not the tutorial: it
    // goes on where the visitor chooses the next one.
    const choice =
      mode === 'lesson'
        ? script.scenes.findIndex(({ id }) => id.endsWith(`:${CHOICE_ID}`))
        : -1;
    const goesBack = ({ status, sceneIndex }: RunSnapshot) =>
      status === 'failed' && choice !== -1 && sceneIndex !== choice;
    /** Of the runs before the tutorial went back. */
    const earlier: StepOutcome[] = [];

    const runFrom = async (sceneIndex: number): Promise<RunResult> => {
      const current = new ScriptRunner(script, driver, {
        speed: state.speed,
        onChange: (snapshot) => {
          if (runner !== current) return;
          // Whenever the agent stops working (done, stopped, failed, paused,
          // taken over) what marked its work leaves the page with it.
          if (snapshot.status !== 'running') clearMarks();
          if (goesBack(snapshot)) return;
          const outcomes = [...earlier, ...snapshot.outcomes];
          setState('run', reconcile({ ...snapshot, outcomes }));
        },
      });
      runner = current;
      // Nor does the bubble of a run before stay beside this one.
      stage.say(undefined);
      const played = current.start();
      if (sceneIndex > 0) current.goToScene(sceneIndex);
      const outcome = await played;
      if (goesBack(current.snapshot())) {
        console.warn('[demo] a tutorial’s case broke off:', outcome.error);
        earlier.push(...outcome.outcomes);
        caseBrokeOff();
        return runFrom(choice);
      }
      return { ...outcome, outcomes: [...earlier, ...outcome.outcomes] };
    };

    const wholeRun = async () => {
      const outcome = await runFrom(startAt);
      try {
        await script.after?.();
      } catch (error) {
        // The run is over all the same: the next one must be able to begin.
        console.error('[demo] tidying up after a run failed', error);
      }
      return outcome;
    };
    running = wholeRun();
    const result = await running;
    unwatch();

    // A keyboard show cut off half-way leaves no hidden navigation, second
    // pane or open menu behind; one that ran to its end is only forgotten.
    settleShow(result.status);
    if (result.status === 'failed') {
      const failedScene = script.scenes[state.run?.sceneIndex ?? 0];
      stage.say(t('demo.agentFailed', { step: failedScene?.title ?? '' }));
      console.warn('[demo] the live agent stopped:', result.error);
    } else if (result.status === 'stopped') {
      leave();
    } else {
      // The cursor says that it is done, and leaves once its words were read.
      stage.finish(true);
      leaveTimer = setTimeout(
        leave,
        Math.max(LEAVE_AFTER_MS, driver.readingLeftMs())
      );
    }
    return result;
  };

  /** A run in the other language starts after the reload into that world. */
  const inOtherLocale = async (
    { locale, ...run }: RunOptions,
    chapterId?: string
  ): Promise<boolean> => {
    if (!locale || locale === getDemoStore().locale) return false;
    rememberAfterReload({ kind: 'run', chapterId, ...run });
    updateDemoMeta({ language: locale });
    await switchDemoLocale(locale, locale);
    return true;
  };

  const RELOADING: RunResult = { status: 'stopped', outcomes: [] };

  const runChapter = async (chapterId: string, run: RunOptions = {}) => {
    if (await inOtherLocale(run, chapterId)) return RELOADING;

    const context = scriptContext();
    const chapter = chaptersFor(context.touch).find(
      (entry) => entry.id === chapterId
    );
    if (!chapter) {
      setOpenLesson(undefined);
      const error = `no chapter "${chapterId}" on this layout`;
      return { status: 'failed' as const, outcomes: [], error };
    }
    // Before it is built: a show in progress gives the visitor's own data
    // back as it ends, and it may be the one that starts again.
    await stop();
    const lessonPlayed = run.learn ? lessonScript(chapter, context) : undefined;
    // A reload opens a tutorial again, unless it has been left.
    setOpenLesson(lessonPlayed && chapter.id);
    const after = async () => {
      setOpenLesson(undefined);
      if (lessonPlayed) await lessonPlayed.after?.();
      else await chapter.after?.(context);
    };
    const scenes = lessonPlayed?.scenes ?? tourScenes(context, chapter.id);
    const first = `${chapter.id}:${run.act}`;
    return play(
      { id: chapter.id, title: t(chapter.titleKey, named()), scenes, after },
      lessonPlayed ? 'lesson' : 'chapter',
      run.speed,
      Math.max(
        scenes.findIndex(({ id }) => id === first),
        0
      )
    );
  };

  const runTour = async (run: RunOptions = {}) => {
    if (await inOtherLocale(run)) return RELOADING;
    await stop();
    return play(
      {
        id: 'tour',
        title: t('demo.agentTourTitle'),
        scenes: tourScenes(scriptContext()),
      },
      'tour',
      run.speed
    );
  };

  /**
   * Lets the chosen model pick a command (`../backend/planner.ts`); its answer
   * counts only when the catalogue allows it.
   */
  const askModel = async (
    text: string,
    context: CommandContext,
    planner: LiveAgentPlanner
  ): Promise<MatchResult | undefined> => {
    setState('thinking', true);
    try {
      const available = commands(context.touch);
      const now = context.now();
      const answer = await planner.choose(
        buildModelPrompt(text, available, context.world, now),
        commandAnswerSchema(available)
      );
      const chosen = answer
        ? readModelAnswer(answer, available, context.world, now)
        : undefined;
      return chosen ? { kind: 'match', ...chosen } : undefined;
    } finally {
      setState('thinking', false);
    }
  };

  const exampleTexts = (list: readonly AgentCommand[]): string[] =>
    list
      .flatMap((command) => command.exampleKeys.map((key) => t(key, named())))
      .slice(0, MAX_SUGGESTIONS);

  const describe = (match: MatchResult, context: CommandContext) => {
    if (match.kind === 'match') {
      return {
        reply: match.command.reply(match.params, context),
        suggestions: [],
      };
    }
    if (match.kind === 'incomplete') {
      const missing = match.command.params.find((param) =>
        match.missing.includes(param.name)
      );
      return {
        reply: t('demo.agentReplyIncomplete', {
          command: t(match.command.titleKey, named()),
          missing: missing ? t(missing.labelKey) : '',
        }),
        suggestions: exampleTexts([match.command]),
      };
    }
    return {
      reply: t('demo.agentReplyUnknown'),
      suggestions: exampleTexts(match.suggestions),
    };
  };

  const ask = async (request: string): Promise<AgentAnswer> => {
    const text = request.trim();
    if (!text) {
      return {
        text,
        kind: 'unknown',
        reply: t('demo.agentReplyUnknown'),
        suggestions: exampleTexts(AGENT_COMMANDS),
        byModel: false,
      };
    }

    const context = commandContext();
    setState('transcript', (entries) => [
      ...entries,
      { from: 'visitor', text },
    ]);

    // A live model (Chrome's, Claude) answers first and the matcher stands in
    // when it cannot; the local WebGPU model only helps where the matcher fails.
    const planner = activePlanner();
    const chosenFirst = planner?.first
      ? await askModel(text, context, planner)
      : undefined;
    let match =
      chosenFirst ??
      matchCommand(
        text,
        commands(context.touch),
        context.world,
        context.now(),
        commandPhrases
      );
    let byModel = chosenFirst !== undefined;
    if (match.kind !== 'match' && planner && !planner.first) {
      const chosen = await askModel(text, context, planner);
      if (chosen) {
        match = chosen;
        byModel = true;
      }
    }
    if (match.kind === 'match') await takeUp(context.touch);

    const { reply, suggestions } = describe(match, context);
    setState('transcript', (entries) => [
      ...entries,
      { from: 'agent', text: reply },
    ]);

    const answer: AgentAnswer = {
      text,
      kind: match.kind,
      commandId: match.kind === 'unknown' ? undefined : match.command.id,
      params: match.kind === 'unknown' ? undefined : match.params,
      reply,
      suggestions,
      byModel,
    };
    setState('lastAnswer', answer);
    if (match.kind !== 'match') return answer;
    return playAnswer(match.command, match.params, context, answer);
  };

  /** Plays the scenes of an answered command; no scenes means nothing to do. */
  const playAnswer = async (
    command: AgentCommand,
    params: CommandParams,
    context: CommandContext,
    answer: AgentAnswer
  ): Promise<AgentAnswer> => {
    const lessonId = params.chapter === EXAMPLES ? lesson() : undefined;
    if (lessonId) {
      const result = await runChapter(lessonId, { learn: true });
      const learned = { ...answer, result };
      setState('lastAnswer', learned);
      return learned;
    }

    const scenes = command.build(params, context);
    const [first, ...rest] = scenes;
    if (!first) return answer;

    // The reply is the first thing the cursor says, and it does not stand
    // still for it: it is read while the cursor is already on its way.
    const opening: AgentScene = {
      ...first,
      steps: [say(answer.reply, { holdMs: 0 }), ...first.steps],
    };
    const isTour = command.id === 'start-chapter';
    const chapter = chaptersFor(context.touch).find(
      ({ id }) => isTour && id === params.chapter
    );
    const result = await play(
      {
        id: `command:${command.id}`,
        title: isTour ? t('demo.agentTourTitle') : t(command.titleKey, named()),
        scenes: isTour ? scenes : [opening, ...rest],
        after: () => chapter?.after?.(context),
      },
      isTour ? 'tour' : 'command',
      undefined
    );

    const finished = { ...answer, result };
    setState('lastAnswer', finished);
    return finished;
  };

  const perform = async (
    commandId: string,
    params: CommandParams
  ): Promise<AgentAnswer> => {
    const context = commandContext();
    const command = commands(context.touch).find(
      (entry) => entry.id === commandId
    );
    if (!command) {
      return {
        text: '',
        kind: 'unknown',
        reply: t('demo.agentReplyUnknown'),
        suggestions: exampleTexts(commands(context.touch)),
        byModel: false,
      };
    }

    await takeUp(context.touch);
    const reply = command.reply(params, context);
    setState('transcript', (entries) => [
      ...entries,
      { from: 'agent', text: reply },
    ]);
    const answer: AgentAnswer = {
      text: '',
      kind: 'match',
      commandId,
      params,
      reply,
      suggestions: [],
      byModel: false,
    };
    setState('lastAnswer', answer);
    return playAnswer(command, params, context, answer);
  };

  const goToChapter = (chapterId: string) => {
    const index = state.scenes.findIndex(
      (entry) => entry.chapterId === chapterId
    );
    if (index !== -1) runner?.goToScene(index);
  };

  const goToScene = (sceneId: string) => {
    const index = state.scenes.findIndex(({ id }) => id === sceneId);
    if (index === -1) return;
    // A show's next card would wait until the line being said has ended.
    finishLine();
    runner?.goToScene(index);
    runner?.resume();
  };

  /** Continues what was asked for before the page reloaded. */
  const resumeAfterReload = async () => {
    const note = takeResumeNote();
    if (!note) return;
    await whenDemoIdle();

    if (note.kind === 'run') {
      setState('resumed', note.chapterId ?? 'tour');
      const { chapterId, speed, learn, act } = note;
      const run = { speed, learn, act };
      await (chapterId ? runChapter(chapterId, run) : runTour(run));
      return;
    }

    setState('resumed', `language:${note.locale}`);
    const language = languageLabel(note.locale);
    stage.show(isTouchDevice() ? 'touch' : 'mouse');
    stage.say(t('demo.agentSayLanguageDone', { language }));
    leaveTimer = setTimeout(leave, RESUME_WORDS_MS);
  };

  detach(resumeAfterReload(), 'the live agent after a reload');
  // Requests also match in German, whatever the interface language.
  detach(loadGermanPhrases(), 'the German command words');

  onCleanup(() => {
    detach(stop(), 'the live agent stop');
    leave();
  });

  return {
    state,
    stage,
    chapters: () =>
      chaptersFor(isTouchDevice()).map((chapter) => ({
        id: chapter.id,
        title: t(chapter.titleKey, named()),
        summary: t(chapter.summaryKey, named()),
      })),
    lesson,
    suggestions: () => exampleTexts(commands(isTouchDevice())),
    runChapter,
    runTour,
    runScript: (script, speed) => play(script, 'chapter', speed),
    ask,
    motion: (settings) => {
      if (settings?.mistakes !== undefined) motion.mistakes = settings.mistakes;
      if (settings?.seed !== undefined) motion.seed = settings.seed;
      return { ...motion, played: hands && structuredClone(hands.record) };
    },
    catalogue: () => {
      const context = commandContext();
      return { commands: commands(context.touch), context };
    },
    perform,
    pause: () => runner?.pause('paused'),
    resume: () => runner?.resume(),
    next: () => {
      // While the visitor works, "next" means that they are done looking.
      if (!goOn()) runner?.next();
    },
    previous: () => runner?.previous(),
    goToChapter,
    goToScene,
    setSpeed: (speed) => {
      if (!(speed > 0)) return;
      setState('speed', speed);
      rememberAgentSpeed(speed);
      runner?.setSpeed(speed);
    },
    stop,
    dismiss: () => {
      clearTimeout(leaveTimer);
      leave();
      resetCues();
      setState({ run: undefined, mode: undefined, scenes: [] });
    },
    openPanel: () => setState('panelOpen', true),
    closePanel: () => setState('panelOpen', false),
  };
}

/** Exposes the agent to tests; returns the function that takes it away. */
export function exposeAgentApi(agent: LiveAgent): () => void {
  const demo = window.__MACRO_DEMO__;
  if (!demo) return () => undefined;

  const api: MacroDemoAgentApi = {
    run: agent.runChapter,
    tour: agent.runTour,
    ask: agent.ask,
    state: () => structuredClone(unwrap(agent.state)),
    motion: agent.motion,
    stop: agent.stop,
    chapters: () => agent.chapters().map(({ id, title }) => ({ id, title })),
    commands: () =>
      AGENT_COMMANDS.map((command) => ({
        id: command.id,
        examples: command.exampleKeys.map((key) =>
          t(
            key,
            personaParams(agent.catalogue().context.persona ?? DEFAULT_PERSONA)
          )
        ),
      })),
  };
  demo.agent = api;
  return () => {
    if (demo.agent === api) demo.agent = undefined;
  };
}
