/**
 * Runs agent turns: asks the AI providers for beats (text, thoughts, tool
 * calls) and writes them into the session log as the ACP frames the
 * in-process runtime writes, paced like a real model (an opener within a few
 * hundred milliseconds, then words streaming). Stop, queueing, titles,
 * activity lines and list updates behave as the harness does.
 */
import { delay, detach, DEMO_FAST } from '../../../runtime/timing';
import { emitGateway } from '../../../runtime/ws/gateway';
import type { DemoStore } from '../../../store/store';
import { search } from '../search/engine';
import { readPrompt } from '../ai/mentions';
import { aiProviders, type AiTurn, type Beat } from '../ai/provider';
import {
  detectIntent,
  guideAnswer,
  SCRIPTED_PROVIDER,
  titleFor,
} from '../ai/scripted';
import { KV, type QueuedPrompt, type SessionRow } from '../shared/tables';
import {
  cancelFrame,
  type FrameDraft,
  type PromptBlock,
  promptFrame,
  resultFrame,
  textChunk,
  thoughtChunk,
  titleFrame,
  toolDone,
  toolFailed,
  toolInput,
  toolOutcome,
  toolStart,
  usageFrame,
} from './acp';
import {
  announceActivity,
  announceQueue,
  announceRenamed,
  appendFrames,
  getSession,
  logRows,
  patchSession,
} from './sessions';

const RUNNING = new Map<string, AbortController>();

export type PromptInput = {
  prompt: string;
  attachments?: { name: string; uri: string; mimeType?: string | null; size?: number | null }[];
  userId?: string;
  clientId?: string;
  /** `_meta` on the prompt frame (e.g. a routine run's context). */
  meta?: Record<string, unknown>;
  /** Runs once the turn has ended (routine runs, suggestion runs). */
  onDone?: (outcome: { stopReason: 'end_turn' | 'cancelled'; text: string }) => void;
};

export function isRunning(sessionId: string): boolean {
  return RUNNING.has(sessionId);
}

/** Splits Markdown into streaming chunks, keeping mention tags whole. */
export function chunkText(text: string, wordsPerChunk = 3): string[] {
  const tokens = text.match(/<m-[a-z-]+>.*?<\/m-[a-z-]+>|\s+|[^\s<]+|</gs) ?? [];
  const chunks: string[] = [];
  let current = '';
  let words = 0;
  for (const token of tokens) {
    current += token;
    if (!/^\s+$/.test(token)) words += 1;
    if (words >= wordsPerChunk && /\s$/.test(token) === false) {
      chunks.push(current);
      current = '';
      words = 0;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Beats as frames, with the pause after each frame (ms). */
export function beatsToFrames(
  acpSessionId: string,
  beats: readonly Beat[],
  toolIdPrefix: string
): { frame: FrameDraft; pause: number; activity?: string }[] {
  const out: { frame: FrameDraft; pause: number; activity?: string }[] = [];
  const toolIds: string[] = [];
  let toolIndex = 0;
  for (const beat of beats) {
    switch (beat.kind) {
      case 'thought':
        for (const chunk of chunkText(beat.text, 5)) {
          out.push({ frame: thoughtChunk(acpSessionId, chunk), pause: 70 });
        }
        break;
      case 'text':
        if (beat.raw) {
          out.push({ frame: textChunk(acpSessionId, beat.text), pause: 0 });
          break;
        }
        for (const chunk of chunkText(beat.text, 3)) {
          out.push({ frame: textChunk(acpSessionId, chunk), pause: 32 });
        }
        break;
      case 'tool': {
        toolIndex += 1;
        const id = `${toolIdPrefix}_${toolIndex}`;
        toolIds.push(id);
        out.push({ frame: toolStart(acpSessionId, id, beat.tool), pause: 60, activity: beat.activity });
        out.push({ frame: toolInput(acpSessionId, id, beat.tool, beat.input), pause: beat.ms ?? 600 });
        out.push({
          frame: beat.error
            ? toolFailed(acpSessionId, id, beat.tool, beat.error)
            : toolDone(acpSessionId, id, beat.tool, beat.output ?? {}),
          pause: 120,
        });
        break;
      }
      case 'toolOutcome': {
        const id = toolIds[beat.toolIndex];
        if (id) out.push({ frame: toolOutcome(acpSessionId, id, beat.output), pause: 0 });
        break;
      }
      case 'pause':
        if (out.length) out[out.length - 1]!.pause += beat.ms;
        break;
      case 'open':
        break;
    }
  }
  return out;
}

function historyOf(store: DemoStore, sessionId: string): AiTurn['history'] {
  const history: AiTurn['history'] = [];
  let answer = '';
  for (const row of logRows(store, sessionId)) {
    const content = row.content as {
      method?: string;
      params?: { prompt?: { type: string; text?: string }[]; update?: { sessionUpdate?: string; content?: { text?: string } } };
    };
    if (content.method === 'session/prompt') {
      if (answer) history.push({ role: 'assistant', text: answer });
      answer = '';
      const text = content.params?.prompt?.find((block) => block.type === 'text')?.text ?? '';
      history.push({ role: 'user', text: readPrompt(text).text });
    } else if (content.params?.update?.sessionUpdate === 'agent_message_chunk') {
      answer += content.params.update.content?.text ?? '';
    }
  }
  if (answer) history.push({ role: 'assistant', text: answer });
  return history;
}

export function buildTurn(
  store: DemoStore,
  session: SessionRow,
  prompt: string,
  viewerId: string,
  signal: AbortSignal,
  now = new Date()
): AiTurn {
  const { text, mentions } = readPrompt(prompt);
  return {
    sessionId: session.id,
    prompt,
    text,
    mentions,
    intent: detectIntent(text, mentions.some((mention) => mention.kind === 'document')),
    locale: store.locale,
    model: session.model,
    history: historyOf(store, session.id),
    store,
    viewerId,
    now,
    signal,
    retrieve: (query, limit = 8) => search(store, viewerId, { query, limit }),
  };
}

async function* asAsync(source: AsyncIterable<Beat> | Iterable<Beat>): AsyncGenerator<Beat> {
  yield* source;
}

/** The first provider's beats that start; the scripted answer otherwise. */
async function beatsFor(turn: AiTurn): Promise<{ first: Beat | undefined; rest: AsyncIterator<Beat> }> {
  for (const provider of aiProviders()) {
    try {
      const answer = await provider.answer(turn);
      if (!answer) continue;
      const iterator = asAsync(answer)[Symbol.asyncIterator]();
      const first = await iterator.next();
      if (first.done) continue;
      return { first: first.value, rest: iterator };
    } catch (error) {
      console.warn(`[demo] AI provider ${provider.id} failed; trying the next`, error);
    }
  }
  // An answer out of a guide's words needs the document first; the rest is at hand.
  const beats = (await guideAnswer(turn)) ?? (SCRIPTED_PROVIDER.answer(turn) as Beat[]);
  const iterator = asAsync(beats)[Symbol.asyncIterator]();
  const first = await iterator.next();
  return { first: first.done ? undefined : first.value, rest: iterator };
}

function promptBlocks(input: PromptInput): PromptBlock[] {
  return [
    { type: 'text', text: input.prompt },
    ...(input.attachments ?? []).map(
      (attachment): PromptBlock => ({
        type: 'resource_link',
        name: attachment.name,
        uri: attachment.uri,
        ...(attachment.mimeType ? { mimeType: attachment.mimeType } : {}),
        ...(attachment.size ? { size: attachment.size } : {}),
      })
    ),
  ];
}

/** Logs a person's prompt under their action id and runs the turn. */
export function startPrompt(store: DemoStore, sessionId: string, actionId: string, input: PromptInput): void {
  const session = getSession(store, sessionId);
  if (!session) return;
  appendFrames(store, sessionId, [
    promptFrame(session.acpSessionId, actionId, promptBlocks(input), input.userId, input.meta),
  ]);
  patchSession(store, sessionId, { turnState: 'running', updatedAt: new Date().toISOString() });
  detach(runTurn(store, sessionId, actionId, input), 'agent turn');
}

/** A prompt while a turn runs waits in the queue. */
export function enqueuePrompt(store: DemoStore, sessionId: string, entry: QueuedPrompt): void {
  const session = getSession(store, sessionId);
  if (!session) return;
  const next = patchSession(store, sessionId, { queue: [...session.queue, entry] }, false);
  if (next) announceQueue(next);
}

function dispatchQueue(store: DemoStore, sessionId: string): void {
  const session = getSession(store, sessionId);
  const [next, ...rest] = session?.queue ?? [];
  if (!session || !next) return;
  const updated = patchSession(store, sessionId, { queue: rest }, false);
  if (updated) announceQueue(updated);
  startPrompt(store, sessionId, next.actionId, {
    prompt: next.prompt,
    userId: next.actorUserId,
    clientId: next.clientId,
  });
}

/** Asks a running turn to stop; it ends with `cancelled`. */
export function stopTurn(store: DemoStore, sessionId: string): boolean {
  const session = getSession(store, sessionId);
  const running = RUNNING.get(sessionId);
  if (!session || !running) return false;
  appendFrames(store, sessionId, [cancelFrame(session.acpSessionId)]);
  running.abort();
  return true;
}

function addUsage(store: DemoStore, cents: number): void {
  const current = store.kv.get<number>(KV.usage) ?? 0;
  store.kv.set(KV.usage, current + cents);
}

function openCommand(session: SessionRow, clientId: string | undefined, path: string): void {
  if (!clientId) return;
  emitGateway({
    type: 'ui_command',
    data: JSON.stringify({
      commandId: crypto.randomUUID(),
      userId: session.ownerId,
      clientId,
      sessionId: session.id,
      agentName: 'Macro',
      kind: 'open',
      path,
      placement: 'beside-agent',
    }),
  });
}

async function runTurn(store: DemoStore, sessionId: string, actionId: string, input: PromptInput): Promise<void> {
  const controller = new AbortController();
  RUNNING.set(sessionId, controller);
  const session = getSession(store, sessionId);
  if (!session) {
    RUNNING.delete(sessionId);
    return;
  }
  const locale = store.locale;
  const turn = buildTurn(store, session, input.prompt, input.userId ?? session.ownerId, controller.signal);
  announceActivity(sessionId, locale === 'de' ? 'Denkt nach …' : 'Thinking …');
  let stopReason: 'end_turn' | 'cancelled' = 'end_turn';
  let outputWords = 0;
  let answer = '';

  try {
    await delay(260);
    const { first, rest } = await beatsFor(turn);
    let toolIndex = 0;
    const play = async (beat: Beat) => {
      if (beat.kind === 'open') {
        openCommand(session, input.clientId, beat.path);
        return;
      }
      if (beat.kind === 'tool') toolIndex += 1;
      const frames = beatsToFrames(session.acpSessionId, [beat], `tc_${actionId.slice(-8)}_${toolIndex}`);
      let batch: FrameDraft[] = [];
      for (const { frame, pause, activity } of frames) {
        if (controller.signal.aborted) return;
        if (activity) announceActivity(sessionId, activity);
        batch.push(frame);
        if (beat.kind === 'text') outputWords += 3;
        const text = (frame.content as { params?: { update?: { sessionUpdate?: string; content?: { text?: string } } } }).params?.update;
        if (text?.sessionUpdate === 'agent_message_chunk') answer += text.content?.text ?? '';
        // Flush in runs of a few frames, as the harness does.
        if (DEMO_FAST || pause >= 50 || batch.length >= 3) {
          appendFrames(store, sessionId, batch);
          batch = [];
          await delay(pause);
        }
      }
      if (batch.length) appendFrames(store, sessionId, batch);
    };
    if (first) await play(first);
    while (!controller.signal.aborted) {
      const next = await rest.next();
      if (next.done) break;
      await play(next.value);
    }
    if (controller.signal.aborted) stopReason = 'cancelled';
  } catch (error) {
    console.error('[demo] agent turn failed', error);
    appendFrames(store, sessionId, [
      textChunk(
        session.acpSessionId,
        locale === 'de'
          ? '\n\nEntschuldigung, dabei ist ein Fehler aufgetreten. Bitte versuchen Sie es noch einmal.'
          : '\n\nSorry, something went wrong there. Please try again.'
      ),
    ]);
  } finally {
    RUNNING.delete(sessionId);
  }

  const frames: FrameDraft[] = [
    usageFrame(session.acpSessionId, 3800 + outputWords * 4),
    resultFrame(actionId, stopReason, { inputTokens: 2100 + turn.history.length * 350, outputTokens: outputWords * 2 }),
  ];
  const current = getSession(store, sessionId);
  const title = !current?.named ? titleFor(turn.intent, turn.text, locale) : undefined;
  if (title) frames.push(titleFrame(session.acpSessionId, title));
  appendFrames(store, sessionId, frames);
  addUsage(store, 3);

  patchSession(store, sessionId, {
    turnState: 'idle',
    updatedAt: new Date().toISOString(),
    ...(title ? { name: title, named: true } : {}),
  });
  if (title) announceRenamed(sessionId, title);
  announceActivity(sessionId, null);
  try {
    input.onDone?.({ stopReason, text: answer });
  } catch (error) {
    console.error('[demo] turn completion hook failed', error);
  }
  dispatchQueue(store, sessionId);
}

/** Writes a seeded conversation's turns into its log, without pacing. */
export function materializeScript(store: DemoStore, session: SessionRow, viewerId: string): void {
  const script = session.script;
  if (!script) return;
  const controller = new AbortController();
  for (const [index, scripted] of script.turns.entries()) {
    const at = new Date(scripted.at);
    const actionId = deterministicActionId(session.id, index);
    appendFrames(
      store,
      session.id,
      [promptFrame(session.acpSessionId, actionId, [{ type: 'text', text: scripted.prompt }], session.source === 'USER' ? session.ownerId : undefined)],
      { at, quiet: true }
    );
    const turn = buildTurn(store, session, scripted.prompt, viewerId, controller.signal, at);
    if (scripted.intent) turn.intent = scripted.intent;
    const beats = SCRIPTED_PROVIDER.answer(turn) as Beat[];
    const frames = beatsToFrames(session.acpSessionId, beats, `tc_${index}`);
    let clock = at.getTime() + 900;
    for (const { frame, pause } of frames) {
      appendFrames(store, session.id, [frame], { at: new Date(clock), quiet: true });
      clock += Math.max(1, pause);
    }
    appendFrames(
      store,
      session.id,
      [
        usageFrame(session.acpSessionId, 4200 + index * 1800),
        resultFrame(actionId, 'end_turn', { inputTokens: 2400 + index * 900, outputTokens: 380 }),
        ...(index === 0 ? [titleFrame(session.acpSessionId, session.name)] : []),
      ],
      { at: new Date(clock + 50), quiet: true }
    );
  }
  store.table<SessionRow>('ai_agent_sessions').update(session.id, { script: null });
}

/** A stable UUID-shaped action id for a seeded prompt. */
function deterministicActionId(sessionId: string, index: number): string {
  const hex = sessionId.replace(/-/g, '');
  const suffix = (index + 1).toString(16).padStart(4, '0');
  const raw = `${hex.slice(0, 12)}7${hex.slice(13, 16)}8${hex.slice(17, 20)}${hex.slice(20, 28)}${suffix}`;
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20, 32)}`;
}
