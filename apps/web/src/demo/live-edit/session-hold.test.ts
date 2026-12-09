/**
 * Holding one agent alone (the agent team's Pause per agent): the others
 * carry on, the run's own pause and resume leave the held agent held, an
 * agent that is done or unknown cannot be held, and a held agent in a
 * sequential run does not take its turn.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveEditSession } from './session';
import type {
  AgentSpec,
  EditOp,
  EditorAdapter,
  LiveScene,
  PresenceOverlay,
} from './types';

class FakeAdapter implements EditorAdapter {
  readonly kind = 'markdown' as const;
  readonly docs: Record<string, string> = {};

  async prepare() {
    for (const key of Object.keys(this.docs)) delete this.docs[key];
  }

  async open() {}

  apply(op: EditOp) {
    if (op.kind === 'insert') {
      const target = String(op.target);
      this.docs[target] = (this.docs[target] ?? '') + String(op.text);
    } else if (op.kind === 'delete') {
      const target = String(op.target);
      const text = this.docs[target] ?? '';
      this.docs[target] = text.slice(0, text.length - Number(op.count));
    }
  }

  presence() {}
  async reset() {}
  finish() {}
}

function agent(id: string): AgentSpec {
  return { id, name: id.toUpperCase(), color: 'blue', role: 'writer' };
}

const TEXT = {
  de: 'Guten Morgen zusammen, hier ist der Bericht der Woche',
  en: 'Good morning everyone, here is the report of the week',
};

function scene(parallel: boolean): LiveScene {
  return {
    id: 'hold-scene',
    kind: 'markdown',
    titleKey: 'demoLiveEdit.title',
    descriptionKey: 'demoLiveEdit.hint',
    agents: [agent('a'), agent('b')],
    timelines: [
      {
        agent: 'a',
        steps: [{ kind: 'type', target: 'a-body', text: TEXT, slips: false }],
      },
      {
        agent: 'b',
        steps: [{ kind: 'type', target: 'b-body', text: TEXT, slips: false }],
      },
    ],
    file: {
      id: 'file-1',
      fileType: 'md',
      name: { de: 'Notiz', en: 'Note' },
      created: true,
      route: () => '/md/file-1',
    },
    parallel,
  };
}

function harness() {
  const adapter = new FakeAdapter();
  const overlay: PresenceOverlay = { place: () => undefined };
  const session = new LiveEditSession({
    loadAdapter: async () => adapter,
    overlay,
    locale: () => 'en',
    touch: () => false,
  });
  return { session, adapter };
}

const LONG = 90_000;

const agentOf = (session: LiveEditSession, id: string) =>
  session.snapshot().agents.find((each) => each.id === id);

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('pauseAgent', () => {
  it('holds one agent while the other finishes, then lets it carry on', async () => {
    const { session, adapter } = harness();
    await session.start(scene(true));
    await vi.advanceTimersByTimeAsync(800);

    session.pauseAgent('a');
    expect(agentOf(session, 'a')?.held).toBe(true);
    expect(agentOf(session, 'b')?.held).toBeFalsy();
    expect(session.snapshot().status).toBe('running');

    const frozen = adapter.docs['a-body'] ?? '';
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body'] ?? '').toBe(frozen);
    expect(adapter.docs['b-body']).toBe(TEXT.en);
    expect(agentOf(session, 'b')?.activity).toBe('done');
    // The run is not over while one agent is held.
    expect(session.snapshot().status).toBe('running');

    session.resumeAgent('a');
    expect(agentOf(session, 'a')?.held).toBe(false);
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body']).toBe(TEXT.en);
    expect(session.snapshot().status).toBe('finished');
  });

  it('leaves a held agent held through the run pause and resume', async () => {
    const { session, adapter } = harness();
    await session.start(scene(true));
    await vi.advanceTimersByTimeAsync(800);
    session.pauseAgent('a');
    const frozen = adapter.docs['a-body'] ?? '';

    session.pause();
    expect(session.snapshot().status).toBe('paused');
    session.resume();
    expect(session.snapshot().status).toBe('running');
    expect(agentOf(session, 'a')?.held).toBe(true);

    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body'] ?? '').toBe(frozen);
    expect(adapter.docs['b-body']).toBe(TEXT.en);
  });

  it('ignores an unknown agent, a held one held again, and a finished one', async () => {
    const { session } = harness();
    await session.start(scene(true));
    session.pauseAgent('nobody');
    expect(session.snapshot().agents.every((each) => !each.held)).toBe(true);

    await vi.advanceTimersByTimeAsync(LONG);
    expect(session.snapshot().status).toBe('finished');
    session.pauseAgent('a');
    expect(agentOf(session, 'a')?.held).toBeFalsy();
  });

  it('does nothing before a run starts', () => {
    const { session } = harness();
    session.pauseAgent('a');
    session.resumeAgent('a');
    expect(session.snapshot().status).toBe('idle');
  });

  it('keeps a held agent from taking its turn in a sequential run', async () => {
    const { session, adapter } = harness();
    await session.start(scene(false));
    session.pauseAgent('b');

    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body']).toBe(TEXT.en);
    expect(adapter.docs['b-body']).toBeUndefined();
    expect(session.snapshot().status).toBe('running');

    session.resumeAgent('b');
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['b-body']).toBe(TEXT.en);
    expect(session.snapshot().status).toBe('finished');
  });

  it('counts a hold as a pause of the run', async () => {
    const ended: number[] = [];
    const adapter = new FakeAdapter();
    const session = new LiveEditSession({
      loadAdapter: async () => adapter,
      overlay: { place: () => undefined },
      locale: () => 'en',
      touch: () => false,
      onEnd: (summary) => ended.push(summary.pauses),
    });
    await session.start(scene(true));
    await vi.advanceTimersByTimeAsync(500);
    session.pauseAgent('a');
    session.resumeAgent('a');
    await vi.advanceTimersByTimeAsync(LONG);
    expect(ended).toEqual([1]);
  });
});
