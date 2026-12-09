/**
 * The agent session of the lead-hunt scene, in the real Agents view: the
 * visitor's own prompt bubble, one assistant line per finding and the closing
 * message with the link to the database.
 *
 * How it works: `start` creates the session (`createSession`), registers the
 * held-turn provider (`provider.ts`) and sends the visitor's prompt through
 * `startPrompt`, so the turn runs as any real one. The turn stays open while
 * the scene's ops push notes into its queue; `close` streams the closing text
 * and lets the turn settle. Everything is written through the harness the app
 * already reads, so there is no request and no second code path.
 *
 * Decisions (spikes S3 and S6 of the spec):
 * - S3: a queue-fed turn works with the runner (see `provider.ts`). Notes are
 *   plain text lines, one paragraph each, and the closing text is streamed as
 *   `raw` deltas (a few words every `CLOSING_DELTA_MS`, fixed, not following the
 *   live-edit speed control).
 * - The live one-line activity ("Mara: ...") goes through `announceActivity`
 *   directly, not through a tool beat: a tool beat would add a tool row to the
 *   transcript for every note.
 * - S6 (Subagent cards) was not tried; notes stay plain text.
 * - No `agent_session_settled` inbox notification is written: the visitor
 *   watches the session, and a notification would be one more thing to purge.
 */

import { createSession } from '../handlers/ai-agents-routines-search/agents/harness';
import {
  startPrompt,
  stopTurn,
} from '../handlers/ai-agents-routines-search/agents/runner';
import {
  announceActivity,
  announceUpdated,
  getSession,
  logsTable,
  sessionsTable,
} from '../handlers/ai-agents-routines-search/agents/sessions';
import { viewerOfStore } from '../handlers/ai-agents-routines-search/shared/tables';
import type { LiveText } from '../live-edit/types';
import { getDemoStore } from '../store/current';
import { ids } from '../store/ids';
import type { DemoStore } from '../store/store';
import { leadHuntIds } from './ids';
import { HeldQueue, registerHeldTurnProvider } from './provider';
import type { LeadProfile } from './types';

/** What `start` needs of the scene state; `LeadHuntState` satisfies it. */
export type SessionStartState = {
  profile: Pick<LeadProfile, 'prompt' | 'intro' | 'sessionName'>;
  locale: 'de' | 'en';
  sessionId: string;
};

export interface SessionBridge {
  /** Purges, creates the session, the visitor's prompt and the held turn. */
  start(state: SessionStartState): Promise<void>;
  /** One assistant line and the live activity line. */
  note(text: string, agentName?: string): void;
  /** Streams the closing text and settles the turn. */
  close(text: string): Promise<void>;
  /** Removes the session row and its log; the next `start` begins fresh. */
  purge(): void;
}

/** The opening thought of the turn (the intro itself comes from the profile). */
const THOUGHT: LiveText = {
  de: 'Die Suche lässt sich gut aufteilen: Recherche, Anschreiben und Datenbank.',
  en: 'The search splits well: research, outreach and the database.',
};

/** Pause between streamed words of the closing message. */
const CLOSING_DELTA_MS = 70;
const CLOSING_WORDS_PER_DELTA = 3;

const PROMPT_ACTION_ID = ids.uuid('live-edit:lead-hunt:prompt');

type Run = {
  store: DemoStore;
  sessionId: string;
  queue: HeldQueue;
  offProvider: () => void;
  /** Resolves once the runner has written the turn's closing frames. */
  settled: Promise<void>;
};

/**
 * Splits text into streaming deltas of a few words. A Markdown link stays in
 * one piece, so a half-written link never shows while the message streams.
 */
export function streamDeltas(text: string, wordsPerDelta: number): string[] {
  const tokens = text.match(/\[[^\]]*\]\([^)\s]*\)|\s+|[^\s[]+|\[/g) ?? [];
  const deltas: string[] = [];
  let current = '';
  let words = 0;
  for (const token of tokens) {
    current += token;
    if (!/^\s+$/.test(token)) words += 1;
    if (words >= wordsPerDelta && !/\s$/.test(token)) {
      deltas.push(current);
      current = '';
      words = 0;
    }
  }
  if (current) deltas.push(current);
  return deltas;
}

function removeRows(store: DemoStore, sessionId: string): void {
  const hadSession = sessionsTable(store).remove(sessionId);
  const hadLog = logsTable(store).remove(sessionId);
  if (hadSession || hadLog) announceUpdated(sessionId);
}

/** Waits for the earlier removals and the run's turn, then removes its rows. */
async function removeWhenSettled(
  earlier: Promise<void>,
  run: Run
): Promise<void> {
  await earlier;
  await run.settled;
  removeRows(run.store, run.sessionId);
}

export function createSessionBridge(): SessionBridge {
  let run: Run | undefined;
  /** Removal of the rows of runs that were purged while their turn was open. */
  let lingering: Promise<void> = Promise.resolve();

  function purge(): void {
    const store = getDemoStore();
    const current = run;
    run = undefined;
    if (current) {
      // Stop first (it needs the row), then end the queue so the turn leaves
      // its wait, and drop the provider.
      stopTurn(store, current.sessionId);
      current.queue.end();
      current.offProvider();
      // The ending turn writes its closing frames after we removed the rows
      // below, which would bring the log back: remove them once it settled.
      lingering = removeWhenSettled(lingering, current);
    }
    removeRows(store, leadHuntIds.session);
    if (current && current.sessionId !== leadHuntIds.session) {
      removeRows(store, current.sessionId);
    }
  }

  async function start(state: SessionStartState): Promise<void> {
    purge();
    await lingering;
    const store = getDemoStore();
    // A session left by an earlier page load (a persisted store).
    removeRows(store, state.sessionId);

    const pick = (text: LiveText): string => text[state.locale];
    const queue = new HeldQueue();
    const offProvider = registerHeldTurnProvider({
      sessionId: state.sessionId,
      thought: pick(THOUGHT),
      intro: pick(state.profile.intro),
      queue,
    });
    let resolveSettled: () => void = () => undefined;
    const settled = new Promise<void>((resolve) => {
      resolveSettled = resolve;
    });
    run = { store, sessionId: state.sessionId, queue, offProvider, settled };

    const viewer = viewerOfStore(store);
    createSession(
      { store, locale: state.locale },
      {
        id: state.sessionId,
        ownerId: viewer,
        source: 'AGENT',
        visibility: 'LISTED',
        name: pick(state.profile.sessionName),
      }
    );
    startPrompt(store, state.sessionId, PROMPT_ACTION_ID, {
      prompt: pick(state.profile.prompt),
      userId: viewer,
      onDone: () => resolveSettled(),
    });
  }

  function note(text: string, agentName?: string): void {
    const current = run;
    if (!current || !getSession(current.store, current.sessionId)) return;
    const line = agentName ? `${agentName}: ${text}` : text;
    const pushed = current.queue.push({
      kind: 'beat',
      beat: {
        kind: 'text',
        text: agentName ? `\n\n**${agentName}:** ${text}` : `\n\n${text}`,
      },
    });
    if (pushed) announceActivity(current.sessionId, line);
  }

  async function close(text: string): Promise<void> {
    const current = run;
    if (!current) return;
    // The message starts a new paragraph after the last note.
    const deltas = streamDeltas(`\n\n${text}`, CLOSING_WORDS_PER_DELTA);
    for (const delta of deltas) {
      current.queue.push({
        kind: 'beat',
        beat: { kind: 'text', text: delta, raw: true },
      });
      current.queue.push({ kind: 'wait', ms: CLOSING_DELTA_MS });
    }
    current.queue.end();
    await current.settled;
  }

  return { start, note, close, purge };
}
