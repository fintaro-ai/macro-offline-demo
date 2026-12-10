import { describe, expect, it } from 'vitest';
import type { AgentState } from '../../session';
import type { PartStatus } from './team-control';
import {
  boardRows,
  formatElapsed,
  progress,
  rowState,
  stackBottom,
  summarize,
} from './team-model';
import type { TeamPartId } from './team-parts';

function agent(id: string, patch: Partial<AgentState> = {}): AgentState {
  return {
    id,
    name: id.toUpperCase(),
    color: 'blue',
    role: 'writer',
    activity: 'waiting',
    edits: 0,
    ...patch,
  };
}

const READY = (): PartStatus => 'ready';

describe('rowState', () => {
  it('maps the activity of an agent to what the board says', () => {
    expect(rowState(agent('mara'), 'ready', 'running')).toBe('waiting');
    expect(
      rowState(agent('mara', { activity: 'working' }), 'ready', 'running')
    ).toBe('writing');
    expect(
      rowState(agent('mara', { activity: 'writing' }), 'ready', 'running')
    ).toBe('writing');
    expect(
      rowState(agent('mara', { activity: 'done' }), 'ready', 'running')
    ).toBe('done');
  });

  it('says paused for a held agent and for every agent while the run is paused', () => {
    expect(
      rowState(
        agent('mara', { activity: 'writing', held: true }),
        'ready',
        'running'
      )
    ).toBe('paused');
    expect(
      rowState(agent('mara', { activity: 'writing' }), 'ready', 'paused')
    ).toBe('paused');
  });

  it('says stopped for every agent that is not done once the run was stopped', () => {
    expect(
      rowState(agent('mara', { activity: 'writing' }), 'ready', 'stopped')
    ).toBe('stopped');
    expect(
      rowState(agent('mara', { activity: 'waiting' }), 'ready', 'failed')
    ).toBe('stopped');
    expect(
      rowState(agent('mara', { activity: 'done' }), 'ready', 'stopped')
    ).toBe('done');
    expect(
      rowState(agent('mara', { activity: 'writing' }), 'unavailable', 'stopped')
    ).toBe('unavailable');
  });

  it('keeps done over paused, and unavailable over everything', () => {
    expect(
      rowState(
        agent('mara', { activity: 'done', held: true }),
        'ready',
        'paused'
      )
    ).toBe('done');
    expect(
      rowState(agent('mara', { activity: 'writing' }), 'unavailable', 'running')
    ).toBe('unavailable');
  });
});

describe('boardRows', () => {
  const agents = [
    agent('mara', {
      activity: 'writing',
      edits: 12,
      status: 'writes the text',
    }),
    agent('noor', { activity: 'done', edits: 40 }),
    agent('lena', { activity: 'working', held: true, edits: 3 }),
  ];

  it('gives one row per agent with its file in the language asked for', () => {
    const de = boardRows(agents, 'running', READY, 'de');
    const en = boardRows(agents, 'running', READY, 'en');
    expect(de.map((row) => row.agentId)).toEqual(['mara', 'noor', 'lena']);
    expect(de[0]?.fileName).not.toBe(en[0]?.fileName);
    expect(de[1]?.kind).toBe('sheet');
    expect(de[2]?.kind).toBe('mail');
  });

  it('gives every row a short file label of its own, so the rows can be told apart', () => {
    for (const locale of ['de', 'en'] as const) {
      const rows = boardRows(
        ['mara', 'noor', 'lena', 'elias', 'pavel'].map((id) => agent(id)),
        'running',
        READY,
        locale
      );
      const labels = rows.map((row) => row.label);
      expect(new Set(labels).size).toBe(5);
      for (const row of rows) {
        expect(row.fileName).toContain('Donautal');
        expect(row.label).not.toContain('Donautal');
        expect(row.label.length).toBeLessThanOrEqual(16);
      }
    }
  });

  it('shows no agent as writing after a stop', () => {
    const rows = boardRows(agents, 'stopped', READY, 'en');
    expect(rows.map((row) => row.state)).toEqual([
      'stopped',
      'done',
      'stopped',
    ]);
    expect(rows.every((row) => row.status === undefined)).toBe(true);
    expect(rows.every((row) => !row.canHold)).toBe(true);
  });

  it('shows what the agent says only while it writes', () => {
    const rows = boardRows(agents, 'running', READY, 'en');
    expect(rows[0]?.status).toBe('writes the text');
    expect(rows[2]?.status).toBeUndefined();
  });

  it('lets a running agent be held, and a held one released, but not a done one', () => {
    const rows = boardRows(agents, 'running', READY, 'en');
    expect(rows.map((row) => row.canHold)).toEqual([true, false, true]);
    expect(rows[2]?.held).toBe(true);
  });

  it('lets nothing be held once the run is over', () => {
    const rows = boardRows(agents, 'finished', READY, 'en');
    expect(rows.every((row) => !row.canHold)).toBe(true);
  });

  it('cannot open an unavailable file and says so', () => {
    const rows = boardRows(
      agents,
      'running',
      (id: TeamPartId) => (id === 'prices' ? 'unavailable' : 'ready'),
      'en'
    );
    expect(rows[1]).toMatchObject({ state: 'unavailable', canOpen: false });
    expect(rows[0]?.canOpen).toBe(true);
  });

  it('skips an agent that has no file of the team', () => {
    expect(boardRows([agent('stranger')], 'running', READY, 'en')).toEqual([]);
  });
});

describe('progress and summary', () => {
  const finished = boardRows(
    [
      agent('mara', { activity: 'done', edits: 100 }),
      agent('noor', { activity: 'done', edits: 50 }),
      agent('lena', { activity: 'done', edits: 20 }),
    ],
    'finished',
    READY,
    'en'
  );

  it('counts the agents that are done', () => {
    expect(progress(finished)).toEqual({ done: 3, count: 3 });
    const mixed = boardRows(
      [agent('mara', { activity: 'done' }), agent('noor')],
      'running',
      READY,
      'en'
    );
    expect(progress(mixed)).toEqual({ done: 1, count: 2 });
  });

  it('sums files and edits and says whether every agent finished', () => {
    expect(summarize(finished, 91_000)).toEqual({
      files: 3,
      edits: 170,
      elapsedMs: 91_000,
      complete: true,
    });
  });

  it('is not complete after a stop, and leaves out an unavailable file', () => {
    const stopped = boardRows(
      [
        agent('mara', { activity: 'done', edits: 10 }),
        agent('noor', { activity: 'writing', edits: 5 }),
        agent('lena', { activity: 'waiting', edits: 0 }),
      ],
      'stopped',
      (id: TeamPartId) => (id === 'mail' ? 'unavailable' : 'ready'),
      'en'
    );
    const summary = summarize(stopped, 30_000);
    expect(summary.complete).toBe(false);
    expect(summary.files).toBe(2);
    expect(summary.edits).toBe(15);
  });

  it('is not complete with nothing to count', () => {
    expect(summarize([], 0).complete).toBe(false);
  });
});

describe('formatElapsed', () => {
  it('reads minutes and seconds', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(5_400)).toBe('0:05');
    expect(formatElapsed(91_000)).toBe('1:31');
    expect(formatElapsed(600_000)).toBe('10:00');
  });

  it('reads a bad span as zero', () => {
    expect(formatElapsed(-5)).toBe('0:00');
    expect(formatElapsed(Number.NaN)).toBe('0:00');
  });
});

describe('stackBottom', () => {
  it('sits right on top of a dock in the lower half of the window', () => {
    expect(
      stackBottom({
        viewportHeight: 844,
        dock: { top: 600, height: 150 },
        chromeReach: 80,
      })
    ).toBe(252);
  });

  it('sits above the phone’s bottom chrome when the dock is at the top or missing', () => {
    expect(
      stackBottom({
        viewportHeight: 844,
        dock: { top: 12, height: 150 },
        chromeReach: 80,
      })
    ).toBe(92);
    expect(stackBottom({ viewportHeight: 844, chromeReach: 0 })).toBe(12);
  });

  it('never goes below the chrome', () => {
    expect(
      stackBottom({
        viewportHeight: 844,
        dock: { top: 800, height: 40 },
        chromeReach: 120,
      })
    ).toBe(132);
  });
});
