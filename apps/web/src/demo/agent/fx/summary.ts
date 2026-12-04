/**
 * What a finished run sums up: what happened, in how many steps and clicks,
 * and how long it took. Counted over the whole run, from what the runner
 * recorded for every step; pure, so the counting is tested without a page.
 */
import type { StepOutcome } from '../core/runner';
import type { LiveAgent } from '../runtime/agent';
import { fxCues } from './cues';

export type RunSummary = {
  /** What happened, in the order it happened. */
  lines: readonly string[];
  /** The scenes that played: the dots of the rail. */
  steps: number;
  clicks: number;
  seconds: number;
};

export type RunFacts = {
  /** The titles of the run's scenes, in order. */
  scenes: readonly string[];
  /** What the scripts recapped during the run, oldest first. */
  recaps: readonly string[];
  /** One entry per performed step, of every scene. */
  outcomes: readonly Pick<StepOutcome, 'scene' | 'ms'>[];
  /** How often the cursor pressed during the run. */
  clicks: number;
};

/** The most lines a summary lists: the newest ones. */
export const SUMMARY_LINES = 4;

const HOLD_BASE_MS = 4000;
const HOLD_MS_PER_LINE = 1200;
const MAX_HOLD_MS = 10_000;

/**
 * Sums a run up. The steps are the scenes that played (one that was played
 * twice counts once, one that was jumped over does not count), the seconds
 * are the time every performed step took together, and the lines are what
 * the chapters recapped, or the scenes' titles when nothing was.
 */
export function summarizeRun(facts: RunFacts): RunSummary {
  const played = [...new Set(facts.outcomes.map((outcome) => outcome.scene))];
  played.sort((first, second) => first - second);
  const titles = played
    .map((index) => facts.scenes[index])
    .filter((title) => title !== undefined);
  const elapsed = facts.outcomes.reduce((sum, step) => sum + step.ms, 0);
  const said = facts.recaps.length > 0 ? facts.recaps : titles;

  return {
    lines: said.slice(-SUMMARY_LINES),
    steps: played.length,
    clicks: Math.max(facts.clicks, 0),
    seconds: Math.round(elapsed / 1000),
  };
}

/** How long the summary stays open before it folds into the bar. */
export function summaryHoldMs(summary: RunSummary): number {
  const reading = HOLD_BASE_MS + summary.lines.length * HOLD_MS_PER_LINE;
  return Math.min(reading, MAX_HOLD_MS);
}

/**
 * The summary of the run on screen, once a tour or chapter is done. A
 * request the agent carried out has none: its answer was the bubble.
 */
export function finishedSummary(agent: LiveAgent): RunSummary | undefined {
  const { run, mode, scenes, pressesBefore } = agent.state;
  if (run?.status !== 'done' || mode === 'command') return undefined;

  return summarizeRun({
    scenes: scenes.map((entry) => entry.title),
    recaps: fxCues.recaps.map((entry) => entry.text),
    outcomes: run.outcomes,
    clicks: agent.stage.state.presses - pressesBefore,
  });
}
