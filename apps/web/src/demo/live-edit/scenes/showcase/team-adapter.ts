/**
 * The agent team as one composite editor adapter of kind `team`.
 *
 * A scene has one kind and one file, but the team works in five files of
 * different kinds at once. This adapter keeps one editor adapter per part
 * (`team-parts.ts`: two Markdown notes, a spreadsheet, an HTML page and a Mail
 * draft), prepares them all, and hands each agent's steps to the adapter of
 * the agent's own file (`partOfAgent`). The editors write into the demo's own
 * backend whether or not their file is on screen, so all five agents work
 * while the visitor looks at one; opening another file shows what it already
 * holds and what is still being written.
 *
 * - Only one file is on screen at a time, so an agent's cursor is drawn only
 *   while its own file is (`isShown`); a cursor looked up in another editor
 *   would land in the wrong place.
 * - Only the offer text is required. A part that cannot be prepared, or fails
 *   while it plays, is marked unavailable on the board and its agent's steps
 *   are skipped; the others carry on.
 * - `open` shows the offer text and puts the board on the page. The board's
 *   Open buttons go through the controller (`team-control.ts`), which opens a
 *   part's file with the part's own adapter, so a text file's editor adopts
 *   what the visitor types there.
 */
import type {
  AdapterEnv,
  AgentSpec,
  EditOp,
  EditorAdapter,
  LiveFileRef,
  PresenceOverlay,
  PresencePosition,
} from '../../types';
import {
  createTeamController,
  setTeamController,
  type TeamControllerHandle,
} from './team-control';
import {
  partOfAgent,
  primaryPart,
  TASK_BLOCKS,
  TASK_TICK_PARTS,
  TEAM_PARTS,
  type TeamPart,
  type TeamPartId,
} from './team-parts';

export type TeamDeps = {
  /** The editor adapter that plays this part's file; a fresh one per part. */
  makePartAdapter(part: TeamPart): Promise<EditorAdapter>;
  /** Whether the part's file is on screen now. */
  isShown(part: TeamPart, env: AdapterEnv): boolean;
  /** Puts the board on the page, once however often it is asked; returns what takes it off. */
  mountBoard?(): void | (() => void) | Promise<void | (() => void)>;
  /** Tells the page a file could not be opened. */
  onOpenFailed?(part: TeamPart): void;
  /**
   * Resolves once the agent who writes `part` is done (at once when it
   * already is, or does not play), and a moment later when it had to wait.
   * Rejects or resolves early when `signal` aborts. The task list's ticks
   * wait on it, so a task is only ticked off when its file really is done.
   */
  whenDone?(part: TeamPart, signal: AbortSignal): Promise<void>;
};

/**
 * The file a tick of the task list waits for, if the op is one: a `check` in
 * the list's open section names the item (`seed:2#1`) in the order of
 * `TASK_TICK_PARTS`.
 */
export function tickWaitsFor(op: EditOp): TeamPartId | undefined {
  if (op.kind !== 'check') return undefined;
  const target = String(op.target);
  const prefix = `${TASK_BLOCKS.open}#`;
  if (!target.startsWith(prefix)) return undefined;
  const item = Number(target.slice(prefix.length));
  return Number.isInteger(item) ? TASK_TICK_PARTS[item] : undefined;
}

type Entry = {
  part: TeamPart;
  adapter: EditorAdapter | undefined;
  available: boolean;
};

/** An overlay that draws a part's cursors only while the part's file is on screen. */
export function gatedOverlay(
  base: PresenceOverlay,
  shown: () => boolean
): PresenceOverlay {
  return {
    place(agentId, anchor) {
      if (!anchor) {
        base.place(agentId, undefined);
        return;
      }
      base.place(agentId, {
        kind: anchor.kind,
        rects: () => (shown() ? anchor.rects() : []),
      });
    },
  };
}

class TeamAdapter implements EditorAdapter {
  readonly kind = 'team' as const;
  private entries = new Map<TeamPartId, Entry>();
  private controller: TeamControllerHandle | undefined;
  private env: AdapterEnv | undefined;
  private openAbort: AbortController | undefined;
  private unmountBoard: (() => void) | undefined;

  constructor(private readonly deps: TeamDeps) {}

  private entry(part: TeamPart): Entry {
    let found = this.entries.get(part.id);
    if (!found) {
      found = { part, adapter: undefined, available: true };
      this.entries.set(part.id, found);
    }
    return found;
  }

  /** The part's adapter, made on first use. */
  private async adapterOf(entry: Entry): Promise<EditorAdapter> {
    entry.adapter ??= await this.deps.makePartAdapter(entry.part);
    return entry.adapter;
  }

  private envFor(entry: Entry, env: AdapterEnv): AdapterEnv {
    return {
      ...env,
      overlay: gatedOverlay(env.overlay, () =>
        this.deps.isShown(entry.part, env)
      ),
    };
  }

  /** Marks an optional part unavailable after a failure; a required one throws on. */
  private lose(entry: Entry, cause: unknown): void {
    if (!entry.part.optional) throw cause;
    entry.available = false;
    this.controller?.setStatus(entry.part.id, 'unavailable');
    console.warn(`[demo] agent team: ${entry.part.id} is unavailable`, cause);
  }

  async prepare(_file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.env = env;
    this.controller = createTeamController((id) => this.openPart(id));
    for (const part of TEAM_PARTS) {
      const entry = this.entry(part);
      entry.available = true;
      try {
        const adapter = await this.adapterOf(entry);
        await adapter.prepare(part.file, this.envFor(entry, env));
      } catch (cause) {
        this.lose(entry, cause);
      }
    }
    setTeamController(this.controller);
  }

  async open(_file: LiveFileRef, env: AdapterEnv): Promise<void> {
    const entry = this.entry(primaryPart());
    const adapter = await this.adapterOf(entry);
    await adapter.open(entry.part.file, this.envFor(entry, env));
    await this.mountBoard();
  }

  private async mountBoard(): Promise<void> {
    if (!this.deps.mountBoard) return;
    try {
      // Mounting is idempotent: a second run finds the board already there.
      const unmount = await this.deps.mountBoard();
      if (unmount) this.unmountBoard = unmount;
    } catch (cause) {
      // The run is the demo; its board is a help to follow it.
      console.warn('[demo] agent team: the board could not be shown', cause);
    }
  }

  /** The board's Open: the part's own adapter shows its file. */
  private async openPart(id: TeamPartId): Promise<boolean> {
    const entry = this.entries.get(id);
    const env = this.env;
    if (!entry?.adapter || !entry.available || !env) return false;
    // The latest Open wins: an earlier one still waiting for its editor ends.
    this.openAbort?.abort();
    const abort = new AbortController();
    this.openAbort = abort;
    try {
      await entry.adapter.open(entry.part.file, {
        ...this.envFor(entry, env),
        signal: abort.signal,
      });
      return true;
    } catch {
      if (!abort.signal.aborted) this.deps.onOpenFailed?.(entry.part);
      return false;
    }
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    const part = partOfAgent(agent.id);
    const entry = part ? this.entries.get(part.id) : undefined;
    if (!entry?.adapter || !entry.available) return;
    try {
      if (!(await this.waitForTickTarget(op, entry.part, env))) return;
      await entry.adapter.apply(op, agent, this.envFor(entry, env));
    } catch (cause) {
      this.lose(entry, cause);
    }
  }

  /**
   * A tick of the task list waits until the agent whose file it ticks off is
   * done. Returns false when the run ended while it waited.
   */
  private async waitForTickTarget(
    op: EditOp,
    part: TeamPart,
    env: AdapterEnv
  ): Promise<boolean> {
    if (part.id !== 'tasks' || !this.deps.whenDone) return true;
    const waitsFor = tickWaitsFor(op);
    const other = waitsFor ? this.entries.get(waitsFor)?.part : undefined;
    if (!other) return true;
    await this.deps.whenDone(other, env.signal);
    return !env.signal.aborted;
  }

  async presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): Promise<void> {
    const part = partOfAgent(agent.id);
    const entry = part ? this.entries.get(part.id) : undefined;
    if (!entry?.adapter || !entry.available) return;
    try {
      await entry.adapter.presence(agent, position, this.envFor(entry, env));
    } catch (cause) {
      this.lose(entry, cause);
    }
  }

  async reset(_file: LiveFileRef, env: AdapterEnv): Promise<void> {
    for (const part of TEAM_PARTS) {
      const entry = this.entry(part);
      try {
        const adapter = await this.adapterOf(entry);
        await adapter.reset(part.file, this.envFor(entry, env));
      } catch (cause) {
        this.lose(entry, cause);
      }
    }
    this.takeBoardDown();
  }

  async finish(_file: LiveFileRef, env: AdapterEnv): Promise<void> {
    for (const entry of this.entries.values()) {
      if (!entry.adapter || !entry.available) continue;
      try {
        await entry.adapter.finish(entry.part.file, this.envFor(entry, env));
      } catch (cause) {
        console.warn(
          `[demo] agent team: finishing ${entry.part.id} failed`,
          cause
        );
      }
    }
  }

  private takeBoardDown(): void {
    this.openAbort?.abort();
    this.unmountBoard?.();
    this.unmountBoard = undefined;
    setTeamController(undefined);
  }
}

/** The one adapter of the `team` kind. */
export function createTeamAdapter(deps: TeamDeps): EditorAdapter {
  return new TeamAdapter(deps);
}
