/**
 * The lead-hunt composite adapter against fakes of its writers and surfaces:
 * dispatch by file id, delegation to the base adapter, what each op does,
 * what a smaller crew leaves out, and that a replay, a stop and a finish
 * leave nothing doubled or running. One test drives it with the real
 * `LiveEditSession` and fake timers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLeadHuntAdapter } from '../live-edit/adapters/lead-hunt';
import { createOverlayStore } from '../live-edit/overlay';
import { LiveEditSession } from '../live-edit/session';
import type {
  AdapterEnv,
  AgentSpec,
  EditOp,
  EditorAdapter,
  LiveFileRef,
  LiveScene,
  OverlayAnchor,
  PresenceOverlay,
} from '../live-edit/types';
import { leadHuntIds } from './ids';
import { selectProfile } from './profile';
import type { LeadHuntDeps, LeadHuntState } from './state';
import type { Lead, LeadSurface } from './types';

const FILE: LiveFileRef = {
  id: leadHuntIds.file,
  fileType: 'email',
  name: { de: 'Leads', en: 'Leads' },
  created: true,
  route: () => '/agents/x',
};

const OTHER_FILE: LiveFileRef = {
  id: 'not-the-lead-hunt',
  fileType: 'email',
  name: { de: 'Andere', en: 'Other' },
  created: false,
  route: () => '/mail',
};

const AGENT: AgentSpec = {
  id: 'mara',
  name: 'Mara',
  color: 'blue',
  role: 'researcher',
};

type Fakes = {
  deps: LeadHuntDeps;
  log: string[];
  /** The `drafted` set as the database writer saw it, per row call. */
  rowCalls: { lead: number; phase: string; drafted: number[] }[];
  notes: string[];
  closed: string[];
  shown: LeadSurface[];
  emailFail: Set<string>;
  skips: number[];
  rects: Map<
    number,
    { left: number; top: number; width: number; height: number }
  >;
  oneSurface: { value: boolean };
  /** Holds `surfaces.show` until released, to test queuing. */
  holdShow: { gate: Promise<void> | undefined };
};

function makeFakes(): Fakes {
  const log: string[] = [];
  const rowCalls: Fakes['rowCalls'] = [];
  const notes: string[] = [];
  const closed: string[] = [];
  const shown: LeadSurface[] = [];
  const skips: number[] = [];
  const emailFail = new Set<string>();
  const rects: Fakes['rects'] = new Map();
  const oneSurface = { value: false };
  const holdShow: Fakes['holdShow'] = { gate: undefined };

  const deps: LeadHuntDeps = {
    profile: () => selectProfile(undefined),
    viewerFirstName: () => 'Sam',
    onSkip: (lead) => {
      skips.push(lead);
    },
    session: {
      async start(state: LeadHuntState) {
        log.push(`session.start:${state.locale}:${state.touch}`);
      },
      note(text, agentName) {
        notes.push(`${agentName ?? ''}|${text}`);
        log.push('session.note');
      },
      async close(text) {
        closed.push(text);
        log.push('session.close');
      },
      purge() {
        log.push('session.purge');
      },
    },
    email: {
      purge() {
        log.push('email.purge');
      },
      open(lead: Lead, firstName: string) {
        if (emailFail.has(`open:${lead.n}`)) throw new Error('gone');
        log.push(`email.open:${lead.n}:${firstName}`);
      },
      insert(lead, field, text) {
        if (emailFail.has(`insert:${lead}`)) throw new Error('gone');
        log.push(`email.insert:${lead}:${field}:${text}`);
      },
      remove(lead, field, count) {
        log.push(`email.remove:${lead}:${field}:${count}`);
      },
      done(lead) {
        log.push(`email.done:${lead}`);
      },
      flushAll() {
        log.push('email.flushAll');
      },
    },
    database: {
      purge() {
        log.push('database.purge');
      },
      create() {
        log.push('database.create');
      },
      row(state, lead, phase) {
        rowCalls.push({
          lead: lead.n,
          phase,
          drafted: [...state.drafted].sort(),
        });
        log.push(`database.row:${lead.n}:${phase}`);
      },
    },
    surfaces: {
      async show(surface) {
        await holdShow.gate;
        shown.push(surface);
        log.push(`surfaces.show:${surface}`);
      },
      showsOneSurface: () => oneSurface.value,
      draftRowRect: (lead) => rects.get(lead),
    },
  };
  return {
    deps,
    log,
    rowCalls,
    notes,
    closed,
    shown,
    emailFail,
    skips,
    rects,
    oneSurface,
    holdShow,
  };
}

function makeEnv(
  overrides: Partial<AdapterEnv> = {}
): AdapterEnv & { placed: Map<string, OverlayAnchor | undefined> } {
  const placed = new Map<string, OverlayAnchor | undefined>();
  const overlay: PresenceOverlay = {
    place(id, anchor) {
      if (anchor) placed.set(id, anchor);
      else placed.delete(id);
    },
  };
  return {
    locale: 'en',
    touch: false,
    signal: new AbortController().signal,
    overlay,
    placed,
    ...overrides,
  };
}

async function started(options: { touch?: boolean } = {}) {
  const fakes = makeFakes();
  const adapter = createLeadHuntAdapter(undefined, { deps: fakes.deps });
  const env = makeEnv({ touch: options.touch ?? false });
  await adapter.prepare(FILE, env);
  await adapter.open(FILE, env);
  fakes.log.length = 0;
  fakes.shown.length = 0;
  const apply = (op: EditOp, agent: AgentSpec = AGENT) =>
    adapter.apply(op, agent, env);
  return { adapter, env, apply, ...fakes };
}

const op = (kind: string, fields: Record<string, unknown> = {}): EditOp => ({
  kind,
  ...fields,
});

describe('dispatch', () => {
  it('delegates a file that is not the lead-hunt file to the base adapter', async () => {
    const calls: string[] = [];
    const base: EditorAdapter = {
      kind: 'email',
      async prepare(file) {
        calls.push(`prepare:${file.id}`);
      },
      async open(file) {
        calls.push(`open:${file.id}`);
      },
      apply(o) {
        calls.push(`apply:${o.kind}`);
      },
      presence() {
        calls.push('presence');
      },
      async reset(file) {
        calls.push(`reset:${file.id}`);
      },
      finish(file) {
        calls.push(`finish:${file.id}`);
      },
    };
    const fakes = makeFakes();
    const adapter = createLeadHuntAdapter(base, { deps: fakes.deps });
    const env = makeEnv();

    await adapter.prepare(OTHER_FILE, env);
    await adapter.open(OTHER_FILE, env);
    await adapter.apply(op('block', { target: 'x' }), AGENT, env);
    await adapter.presence(AGENT, { target: 'x' }, env);
    await adapter.reset(OTHER_FILE, env);
    await adapter.finish(OTHER_FILE, env);

    expect(calls).toEqual([
      'prepare:not-the-lead-hunt',
      'open:not-the-lead-hunt',
      'apply:block',
      'presence',
      'reset:not-the-lead-hunt',
      'finish:not-the-lead-hunt',
    ]);
    expect(fakes.log).toEqual([]);
  });

  it('sends only its own ops to the lead-hunt path while a run is active', async () => {
    const calls: string[] = [];
    const base: EditorAdapter = {
      kind: 'email',
      async prepare() {},
      async open() {},
      apply(o) {
        calls.push(`apply:${o.kind}`);
      },
      presence() {},
      async reset() {},
      finish() {},
    };
    const fakes = makeFakes();
    const adapter = createLeadHuntAdapter(base, { deps: fakes.deps });
    const env = makeEnv();
    await adapter.prepare(FILE, env);
    await adapter.apply(op('lead-found', { lead: 1 }), AGENT, env);
    await adapter.apply(
      op('insert', { target: 'other:1', text: 'x' }),
      AGENT,
      env
    );
    expect(calls).toEqual(['apply:insert']);
    expect(fakes.notes).toHaveLength(1);
  });

  it('throws for a foreign file without a base adapter', async () => {
    const adapter = createLeadHuntAdapter(undefined, {
      deps: makeFakes().deps,
    });
    await expect(adapter.prepare(OTHER_FILE, makeEnv())).rejects.toThrow(
      /no base adapter/
    );
  });

  it('ignores a lead op that arrives when no run is active', async () => {
    const adapter = createLeadHuntAdapter(undefined, {
      deps: makeFakes().deps,
    });
    await expect(
      adapter.apply(op('lead-found', { lead: 1 }), AGENT, makeEnv())
    ).resolves.toBeUndefined();
  });
});

describe('prepare, open and reset', () => {
  it('purges the three writers, then starts the session with the run state', async () => {
    const fakes = makeFakes();
    const adapter = createLeadHuntAdapter(undefined, { deps: fakes.deps });
    await adapter.prepare(FILE, makeEnv({ locale: 'de', touch: true }));
    expect(fakes.log).toEqual([
      'email.purge',
      'database.purge',
      'session.purge',
      'session.start:de:true',
    ]);
  });

  it('shows the session once at open', async () => {
    const fakes = makeFakes();
    const adapter = createLeadHuntAdapter(undefined, { deps: fakes.deps });
    const env = makeEnv();
    await adapter.prepare(FILE, env);
    await adapter.open(FILE, env);
    expect(fakes.shown).toEqual(['session']);
  });

  it('a second prepare begins from nothing and keeps nothing of the first run', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.adapter.prepare(FILE, t.env);
    await t.adapter.open(FILE, t.env);
    t.notes.length = 0;
    // Lead 1 is unknown again in the new run: a draft for it is a no-op.
    t.log.length = 0;
    await t.apply(op('lead-draft-open', { lead: 1 }));
    expect(t.log).toEqual([]);
  });

  it('leaves no session behind when the run stops while the session is made', async () => {
    const fakes = makeFakes();
    const abort = new AbortController();
    fakes.deps.session.start = async () => {
      abort.abort();
    };
    const adapter = createLeadHuntAdapter(undefined, { deps: fakes.deps });
    await adapter.prepare(FILE, makeEnv({ signal: abort.signal }));
    expect(fakes.log.at(-1)).toBe('session.purge');
    await adapter.apply(op('lead-found', { lead: 1 }), AGENT, makeEnv());
    expect(fakes.notes).toEqual([]);
  });

  it('reset purges all three writers and ends the run', async () => {
    const t = await started();
    await t.adapter.reset(FILE, t.env);
    expect(t.log).toEqual(['email.purge', 'database.purge', 'session.purge']);
    await t.apply(op('lead-found', { lead: 1 }));
    expect(t.notes).toEqual([]);
    // Idempotent.
    await t.adapter.reset(FILE, t.env);
  });
});

describe('op semantics', () => {
  it('lead-found notes once, with the agent name, from the profile', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-found', { lead: 1 }));
    expect(t.notes).toHaveLength(1);
    expect(t.notes[0]).toMatch(/^Mara\|.*Talgrund/);
  });

  it('lead-found for a number the profile lacks does nothing', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 9 }));
    expect(t.notes).toEqual([]);
  });

  it('lead-score notes only for a found lead', async () => {
    const t = await started();
    await t.apply(op('lead-score', { lead: 2 }));
    expect(t.notes).toEqual([]);
    await t.apply(op('lead-found', { lead: 2 }));
    await t.apply(op('lead-score', { lead: 2 }));
    expect(t.notes).toHaveLength(2);
  });

  it('lead-note writes a free line in the visitor language', async () => {
    const t = await started();
    await t.apply(op('lead-note', { text: { de: 'Hallo', en: 'Hello' } }));
    expect(t.notes).toEqual(['Mara|Hello']);
  });

  it('opens a draft only for a found lead, and only once', async () => {
    const t = await started();
    await t.apply(op('lead-draft-open', { lead: 1 }));
    expect(t.log).toEqual([]);
    await t.apply(op('lead-found', { lead: 1 }));
    t.log.length = 0;
    await t.apply(op('lead-draft-open', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    expect(t.log).toEqual(['email.open:1:Sam']);
  });

  it('routes typed text to the draft by target, and ignores a draft nobody opened', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    t.log.length = 0;
    await t.apply(op('insert', { target: 'subject:1', text: 'Hi' }));
    await t.apply(op('delete', { target: 'body:1', count: 2 }));
    await t.apply(op('insert', { target: 'body:2', text: 'lost' }));
    expect(t.log).toEqual([
      'email.insert:1:subject:Hi',
      'email.remove:1:body:2',
    ]);
  });

  it('done writes the final text once and stops further typing into that draft', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    t.log.length = 0;
    await t.apply(op('lead-draft-done', { lead: 1 }));
    await t.apply(op('lead-draft-done', { lead: 1 }));
    await t.apply(op('insert', { target: 'body:1', text: 'late' }));
    expect(t.log).toEqual(['email.done:1']);
  });

  it('leaves a lead out of the run when its draft write fails, logging once', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-found', { lead: 2 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 2 }));
    t.emailFail.add('insert:1');
    t.log.length = 0;
    await t.apply(op('insert', { target: 'body:1', text: 'a' }));
    await t.apply(op('insert', { target: 'body:1', text: 'b' }));
    await t.apply(op('insert', { target: 'body:2', text: 'c' }));
    expect(t.skips).toEqual([1]);
    expect(t.log).toEqual(['email.insert:2:body:c']);
  });

  it('database rows need the database, and a base row before the rest', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-db-row', { lead: 1, phase: 'base' }));
    expect(t.rowCalls).toEqual([]);

    await t.apply(op('lead-db-create'));
    await t.apply(op('lead-db-create'));
    expect(t.log.filter((l) => l === 'database.create')).toHaveLength(1);

    await t.apply(op('lead-db-row', { lead: 1, phase: 'rest' }));
    expect(t.rowCalls).toEqual([]);
    await t.apply(op('lead-db-row', { lead: 1, phase: 'base' }));
    await t.apply(op('lead-db-row', { lead: 1, phase: 'base' }));
    await t.apply(op('lead-db-row', { lead: 1, phase: 'rest' }));
    expect(t.rowCalls.map((c) => `${c.lead}:${c.phase}`)).toEqual([
      '1:base',
      '1:rest',
    ]);
  });

  it('a row for a lead nobody found is a silent no-op', async () => {
    const t = await started();
    await t.apply(op('lead-db-create'));
    await t.apply(op('lead-db-row', { lead: 4, phase: 'base' }));
    expect(t.rowCalls).toEqual([]);
  });

  it('lead-close streams the closing text with the count and the link, once', async () => {
    const t = await started();
    for (const n of [1, 2, 3]) {
      await t.apply(op('lead-found', { lead: n }));
      await t.apply(op('lead-db-create'));
      await t.apply(op('lead-db-row', { lead: n, phase: 'base' }));
    }
    await t.apply(op('lead-close'));
    await t.apply(op('lead-close'));
    expect(t.closed).toHaveLength(1);
    const text = t.closed[0] ?? '';
    expect(text).toContain('3 leads');
    expect(text).toContain(`](/database/${leadHuntIds.database})`);
    expect(text).not.toContain('{{');
  });
});

describe('a smaller crew', () => {
  async function runWith(found: number[], drafted: number[]) {
    const t = await started();
    for (const n of found) await t.apply(op('lead-found', { lead: n }));
    for (const n of drafted) {
      await t.apply(op('lead-draft-open', { lead: n }));
      await t.apply(op('lead-draft-done', { lead: n }));
    }
    await t.apply(op('lead-db-create'));
    for (const n of [1, 2, 3, 4, 5, 6]) {
      await t.apply(op('lead-db-row', { lead: n, phase: 'base' }));
      await t.apply(op('lead-db-row', { lead: n, phase: 'rest' }));
    }
    await t.apply(op('lead-close'));
    return t;
  }

  it('three agents: three leads, drafted, three rows', async () => {
    const t = await runWith([1, 2, 3], [1, 2, 3]);
    const rest = t.rowCalls.filter((c) => c.phase === 'rest');
    expect(rest.map((c) => c.lead)).toEqual([1, 2, 3]);
    expect(rest.every((c) => c.drafted.join() === '1,2,3')).toBe(true);
    expect(t.closed[0]).toContain('3 leads');
  });

  it('four agents: six rows, only the first three drafted', async () => {
    const t = await runWith([1, 2, 3, 4, 5, 6], [1, 2, 3]);
    const rest = t.rowCalls.filter((c) => c.phase === 'rest');
    expect(rest.map((c) => c.lead)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rest.every((c) => c.drafted.join() === '1,2,3')).toBe(true);
    expect(t.closed[0]).toContain('6 leads');
  });

  it('five agents: all drafted', async () => {
    const t = await runWith([1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]);
    expect(t.rowCalls.at(-1)?.drafted).toEqual(
      ['1', '2', '3', '4', '5', '6'].map(Number)
    );
  });
});

describe('surfaces', () => {
  it('shows a surface once however often it is asked for', async () => {
    const t = await started();
    await t.apply(op('lead-show', { surface: 'mail' }));
    await t.apply(op('lead-show', { surface: 'mail' }));
    await t.apply(op('lead-show', { surface: 'database' }));
    await t.apply(op('lead-show', { surface: 'database' }));
    expect(t.shown).toEqual(['mail', 'database']);
  });

  it('shows surfaces one after the other', async () => {
    const t = await started();
    let release: () => void = () => {};
    t.holdShow.gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = t.apply(op('lead-show', { surface: 'mail' }));
    const second = t.apply(op('lead-show', { surface: 'database' }), {
      ...AGENT,
      id: 'pavel',
    });
    await Promise.resolve();
    expect(t.shown).toEqual([]);
    release();
    await Promise.all([first, second]);
    expect(t.shown).toEqual(['mail', 'database']);
  });

  it('shows the session before the closing message where one surface is shown at a time', async () => {
    const t = await started({ touch: true });
    t.oneSurface.value = true;
    await t.apply(op('lead-show', { surface: 'database' }));
    t.log.length = 0;
    await t.apply(op('lead-close'));
    expect(t.log).toEqual(['surfaces.show:session', 'session.close']);
  });

  it('keeps the surface on desktop when the message streams', async () => {
    const t = await started();
    await t.apply(op('lead-show', { surface: 'database' }));
    t.log.length = 0;
    await t.apply(op('lead-close'));
    expect(t.log).toEqual(['session.close']);
  });

  it('holds the database back while a writer is still typing', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    t.log.length = 0;

    let created = false;
    const pending = t.apply(op('lead-db-create')).then(() => {
      created = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(created).toBe(false);
    expect(t.log).not.toContain('database.create');

    await t.apply(op('lead-draft-done', { lead: 1 }));
    await pending;
    expect(t.log).toEqual(['email.done:1', 'database.create']);
  });

  it('lets a stopped run out of the wait', async () => {
    const fakes = makeFakes();
    const adapter = createLeadHuntAdapter(undefined, { deps: fakes.deps });
    const abort = new AbortController();
    const env = makeEnv({ signal: abort.signal });
    await adapter.prepare(FILE, env);
    await adapter.open(FILE, env);
    await adapter.apply(op('lead-found', { lead: 1 }), AGENT, env);
    await adapter.apply(op('lead-draft-open', { lead: 1 }), AGENT, env);
    const pending = adapter.apply(op('lead-db-create'), AGENT, env);
    abort.abort();
    await pending;
    expect(fakes.log).toContain('database.create');
  });
});

describe('presence', () => {
  it('draws a box over the row of an opened draft, found when the overlay asks', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    await t.adapter.presence(AGENT, { target: 'draft:1' }, t.env);

    const anchor = t.env.placed.get('mara');
    expect(anchor?.kind).toBe('box');
    expect(anchor?.rects()).toEqual([]);
    t.rects.set(1, { left: 1, top: 2, width: 3, height: 4 });
    expect(anchor?.rects()).toEqual([{ left: 1, top: 2, width: 3, height: 4 }]);
  });

  it('hides the cursor for a draft that is not open and for other targets', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    await t.adapter.presence(AGENT, { target: 'draft:1' }, t.env);
    expect(t.env.placed.has('mara')).toBe(true);

    await t.adapter.presence(AGENT, { target: 'draft:5' }, t.env);
    expect(t.env.placed.has('mara')).toBe(false);

    await t.adapter.presence(AGENT, { target: 'draft:1' }, t.env);
    await t.adapter.presence(AGENT, { target: 'body:1' }, t.env);
    expect(t.env.placed.has('mara')).toBe(false);

    await t.adapter.presence(AGENT, { target: 'draft:1' }, t.env);
    await t.adapter.presence(AGENT, undefined, t.env);
    expect(t.env.placed.has('mara')).toBe(false);
  });

  it('finish takes the boxes down', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    await t.adapter.presence(AGENT, { target: 'draft:1' }, t.env);
    await t.adapter.finish(FILE, t.env);
    expect(t.env.placed.size).toBe(0);
  });
});

describe('finish', () => {
  it('flushes the mail writer, keeps what was written and ignores later ops', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    t.log.length = 0;
    await t.adapter.finish(FILE, t.env);
    expect(t.log).toEqual(['email.flushAll']);
    await t.apply(op('lead-found', { lead: 2 }));
    await t.apply(op('lead-db-create'));
    expect(t.log).toEqual(['email.flushAll']);
  });

  it('releases a database that waits for a writer', async () => {
    const t = await started();
    await t.apply(op('lead-found', { lead: 1 }));
    await t.apply(op('lead-draft-open', { lead: 1 }));
    const pending = t.apply(op('lead-db-create'));
    await t.adapter.finish(FILE, t.env);
    await pending;
    expect(t.log).not.toContain('database.create');
  });
});

describe('a run with the real session runner', () => {
  const MARA: AgentSpec = AGENT;
  const ELIAS: AgentSpec = {
    id: 'elias',
    name: 'Elias',
    color: 'violet',
    role: 'writer',
  };
  const PAVEL: AgentSpec = {
    id: 'pavel',
    name: 'Pavel',
    color: 'teal',
    role: 'editor',
  };

  const scene: LiveScene = {
    id: 'lead-hunt-test',
    kind: 'email',
    titleKey: 'demoLiveEdit.title',
    descriptionKey: 'demoLiveEdit.hint',
    agents: [MARA, ELIAS, PAVEL],
    parallel: true,
    minAgents: 3,
    file: FILE,
    timelines: [
      {
        agent: 'mara',
        steps: [
          { kind: 'op', op: { kind: 'lead-show', surface: 'mail' } },
          { kind: 'wait', ms: 500 },
          { kind: 'op', op: { kind: 'lead-found', lead: 1 } },
        ],
      },
      {
        agent: 'elias',
        startDelayMs: 1500,
        steps: [
          { kind: 'op', op: { kind: 'lead-draft-open', lead: 1 } },
          { kind: 'move', position: { target: 'draft:1' } },
          {
            kind: 'type',
            target: 'subject:1',
            text: { de: 'Hallo', en: 'Hello' },
            slips: false,
          },
          { kind: 'op', op: { kind: 'lead-draft-done', lead: 1 } },
        ],
      },
      {
        agent: 'pavel',
        steps: [
          { kind: 'wait', ms: 2000 },
          { kind: 'op', op: { kind: 'lead-db-create' } },
          { kind: 'op', op: { kind: 'lead-show', surface: 'database' } },
          { kind: 'op', op: { kind: 'lead-db-row', lead: 1, phase: 'base' } },
          { kind: 'op', op: { kind: 'lead-db-row', lead: 1, phase: 'rest' } },
          { kind: 'op', op: { kind: 'lead-close' } },
        ],
      },
    ],
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function play(adapter: EditorAdapter) {
    const overlay = createOverlayStore();
    const session = new LiveEditSession({
      loadAdapter: async () => adapter,
      overlay: overlay.overlay,
      locale: () => 'en',
      touch: () => false,
      speed: 1,
    });
    await session.start(scene);
    await vi.advanceTimersByTimeAsync(30_000);
    const status = session.snapshot().status;
    return { status, session };
  }

  it('plays to the end, once, and a replay gives the same end state', async () => {
    const fakes = makeFakes();
    const adapter = createLeadHuntAdapter(undefined, { deps: fakes.deps });

    const first = await play(adapter);
    expect(first.status).toBe('finished');
    const counts = () => ({
      found: fakes.notes.length,
      closed: fakes.closed.length,
      creates: fakes.log.filter((l) => l === 'database.create').length,
      rows: fakes.rowCalls.length,
      dones: fakes.log.filter((l) => l === 'email.done:1').length,
    });
    const once = counts();
    expect(once).toEqual({
      found: 1,
      closed: 1,
      creates: 1,
      rows: 2,
      dones: 1,
    });
    // The database waited for the writer.
    expect(fakes.log.indexOf('database.create')).toBeGreaterThan(
      fakes.log.indexOf('email.done:1')
    );
    expect(fakes.log.at(-1)).toBe('email.flushAll');

    // Replay: the second run purges first and ends in the same state.
    fakes.notes.length = 0;
    fakes.closed.length = 0;
    fakes.rowCalls.length = 0;
    fakes.log.length = 0;
    const second = await play(adapter);
    expect(second.status).toBe('finished');
    expect(counts()).toEqual(once);
    expect(fakes.log.slice(0, 3)).toEqual([
      'email.purge',
      'database.purge',
      'session.purge',
    ]);
  });

  it('stop then start gives the same end state', async () => {
    const fakes = makeFakes();
    const adapter = createLeadHuntAdapter(undefined, { deps: fakes.deps });
    const overlay = createOverlayStore();
    const session = new LiveEditSession({
      loadAdapter: async () => adapter,
      overlay: overlay.overlay,
      locale: () => 'en',
      touch: () => false,
      speed: 1,
    });
    await session.start(scene);
    await vi.advanceTimersByTimeAsync(1800);
    session.stop();
    await vi.advanceTimersByTimeAsync(100);
    expect(fakes.closed).toEqual([]);

    fakes.notes.length = 0;
    fakes.rowCalls.length = 0;
    fakes.log.length = 0;
    await session.start(scene);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(session.snapshot().status).toBe('finished');
    expect(fakes.closed).toHaveLength(1);
    expect(fakes.log.filter((l) => l === 'database.create')).toHaveLength(1);
    expect(fakes.rowCalls).toHaveLength(2);
  });
});
