import { describe, expect, it, vi } from 'vitest';
import type {
  AdapterEnv,
  AgentSpec,
  EditOp,
  EditorAdapter,
  OverlayAnchor,
  PresenceOverlay,
} from '../../types';
import { AGENT_TEAM } from './agent-team.scene';
import {
  createTeamAdapter,
  gatedOverlay,
  type TeamDeps,
  tickWaitsFor,
} from './team-adapter';
import { teamController } from './team-control';
import { TEAM_PARTS, type TeamPartId } from './team-parts';

type Call = string;

class FakePart implements EditorAdapter {
  readonly kind = 'markdown' as const;
  readonly calls: Call[] = [];
  readonly envs: AdapterEnv[] = [];
  failPrepare = false;
  failApply = false;
  failOpen = false;
  openGate: Promise<void> | undefined;

  constructor(readonly id: TeamPartId) {}

  async prepare(_file: unknown, env: AdapterEnv) {
    this.calls.push('prepare');
    this.envs.push(env);
    if (this.failPrepare) throw new Error(`${this.id} cannot prepare`);
  }

  async open(_file: unknown, env: AdapterEnv) {
    this.calls.push('open');
    this.envs.push(env);
    if (this.openGate) await this.openGate;
    if (this.failOpen) throw new Error(`${this.id} cannot open`);
  }

  apply(op: EditOp, agent: AgentSpec, env: AdapterEnv) {
    this.calls.push(`apply:${agent.id}:${String(op.kind)}`);
    this.envs.push(env);
    if (this.failApply) throw new Error(`${this.id} cannot apply`);
  }

  presence(agent: AgentSpec, _position: unknown, env: AdapterEnv) {
    this.calls.push(`presence:${agent.id}`);
    this.envs.push(env);
  }

  async reset() {
    this.calls.push('reset');
  }

  finish() {
    this.calls.push('finish');
  }
}

type Rig = {
  adapter: EditorAdapter;
  parts: Map<TeamPartId, FakePart>;
  shown: Set<TeamPartId>;
  env: AdapterEnv;
  placed: Map<string, OverlayAnchor | undefined>;
  mounted: { count: number; unmounted: number };
  failed: TeamPartId[];
  /** The parts whose agent is done; a `whenDone` for another waits until it is released. */
  done: Set<TeamPartId>;
  release(id: TeamPartId): void;
  waited: TeamPartId[];
  abort: AbortController;
};

function rig(
  setup: (parts: Map<TeamPartId, FakePart>) => void = () => undefined
): Rig {
  const parts = new Map<TeamPartId, FakePart>(
    TEAM_PARTS.map((part) => [part.id, new FakePart(part.id)])
  );
  setup(parts);
  const shown = new Set<TeamPartId>(TEAM_PARTS.map((part) => part.id));
  const mounted = { count: 0, unmounted: 0 };
  const failed: TeamPartId[] = [];
  const done = new Set<TeamPartId>();
  const waited: TeamPartId[] = [];
  const waiters = new Map<TeamPartId, (() => void)[]>();
  const abort = new AbortController();
  const deps: TeamDeps = {
    whenDone: (part, signal) => {
      waited.push(part.id);
      if (done.has(part.id) || signal.aborted) return Promise.resolve();
      return new Promise<void>((resolve) => {
        waiters.set(part.id, [...(waiters.get(part.id) ?? []), resolve]);
        signal.addEventListener('abort', () => resolve());
      });
    },
    makePartAdapter: async (part) => parts.get(part.id) as EditorAdapter,
    isShown: (part) => shown.has(part.id),
    mountBoard: () => {
      mounted.count += 1;
      return () => {
        mounted.unmounted += 1;
      };
    },
    onOpenFailed: (part) => failed.push(part.id),
  };
  const placed = new Map<string, OverlayAnchor | undefined>();
  const overlay: PresenceOverlay = {
    place: (id, anchor) => placed.set(id, anchor),
  };
  return {
    adapter: createTeamAdapter(deps),
    parts,
    shown,
    env: {
      locale: 'en',
      touch: false,
      signal: abort.signal,
      overlay,
    },
    placed,
    mounted,
    failed,
    done,
    waited,
    abort,
    release: (id) => {
      done.add(id);
      for (const resolve of waiters.get(id) ?? []) resolve();
    },
  };
}

const agentOf = (id: string): AgentSpec => {
  const found = AGENT_TEAM.agents.find((each) => each.id === id);
  if (!found) throw new Error(`no agent ${id}`);
  return found;
};

const file = AGENT_TEAM.file;

describe('the team adapter', () => {
  it('has the kind team', () => {
    expect(rig().adapter.kind).toBe('team');
  });

  it('prepares the file of every part', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    for (const part of r.parts.values())
      expect(part.calls).toEqual(['prepare']);
    expect(teamController()?.status('prices')).toBe('ready');
  });

  it('opens the offer text first and puts the board on the page', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    await r.adapter.open(file, r.env);
    expect(r.parts.get('offer')?.calls).toEqual(['prepare', 'open']);
    expect(r.parts.get('prices')?.calls).toEqual(['prepare']);
    expect(r.mounted.count).toBe(1);
  });

  it('hands each agent its own file’s adapter', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    await r.adapter.apply({ kind: 'cell' }, agentOf('noor'), r.env);
    await r.adapter.apply({ kind: 'mail-to' }, agentOf('lena'), r.env);
    await r.adapter.presence(agentOf('mara'), { target: 'seed:0' }, r.env);
    expect(r.parts.get('prices')?.calls).toContain('apply:noor:cell');
    expect(r.parts.get('mail')?.calls).toContain('apply:lena:mail-to');
    expect(r.parts.get('offer')?.calls).toContain('presence:mara');
    expect(
      r.parts.get('offer')?.calls.some((call) => call.startsWith('apply'))
    ).toBe(false);
  });

  it('ignores an agent that has no file', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    await r.adapter.apply(
      { kind: 'cell' },
      { id: 'stranger', name: 'X', color: 'rose', role: 'writer' },
      r.env
    );
    for (const part of r.parts.values()) {
      expect(part.calls.some((call) => call.startsWith('apply'))).toBe(false);
    }
  });

  it('plays on without an optional part that cannot be prepared', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = rig((parts) => {
      const prices = parts.get('prices');
      if (prices) prices.failPrepare = true;
    });
    await r.adapter.prepare(file, r.env);
    expect(teamController()?.status('prices')).toBe('unavailable');
    expect(teamController()?.status('offer')).toBe('ready');
    await r.adapter.apply({ kind: 'cell' }, agentOf('noor'), r.env);
    expect(r.parts.get('prices')?.calls).toEqual(['prepare']);
    await r.adapter.apply({ kind: 'x' }, agentOf('pavel'), r.env);
    expect(r.parts.get('tasks')?.calls).toContain('apply:pavel:x');
  });

  it('fails when the required part cannot be prepared', async () => {
    const r = rig((parts) => {
      const offer = parts.get('offer');
      if (offer) offer.failPrepare = true;
    });
    await expect(r.adapter.prepare(file, r.env)).rejects.toThrow();
  });

  it('marks an optional part unavailable when its edit fails and carries on', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = rig((parts) => {
      const dashboard = parts.get('dashboard');
      if (dashboard) dashboard.failApply = true;
    });
    await r.adapter.prepare(file, r.env);
    await r.adapter.apply({ kind: 'x' }, agentOf('elias'), r.env);
    expect(teamController()?.status('dashboard')).toBe('unavailable');
    await r.adapter.apply({ kind: 'x' }, agentOf('elias'), r.env);
    expect(
      r.parts.get('dashboard')?.calls.filter((call) => call.startsWith('apply'))
    ).toHaveLength(1);
  });

  it('draws a cursor only while the agent’s file is on screen', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    await r.adapter.presence(agentOf('noor'), { target: 'A1' }, r.env);
    const seen = r.parts.get('prices')?.envs.at(-1);
    const rects = vi.fn(() => [{ left: 1, top: 2, width: 3, height: 4 }]);
    seen?.overlay.place('noor', { kind: 'caret', rects });
    const anchor = r.placed.get('noor');
    expect(anchor?.rects()).toHaveLength(1);
    r.shown.delete('prices');
    expect(anchor?.rects()).toEqual([]);
  });

  it('finishes every part and survives one that fails to finish', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = rig((parts) => {
      const mail = parts.get('mail');
      if (mail) {
        mail.finish = () => {
          throw new Error('boom');
        };
      }
    });
    await r.adapter.prepare(file, r.env);
    await r.adapter.finish(file, r.env);
    expect(r.parts.get('offer')?.calls).toContain('finish');
    expect(r.parts.get('tasks')?.calls).toContain('finish');
  });

  it('resets every part and takes the board and controller away', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    await r.adapter.open(file, r.env);
    await r.adapter.reset(file, r.env);
    for (const part of r.parts.values()) expect(part.calls).toContain('reset');
    expect(r.mounted.unmounted).toBe(1);
    expect(teamController()).toBeUndefined();
  });

  it('mounts the board again for a second run', async () => {
    const r = rig();
    for (let run = 0; run < 2; run += 1) {
      await r.adapter.prepare(file, r.env);
      await r.adapter.open(file, r.env);
      await r.adapter.reset(file, r.env);
    }
    expect(r.mounted).toEqual({ count: 2, unmounted: 2 });
  });
});

describe('the task list’s ticks', () => {
  const tick = (item: number): EditOp => ({
    kind: 'check',
    target: `seed:2#${item}`,
  });

  it('reads which file a tick waits for', () => {
    expect(tickWaitsFor(tick(0))).toBe('offer');
    expect(tickWaitsFor(tick(1))).toBe('prices');
    expect(tickWaitsFor(tick(2))).toBe('mail');
    expect(tickWaitsFor(tick(3))).toBe('dashboard');
    expect(tickWaitsFor(tick(4))).toBeUndefined();
    expect(tickWaitsFor({ kind: 'check', target: 'seed:3#0' })).toBeUndefined();
    expect(
      tickWaitsFor({ kind: 'insert', target: 'seed:2#0' })
    ).toBeUndefined();
  });

  it('holds a tick until the agent whose file it ticks off is done', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    const ticked = Promise.resolve(
      r.adapter.apply(tick(1), agentOf('pavel'), r.env)
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(r.waited).toEqual(['prices']);
    expect(r.parts.get('tasks')?.calls).toEqual(['prepare']);
    r.release('prices');
    await ticked;
    expect(r.parts.get('tasks')?.calls).toContain('apply:pavel:check');
  });

  it('ticks at once when the agent is already done', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    r.done.add('offer');
    await r.adapter.apply(tick(0), agentOf('pavel'), r.env);
    expect(r.parts.get('tasks')?.calls).toContain('apply:pavel:check');
  });

  it('does not tick when the run ends while it waits', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    const ticked = Promise.resolve(
      r.adapter.apply(tick(3), agentOf('pavel'), r.env)
    );
    await Promise.resolve();
    r.abort.abort();
    await ticked;
    expect(r.parts.get('tasks')?.calls).not.toContain('apply:pavel:check');
  });

  it('never holds typing or the other agents’ edits', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    await r.adapter.apply(
      { kind: 'insert', target: 'added#0', text: 'x' },
      agentOf('pavel'),
      r.env
    );
    await r.adapter.apply({ kind: 'cell' }, agentOf('noor'), r.env);
    expect(r.waited).toEqual([]);
  });
});

describe('the board’s Open', () => {
  it('opens the part’s own file through its adapter', async () => {
    const r = rig();
    await r.adapter.prepare(file, r.env);
    const ok = await teamController()?.open('dashboard');
    expect(ok).toBe(true);
    expect(r.parts.get('dashboard')?.calls).toEqual(['prepare', 'open']);
  });

  it('says false for an unavailable part without opening it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = rig((parts) => {
      const prices = parts.get('prices');
      if (prices) prices.failPrepare = true;
    });
    await r.adapter.prepare(file, r.env);
    expect(await teamController()?.open('prices')).toBe(false);
    expect(r.parts.get('prices')?.calls).toEqual(['prepare']);
  });

  it('tells the page when a file could not be opened', async () => {
    const r = rig((parts) => {
      const mail = parts.get('mail');
      if (mail) mail.failOpen = true;
    });
    await r.adapter.prepare(file, r.env);
    expect(await teamController()?.open('mail')).toBe(false);
    expect(r.failed).toEqual(['mail']);
  });

  it('lets the latest Open win over one still waiting for its editor', async () => {
    let release: () => void = () => undefined;
    const r = rig((parts) => {
      const prices = parts.get('prices');
      if (prices) {
        prices.openGate = new Promise<void>((resolve) => {
          release = resolve;
        });
      }
    });
    await r.adapter.prepare(file, r.env);
    const first = teamController()?.open('prices');
    const second = teamController()?.open('tasks');
    release();
    await Promise.all([first, second]);
    const firstEnv = r.parts.get('prices')?.envs.at(-1);
    expect(firstEnv?.signal.aborted).toBe(true);
    const secondEnv = r.parts.get('tasks')?.envs.at(-1);
    expect(secondEnv?.signal.aborted).toBe(false);
  });
});

describe('gatedOverlay', () => {
  it('passes a removed cursor through and gates a placed one', () => {
    const placed = new Map<string, OverlayAnchor | undefined>();
    let shown = true;
    const overlay = gatedOverlay(
      { place: (id, a) => placed.set(id, a) },
      () => shown
    );
    overlay.place('a', undefined);
    expect(placed.has('a')).toBe(true);
    expect(placed.get('a')).toBeUndefined();
    overlay.place('a', {
      kind: 'selection',
      rects: () => [{ left: 0, top: 0, width: 1, height: 1 }],
    });
    expect(placed.get('a')?.kind).toBe('selection');
    expect(placed.get('a')?.rects()).toHaveLength(1);
    shown = false;
    expect(placed.get('a')?.rects()).toEqual([]);
  });
});
