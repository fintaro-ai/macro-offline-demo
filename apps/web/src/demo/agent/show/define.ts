/**
 * A show: a story in acts that Kira (or another kit's own figure) tells on
 * the running demo. Written once as data and steps, it plays live
 * (`?demo-tour=<id>`), and `scripts/record-show.ts` makes a film of it.
 * How to write one: `demo/README.md`, Live agent, "Shows".
 */
import type { JSX } from 'solid-js';
import {
  type AgentScene,
  type AgentStep,
  personaLocale,
  type ScriptContext,
  scene,
} from '../core/script';
import type { Target } from '../core/target';
import { viewersPart } from '../fx/steps';
import type { Gesture } from './core/figure-pose';
import type { CoachSide } from './core/figure-spot';
import { plainLine } from './core/speech';
import type { TransitionKind } from './core/transitions';
import { FULL_POSE, STAGE_POSE } from './core/world-pose';
import { later } from './day-time';
import type { TaskDone } from './practice/done';
import type { FreshRows } from './practice/example';
import type { ActInfo, PointStatus, ShowGoal, ShowStatus } from './state';
import {
  type CardLine,
  closer,
  cut,
  endShow,
  gestureStep,
  heard,
  openAct,
  sayLine,
  statusStep,
  tickStep,
  wide,
} from './steps';

/**
 * The figure's own words: a kit's people speak German and English. In what it
 * says, `*…*` marks the words that matter; the bubble shows them stronger.
 */
export type Localized = { de: string; en: string };

/** A line said on a card, with what the figure does meanwhile. */
export type Spoken = Localized & { gesture?: Gesture };

/** Something for the viewer to do in a tutorial (`practice/turn.ts`). */
export type Task = {
  id: string;
  /** A word or two: the task among the case's steps. */
  name: Localized;
  /** What there is to do, as the figure says it. */
  ask: Localized;
  /** What to work on, where the screen would begin above it. */
  at?: Target;
  /**
   * Where it is, one hint for each place on the way, the last place first:
   * the first one in the list that is on screen counts. In words, with the
   * control's own name from the app's texts, and as a ring around it.
   *
   * One with `when` answers what the viewer did and what does not help: it
   * counts only then, and stands there unasked. It goes first in the list.
   */
  hints: readonly {
    where: Localized;
    at: Target;
    when?: TaskDone;
    until?: TaskDone;
  }[];
  /** How the figure does it for the viewer; none for the viewer's decision. */
  steps?: readonly AgentStep[];
  /**
   * How it can end well, and what the figure says to each end: what the app
   * then holds or shows, never the press that led to it. An `early` end is for
   * who got there without the task before, which then is not ticked.
   */
  ends: readonly { when: TaskDone; say: Localized }[];
};

/** The viewer's own try: the way just seen, with a case not seen before. */
export type Practice = {
  /** Said as the page goes over to the viewer: what is different now. */
  handOver: Localized;
  /** On the card before it, where the try is about more or less than the act. */
  card?: Localized;
  /** `top` where the work is at the window's foot; else the figure is there. */
  coach?: CoachSide;
  /** Brings the new case, and opens the screen it starts on. */
  prepare: (tools: ActTools) => AgentStep[];
  /** One to three. */
  tasks: (tools: ActTools) => readonly Task[];
};

/** What an act writes its steps with. */
export type ActTools = {
  context: ScriptContext;
  /** Played before the viewer's own try: what goes on after it is left out. */
  inLesson: boolean;
  /** The choice in the show's language. */
  text: (choice: Localized) => string;
  /** The figure says a line; the steps after it run while it is said. */
  say: (line: Localized, gesture?: Gesture) => AgentStep;
  /** Waits until the line has been said. */
  heard: () => AgentStep;
  /** The camera goes closer to an element, and back to the whole window. */
  closer: (target: Target, options?: { zoom?: number }) => AgentStep;
  wide: () => AgentStep;
  gesture: (gesture: Gesture) => AgentStep;
  /** Another screen within the act, opened out of sight. */
  cut: (prepare: readonly AgentStep[]) => AgentStep;
  /** What comes next in this act works today, or in the demo only. */
  status: (status: ShowStatus) => AgentStep;
  /** One of the show's goals is reached. */
  tick: (goalId: string) => AgentStep;
  /** What the viewer does in this story: the cursor says so meanwhile. */
  yours: (steps: readonly AgentStep[]) => AgentStep[];
  /** What comes next happens some minutes later (`day-time.ts`). */
  later: (minutes: number) => AgentStep;
};

/** The card that opens an act, or stands on its own at the end. */
export type ShowCard = {
  id: string;
  /** A few words: they stand large on the card, and in the strip above. */
  title: Localized;
  /** Stands on the card instead of the title: the show's name on its first. */
  cardTitle?: Localized;
  /** Under the title: what the viewer gains, in one sentence. */
  benefit?: Localized;
  /** The time of day, in words. */
  clock?: Localized;
  /** … and on the clock, "14:05": what the page dates in a film. */
  time?: string;
  status?: ShowStatus;
  /** A short list under the title: what each status stands for, what is next. */
  points?: readonly { status: PointStatus; text: Localized }[];
  /** Small, below everything else: what the viewer should know about the show. */
  note?: Localized;
  /** What the act is about at a glance (`pictures/pieces.tsx`). */
  picture?: (text: (choice: Localized) => string) => JSX.Element;
  /** How the stage changes to this card. */
  enter: TransitionKind;
  /** Said while the card is on. */
  opening?: readonly Spoken[];
};

export type ShowAct = ShowCard & {
  /** Shows the story's goals while the act works on them. */
  goals?: boolean;
  /** What a tutorial needs of an act; without it the act is only shown. */
  lesson?: {
    /** What the viewer can do afterwards, as the figure says it. */
    can: Localized;
    /**
     * Who and what it is about, for a viewer who did not see the act before;
     * none where the act says so itself.
     */
    context?: Localized;
    /** Brings the example to where this act begins: any act may be the first. */
    given: (context: ScriptContext) => void | Promise<void>;
    /** One of the few to begin with. */
    suggested?: boolean;
    practice?: Practice;
  };
  /** Opens the act's screen while the app is out of sight. */
  prepare: (tools: ActTools) => AgentStep[];
  play: (tools: ActTools) => AgentStep[];
};

export type Show = {
  id: string;
  /** What the story sets out to do, a word or two each; `tick` ticks one. */
  goals?: readonly { id: string; label: Localized }[];
  acts: readonly ShowAct[];
  /**
   * The figure's last words, on a card; then the page is the visitor's, as
   * `prepare` leaves it.
   */
  goodbye?: ShowCard & Partial<Pick<ShowAct, 'prepare'>>;
  /** The rows its story needs, whatever the visitor did with them before. */
  fresh?: FreshRows;
  /** Runs after the last step, however the run ended. */
  after?: (context: ScriptContext) => void;
  /** Its acts as a tutorial: seen, then done by the viewer. */
  lesson?: {
    heading: Localized;
    hello: readonly Localized[];
    /** Said beside the overview, at the start and at the end. */
    choose: Localized;
    chooseAgain: Localized;
    /** Where the app is once the tutorial is over. */
    home: string;
  };
};

export type ScriptedLine = { id: string; text: string };

/** Collects what is said, in order, and gives every line its id. */
export class Lines {
  readonly said: ScriptedLine[] = [];
  private counts = new Map<string, number>();

  constructor(readonly text: (choice: Localized) => string) {}

  add(cardId: string, line: Localized): ScriptedLine {
    const count = (this.counts.get(cardId) ?? 0) + 1;
    this.counts.set(cardId, count);
    const id = `${cardId}.${count}`;
    const text = this.text(line);
    this.said.push({ id, text: plainLine(text) });
    return { id, text };
  }

  /** A line under an id of its own, said in one place or in many. */
  under(id: string, line: Localized): ScriptedLine {
    const text = this.text(line);
    const known = this.said.some((said) => said.id === id);
    if (!known) this.said.push({ id, text: plainLine(text) });
    return { id, text };
  }

  card(card: ShowCard): CardLine[] {
    return (card.opening ?? []).map((line) => ({
      ...this.add(card.id, line),
      gesture: line.gesture,
    }));
  }
}

export function actTools(
  context: ScriptContext,
  actId: string,
  { lines, tick }: ShowTexts,
  inLesson = false
): ActTools {
  return {
    context,
    inLesson,
    text: lines.text,
    say: (line, how) => {
      const { id, text } = lines.add(actId, line);
      return sayLine(id, text, how);
    },
    heard,
    closer,
    wide,
    gesture: gestureStep,
    cut,
    status: statusStep,
    tick,
    yours: viewersPart,
    later,
  };
}

/** A show in one language: its texts, and what stands on its cards. */
export type ShowTexts = {
  lines: Lines;
  /** The recorded voice it goes with (`recorded-voice.ts`). */
  voice: string;
  /** The show's goals as the next act finds them, whoever was there before. */
  goals: () => readonly ShowGoal[];
  tick: ActTools['tick'];
  infoOf: (card: ShowCard, index: number) => ActInfo;
};

export function showTexts(context: ScriptContext, show: Show): ShowTexts {
  const language = personaLocale(context) ?? 'en';
  const lines = new Lines((choice) => choice[language]);
  const count = show.acts.length;
  const voice = `${show.id}.${language}`;

  /** By the acts written so far. */
  const reached = new Set<string>();
  const goals = () =>
    (show.goals ?? []).map(({ id, label }) => ({
      id,
      text: lines.text(label),
      done: reached.has(id),
    }));
  const tick = (goalId: string) => {
    reached.add(goalId);
    return tickStep(goalId);
  };

  const pictureOf = ({ picture }: ShowCard) =>
    picture && (() => picture(lines.text));

  const infoOf = (card: ShowCard, index: number) => ({
    id: card.id,
    index,
    count,
    title: lines.text(card.title),
    cardTitle: lines.text(card.cardTitle ?? card.title),
    benefit: card.benefit && lines.text(card.benefit),
    clock: card.clock && lines.text(card.clock),
    status: card.status,
    picture: pictureOf(card),
    points: card.points?.map((point) => ({
      status: point.status,
      text: lines.text(point.text),
    })),
    note: card.note && lines.text(card.note),
  });

  return { lines, voice, goals, tick, infoOf };
}

/**
 * The show's scenes for the runner, and every line said in them, in order.
 * `begin` is performed behind every act's card, before the act's own steps.
 */
export function buildShow(
  context: ScriptContext,
  show: Show,
  begin?: (act: ShowAct) => AgentStep
): { scenes: AgentScene[]; lines: readonly ScriptedLine[] } {
  const texts = showTexts(context, show);
  const { lines, voice, infoOf } = texts;

  const sceneOf = (act: ShowAct, index: number): AgentScene => {
    const goals = texts.goals();
    const tools = actTools(context, act.id, texts);
    return scene(act.id, lines.text(act.title), [
      openAct({
        kind: act.enter,
        act: infoOf(act, index),
        lines: lines.card(act),
        prepare: [...(begin ? [begin(act)] : []), ...act.prepare(tools)],
        time: act.time,
        rest: STAGE_POSE,
        goals,
        goalsShown: act.goals ?? false,
        voice,
      }),
      ...act.play(tools),
      heard(),
    ]);
  };

  const scenes = show.acts.map((act, at) => sceneOf(act, at + 1));
  const { goodbye } = show;
  if (goodbye) {
    const tools = actTools(context, goodbye.id, texts);
    const steps = [
      openAct({
        kind: goodbye.enter,
        act: infoOf(goodbye, 0),
        lines: lines.card(goodbye),
        prepare: goodbye.prepare?.(tools) ?? [],
        rest: FULL_POSE,
        goals: texts.goals(),
        goalsShown: false,
        voice,
        last: true,
      }),
    ];
    scenes.push(scene(goodbye.id, lines.text(goodbye.title), steps));
  }
  scenes.at(-1)?.steps.push(endShow());
  return { scenes, lines: lines.said };
}
