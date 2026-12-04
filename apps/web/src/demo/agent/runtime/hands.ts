/**
 * How human the agent's hands are in one run: whether small mistakes are
 * played, the seeded numbers they come from, and what was played. The plans
 * are pure (`fx/human.ts`); this module holds a run's settings and its
 * record, which tests read through `window.__MACRO_DEMO__.agent.motion()`.
 */
import { DEMO_FAST } from '../../runtime/timing';
import type { StepEnv } from '../core/runner';
import {
  createRandom,
  type KeyboardLayout,
  mistakesAllowed,
  seedOf,
} from '../fx/human';
import { prefersReducedMotion } from './stage';

/** The seed of a page nobody gave one: every visitor sees the same run. */
export const DEFAULT_MOTION_SEED = 2027;
/** As many typed texts as a long tour has, so a record never grows without end. */
const MOST_TYPED_ENTRIES = 200;
/** The end of a long field (a document) says enough about what was typed. */
const FIELD_END_LENGTH = 160;

export type MotionSettings = {
  /** False plays no mistakes, whatever the speed. */
  mistakes: boolean;
  seed: number;
};

export type TypedEntry = {
  /** The step's label. */
  label: string;
  /** The scripted text. */
  text: string;
  /** The end of what the field held once the step had typed. */
  field: string;
  fieldLength: number;
};

export type HandsRecord = {
  /** Times the pointer landed beside its target and corrected. */
  misses: number;
  /** Wrong keys that were typed and taken back. */
  slips: number;
  /** Corrections after which the field did not hold what it held before. */
  unverified: number;
  typed: TypedEntry[];
};

export type Hands = {
  /** Whether a mistake may be played right now. */
  mistakes: (env: StepEnv) => boolean;
  /**
   * Seeded numbers for the next thing the hands do: every approach and every
   * typed text gets its own sequence, so one that needs more numbers does
   * not shift the ones after it.
   */
  next: () => () => number;
  /** Numbers for the small moves of a waiting hand; never for a mistake. */
  roam: () => number;
  layout: KeyboardLayout;
  record: HandsRecord;
  noteTyped: (label: string, text: string, field: string) => void;
  /** A correction did not verify: this run plays no more mistakes. */
  giveUp: () => void;
};

export function createHands(options: {
  settings: MotionSettings;
  /** The chapter or command that plays: the same one plays the same way. */
  scriptId: string;
  locale: 'de' | 'en';
}): Hands {
  const seed = seedOf(options.scriptId, options.settings.seed);
  const roam = createRandom(seed ^ 0x9e3779b9);
  const record: HandsRecord = { misses: 0, slips: 0, unverified: 0, typed: [] };
  let count = 0;
  let givenUp = false;

  return {
    mistakes: (env) =>
      !env.instant() &&
      mistakesAllowed({
        speed: env.speed(),
        fast: DEMO_FAST,
        reducedMotion: prefersReducedMotion(),
        disabled: !options.settings.mistakes || givenUp,
      }),
    next: () => {
      count += 1;
      return createRandom(seedOf(String(count), seed));
    },
    roam,
    layout: options.locale === 'de' ? 'qwertz' : 'qwerty',
    record,
    noteTyped: (label, text, field) => {
      if (record.typed.length >= MOST_TYPED_ENTRIES) return;
      record.typed.push({
        label,
        text,
        field: field.slice(-FIELD_END_LENGTH),
        fieldLength: field.length,
      });
    },
    giveUp: () => {
      givenUp = true;
    },
  };
}
