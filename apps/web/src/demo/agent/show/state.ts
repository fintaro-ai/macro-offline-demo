/**
 * What a show has on stage right now: where the running app stands, the
 * act's card, the line being said and what the figure does. Steps change it
 * (`steps.ts`), the layer draws it (`ui/show-layer.tsx`). One per page, like
 * the agent and its cues (`../fx/cues.ts`).
 */
import type { JSX } from 'solid-js';
import { createStore } from 'solid-js/store';
import type { Gesture } from './core/figure-pose';
import type { CoachSide } from './core/figure-spot';
import {
  type LineWord,
  lineWords,
  plainLine,
  speechMs,
  type VoiceTrack,
} from './core/speech';
import type { TransitionKind } from './core/transitions';
import { FULL_POSE, type WorldPose } from './core/world-pose';

/**
 * How much of an act works in the product today: `today` (usable now) or
 * `demo` (this demo only).
 */
export const SHOW_STATUSES = ['today', 'demo'] as const;
export type ShowStatus = (typeof SHOW_STATUSES)[number];

/** What a point on a card is about: a status, or the viewer's `next` step. */
export type PointStatus = ShowStatus | 'next';

/** One line of a card's list: what a status stands for in this show. */
export type CardPoint = { status: PointStatus; text: string };

export type ActInfo = {
  id: string;
  /** From 1; 0 for the opening and the end. */
  index: number;
  count: number;
  /** In the show's language. */
  title: string;
  cardTitle: string;
  benefit: string | undefined;
  /** The time of day the act plays at, as the story tells it. */
  clock: string | undefined;
  status: ShowStatus | undefined;
  points?: readonly CardPoint[];
  note?: string;
  picture?: () => JSX.Element;
};

export type ActCard = ActInfo & {
  kind: TransitionKind;
  stage: 'in' | 'out';
};

export type ShowLine = {
  id: string;
  /** As it is said, and word by word as the bubble shows it. */
  text: string;
  words: readonly LineWord[];
  ms: number;
  track: VoiceTrack | undefined;
};

/** One of the things the story sets out to do, ticked as it gets there. */
export type ShowGoal = { id: string; text: string; done: boolean };

/**
 * Where the figure is: in its corner, beside an act's card, or small beside
 * the visitor's own work (`coach`).
 */
export type FigureSpot = 'corner' | 'card' | 'coach';

/** What happened when, for a recording and its sound (`recording.ts`). */
export type ShowMoment = {
  /** `performance.now()`. */
  at: number;
  id: string;
} & (
  | {
      kind:
        | 'leave'
        | 'arrive'
        | 'closer'
        | 'wide'
        | 'cut'
        | 'tick'
        /** The cursor pressed something; a character was written. */
        | 'press'
        | 'key'
        /** A line has been said to its end. */
        | 'said'
        /** Where a film of its own starts and stops (`beginClip`). */
        | 'begin'
        | 'end'
        | 'done';
    }
  | { kind: 'line'; text: string }
);

export type ShowState = {
  /** A show has the stage: the page is lifted and the figure is there. */
  on: boolean;
  /** It is over: the page is on its way back to being the whole window. */
  leaving: boolean;
  world: WorldPose;
  act: ActInfo | undefined;
  card: ActCard | undefined;
  /** How far the card has turned or faded, from 0 to 1 within its stage. */
  cardP: number;
  line: ShowLine | undefined;
  saidMs: number;
  /** A voice reads the line: it ends when the voice does. */
  voiced: boolean;
  /** The recorded voice that belongs to the show: `<show>.<language>`. */
  voice: string;
  gesture: Gesture;
  /** Counts gestures, so the same one can begin again. */
  gestureId: number;
  spot: FigureSpot;
  /**
   * The page is the visitor's: no strip, no camera, and the figure stands by
   * on this side.
   */
  yours: CoachSide | undefined;
  /** The overview is there to read and choose from; the page has no part in it. */
  overview: boolean;
  /** The next screen opens out of sight, and no card stands in for it. */
  unseen: boolean;
  goals: ShowGoal[];
  /** The goals are on screen: they show in the acts that work on them. */
  goalsShown: boolean;
};

/** A new object each time: a store changes what it is given. */
const off = (): ShowState => ({
  on: false,
  leaving: false,
  world: { ...FULL_POSE },
  act: undefined,
  card: undefined,
  cardP: 0,
  line: undefined,
  saidMs: 0,
  voiced: false,
  voice: '',
  gesture: 'idle',
  gestureId: 0,
  spot: 'corner',
  yours: undefined,
  overview: false,
  unseen: false,
  goals: [],
  goalsShown: false,
});

const [state, setState] = createStore<ShowState>(off());

export const showState: ShowState = state;

const moments: ShowMoment[] = [];
/** The recorded voice's times, by line id; empty without one. */
const tracks = new Map<string, VoiceTrack>();

export function mark(
  kind: Exclude<ShowMoment['kind'], 'line'>,
  id: string
): void {
  moments.push({ at: performance.now(), kind, id });
}

export function showMoments(): readonly ShowMoment[] {
  return moments;
}

export function setVoiceTracks(next: Readonly<Record<string, VoiceTrack>>) {
  tracks.clear();
  for (const [id, track] of Object.entries(next)) tracks.set(id, track);
}

export function openStage(voice = ''): void {
  if (state.on) return;
  moments.length = 0;
  // A show begins with a card: the figure arrives beside it.
  setState({ ...off(), voice, spot: 'card', on: true });
}

/** The show is over; `closeStage` follows once the page is back. */
export function leaveStage(): void {
  setState({ leaving: true });
}

/** The page is the visitor's again, as it was before the show. */
export function closeStage(): void {
  setState(off());
}

export function placeWorld(world: WorldPose): void {
  setState({ world: { ...world } });
}

export function setAct(act: ActInfo): void {
  // A nested object would be merged into the act before: a whole new one.
  setState({ act: { ...act } });
}

export function setStatus(status: ShowStatus): void {
  if (state.act) setState('act', 'status', status);
}

/** The goals as they are when an act begins. */
export function setGoals(goals: readonly ShowGoal[]): void {
  // Copies: `tickGoal` changes them.
  setState({ goals: goals.map((goal) => ({ ...goal })) });
}

export function showGoals(shown: boolean): void {
  setState('goalsShown', shown);
}

export function tickGoal(id: string): void {
  setState('goals', (goal) => goal.id === id, 'done', true);
}

export function setCard(card: ActCard | undefined, p = 0): void {
  setState({ card, cardP: p });
}

export function moveCard(p: number): void {
  setState('cardP', p);
}

export function setSpot(spot: FigureSpot): void {
  setState('spot', spot);
}

export function setYours(yours: CoachSide | undefined): void {
  setState({ yours });
}

export function setOverview(overview: boolean): void {
  setState({ overview });
}

export function setUnseen(unseen: boolean): void {
  setState({ unseen });
}

export function gesture(kind: Gesture): void {
  setState({ gesture: kind, gestureId: state.gestureId + 1 });
}

/** `written` may mark the words that matter: `*drei Fragen*`. */
export function startLine(id: string, written: string): void {
  const track = tracks.get(id);
  const text = plainLine(written);
  const words = lineWords(written);
  setState({
    line: { id, text, words, track, ms: track?.ms ?? speechMs(text) },
    saidMs: 0,
    voiced: false,
  });
  moments.push({ at: performance.now(), kind: 'line', id, text });
}

/** Time passed while the line is said; the layer calls it once per frame. */
export function passLine(ms: number): void {
  const { line } = state;
  if (!line || state.saidMs >= line.ms) return;
  const saidMs = Math.min(state.saidMs + ms, line.ms);
  setState({ saidMs });
  if (saidMs === line.ms) mark('said', line.id);
}

export function finishLine(): void {
  const { line, saidMs } = state;
  if (!line) return;
  setState({ saidMs: line.ms, voiced: false });
  if (saidMs < line.ms) mark('said', line.id);
}

export function clearLine(): void {
  setState({ line: undefined, saidMs: 0, voiced: false });
}

export function setVoiced(voiced: boolean): void {
  setState('voiced', voiced);
}

export function isSpeaking(): boolean {
  const { line } = state;
  return line !== undefined && (state.voiced || state.saidMs < line.ms);
}
