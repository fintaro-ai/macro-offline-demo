/**
 * Plays the simulation script (`script.ts`) step by step on the clock
 * (`clock.ts`), through the owning domains' own write paths, so each change
 * reaches the original screens the way the backend would push it:
 *
 * - message: Nova types in her DM with the viewer, then `postMessage`
 *   stores the message, pushes it and files the notification;
 * - task: status and assignees through `setValue` (activity, list refresh);
 * - session: `createSession` and `startPrompt` run a seeded agent's turn,
 *   whose tool steps stream live (`provider.ts` paces them); when it ends,
 *   an `agent_session_settled` notification lands in the AGENT inbox row;
 * - document: Nova edits a Markdown document through its sync room
 *   (`document.ts`) while her presence shows in its header.
 *
 * Progress lives in the world (`store.kv`, `sim:progress`): a reload resumes
 * at the next step, a demo reset starts over. Every change is recorded, so
 * `reset()` takes the round back through the same paths and plays it again
 * under new ids (`run`).
 */

import { PROPERTY_OPTION_IDS } from '@property/constants';
import { match } from 'ts-pattern';
import { agentsTable } from '../handlers/ai-agents-routines-search/agents/bots';
import { createSession } from '../handlers/ai-agents-routines-search/agents/harness';
import {
  startPrompt,
  stopTurn,
} from '../handlers/ai-agents-routines-search/agents/runner';
import {
  getSession,
  patchSession,
} from '../handlers/ai-agents-routines-search/agents/sessions';
import {
  apiMessage,
  emitMessageEvent,
  postMessage,
} from '../handlers/channels-calls-notifications/messages';
import {
  commsTables,
  type NotificationRow,
} from '../handlers/channels-calls-notifications/model';
import {
  notify,
  setNotificationState,
} from '../handlers/channels-calls-notifications/notify';
import {
  emitPresence,
  presenceFor,
} from '../handlers/documents-editors/presence';
import { openRoom } from '../handlers/documents-editors/sync/rooms';
import { SYS } from '../handlers/tasks-projects-databases/model';
import {
  type PropertyValue,
  valueOf as propertyValueOf,
  referenceIds,
  setValue,
  V,
} from '../handlers/tasks-projects-databases/properties';
import { tasksTable } from '../handlers/tasks-projects-databases/tasks';
import { NOVA_IDS, NOVA_USER_ID } from '../seed/agent-teammates';
import { ids } from '../store/ids';
import type { DemoStore } from '../store/store';
import type { SimClock } from './clock';
import { appendMarkdown, removeBlocks } from './document';
import { SIM_SCRIPT, type SimStep } from './script';

export const SIM_PROGRESS_KEY = 'sim:progress';

/** A change the simulation made, with what it takes to undo it. */
export type SimRecord =
  | { kind: 'message'; id: string; channelId: string }
  | {
      kind: 'task';
      taskId: string;
      status: PropertyValue | null;
      assignees: PropertyValue | null;
    }
  | { kind: 'session'; id: string }
  | { kind: 'notification'; id: string }
  | { kind: 'document'; documentId: string; blockIds: string[] };

export type SimProgress = {
  /** Bumped by every reset, so a replay never reuses an id. */
  run: number;
  /** The next step's index. */
  cursor: number;
  records: SimRecord[];
};

export type SimStatus = {
  cursor: number;
  total: number;
  paused: boolean;
  speed: SimClock['speed'];
  /** A step is being played. */
  busy: boolean;
  done: boolean;
  /** The next step, while there is one. */
  next?: SimStep;
};

const EMPTY_PROGRESS: SimProgress = { run: 0, cursor: 0, records: [] };

/** Simulation sessions answered by the simulation provider (`provider.ts`). */
const SIM_SESSIONS = new Set<string>();

export function isSimulationSession(
  store: DemoStore,
  sessionId: string
): boolean {
  if (SIM_SESSIONS.has(sessionId)) return true;
  const progress = store.kv.get<SimProgress>(SIM_PROGRESS_KEY);
  return Boolean(
    progress?.records.some(
      (record) => record.kind === 'session' && record.id === sessionId
    )
  );
}

function text(store: DemoStore, value: Record<'de' | 'en', string>): string {
  return value[store.locale];
}

function statusValue(status: 'IN_PROGRESS' | 'COMPLETED'): PropertyValue {
  return V.select(PROPERTY_OPTION_IDS.STATUS[status]);
}

export class SimulationEngine {
  private generation = 0;
  private running: Promise<void> | undefined;
  private busy = false;
  private readonly listeners = new Set<() => void>();
  private readonly offClock: () => void;

  constructor(
    readonly store: DemoStore,
    readonly clock: SimClock,
    readonly script: readonly SimStep[] = SIM_SCRIPT
  ) {
    this.offClock = clock.onChange(() => this.changed());
  }

  progress(): SimProgress {
    return this.store.kv.get<SimProgress>(SIM_PROGRESS_KEY) ?? EMPTY_PROGRESS;
  }

  status(): SimStatus {
    const { cursor } = this.progress();
    return {
      cursor,
      total: this.script.length,
      paused: this.clock.paused,
      speed: this.clock.speed,
      busy: this.busy,
      done: cursor >= this.script.length,
      next: this.script[cursor],
    };
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Starts playing from the stored cursor; a running loop keeps going. */
  start(): void {
    if (this.running) return;
    this.settleInterruptedTurns();
    const generation = this.generation;
    this.running = this.loop(generation).finally(() => {
      if (this.generation === generation) this.running = undefined;
      this.changed();
    });
  }

  /** Stops playing; what was played stays. */
  async stop(): Promise<void> {
    this.generation += 1;
    this.clock.release();
    this.changed();
    const running = this.running;
    this.running = undefined;
    await running;
  }

  /** Ends the pause before the next step; true when one was waiting. */
  step(): boolean {
    return this.clock.step();
  }

  /** Takes back everything the round changed and plays it again. */
  async reset(): Promise<void> {
    await this.stop();
    const progress = this.progress();
    for (const record of [...progress.records].reverse()) {
      try {
        await this.undo(record);
      } catch (error) {
        console.error('[demo] simulation: undo failed', record.kind, error);
      }
    }
    this.save({ run: progress.run + 1, cursor: 0, records: [] });
    this.start();
  }

  dispose(): void {
    this.offClock();
    this.listeners.clear();
    this.generation += 1;
    this.clock.release();
  }

  /* ------------------------------------------------------------ loop */

  private async loop(generation: number): Promise<void> {
    while (generation === this.generation) {
      const step = this.script[this.progress().cursor];
      if (!step) return;
      this.changed();
      await this.clock.wait(step.gapMs, 'gap');
      if (generation !== this.generation) return;
      if (!(await this.signedIn(generation))) return;
      this.busy = true;
      this.changed();
      try {
        await this.play(step, generation);
      } catch (error) {
        console.error(`[demo] simulation step ${step.key} failed`, error);
      } finally {
        this.busy = false;
      }
      if (generation !== this.generation) return;
      const progress = this.progress();
      this.save({ ...progress, cursor: progress.cursor + 1 });
    }
  }

  /** Waits for a signed-in viewer; false when stopped meanwhile. */
  private async signedIn(generation: number): Promise<boolean> {
    const ready = () =>
      Boolean(this.store.session.signedIn && this.store.session.userId);
    while (!ready()) {
      await new Promise<void>((resolve) => {
        const off = this.store.on((change) => {
          if (change.table !== 'session') return;
          off();
          resolve();
        });
        const offStop = this.onChange(() => {
          if (generation === this.generation) return;
          offStop();
          off();
          resolve();
        });
      });
      if (generation !== this.generation) return false;
    }
    return true;
  }

  private viewer(): string {
    return this.store.session.userId ?? '';
  }

  private idFor(step: SimStep, part = ''): string {
    return ids.uuid(`sim:${this.progress().run}:${step.key}${part}`);
  }

  private record(entry: SimRecord): void {
    const progress = this.progress();
    this.save({ ...progress, records: [...progress.records, entry] });
  }

  private save(progress: SimProgress): void {
    this.store.kv.set(SIM_PROGRESS_KEY, progress);
    this.changed();
  }

  private changed(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch (error) {
        console.error('[demo] simulation listener failed', error);
      }
    }
  }

  /** A turn cut off by a reload never ends: mark it idle. */
  private settleInterruptedTurns(): void {
    for (const record of this.progress().records) {
      if (record.kind !== 'session') continue;
      const session = getSession(this.store, record.id);
      if (session?.turnState === 'running') {
        patchSession(this.store, record.id, { turnState: 'idle' });
      }
    }
  }

  /* ----------------------------------------------------------- steps */

  private async play(step: SimStep, generation: number): Promise<void> {
    await match(step)
      .with({ kind: 'message' }, (message) =>
        this.playMessage(message, generation)
      )
      .with({ kind: 'task' }, (task) => this.playTask(task))
      .with({ kind: 'session' }, (session) =>
        this.playSession(session, generation)
      )
      .with({ kind: 'document' }, (document) =>
        this.playDocument(document, generation)
      )
      .exhaustive();
  }

  private async playMessage(
    step: Extract<SimStep, { kind: 'message' }>,
    generation: number
  ): Promise<void> {
    const channelId = ids.uuid(NOVA_IDS.dm);
    if (!commsTables(this.store).channels.get(channelId)) return;
    const parent = { type: 'channel', id: channelId };
    const typing = (active: boolean) =>
      emitMessageEvent(parent, NOVA_USER_ID, {
        type: 'typing',
        active,
        thread_id: null,
        agent: null,
      });
    typing(true);
    await this.clock.wait(step.typingMs, 'beat');
    typing(false);
    if (generation !== this.generation) return;
    const row = postMessage(this.store, {
      id: this.idFor(step),
      parent,
      senderId: NOVA_USER_ID,
      content: text(this.store, step.text),
    });
    this.record({ kind: 'message', id: row.id, channelId });
  }

  private playTask(step: Extract<SimStep, { kind: 'task' }>): void {
    const taskId = ids.uuid(`tpd:task:${step.task}`);
    const task = tasksTable(this.store).get(taskId);
    if (!task || task.deletedAt) return;
    const status = propertyValueOf(this.store, taskId, SYS.STATUS);
    const assignees = propertyValueOf(this.store, taskId, SYS.ASSIGNEES);
    this.record({ kind: 'task', taskId, status, assignees });
    if (step.assign) {
      const current = referenceIds(assignees);
      if (!current.includes(NOVA_USER_ID)) {
        setValue(
          this.store,
          'DOCUMENT',
          taskId,
          SYS.ASSIGNEES,
          V.refs('USER', ...current, NOVA_USER_ID),
          NOVA_USER_ID
        );
      }
    }
    setValue(
      this.store,
      'DOCUMENT',
      taskId,
      SYS.STATUS,
      statusValue(step.status),
      NOVA_USER_ID
    );
  }

  private playSession(
    step: Extract<SimStep, { kind: 'session' }>,
    generation: number
  ): void {
    const botId = ids.uuid(`ai:agent:${step.agent}`);
    const agent = agentsTable(this.store).get(botId);
    const viewer = this.viewer();
    if (!agent || !viewer) return;
    const id = this.idFor(step);
    SIM_SESSIONS.add(id);
    createSession(
      { store: this.store, locale: this.store.locale },
      {
        id,
        ownerId: viewer,
        botId,
        source: 'AGENT',
        visibility: 'LISTED',
        origin: { origin: 'dispatched', by: NOVA_USER_ID },
      }
    );
    this.record({ kind: 'session', id });
    startPrompt(this.store, id, this.idFor(step, ':prompt'), {
      prompt: text(this.store, step.prompt),
      userId: NOVA_USER_ID,
      onDone: ({ stopReason, text: answer }) => {
        if (generation !== this.generation || stopReason !== 'end_turn') return;
        const session = getSession(this.store, id);
        if (!session || session.deletedAt) return;
        this.notifySettled(step, id, session.name, agent.bot.name, answer);
      },
    });
  }

  private notifySettled(
    step: SimStep,
    sessionId: string,
    sessionName: string,
    botName: string,
    answer: string
  ): void {
    const botId = getSession(this.store, sessionId)?.botId ?? '';
    const row = notify(this.store, {
      id: this.idFor(step, ':settled'),
      userId: this.viewer(),
      eventType: 'agent_session_settled',
      entityType: 'AGENT_SESSION',
      targetEntityType: 'AGENT_SESSION',
      entityId: sessionId,
      senderId: botId,
      metadata: {
        __typename: 'GraphqlAgentSessionSettledMetadata',
        session: {
          sessionId,
          sessionName,
          botId,
          botName,
          channelId: null,
          threadId: null,
          announcementMessageId: null,
        },
        turn: 1,
        actor: NOVA_USER_ID,
        stopReason: 'end_turn',
        turnStopReason: 'END_TURN',
        excerpt: answer.replace(/\s+/g, ' ').trim().slice(0, 240) || null,
      },
    });
    if (row) this.record({ kind: 'notification', id: row.id });
  }

  private async playDocument(
    step: Extract<SimStep, { kind: 'document' }>,
    generation: number
  ): Promise<void> {
    const documentId = ids.uuid(`doc:${step.document}`);
    // The header's usual set (viewer and colleagues), taken before Nova
    // edits: afterwards her blame would count her as a colleague.
    const room = await openRoom(documentId, this.store);
    if (generation !== this.generation) return;
    const present = presenceFor(documentId, room).filter(
      (userId) => userId !== NOVA_USER_ID
    );
    emitPresence(documentId, [...present, NOVA_USER_ID]);
    try {
      await this.clock.wait(1_500, 'beat');
      if (generation !== this.generation) return;
      const blockIds = await appendMarkdown(
        this.store,
        documentId,
        `sim:${this.progress().run}:${step.key}`,
        text(this.store, step.markdown),
        NOVA_USER_ID
      );
      if (blockIds) this.record({ kind: 'document', documentId, blockIds });
      await this.clock.wait(4_000, 'beat');
    } finally {
      // Also on a stop or Start over mid-step, so Nova never stays shown.
      emitPresence(documentId, present);
    }
  }

  /* ------------------------------------------------------------ undo */

  private async undo(record: SimRecord): Promise<void> {
    await match(record)
      .with({ kind: 'message' }, (message) => this.undoMessage(message))
      .with({ kind: 'task' }, (task) => {
        setValue(
          this.store,
          'DOCUMENT',
          task.taskId,
          SYS.STATUS,
          task.status,
          NOVA_USER_ID
        );
        setValue(
          this.store,
          'DOCUMENT',
          task.taskId,
          SYS.ASSIGNEES,
          task.assignees,
          NOVA_USER_ID
        );
      })
      .with({ kind: 'session' }, (session) => {
        SIM_SESSIONS.delete(session.id);
        stopTurn(this.store, session.id);
        patchSession(this.store, session.id, {
          deletedAt: new Date().toISOString(),
          turnState: 'idle',
        });
      })
      .with({ kind: 'notification' }, (notification) =>
        this.markNotificationsDone((row) => row.id === notification.id)
      )
      .with({ kind: 'document' }, (document) =>
        removeBlocks(
          this.store,
          document.documentId,
          document.blockIds,
          NOVA_USER_ID
        )
      )
      .exhaustive();
  }

  private undoMessage(record: Extract<SimRecord, { kind: 'message' }>): void {
    const messages = commsTables(this.store).messages;
    const row = messages.get(record.id);
    if (!row || row.deletedAt) return;
    const at = new Date().toISOString();
    const updated = messages.update(record.id, {
      deletedAt: at,
      updatedAt: at,
    });
    if (updated) {
      emitMessageEvent(
        { type: 'channel', id: record.channelId },
        NOVA_USER_ID,
        {
          type: 'message_deleted',
          message: apiMessage(updated),
        }
      );
    }
    this.markNotificationsDone(
      (notification) => notification.messageId === record.id
    );
  }

  /** Takes the simulation's notifications out of the inbox. */
  private markNotificationsDone(
    matches: (row: NotificationRow) => boolean
  ): void {
    const rows = commsTables(this.store).notifications.list(matches);
    if (rows.length) setNotificationState(this.store, rows, 'MARK_DONE');
  }
}
