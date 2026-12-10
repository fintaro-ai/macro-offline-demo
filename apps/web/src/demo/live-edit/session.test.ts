/**
 * The runner's state machine against a fake editor: start, pause, resume,
 * stop and reset; one timeline per agent, together or one after the other;
 * speed; a visitor's keystroke; idempotence; and that nothing is left running
 * or sent anywhere afterwards.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LiveEditSession,
  type RunSummary,
  type SessionDeps,
  type SessionSnapshot,
} from './session';
import type {
  AgentSpec,
  EditOp,
  EditorAdapter,
  LiveScene,
  PresenceOverlay,
} from './types';

const SEED = 'seed';

/** An editor that is a record of strings, and a log of what it was asked. */
class FakeAdapter implements EditorAdapter {
  readonly kind = 'markdown' as const;
  readonly docs: Record<string, string> = {};
  readonly log: string[] = [];
  failApplyAfter: number | undefined;
  applied = 0;

  async prepare() {
    this.log.push('prepare');
    for (const key of Object.keys(this.docs)) delete this.docs[key];
    this.docs.note = SEED;
  }

  async open() {
    this.log.push('open');
  }

  apply(op: EditOp, agent: AgentSpec) {
    this.applied += 1;
    if (
      this.failApplyAfter !== undefined &&
      this.applied > this.failApplyAfter
    ) {
      throw new Error('boom');
    }
    if (op.kind === 'insert') {
      const target = String(op.target);
      this.docs[target] = (this.docs[target] ?? '') + String(op.text);
    } else if (op.kind === 'delete') {
      const target = String(op.target);
      const text = this.docs[target] ?? '';
      this.docs[target] = text.slice(0, text.length - Number(op.count));
    } else {
      this.docs[String(op.target)] = String(op.value);
    }
    this.log.push(`apply:${agent.id}`);
  }

  presence() {
    this.log.push('presence');
  }

  async reset() {
    this.log.push('reset');
    for (const key of Object.keys(this.docs)) delete this.docs[key];
    this.docs.note = SEED;
  }

  finish() {
    this.log.push('finish');
  }
}

function agent(id: string): AgentSpec {
  return { id, name: id.toUpperCase(), color: 'blue', role: 'writer' };
}

const TEXT = { de: 'Guten Morgen zusammen', en: 'Good morning everyone' };

function scene(overrides: Partial<LiveScene> = {}): LiveScene {
  return {
    id: 'test-scene',
    kind: 'markdown',
    titleKey: 'demoLiveEdit.title',
    descriptionKey: 'demoLiveEdit.hint',
    agents: [agent('a'), agent('b')],
    timelines: [
      {
        agent: 'a',
        steps: [
          { kind: 'status', text: { de: 'liest', en: 'reads' } },
          {
            kind: 'op',
            op: { kind: 'set', target: 'a-title', value: 'Titel' },
          },
          { kind: 'type', target: 'a-body', text: TEXT, slips: false },
        ],
      },
      {
        agent: 'b',
        steps: [
          { kind: 'wait', ms: 500 },
          { kind: 'type', target: 'b-body', text: TEXT, slips: true },
        ],
      },
    ],
    file: {
      id: 'file-1',
      fileType: 'md',
      name: { de: 'Notiz', en: 'Note' },
      created: true,
      route: () => '/md/file-1',
    },
    parallel: true,
    ...overrides,
  };
}

type Harness = {
  session: LiveEditSession;
  adapter: FakeAdapter;
  placed: string[];
  ended: RunSummary[];
  errors: string[];
  snapshots: SessionSnapshot[];
  input: { fire: () => void };
};

function harness(extra: Partial<SessionDeps> = {}): Harness {
  const adapter = new FakeAdapter();
  const placed: string[] = [];
  const ended: RunSummary[] = [];
  const errors: string[] = [];
  const input = { fire: () => undefined as void };
  const overlay: PresenceOverlay = {
    place: (id, anchor) => placed.push(`${id}:${anchor ? 'on' : 'off'}`),
  };
  const session = new LiveEditSession({
    loadAdapter: async () => adapter,
    overlay,
    locale: () => 'en',
    touch: () => false,
    watchInput: (onInput) => {
      input.fire = onInput;
      return () => {
        input.fire = () => undefined;
      };
    },
    onEnd: (summary) => ended.push(summary),
    onError: (code) => errors.push(code),
    ...extra,
  });
  const snapshots: SessionSnapshot[] = [];
  session.subscribe((state) => snapshots.push(state));
  return { session, adapter, placed, ended, errors, snapshots, input };
}

/** The script time the typing of TEXT takes is a few seconds; this is plenty. */
const LONG = 60_000;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'],
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a run', () => {
  it('prepares, opens, plays both agents and ends finished', async () => {
    const { session, adapter, ended } = harness();
    await session.start(scene());
    expect(session.snapshot().status).toBe('running');
    expect(adapter.log.slice(0, 2)).toEqual(['prepare', 'open']);

    await vi.advanceTimersByTimeAsync(LONG);

    expect(session.snapshot().status).toBe('finished');
    expect(adapter.docs['a-title']).toBe('Titel');
    expect(adapter.docs['a-body']).toBe(TEXT.en);
    // Slips are typed and taken back: the end result is still the text.
    expect(adapter.docs['b-body']).toBe(TEXT.en);
    expect(adapter.log.at(-1)).toBe('finish');
    expect(ended).toHaveLength(1);
    expect(ended[0]).toMatchObject({
      outcome: 'finished',
      sceneId: 'test-scene',
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows what each agent does and counts its edits', async () => {
    const { session, snapshots } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(1);
    expect(
      snapshots.some((state) =>
        state.agents.some((a) => a.id === 'a' && a.status === 'reads')
      )
    ).toBe(true);
    await vi.advanceTimersByTimeAsync(LONG);
    const final = session.snapshot().agents;
    expect(final.every((a) => a.activity === 'done')).toBe(true);
    expect(final[0]?.edits).toBeGreaterThan(TEXT.en.length);
  });

  it('types the world language the locale picks', async () => {
    const { session, adapter } = harness({ locale: () => 'de' });
    await session.start(scene({ agents: [agent('a')] }));
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body']).toBe(TEXT.de);
  });

  it('plays only the first n agents the link asks for', async () => {
    const { session, adapter } = harness();
    await session.start(scene(), { agents: 1 });
    await vi.advanceTimersByTimeAsync(LONG);
    expect(session.snapshot().agents.map((a) => a.id)).toEqual(['a']);
    expect(adapter.docs['b-body']).toBeUndefined();
  });

  it('sends no request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { session } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(LONG);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('parallel agents', () => {
  it('write at the same time, each on its own timeline', async () => {
    const { session, adapter } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(2000);
    const writers = new Set(adapter.log.filter((e) => e.startsWith('apply:')));
    expect(writers).toEqual(new Set(['apply:a', 'apply:b']));
    // Both are part way through when the first has not finished yet.
    expect(adapter.docs['a-body']?.length ?? 0).toBeGreaterThan(0);
    expect(adapter.docs['b-body']?.length ?? 0).toBeGreaterThan(0);
  });

  it('keeps one agent waiting until the other is done when not parallel', async () => {
    const { session, adapter } = harness();
    await session.start(scene({ parallel: false }));
    await vi.advanceTimersByTimeAsync(LONG);
    const applied = adapter.log.filter((e) => e.startsWith('apply:'));
    const firstB = applied.indexOf('apply:b');
    expect(firstB).toBeGreaterThan(0);
    expect(applied.slice(0, firstB).every((e) => e === 'apply:a')).toBe(true);
    expect(applied.slice(firstB).every((e) => e === 'apply:b')).toBe(true);
    expect(session.snapshot().status).toBe('finished');
  });
});

describe('pause and resume', () => {
  it('holds every timeline, then continues where it was', async () => {
    const { session, adapter } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(600);
    session.pause();
    expect(session.snapshot()).toMatchObject({
      status: 'paused',
      pauseReason: 'manual',
    });
    const before = adapter.log.length;
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(adapter.log.length).toBe(before);

    session.resume();
    expect(session.snapshot().status).toBe('running');
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body']).toBe(TEXT.en);
    expect(adapter.docs['b-body']).toBe(TEXT.en);
    expect(session.snapshot().status).toBe('finished');
  });

  it('keeps the edit count of each agent across a pause and a resume', async () => {
    const { session } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(600);
    const counted = () => session.snapshot().agents.map((each) => each.edits);
    const before = counted();
    expect(before[0]).toBeGreaterThan(0);
    session.pause();
    expect(counted()).toEqual(before);
    session.resume();
    expect(counted()).toEqual(before);
    await vi.advanceTimersByTimeAsync(LONG);
    expect(counted()[0]).toBeGreaterThan(before[0] ?? 0);
  });

  it('keeps what was left of a wait across a pause', async () => {
    const waiting = scene({
      agents: [agent('a')],
      timelines: [
        {
          agent: 'a',
          steps: [
            { kind: 'wait', ms: 1000 },
            { kind: 'op', op: { kind: 'set', target: 'x', value: '1' } },
          ],
        },
      ],
    });
    const { session, adapter } = harness();
    await session.start(waiting);
    await vi.advanceTimersByTimeAsync(400);
    session.pause();
    await vi.advanceTimersByTimeAsync(5000);
    session.resume();
    await vi.advanceTimersByTimeAsync(500);
    expect(adapter.docs.x).toBeUndefined();
    await vi.advanceTimersByTimeAsync(150);
    // 400 ms were waited before the pause; 600 remain: about 1000 in all.
    expect(adapter.docs.x).toBe('1');
  });

  it('ignores pause and resume when there is nothing to pause or resume', async () => {
    const { session } = harness();
    session.pause();
    session.resume();
    expect(session.snapshot().status).toBe('idle');
    await session.start(scene());
    session.resume();
    expect(session.snapshot().status).toBe('running');
  });

  it('pauses by itself when the visitor edits the file, until resumed', async () => {
    const { session, adapter, input } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(300);
    input.fire();
    expect(session.snapshot()).toMatchObject({
      status: 'paused',
      pauseReason: 'input',
    });
    const before = adapter.log.length;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(adapter.log.length).toBe(before);
    session.resume();
    await vi.advanceTimersByTimeAsync(LONG);
    expect(session.snapshot().status).toBe('finished');
  });

  it('resumes a sequential run with the agent whose turn it is', async () => {
    const { session, adapter } = harness();
    await session.start(scene({ parallel: false }));
    await vi.advanceTimersByTimeAsync(300);
    session.pause();
    session.resume();
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body']).toBe(TEXT.en);
    expect(adapter.docs['b-body']).toBe(TEXT.en);
  });
});

describe('speed', () => {
  async function finishedAt(speed: number): Promise<number> {
    const { session } = harness();
    await session.start(scene({ agents: [agent('a')] }), { speed });
    const begun = Date.now();
    for (let step = 0; step < 4000; step += 1) {
      if (session.snapshot().status === 'finished') break;
      await vi.advanceTimersByTimeAsync(10);
    }
    return Date.now() - begun;
  }

  it('shortens a run at 2x and lengthens it at 0.5x', async () => {
    const normal = await finishedAt(1);
    const fast = await finishedAt(2);
    const slow = await finishedAt(0.5);
    expect(fast).toBeLessThan(normal * 0.7);
    expect(slow).toBeGreaterThan(normal * 1.5);
  });

  it('rescales the wait that is under way when the speed changes', async () => {
    const waiting = scene({
      agents: [agent('a')],
      timelines: [
        {
          agent: 'a',
          steps: [
            { kind: 'wait', ms: 1000 },
            { kind: 'op', op: { kind: 'set', target: 'x', value: '1' } },
          ],
        },
      ],
    });
    const { session, adapter } = harness();
    await session.start(waiting);
    await vi.advanceTimersByTimeAsync(500);
    session.setSpeed(2);
    expect(session.snapshot().speed).toBe(2);
    // 500 script ms remain: 250 real ones at 2x.
    await vi.advanceTimersByTimeAsync(260);
    expect(adapter.docs.x).toBe('1');
  });
});

describe('stop', () => {
  it('ends the run, clears every timer and cursor, and is idempotent', async () => {
    const { session, adapter, placed, ended } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(700);
    session.stop();
    session.stop();
    expect(session.snapshot().status).toBe('stopped');
    expect(vi.getTimerCount()).toBe(0);
    expect(
      placed.filter((p) => p.endsWith(':off')).length
    ).toBeGreaterThanOrEqual(2);
    expect(adapter.log.filter((e) => e === 'finish')).toHaveLength(1);
    expect(ended).toHaveLength(1);
    expect(ended[0]?.outcome).toBe('stopped');

    const before = adapter.log.length;
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.log.length).toBe(before);
  });

  it('stops a run that is still preparing without opening the file', async () => {
    let release: () => void = () => undefined;
    const slow = new FakeAdapter();
    slow.prepare = async () => {
      slow.log.push('prepare');
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    };
    const { session } = harness({ loadAdapter: async () => slow });
    const starting = session.start(scene());
    await vi.advanceTimersByTimeAsync(1);
    expect(session.snapshot().status).toBe('preparing');
    session.stop();
    release();
    await starting;
    expect(session.snapshot().status).toBe('stopped');
    expect(slow.log).not.toContain('open');
  });
});

describe('start twice', () => {
  it('is the same run for the same scene', async () => {
    const { session, adapter } = harness();
    const first = session.start(scene());
    const second = session.start(scene());
    await Promise.all([first, second]);
    await session.start(scene());
    expect(adapter.log.filter((e) => e === 'prepare')).toHaveLength(1);
    expect(session.snapshot().runId).toBe(1);
  });

  it('stops the first scene when another starts', async () => {
    const { session, ended } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(300);
    await session.start(scene({ id: 'other-scene' }));
    expect(ended[0]).toMatchObject({
      sceneId: 'test-scene',
      outcome: 'stopped',
    });
    expect(session.snapshot()).toMatchObject({
      sceneId: 'other-scene',
      status: 'running',
    });
  });
});

describe('reset and a second run', () => {
  it('restores the seed so a second run does not double the text', async () => {
    const { session, adapter } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body']).toBe(TEXT.en);

    await session.reset();
    expect(session.snapshot().status).toBe('idle');
    expect(adapter.docs).toEqual({ note: SEED });
    expect(adapter.log).toContain('reset');

    await session.start(scene());
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body']).toBe(TEXT.en);
  });

  it('restores the seed at the start of every run', async () => {
    const { session, adapter } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(LONG);
    await session.start(scene());
    expect(adapter.docs['a-body']).toBeUndefined();
    expect(adapter.log.filter((e) => e === 'prepare')).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body']).toBe(TEXT.en);
  });

  it('resets while a run is going, and twice in a row', async () => {
    const { session, adapter } = harness();
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(500);
    await session.reset();
    await session.reset();
    expect(session.snapshot().status).toBe('idle');
    expect(adapter.docs).toEqual({ note: SEED });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('restarts the scene with the same agents', async () => {
    const { session, adapter } = harness();
    await session.start(scene(), { agents: 1 });
    await vi.advanceTimersByTimeAsync(300);
    await session.restart();
    expect(session.snapshot().status).toBe('running');
    expect(session.snapshot().agents).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(LONG);
    expect(adapter.docs['a-body']).toBe(TEXT.en);
  });

  it('dismisses a finished run but not one that is going', async () => {
    const { session } = harness();
    await session.start(scene());
    session.dismiss();
    expect(session.snapshot().status).toBe('running');
    await vi.advanceTimersByTimeAsync(LONG);
    session.dismiss();
    expect(session.snapshot()).toMatchObject({ status: 'idle', agents: [] });
  });
});

describe('failures', () => {
  it('fails with a code when the adapter is missing', async () => {
    const { session, errors } = harness({
      loadAdapter: async () => {
        throw new Error('none');
      },
    });
    await session.start(scene());
    expect(session.snapshot()).toMatchObject({
      status: 'failed',
      failure: 'adapter-missing',
    });
    expect(errors).toEqual(['adapter-missing']);
  });

  it('fails when the file cannot be opened', async () => {
    const adapter = new FakeAdapter();
    adapter.open = async () => {
      throw new Error('no route');
    };
    const { session } = harness({ loadAdapter: async () => adapter });
    await session.start(scene());
    expect(session.snapshot()).toMatchObject({
      status: 'failed',
      failure: 'open',
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends the whole run when an edit throws, with nothing left running', async () => {
    const adapter = new FakeAdapter();
    adapter.failApplyAfter = 3;
    const { session, ended } = harness({ loadAdapter: async () => adapter });
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(LONG);
    expect(session.snapshot()).toMatchObject({
      status: 'failed',
      failure: 'edit',
    });
    expect(ended[0]).toMatchObject({ outcome: 'failed', failure: 'edit' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('can start again after a failure', async () => {
    const adapter = new FakeAdapter();
    adapter.failApplyAfter = 1;
    const { session } = harness({ loadAdapter: async () => adapter });
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(LONG);
    expect(session.snapshot().status).toBe('failed');
    adapter.failApplyAfter = undefined;
    adapter.applied = 0;
    await session.start(scene());
    await vi.advanceTimersByTimeAsync(LONG);
    expect(session.snapshot().status).toBe('finished');
  });
});
