/**
 * A tutorial out of a show: an overview of all its acts, then act by act
 * first the figure's way and then the viewer's own (`turn.ts`). The acts say
 * themselves what can be learned in them (`ShowAct.lesson`).
 */
import { Telemetry } from '@macro-inc/observability';
import {
  type AgentScene,
  call,
  pause,
  type ScriptContext,
  scene,
} from '../../core/script';
import { FULL_POSE, STAGE_POSE } from '../core/world-pose';
import {
  actTools,
  type Localized,
  type Practice,
  type ScriptedLine,
  type Show,
  type ShowAct,
  type ShowTexts,
  showTexts,
  type Task,
} from '../define';
import { RECORDING } from '../recording';
import { type CardLine, endClip, heard, openAct } from '../steps';
import { createExample, type Example } from './example';
import {
  type Overview,
  type OverviewCase,
  type OverviewKind,
  openOverview,
} from './overview';
import {
  lessonProgress,
  rememberCase,
  rememberSeen,
  setSeenActs,
} from './progress';
import { CHOICE_ID, OVERVIEW_ID, OWN_TRY } from './scene-ids';
import {
  closeTurns,
  firstHelp,
  openTurns,
  type TurnTask,
  type TurnWords,
  turnState,
  yourResult,
  yourTurn,
} from './turn';

/** The result of what was shown stands still before the page goes. */
const RESULT_MS = 1600;

/** What the figure says around every task. */
const WORDS = {
  yourTurn: { de: 'Jetzt du', en: 'Your turn' },
  helping: { de: 'Gern. *Ich mache das.*', en: 'Sure. *I will do that.*' },
  offer: {
    de: 'Lass dir Zeit. Soll ich dir zeigen, *wo*?',
    en: 'Take your time. Shall I show you *where*?',
  },
  ring: { de: '*Hier* geht es weiter.', en: 'It goes on *here*.' },
  elsewhere: {
    de: 'Hier geht es gerade nicht weiter. *Magst du zurück?*',
    en: 'This is not the place right now. *Want to go back?*',
  },
} as const satisfies Record<string, Localized>;

/** Written over the tiles after a case that could not go on. */
const BROKE_OFF: Localized = {
  de: 'Das hat eben nicht geklappt. *Probier es noch einmal.*',
  en: 'That did not work just now. *Give it another try.*',
};

export type Lesson = {
  scenes: AgentScene[];
  lines: readonly ScriptedLine[];
  /** In order, with what the viewer does in each; none: it is only watched. */
  cases: readonly { id: string; tasks: readonly TurnTask[] | undefined }[];
  /** Gives the demo's data back, however the tutorial ended. */
  after: () => Promise<void>;
};

type LessonAct = ShowAct & { lesson: NonNullable<ShowAct['lesson']> };
type LessonShow = Show & { lesson: NonNullable<Show['lesson']> };

class LessonWriter {
  private readonly texts: ShowTexts;
  private readonly example: Example;
  private readonly words: TurnWords;
  /** By act. */
  readonly tasks = new Map<string, readonly TurnTask[]>();
  private span: ReturnType<typeof Telemetry.span> | undefined;
  /** The act seen last: the next one goes on from it. */
  private seen = 0;

  constructor(
    private readonly context: ScriptContext,
    private readonly show: LessonShow
  ) {
    this.texts = showTexts(context, show);
    this.example = createExample(context.store, show.fresh);
    this.words = {
      helping: this.word('helping'),
      offer: this.word('offer'),
      ring: this.word('ring'),
      elsewhere: this.word('elsewhere'),
    };
  }

  private word(key: keyof typeof WORDS): ScriptedLine {
    return this.texts.lines.under(`du.${key}`, WORDS[key]);
  }

  /** A scene's id in the run (`../../scripts/index.ts`). */
  private sceneId(id: string): string {
    return `${this.show.id}:${id}`;
  }

  get lines(): readonly ScriptedLine[] {
    return this.texts.lines.said;
  }

  /** The strip ticks what this viewer has watched, whatever they began with. */
  private tickSeen(): void {
    const { seen } = lessonProgress(this.show.id);
    const acts = this.show.acts.filter(isLessonAct);
    setSeenActs(
      acts.flatMap(({ id }, at) => (seen.includes(id) ? [at + 1] : []))
    );
  }

  /**
   * The act as the show plays it, up to what a tutorial leaves out. A clip of
   * it stands on its own: it says what it is about, where the act does not say
   * so itself, and ends with the result.
   */
  watch(act: LessonAct, index: number, clip = false): AgentScene {
    const { voice, infoOf, lines } = this.texts;
    const goals = this.texts.goals();
    const tools = actTools(this.context, act.id, this.texts, true);
    // The same order as in the show, so the lines keep their ids.
    const opening = lines.card(act);
    const { context } = act.lesson;
    const about: CardLine[] = context
      ? [{ ...lines.under(`${act.id}~kontext`, context), gesture: 'talk' }]
      : [];
    // The example goes back to its beginning once the card hides the page.
    const begin = call(
      () => {
        closeTurns(this.sceneId(CHOICE_ID));
        if (!clip) this.tickSeen();
        return this.example.begin(() => act.lesson.given(this.context));
      },
      { label: `begin ${act.id}` }
    );
    const open = (cardLines: readonly CardLine[]) =>
      openAct({
        kind: act.enter,
        // The first act's card in the show carries the show's own name.
        act: { ...infoOf(act, index), cardTitle: lines.text(act.title) },
        lines: cardLines,
        prepare: [begin, ...act.prepare(tools)],
        time: act.time,
        rest: STAGE_POSE,
        goals,
        goalsShown: act.goals ?? false,
        voice,
        clip,
      });
    const goesOn = () => !clip && index > 1 && this.seen === index - 1;
    return scene(act.id, lines.text(act.title), [
      { ...open(opening), when: goesOn },
      { ...open([...about, ...opening]), when: () => !goesOn() },
      ...act.play(tools),
      heard(),
      pause(RESULT_MS),
      ...(clip ? [endClip(act.id)] : []),
      call(
        () => {
          this.seen = index;
          if (!clip) rememberSeen(this.show.id, act.id);
        },
        { label: `${act.id} was shown` }
      ),
    ]);
  }

  private taskOf(caseId: string, task: Task): TurnTask {
    const { lines } = this.texts;
    const spoken = (part: string, line: Localized) =>
      lines.under(`${caseId}.${task.id}.${part}`, line);
    return {
      id: `${caseId}.${task.id}`,
      name: lines.text(task.name),
      ask: spoken('auftrag', task.ask),
      at: task.at,
      hints: task.hints.map(({ where, ...hint }) => ({
        ...hint,
        where: lines.text(where),
      })),
      steps: task.steps,
      ends: task.ends.map(({ when, say }, at) => ({
        when,
        say: spoken(`ende${at + 1}`, say),
      })),
    };
  }

  /** The viewer's own try, on the whole page. */
  practise(act: LessonAct, index: number, practice: Practice): AgentScene {
    const { goals, voice, infoOf, lines } = this.texts;
    const { show } = this;
    const id = act.id + OWN_TRY;
    const tools = actTools(this.context, id, this.texts, true);
    const handOver = lines.under(`${id}.uebergabe`, practice.handOver);
    const tasks = practice.tasks(tools).map((task) => this.taskOf(id, task));
    this.tasks.set(act.id, tasks);
    const help = (at: number) => () =>
      firstHelp(Object.keys(lessonProgress(show.id).done).length, at);

    const begin = call(
      () => {
        openTurns(
          act.id,
          tasks.map(({ name }) => name),
          this.sceneId(act.id)
        );
        this.endSpan('left');
        this.span = Telemetry.span('demo.learn.case');
        this.span.setAttr('learn.case', act.id);
      },
      { label: `begin ${id}` }
    );
    const card = openAct({
      kind: 'iris',
      act: {
        ...infoOf(act, index),
        cardTitle: lines.text(WORDS.yourTurn),
        benefit: lines
          .text(practice.card ?? act.lesson.can)
          .replaceAll('*', ''),
        clock: undefined,
        picture: undefined,
        points: undefined,
      },
      lines: [{ ...handOver, gesture: 'present' }],
      prepare: practice.prepare(tools),
      rest: FULL_POSE,
      goals: goals(),
      goalsShown: false,
      yours: practice.coach ?? 'bottom',
      voice,
    });
    return scene(id, lines.text(act.title), [
      begin,
      card,
      ...tasks.map((task, at) =>
        yourTurn(task, tasks.slice(at + 1), this.words, help(at))
      ),
      yourResult(() => {
        rememberCase(show.id, act.id, turnState.help);
        this.endSpan('done');
      }),
    ]);
  }

  private endSpan(outcome: 'done' | 'left'): void {
    this.span?.setAttr('learn.help', turnState.help);
    this.span?.setAttr('learn.detours', turnState.detours);
    this.span?.setAttr('learn.outcome', outcome);
    this.span?.end();
    this.span = undefined;
  }

  overview(acts: readonly LessonAct[], kind: OverviewKind): AgentScene {
    const { heading, hello, choose, chooseAgain } = this.show.lesson;
    const { voice, lines, infoOf } = this.texts;
    const first = kind !== 'quick';
    const id = first ? OVERVIEW_ID : CHOICE_ID;
    const title = lines.text(heading);
    const cases = acts.map((act, at): OverviewCase => {
      const { can, practice, suggested = false } = act.lesson;
      const line = lines.under(`${OVERVIEW_ID}.${act.id}`, can);
      return {
        info: {
          ...infoOf(act, at + 1),
          cardTitle: lines.text(act.title),
          benefit: undefined,
          clock: undefined,
          points: undefined,
        },
        can: line,
        sceneId: this.sceneId(act.id),
        // Nobody can choose in a film: a tile has nothing to say about that.
        practice: practice !== undefined || kind === 'filmed',
        suggested: suggested && kind !== 'filmed',
      };
    });
    const overview: Overview = {
      showId: this.show.id,
      act: {
        id,
        index: 0,
        count: acts.length,
        title,
        cardTitle: title,
        benefit: undefined,
        clock: undefined,
        status: undefined,
      },
      hello: first
        ? hello.map((line, at) =>
            lines.under(`${OVERVIEW_ID}.gruss${at + 1}`, line)
          )
        : [],
      cases,
      choose: lines.under(`${id}.waehlen`, first ? choose : chooseAgain),
      brokeOff: lines.text(BROKE_OFF),
      voice,
    };
    return scene(id, title, [openOverview(overview, kind)]);
  }

  after = async (): Promise<void> => {
    this.endSpan('left');
    closeTurns();
    setSeenActs(undefined);
    try {
      await this.example.leave();
    } finally {
      this.show.after?.(this.context);
      location.hash = this.show.lesson.home;
    }
  };
}

function isLessonAct(act: ShowAct): act is LessonAct {
  return act.lesson !== undefined;
}

function isLessonShow(show: Show): show is LessonShow {
  return show.lesson !== undefined;
}

/**
 * The tutorial of a show, for one that has any. On a film's page nobody can
 * choose or try: there the overview and every act are clips of their own.
 */
export function buildLesson(
  context: ScriptContext,
  show: Show,
  filmed = RECORDING
): Lesson | undefined {
  if (!isLessonShow(show)) return undefined;
  const writer = new LessonWriter(context, show);
  const acts = show.acts.filter(isLessonAct);

  const clips = () => [
    writer.overview(acts, 'filmed'),
    ...acts.map((act, at) => writer.watch(act, at + 1, true)),
  ];
  const tutorial = () => [
    writer.overview(acts, 'whole'),
    ...acts.flatMap((act, at) => {
      const { practice } = act.lesson;
      const watch = writer.watch(act, at + 1);
      return practice
        ? [watch, writer.practise(act, at + 1, practice)]
        : [watch];
    }),
    writer.overview(acts, 'quick'),
  ];

  const scenes = filmed ? clips() : tutorial();
  const cases = acts.map(({ id }) => ({ id, tasks: writer.tasks.get(id) }));
  return { scenes, lines: writer.lines, cases, after: writer.after };
}
