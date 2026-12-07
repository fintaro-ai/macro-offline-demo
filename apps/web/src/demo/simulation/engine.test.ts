import { PROPERTY_OPTION_IDS } from '@property/constants';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadDemoDomains } from '../handlers';
import {
  getSession,
  logRows,
} from '../handlers/ai-agents-routines-search/agents/sessions';
import {
  type AiTurn,
  aiProviders,
} from '../handlers/ai-agents-routines-search/ai/provider';
import { commsTables } from '../handlers/channels-calls-notifications/model';
import { SYS } from '../handlers/tasks-projects-databases/model';
import {
  valueOf as propertyValueOf,
  referenceIds,
  selectIds,
} from '../handlers/tasks-projects-databases/properties';
import { loadDemoSeeds, seedWorld } from '../seed';
import { NOVA_IDS, NOVA_USER_ID } from '../seed/agent-teammates';
import { setDemoStore } from '../store/current';
import { ids } from '../store/ids';
import { DemoStore } from '../store/store';
import type { DemoLocale } from '../store/types';
import { SimClock } from './clock';
import { blockIdsOf } from './document';
import {
  isSimulationSession,
  SIM_PROGRESS_KEY,
  type SimProgress,
  SimulationEngine,
} from './engine';
import { simulationApi } from './index';
import { registerSimulationProvider } from './provider';
import { SIM_DOCUMENT_KEY, SIM_SCRIPT, SIM_TASK_KEY } from './script';

// Records the gateway frames the demo sends, presence among them.
const gatewayFrames = vi.hoisted((): { type: string; data: unknown }[] => []);
vi.mock('../runtime/ws/gateway', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../runtime/ws/gateway')>();
  return {
    ...actual,
    emitGateway: (frame: { type: string; data: unknown }) => {
      gatewayFrames.push(frame);
      return actual.emitGateway(frame);
    },
  };
});

/** The user ids of each presence frame sent for a document, in order. */
function presenceFrames(documentId: string): string[][] {
  return gatewayFrames.flatMap((frame) => {
    if (frame.type !== 'user_tracking_change') return [];
    const data = JSON.parse(String(frame.data)) as {
      entity_id: string;
      user_ids: string[];
    };
    return data.entity_id === documentId ? [data.user_ids] : [];
  });
}

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(
      failures.filter(({ module }) =>
        /ai-agents|channels-calls-notifications|documents-editors|tasks-projects-databases|agent-teammates/.test(
          module
        )
      )
    ).toEqual([]);
  }
}, 180_000);

async function freshStore(locale: DemoLocale): Promise<DemoStore> {
  const store = new DemoStore(locale);
  const world = seedWorld(locale, new Date());
  await store.load({
    locale,
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);
  return store;
}

const TASK_ID = ids.uuid(`tpd:task:${SIM_TASK_KEY}`);
const DOCUMENT_ID = ids.uuid(`doc:${SIM_DOCUMENT_KEY}`);
const DM_ID = ids.uuid(NOVA_IDS.dm);

function statusOf(store: DemoStore): string | undefined {
  return selectIds(propertyValueOf(store, TASK_ID, SYS.STATUS))[0];
}

function novaMessages(store: DemoStore) {
  return commsTables(store).messages.list(
    (row) =>
      row.parentId === DM_ID && row.senderId === NOVA_USER_ID && !row.deletedAt
  );
}

function simSessions(store: DemoStore) {
  const progress = store.kv.get<SimProgress>(SIM_PROGRESS_KEY);
  return (progress?.records ?? []).flatMap((record) =>
    record.kind === 'session' ? [record.id] : []
  );
}

function settledNotifications(store: DemoStore) {
  return commsTables(store).notifications.list(
    (row) => row.eventType === 'agent_session_settled' && row.state !== 'DONE'
  );
}

/** Steps until the cursor reaches `cursor`, waiting for each step to play. */
async function playUntil(engine: SimulationEngine, cursor: number) {
  while (engine.status().cursor < cursor) {
    const before = engine.status().cursor;
    await vi.waitFor(() => expect(engine.clock.pending('gap')).toBe(1), {
      timeout: 10_000,
    });
    expect(engine.step()).toBe(true);
    await vi.waitFor(() => expect(engine.status().cursor).toBe(before + 1), {
      timeout: 20_000,
    });
  }
}

async function turnsSettled(store: DemoStore) {
  await vi.waitFor(
    () => {
      for (const id of simSessions(store)) {
        expect(getSession(store, id)?.turnState).toBe('idle');
      }
    },
    { timeout: 60_000, interval: 50 }
  );
}

function setup(store: DemoStore) {
  const clock = new SimClock({ manual: true });
  const engine = new SimulationEngine(store, clock);
  const offProvider = registerSimulationProvider(clock, (id) =>
    isSimulationSession(store, id)
  );
  return {
    clock,
    engine,
    done: () => {
      offProvider();
      engine.dispose();
    },
  };
}

describe('the simulation script', () => {
  it('uses keys and texts in both languages', () => {
    const keys = SIM_SCRIPT.map((step) => step.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const step of SIM_SCRIPT) {
      expect(step.gapMs).toBeGreaterThan(0);
      const texts =
        step.kind === 'message'
          ? [step.text]
          : step.kind === 'session'
            ? [step.prompt]
            : step.kind === 'document'
              ? [step.markdown]
              : [];
      for (const text of texts) {
        expect(text.de.length).toBeGreaterThan(10);
        expect(text.en.length).toBeGreaterThan(10);
      }
    }
  });
});

describe('SimulationEngine', () => {
  it('plays the round through the original write paths and takes it back', async () => {
    const store = await freshStore('de');
    const { engine, clock, done } = setup(store);
    const statusBefore = statusOf(store);
    const assigneesBefore = referenceIds(
      propertyValueOf(store, TASK_ID, SYS.ASSIGNEES)
    );
    const blocksBefore = await blockIdsOf(store, DOCUMENT_ID);
    const messagesBefore = novaMessages(store).length;

    engine.start();
    // Nothing moves by itself on a manual clock.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(engine.status()).toMatchObject({ cursor: 0, done: false });

    await playUntil(engine, SIM_SCRIPT.length);
    await turnsSettled(store);
    expect(engine.status().done).toBe(true);

    // Nova's three messages in her DM with the viewer.
    expect(novaMessages(store)).toHaveLength(messagesBefore + 3);
    expect(novaMessages(store).at(-1)?.content).toContain('Erledigt');

    // The task: Nova assigned, then completed.
    expect(statusOf(store)).toBe(PROPERTY_OPTION_IDS.STATUS.COMPLETED);
    expect(
      referenceIds(propertyValueOf(store, TASK_ID, SYS.ASSIGNEES))
    ).toContain(NOVA_USER_ID);

    // Two agent sessions with streamed tool steps and a settled notification each.
    const sessions = simSessions(store);
    expect(sessions).toHaveLength(2);
    for (const id of sessions) {
      const session = getSession(store, id);
      expect(session).toMatchObject({ source: 'AGENT', turnState: 'idle' });
      const frames = JSON.stringify(logRows(store, id));
      expect(frames).toContain('tool_call');
      expect(frames).toContain('agent_message_chunk');
    }
    expect(
      settledNotifications(store)
        .map((row) => row.entityId)
        .sort()
    ).toEqual([...sessions].sort());

    // The document: Nova's section appended after the existing blocks.
    const blocksAfter = await blockIdsOf(store, DOCUMENT_ID);
    expect(blocksAfter.slice(0, blocksBefore.length)).toEqual(blocksBefore);
    expect(blocksAfter.length).toBeGreaterThan(blocksBefore.length);

    await engine.reset();
    expect(engine.status()).toMatchObject({ cursor: 0, done: false });
    expect(engine.progress()).toMatchObject({ run: 1, records: [] });
    expect(novaMessages(store)).toHaveLength(messagesBefore);
    expect(statusOf(store)).toBe(statusBefore);
    expect(
      referenceIds(propertyValueOf(store, TASK_ID, SYS.ASSIGNEES))
    ).toEqual(assigneesBefore);
    for (const id of sessions) {
      // Deleted sessions leave every list (getSession skips them).
      expect(getSession(store, id)).toBeUndefined();
    }
    expect(settledNotifications(store)).toEqual([]);
    expect(await blockIdsOf(store, DOCUMENT_ID)).toEqual(blocksBefore);

    // The replay uses new ids.
    await playUntil(engine, 1);
    const replayed = novaMessages(store).at(-1);
    expect(replayed?.id).not.toBe(ids.uuid('sim:0:hello'));
    expect(replayed?.id).toBe(ids.uuid('sim:1:hello'));
    clock.release();
    done();
  }, 180_000);

  it('freezes a running agent turn while paused', async () => {
    const store = await freshStore('en');
    const { engine, done } = setup(store);
    const api = simulationApi(engine);
    engine.start();
    const sessionStep = SIM_SCRIPT.findIndex((step) => step.kind === 'session');
    await playUntil(engine, sessionStep);
    api.pause();
    await vi.waitFor(() => expect(engine.clock.pending('gap')).toBe(1));
    expect(api.step()).toBe(true);
    await vi.waitFor(() => expect(simSessions(store)).toHaveLength(1));
    const [id] = simSessions(store);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const frozen = logRows(store, id!).length;
    expect(getSession(store, id!)?.turnState).toBe('running');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(logRows(store, id!)).toHaveLength(frozen);
    expect(api.state()).toMatchObject({ paused: true });

    api.resume();
    await turnsSettled(store);
    expect(logRows(store, id!).length).toBeGreaterThan(frozen);
    expect(settledNotifications(store)).toHaveLength(1);
    // English world, English texts.
    expect(novaMessages(store).at(-1)?.content).toContain('Munich');
    done();
  }, 180_000);

  it('adds Nova to the document header and keeps its colleagues', async () => {
    const store = await freshStore('de');
    const { engine, done } = setup(store);
    const documentStep = SIM_SCRIPT.findIndex(
      (step) => step.kind === 'document'
    );
    gatewayFrames.length = 0;
    engine.start();
    await playUntil(engine, documentStep + 1);
    const frames = presenceFrames(DOCUMENT_ID);
    expect(frames).toHaveLength(2);
    const [during, after] = frames as [string[], string[]];
    const viewer = store.session.userId;
    // The viewer and at least one seeded colleague, as when the room opens.
    expect(after).toContain(viewer);
    expect(after.length).toBeGreaterThan(1);
    expect(after).not.toContain(NOVA_USER_ID);
    expect(during).toEqual([...after, NOVA_USER_ID]);
    done();
  }, 180_000);

  it('takes Nova out of the header when stopped mid-edit', async () => {
    const store = await freshStore('en');
    const { engine, done } = setup(store);
    const documentStep = SIM_SCRIPT.findIndex(
      (step) => step.kind === 'document'
    );
    engine.start();
    await playUntil(engine, documentStep);
    engine.clock.pause();
    await vi.waitFor(() => expect(engine.clock.pending('gap')).toBe(1));
    gatewayFrames.length = 0;
    expect(engine.step()).toBe(true);
    // Paused, the step holds in its first beat with Nova shown.
    await vi.waitFor(() =>
      expect(presenceFrames(DOCUMENT_ID).at(-1)).toContain(NOVA_USER_ID)
    );
    await engine.stop();
    const frames = presenceFrames(DOCUMENT_ID);
    expect(frames).toHaveLength(2);
    expect(frames.at(-1)).not.toContain(NOVA_USER_ID);
    expect(frames.at(-1)).toContain(store.session.userId);
    done();
  }, 180_000);

  it('answers only its own sessions', async () => {
    const store = await freshStore('de');
    const { done } = setup(store);
    const provider = aiProviders().find((entry) => entry.id === 'simulation');
    expect(provider).toBeDefined();
    const turn = { sessionId: 'someone-else' } as AiTurn;
    expect(provider?.answer(turn)).toBeUndefined();
    done();
    expect(aiProviders().some((entry) => entry.id === 'simulation')).toBe(
      false
    );
  });
});
