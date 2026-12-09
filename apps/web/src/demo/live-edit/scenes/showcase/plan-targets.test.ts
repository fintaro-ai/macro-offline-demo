// @vitest-environment jsdom
/**
 * The team's plans against the files they write: every block, list item and
 * cell an agent goes to exists when it gets there (the seeds of the two notes,
 * what Mara and Pavel make, the table's range), the typed page is the page
 * the overview ends as, and the checklist Pavel ticks is the one in his seed.
 */
import { describe, expect, it } from 'vitest';
import { parseTarget } from '../../adapters/markdown-blocks';
import type { LiveLocale, PlanStep } from '../../types';
import { pickText } from '../../types';
import { replayAgent } from '../code/replay';
import { AGENT_TEAM } from './agent-team.scene';
import { PRICE_LINES } from './offer-data';
import { finishedPage } from './plan-dashboard';
import { PRICE_ROWS } from './plan-prices';
import { partById, TASK_SEEDS, type TeamPartId } from './team-parts';

const LOCALES: LiveLocale[] = ['de', 'en'];

function stepsOf(agentId: string): readonly PlanStep[] {
  return (
    AGENT_TEAM.timelines.find((each) => each.agent === agentId)?.steps ?? []
  );
}

type Made = { kind: string; items?: number };

/** The blocks the seed holds (split at blank lines) and the ones the plan makes, in order of the steps. */
function checkNote(partId: TeamPartId, agentId: string, locale: LiveLocale) {
  const part = partById(partId);
  const seed = part?.file.seed ? pickText(part.file.seed, locale) : '';
  const known = new Map<string, Made>(
    seed
      .split(/\n{2,}/)
      .map((_, index): [string, Made] => [`seed:${index}`, { kind: 'seed' }])
  );
  const missing: string[] = [];
  for (const step of stepsOf(agentId)) {
    if (step.kind === 'op') {
      const op = step.op as Record<string, unknown>;
      if (['block', 'list', 'table'].includes(String(op.kind))) {
        const name = String(op.target);
        if (known.has(name)) missing.push(`${name} is made twice`);
        if (typeof op.after === 'string' && !known.has(op.after)) {
          missing.push(`after ${op.after} does not exist`);
        }
        known.set(name, { kind: String(op.kind), items: Number(op.items) });
        continue;
      }
    }
    const target =
      step.kind === 'type'
        ? step.target
        : step.kind === 'op'
          ? String((step.op as Record<string, unknown>).target)
          : undefined;
    if (!target) continue;
    const ref = parseTarget(target);
    const made = known.get(ref.name);
    if (!made) {
      missing.push(`${target} was never made`);
      continue;
    }
    if (
      made.kind === 'list' &&
      ref.path.length === 1 &&
      made.items !== undefined
    ) {
      if ((ref.path[0] ?? 0) >= made.items)
        missing.push(`${target} is past the list`);
    }
  }
  return missing;
}

describe('the two notes', () => {
  for (const locale of LOCALES) {
    it(`Mara only goes to blocks that exist (${locale})`, () => {
      expect(checkNote('offer', 'mara', locale)).toEqual([]);
    });

    it(`Pavel only goes to blocks and items that exist (${locale})`, () => {
      expect(checkNote('tasks', 'pavel', locale)).toEqual([]);
    });
  }

  it('gives the checklist as many items as Pavel ticks', () => {
    const ticks = stepsOf('pavel').filter(
      (step) => step.kind === 'op' && step.op.kind === 'check'
    );
    expect(ticks).toHaveLength(TASK_SEEDS.length);
    const targets = ticks.map((step) =>
      step.kind === 'op' ? parseTarget(String(step.op.target)) : undefined
    );
    expect(new Set(targets.map((ref) => ref?.name))).toEqual(
      new Set(['seed:2'])
    );
    // Each task once, in the order the files get done.
    expect(
      targets.map((ref) => ref?.path[0]).sort((a, b) => Number(a) - Number(b))
    ).toEqual(TASK_SEEDS.map((_, index) => index));
  });

  it('ticks each task after the work it checks is under way', () => {
    // The first tick may not come before the offer's author has written anything.
    let ms = 0;
    for (const step of stepsOf('pavel')) {
      if (step.kind === 'wait') ms += step.ms;
      if (step.kind === 'op' && step.op.kind === 'check') break;
    }
    expect(ms).toBeGreaterThan(20_000);
  });
});

describe('the price table', () => {
  it('writes only inside the table', () => {
    const lastRow = PRICE_ROWS.gross;
    const cell = /^([A-E])(\d+)$/;
    for (const step of stepsOf('noor')) {
      const target =
        step.kind === 'type'
          ? step.target
          : step.kind === 'op' && step.op.kind === 'cell'
            ? String(step.op.ref)
            : undefined;
      if (!target) continue;
      const match = cell.exec(target);
      expect(match, `${target} is a cell of A..E`).not.toBeNull();
      expect(Number(match?.[2])).toBeGreaterThanOrEqual(1);
      expect(Number(match?.[2])).toBeLessThanOrEqual(lastRow);
    }
  });

  it('has a row per position, then the five sums', () => {
    expect(PRICE_ROWS.last - PRICE_ROWS.first + 1).toBe(PRICE_LINES.length);
    expect(PRICE_ROWS.gross - PRICE_ROWS.subtotal).toBe(4);
  });
});

describe('the overview page', () => {
  for (const locale of LOCALES) {
    it(`ends as the page the preview shows (${locale})`, () => {
      const part = partById('dashboard');
      expect(part).toBeDefined();
      const replay = replayAgent(
        { ...AGENT_TEAM, file: part?.file ?? AGENT_TEAM.file },
        'elias',
        locale
      );
      expect(replay.misses).toEqual([]);
      expect(replay.text.trim()).toBe(finishedPage(locale).trim());
      expect(replay.text).not.toMatch(/https?:\/\//);
    });
  }
});
