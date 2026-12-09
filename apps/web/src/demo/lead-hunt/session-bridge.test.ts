/**
 * The lead-hunt session bridge over a real (empty) demo store: the frames the
 * Agents view folds, the held turn, replay and the provider's scope.
 *
 *   cd apps/web && bun run test -- src/demo/lead-hunt/session-bridge
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getSession,
  logRows,
} from '../handlers/ai-agents-routines-search/agents/sessions';
import {
  type AiTurn,
  aiProviders,
} from '../handlers/ai-agents-routines-search/ai/provider';
import { DEMO_VIEWER } from '../seed/world';
import { setDemoStore } from '../store/current';
import { DemoStore } from '../store/store';
import { leadHuntIds } from './ids';
import { LEAD_HUNT_PROVIDER_ID } from './provider';
import {
  createSessionBridge,
  type SessionBridge,
  type SessionStartState,
  streamDeltas,
} from './session-bridge';

// Pacing is not under test: beats and frames follow each other at once.
vi.mock('../runtime/timing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../runtime/timing')>();
  return { ...actual, DEMO_FAST: true, delay: () => Promise.resolve() };
});

const STATE: SessionStartState = {
  locale: 'de',
  sessionId: leadHuntIds.session,
  profile: {
    prompt: { de: 'Finde mir Leads', en: 'Find me leads' },
    intro: {
      de: 'Ich teile die Suche auf mehrere Agenten auf.',
      en: 'I split the search across several agents.',
    },
    sessionName: { de: 'Leads finden', en: 'Find leads' },
  },
};

const CLOSING =
  'Fertig: 3 Leads in der Datenbank [Leads](#/database/abc) bereit.';

type Content = {
  method?: string;
  id?: string;
  result?: { stopReason?: string };
  params?: {
    prompt?: { type: string; text?: string }[];
    update?: { sessionUpdate?: string; content?: { text?: string } };
  };
};

function contents(store: DemoStore, sessionId = STATE.sessionId): Content[] {
  return logRows(store, sessionId).map((row) => row.content as Content);
}

function promptTexts(store: DemoStore): string[] {
  return contents(store)
    .filter((content) => content.method === 'session/prompt')
    .map((content) => content.params?.prompt?.[0]?.text ?? '');
}

function answerText(store: DemoStore): string {
  return contents(store)
    .filter(
      (content) =>
        content.params?.update?.sessionUpdate === 'agent_message_chunk'
    )
    .map((content) => content.params?.update?.content?.text ?? '')
    .join('');
}

function count(store: DemoStore, method: string): number {
  return contents(store).filter((content) => content.method === method).length;
}

let store: DemoStore;
let bridge: SessionBridge;

beforeEach(async () => {
  store = new DemoStore('de');
  await store.load({
    locale: 'de',
    version: 1,
    seed: () => ({
      version: 1,
      locale: 'de',
      seededAt: new Date().toISOString(),
      session: { signedIn: true, userId: DEMO_VIEWER.userId },
      tables: {},
      kv: {},
    }),
    hooks: [],
  });
  setDemoStore(store);
  bridge = createSessionBridge();
});

afterEach(() => {
  bridge.purge();
});

describe('the lead-hunt session bridge', () => {
  it('starts a running session with the visitor prompt and the intro', async () => {
    await bridge.start(STATE);

    await vi.waitFor(() =>
      expect(answerText(store)).toContain(STATE.profile.intro.de)
    );
    expect(promptTexts(store)).toEqual(['Finde mir Leads']);
    const session = getSession(store, STATE.sessionId);
    expect(session?.name).toBe('Leads finden');
    expect(session?.ownerId).toBe(DEMO_VIEWER.userId);
    // The held turn is still open.
    expect(session?.turnState).toBe('running');
    const prompt = logRows(store, STATE.sessionId).find(
      (row) => (row.content as Content).method === 'session/prompt'
    );
    expect(prompt?.userId).toBe(DEMO_VIEWER.userId);
  });

  it('writes notes in order after the intro, one paragraph each', async () => {
    await bridge.start(STATE);
    bridge.note('Talgrund Haustechnik, Salzburg', 'Mara');
    bridge.note('Eignung 88/100: passt', 'Ines');

    await vi.waitFor(() =>
      expect(answerText(store)).toContain('Eignung 88/100')
    );
    const text = answerText(store);
    expect(text.indexOf(STATE.profile.intro.de)).toBeLessThan(
      text.indexOf('**Mara:** Talgrund Haustechnik, Salzburg')
    );
    expect(text.indexOf('Talgrund')).toBeLessThan(text.indexOf('Ines'));
    expect(text).toContain('\n\n**Ines:** Eignung 88/100: passt');
    expect(getSession(store, STATE.sessionId)?.turnState).toBe('running');
  });

  it('closes with the link text and settles the turn once', async () => {
    await bridge.start(STATE);
    bridge.note('Pongauer Elektro, St. Johann im Pongau', 'Mara');
    await bridge.close(CLOSING);

    expect(answerText(store)).toContain(CLOSING);
    expect(answerText(store).endsWith(CLOSING)).toBe(true);
    const session = getSession(store, STATE.sessionId);
    expect(session?.turnState).toBe('idle');
    expect(session?.name).toBe('Leads finden');
    const results = contents(store).filter(
      (content) => content.result?.stopReason
    );
    expect(results.map((content) => content.result?.stopReason)).toEqual([
      'end_turn',
    ]);
    // Notes after the end are dropped.
    bridge.note('zu spät', 'Mara');
    await Promise.resolve();
    expect(answerText(store)).not.toContain('zu spät');
  });

  it('keeps one prompt and one handshake after a second start', async () => {
    await bridge.start(STATE);
    bridge.note('Talgrund Haustechnik, Salzburg', 'Mara');
    await bridge.close(CLOSING);

    await bridge.start(STATE);
    await vi.waitFor(() =>
      expect(answerText(store)).toContain(STATE.profile.intro.de)
    );
    expect(promptTexts(store)).toEqual(['Finde mir Leads']);
    expect(count(store, 'initialize')).toBe(1);
    expect(answerText(store)).not.toContain('Talgrund');
    expect(getSession(store, STATE.sessionId)?.turnState).toBe('running');
  });

  it('starts clean after a run that stopped mid-turn', async () => {
    await bridge.start(STATE);
    bridge.note('Talgrund Haustechnik, Salzburg', 'Mara');
    await vi.waitFor(() => expect(answerText(store)).toContain('Talgrund'));

    await bridge.start(STATE);
    await vi.waitFor(() =>
      expect(answerText(store)).toContain(STATE.profile.intro.de)
    );
    await bridge.close(CLOSING);

    expect(promptTexts(store)).toEqual(['Finde mir Leads']);
    expect(count(store, 'initialize')).toBe(1);
    expect(count(store, 'session/cancel')).toBe(0);
    const results = contents(store).filter(
      (content) => content.result?.stopReason
    );
    expect(results.map((content) => content.result?.stopReason)).toEqual([
      'end_turn',
    ]);
    expect(answerText(store)).not.toContain('Talgrund');
  });

  it('purge removes the session, its log and the provider', async () => {
    await bridge.start(STATE);
    expect(aiProviders().some((p) => p.id === LEAD_HUNT_PROVIDER_ID)).toBe(
      true
    );

    bridge.purge();

    await vi.waitFor(() => {
      expect(getSession(store, STATE.sessionId)).toBeUndefined();
      expect(logRows(store, STATE.sessionId)).toEqual([]);
    });
    expect(aiProviders().some((p) => p.id === LEAD_HUNT_PROVIDER_ID)).toBe(
      false
    );
    // A purge before any start, and a second one, are harmless.
    bridge.purge();
    bridge.purge();
  });

  it('answers only its own session', async () => {
    await bridge.start(STATE);
    const provider = aiProviders().find(
      (entry) => entry.id === LEAD_HUNT_PROVIDER_ID
    );
    const turn = (sessionId: string) =>
      ({ sessionId, signal: new AbortController().signal }) as AiTurn;

    expect(provider?.answer(turn('another-session'))).toBeUndefined();
    expect(provider?.answer(turn(STATE.sessionId))).toBeDefined();
  });

  it('streams the closing text in whole Markdown links', () => {
    const deltas = streamDeltas(CLOSING, 3);

    expect(deltas.join('')).toBe(CLOSING);
    expect(
      deltas.some((delta) => delta.includes('[Leads](#/database/abc)'))
    ).toBe(true);
    expect(
      deltas.every((delta) => !delta.includes('[') || delta.includes(')'))
    ).toBe(true);
  });
});
