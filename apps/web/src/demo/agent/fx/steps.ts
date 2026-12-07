/**
 * Steps a script adds for the effects layer: a recap of what just happened,
 * a pulse on the new or changed item, a counter that went up, the ghost of a
 * dragged item, and the cards that open and close a chapter. They are
 * ordinary `call` steps, so pause, speed, skip and stop apply to them.
 */
import { sayHoldMs } from '../core/runner';
import { type AgentScene, type AgentStep, call, pause } from '../core/script';
import type { Target } from '../core/target';
import {
  addRecap,
  carry,
  fxCues,
  hideCard,
  highlightResult,
  showCard,
  showGain,
} from './cues';
import { CALM_TYPING_FACTOR } from './human';
import { cardHoldMs } from './motion';

/** What a step takes at speed 1 beside its own waits, by kind. */
const STEP_MS: Record<AgentStep['kind'], number> = {
  navigate: 500,
  waitFor: 300,
  moveTo: 700,
  click: 1300,
  type: 900,
  press: 200,
  say: 0,
  pause: 0,
  assert: 300,
  call: 1500,
};
const TYPE_MS_PER_CHARACTER = 55;
const MAX_BULLETS = 3;
const OUTRO_RECAPS = 3;
const LIST_ITEMS = '[role="row"], [role="listitem"], [role="option"], li, tr';

function resolve(target: Target) {
  return typeof target === 'function' ? target() : target;
}

/**
 * Says what just happened, in a few words: "Task created · Sophie Wagner ·
 * due Fri". Shown as a chip when the result is on screen, and again in the
 * chapter's closing card and the run's summary.
 */
export function recap(text: string): AgentStep {
  return call(() => addRecap(text), { label: 'recap' });
}

/**
 * Pulses the new or changed item once, and lets a counter beside it tick up
 * when `gain` says by how much. A target that is not on screen is left out.
 */
export function highlight(
  target: Target,
  options: { gain?: Target; amount?: number } = {}
): AgentStep {
  return call(
    (screen) => {
      // The whole row of a list or table is the item, not the cell found.
      const element = screen.find(resolve(target));
      if (element) highlightResult(element.closest(LIST_ITEMS) ?? element);

      const counter = options.gain && screen.find(resolve(options.gain));
      if (counter) showGain(counter, options.amount ?? 1);
    },
    { label: 'highlight the result' }
  );
}

/** Shows the ghost of `target` at the cursor until `dropGhost`. */
export function carryGhost(target: Target): AgentStep {
  return call((screen) => carry(screen.find(resolve(target))), {
    label: 'pick up',
  });
}

export function dropGhost(): AgentStep {
  return call(() => carry(undefined), { label: 'drop' });
}

/** About how long the scenes play at speed 1. */
export function scenesMs(scenes: readonly AgentScene[]): number {
  let total = 0;
  for (const entry of scenes) {
    for (const step of entry.steps) {
      total += STEP_MS[step.kind];
      if (step.kind === 'say') total += step.holdMs ?? sayHoldMs(step.text);
      if (step.kind === 'pause') total += step.ms;
      if (step.kind === 'type' && typeof step.text === 'string') {
        const perCharacter =
          step.pace === 'calm'
            ? TYPE_MS_PER_CHARACTER * CALM_TYPING_FACTOR
            : TYPE_MS_PER_CHARACTER;
        total += Math.round(step.text.length * perCharacter);
      }
    }
  }
  return total;
}

/**
 * What an intro card lists: every scene of a short chapter. A longer one
 * leaves out its first scene, which only gets the visitor there, and lists
 * three of the others, spread evenly up to the last, where the result shows.
 */
export function cardBullets(titles: readonly string[]): string[] {
  if (titles.length <= MAX_BULLETS) return [...titles];

  const span = titles.length - 2;
  const picks = [0, 1, 2].map((pick) => 1 + Math.round((pick * span) / 2));
  return picks
    .map((index) => titles[index])
    .filter((title) => title !== undefined);
}

export type ChapterPlace = {
  /** From 1. */
  index: number;
  count: number;
  /** The title of the chapter that follows. */
  next?: string;
};

/**
 * Opens a chapter with a card (its title, what is about to be seen, how long
 * it takes) and, when another chapter follows, closes it with one (what
 * happened, what comes next). Each card shows once per run: a scene that is
 * played again goes straight to its steps.
 */
export function withChapterCards(
  scenes: readonly AgentScene[],
  chapter: { title: string; summary: string },
  place: ChapterPlace
): AgentScene[] {
  const first = scenes[0];
  const last = scenes[scenes.length - 1];
  if (!first || !last) return [...scenes];

  const titles = scenes.map((entry) => entry.title);
  const bullets = cardBullets(titles);
  const durationMs = scenesMs(scenes);
  let recapsBefore = 0;
  let introShown = false;
  let outroShown = false;

  const intro = call(
    async (screen) => {
      if (introShown) return;
      introShown = true;
      recapsBefore = fxCues.recaps.length;

      const holdMs = cardHoldMs([chapter.title, chapter.summary, ...bullets]);
      showCard({
        kind: 'intro',
        ...place,
        ...chapter,
        bullets,
        durationMs,
        holdMs,
      });
      try {
        await screen.perform(pause(holdMs));
      } finally {
        hideCard();
      }
    },
    { label: 'chapter intro' }
  );

  const { next } = place;
  if (next === undefined) {
    return scenes.map((entry) =>
      entry === first ? { ...entry, steps: [intro, ...entry.steps] } : entry
    );
  }

  const outro = call(
    async (screen) => {
      if (outroShown) return;
      outroShown = true;

      const said = fxCues.recaps.slice(recapsBefore).map((entry) => entry.text);
      const recaps = (said.length > 0 ? said : titles).slice(-OUTRO_RECAPS);
      const holdMs = cardHoldMs([chapter.title, next, ...recaps]);
      showCard({ kind: 'outro', title: chapter.title, recaps, next, holdMs });
      try {
        await screen.perform(pause(holdMs));
      } finally {
        hideCard();
      }
    },
    { label: 'chapter outro' }
  );

  return scenes.map((entry) => {
    const opening = entry === first ? [intro] : [];
    const closing = entry === last ? [outro] : [];
    return { ...entry, steps: [...opening, ...entry.steps, ...closing] };
  });
}
