/**
 * The "Find me leads" scenes end to end, in one page's worth of parts: the real
 * `LiveEditSession` plays the real scene through the adapter the registry loads
 * (`adapters/index.ts` -> `adapters/lead-hunt.ts` -> `lead-hunt/wire.ts`) over a
 * real demo store with the real mail tables, the real Leads database writer and
 * the real agent session frames. Only the screen is stood in for: the page's
 * hash route is real, and the two elements the layout waits for (the session
 * workspace and the records grid) are put into the document.
 *
 * Time is fake: a run of about 80 script seconds plays in a few real seconds.
 *
 *   cd apps/web && bun run test -- src/demo/lead-hunt/run.integration
 */
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  getSession,
  logRows,
} from '../handlers/ai-agents-routines-search/agents/sessions';
import { emailTables } from '../handlers/email/model';
import {
  DB,
  tableRows,
} from '../handlers/tasks-projects-databases/databases-model';
import {
  optionLabel,
  type PropertyValue,
  valueOf as propertyValueOf,
  selectIds,
} from '../handlers/tasks-projects-databases/properties';
import { liveScene, loadLiveAdapter } from '../live-edit/catalog';
import { LiveEditSession } from '../live-edit/session';
import type { LiveScene } from '../live-edit/types';
import { seedWorld } from '../seed';
import '../seed/auth';
import '../seed/email';
import { setDemoStore } from '../store/current';
import { DemoStore } from '../store/store';
import { leadHuntIds } from './ids';
import { leadSchemaIds } from './database-writer';
import { signatureOf, viewerFirstName } from './email-writer';
import { selectProfile } from './profile';

// Pacing of the agent session's own frames is not under test.
vi.mock('../runtime/timing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../runtime/timing')>();
  return { ...actual, DEMO_FAST: true, delay: () => Promise.resolve() };
});

// A run is about 80 script seconds of typing, played on a fake clock; the
// stop-and-start case plays one and a half runs more.
vi.setConfig({ testTimeout: 60_000 });

const store = new DemoStore('de');
const PROFILE = selectProfile(undefined);

type Content = {
  method?: string;
  result?: { stopReason?: string };
  params?: {
    prompt?: { type: string; text?: string }[];
    update?: { sessionUpdate?: string; content?: { text?: string } };
  };
};

const LEADS = [1, 2, 3, 4, 5, 6] as const;

beforeAll(async () => {
  setDemoStore(store);
  await store.load({
    locale: 'de',
    version: 99493,
    seed: seedWorld,
    hooks: [],
  });
  // What the layout waits for once its route is in: the real app mounts these.
  const workspace = document.createElement('div');
  workspace.setAttribute('data-agents-workspace', '');
  workspace.setAttribute('data-session', '1');
  const grid = document.createElement('div');
  grid.setAttribute('role', 'grid');
  document.body.append(workspace, grid);
}, 90_000);

let session: LiveEditSession | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  location.hash = '';
});

afterEach(async () => {
  session?.dispose();
  session = undefined;
  // Leave the store as a fresh page would find it.
  const adapter = await loadLiveAdapter('email');
  const scene = sceneOf('lead-hunt');
  await adapter.reset(scene.file, {
    locale: 'de',
    touch: false,
    signal: new AbortController().signal,
    overlay: { place: () => undefined },
  });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function sceneOf(id: string): LiveScene {
  const scene = liveScene(id);
  if (!scene) throw new Error(`scene ${id} is not registered`);
  return scene;
}

function newSession(touch = false): LiveEditSession {
  session = new LiveEditSession({
    loadAdapter: loadLiveAdapter,
    overlay: { place: () => undefined },
    locale: () => 'de',
    touch: () => touch,
  });
  return session;
}

/** Plays the clock until the run has ended; fails the test when it never does. */
async function runToEnd(
  live: LiveEditSession,
  limitMs = 240_000
): Promise<void> {
  for (let waited = 0; waited < limitMs; waited += 1000) {
    const { status } = live.snapshot();
    if (status === 'finished' || status === 'failed' || status === 'stopped') {
      return;
    }
    await vi.advanceTimersByTimeAsync(1000);
  }
  throw new Error(`run still ${live.snapshot().status} after ${limitMs} ms`);
}

// --- what a run leaves behind --------------------------------------------------------

function drafts() {
  const wanted = new Map(
    LEADS.map((n) => [leadHuntIds.draft(n), n] as const)
  );
  return emailTables(store)
    .messages.list((message) => wanted.has(message.id))
    .map((message) => ({
      n: wanted.get(message.id),
      subject: message.subject,
      bodyText: message.bodyText,
      isDraft: message.isDraft,
      isSent: message.isSent,
    }))
    .sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
}

function threadCount(): number {
  const wanted = new Set(LEADS.map((n) => leadHuntIds.thread(n)));
  return emailTables(store).threads.list((thread) => wanted.has(thread.id))
    .length;
}

function contents(): Content[] {
  return logRows(store, leadHuntIds.session).map(
    (row) => row.content as Content
  );
}

function answerText(): string {
  return contents()
    .filter(
      (content) =>
        content.params?.update?.sessionUpdate === 'agent_message_chunk'
    )
    .map((content) => content.params?.update?.content?.text ?? '')
    .join('');
}

function cellText(
  n: number,
  column: Parameters<typeof leadSchemaIds.definition>[0]
): string {
  const value = propertyValueOf(
    store,
    leadHuntIds.row(n),
    leadSchemaIds.definition(column)
  ) as PropertyValue | null;
  if (!value) return '';
  if (value.__typename === 'GraphqlSelectOptionPropertyValue') {
    return selectIds(value)
      .map((id) => optionLabel(store, id))
      .join(',');
  }
  return String(value.value ?? '');
}

type EndState = {
  drafts: ReturnType<typeof drafts>;
  threads: number;
  sends: number;
  databases: number;
  rowIds: string[];
  statuses: string[];
  prompts: string[];
  handshakes: number;
  results: (string | undefined)[];
  turnState: string | undefined;
  closing: string;
};

function endState(): EndState {
  const all = contents();
  const rows = tableRows(store, leadHuntIds.table);
  const text = answerText();
  const closingAt = text.lastIndexOf('Fertig:');
  return {
    drafts: drafts(),
    threads: threadCount(),
    sends: emailTables(store).sends.count(),
    databases: DB.databases(store).list().length,
    rowIds: rows.map((row) => row.id),
    statuses: rows.map((row) =>
      cellText(
        LEADS.find((n) => leadHuntIds.row(n) === row.id) ?? 0,
        'status'
      )
    ),
    prompts: all
      .filter((content) => content.method === 'session/prompt')
      .map((content) => content.params?.prompt?.[0]?.text ?? ''),
    handshakes: all.filter((content) => content.method === 'initialize')
      .length,
    results: all
      .filter((content) => content.result?.stopReason)
      .map((content) => content.result?.stopReason),
    turnState: getSession(store, leadHuntIds.session)?.turnState,
    closing: closingAt >= 0 ? text.slice(closingAt) : '',
  };
}

/** What a finished run with `n` leads found, drafted and filled in must look like. */
function expectFinished(state: EndState, n: number): void {
  const first = viewerFirstName(store);
  expect(first).not.toBe('');

  // Drafts: exact final text and signature, never sent.
  expect(state.drafts.map((draft) => draft.n)).toEqual(
    LEADS.slice(0, n).map((lead) => lead)
  );
  for (const draft of state.drafts) {
    const lead = PROFILE.leads[(draft.n ?? 1) - 1];
    expect(draft.subject).toBe(lead?.subject.de);
    expect(draft.bodyText).toBe(
      `${lead?.body.de}\n\n${signatureOf(first)}`
    );
    expect(draft.isDraft).toBe(true);
    expect(draft.isSent).toBe(false);
  }
  expect(state.threads).toBe(n);

  // One database with one row per lead, "Entwurf bereit" for each drafted one.
  expect(state.databases).toBe(1);
  expect(state.rowIds).toEqual(LEADS.slice(0, n).map(leadHuntIds.row));
  expect(state.statuses).toEqual(Array(n).fill('Entwurf bereit'));

  // One session: one prompt, one handshake, one settled turn, one closing
  // message that links to the database.
  expect(state.prompts).toEqual([PROFILE.prompt.de]);
  expect(state.handshakes).toBe(1);
  expect(state.results).toEqual(['end_turn']);
  expect(state.turnState).toBe('idle');
  expect(state.closing).toContain(`Fertig: ${n} Leads`);
  expect(state.closing).toContain(`(/database/${leadHuntIds.database})`);
  expect(answerText().match(/Fertig:/g)).toHaveLength(1);
}

describe('the lead-hunt scene, played by the real session', () => {
  it('runs with 3 agents: 3 leads found, drafted and in the database', async () => {
    const live = newSession();
    await live.start(sceneOf('lead-hunt'), { agents: 3 });
    expect(live.snapshot().status).toBe('running');
    await runToEnd(live);

    expect(live.snapshot().status).toBe('finished');
    expectFinished(endState(), 3);
    // Nothing of the other three leads exists.
    expect(emailTables(store).messages.get(leadHuntIds.draft(4))).toBeUndefined();
  });

  it('runs with 6 agents: 6 leads found, drafted, scored and in the database', async () => {
    const live = newSession();
    await live.start(sceneOf('lead-hunt'), { agents: 6 });
    await runToEnd(live);

    expect(live.snapshot().status).toBe('finished');
    const state = endState();
    expectFinished(state, 6);
    // Ines scored the leads in the session.
    expect(answerText()).toContain(`Eignung ${PROFILE.leads[0]?.score}/100`);
    // Every finding was announced once.
    for (const lead of PROFILE.leads) {
      expect(answerText().split(lead.company).length - 1).toBeGreaterThanOrEqual(
        1
      );
    }
  });

  it('runs on a phone: one surface at a time, same end state', async () => {
    const live = newSession(true);
    await live.start(sceneOf('lead-hunt'), { agents: 6 });
    await runToEnd(live);

    expect(live.snapshot().status).toBe('finished');
    expectFinished(endState(), 6);
    // The visitor is looking at the session when the closing message ends.
    expect(location.hash).toBe(`#/agents/${encodeURIComponent(leadHuntIds.session)}`);
  });

  it('plays the lite scene with 3 leads', async () => {
    const live = newSession();
    await live.start(sceneOf('lead-hunt-lite'));
    await runToEnd(live);

    expect(live.snapshot().status).toBe('finished');
    expectFinished(endState(), 3);
  });

  it('gives the same end state when it is played again', async () => {
    const live = newSession();
    await live.start(sceneOf('lead-hunt'), { agents: 6 });
    await runToEnd(live);
    const first = endState();
    const firstText = answerText();

    await live.start(sceneOf('lead-hunt'), { agents: 6 });
    expect(live.snapshot().runId).toBe(2);
    await runToEnd(live);

    expect(live.snapshot().status).toBe('finished');
    const second = endState();
    expect(second).toEqual(first);
    expect(answerText()).toBe(firstText);
    expectFinished(second, 6);
  });

  it('gives the same end state after a stop in the middle and a new start', async () => {
    const live = newSession();
    await live.start(sceneOf('lead-hunt'), { agents: 6 });
    await runToEnd(live);
    const reference = endState();

    // Same run, stopped while drafts are half written and the session is open.
    await live.start(sceneOf('lead-hunt'), { agents: 6 });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(live.snapshot().status).toBe('running');
    const midway = endState();
    expect(midway.databases).toBe(0);
    expect(midway.turnState).toBe('running');
    live.stop();
    expect(live.snapshot().status).toBe('stopped');

    // What was written stays for the visitor; the next start begins clean.
    await live.start(sceneOf('lead-hunt'), { agents: 6 });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(endState().databases).toBe(0);
    expect(endState().prompts).toEqual([PROFILE.prompt.de]);
    await runToEnd(live);

    expect(live.snapshot().status).toBe('finished');
    const again = endState();
    expect(again).toEqual(reference);
    expectFinished(again, 6);
  });

  it('removes everything on reset', async () => {
    const live = newSession();
    await live.start(sceneOf('lead-hunt'), { agents: 3 });
    await runToEnd(live);
    expect(drafts()).toHaveLength(3);

    await live.reset();

    expect(drafts()).toHaveLength(0);
    expect(threadCount()).toBe(0);
    expect(DB.databases(store).list()).toHaveLength(0);
    expect(tableRows(store, leadHuntIds.table)).toHaveLength(0);
    expect(getSession(store, leadHuntIds.session)).toBeUndefined();
    expect(live.snapshot().status).toBe('idle');
  });
});
