/**
 * The "Find me leads" scenes as one composite editor adapter of kind `email`.
 *
 * A scene cannot span surfaces (the agent session, Mail, a database), so this
 * adapter drives all of them through adapter-defined op kinds (`lead-*`, see
 * `lead-hunt/types.ts`) and the standard typed-text ops with the targets
 * `subject:<n>` and `body:<n>`. It writes nothing itself: the session pane,
 * the mail drafts and the Leads database each have their own writer
 * (`lead-hunt/*`), reached through `LeadHuntDeps`, so this module is tested
 * against fakes and the page only loads the real ones through `wire.ts`.
 *
 * Dispatch: a file with the lead-hunt id (`leadHuntIds.file`) takes the
 * lead-hunt path; every other file, and every op while no lead-hunt run is
 * active that is not ours, goes to the `base` adapter (a generic email adapter
 * of another track), or throws when there is none.
 *
 * State is derived from what happened, never from the agent count: an op for a
 * lead nobody found, a draft nobody opened or a row whose lead has no base row
 * is a silent no-op, so with fewer agents the sets are simply smaller.
 */
import { match } from 'ts-pattern';
import { leadHuntIds } from '../../lead-hunt/ids';
import {
  closingMessage,
  createLeadHuntState,
  type LeadHuntDeps,
  type LeadHuntState,
  leadOf,
} from '../../lead-hunt/state';
import type { LeadOp, LeadSurface } from '../../lead-hunt/types';
import {
  type AdapterEnv,
  type AgentSpec,
  type EditOp,
  type EditorAdapter,
  isDeleteOp,
  isInsertOp,
  type LiveFileRef,
  type PresencePosition,
  pickText,
} from '../types';

type EmailField = 'subject' | 'body';

/** The typed-text target of a lead's draft: `subject:3`, `body:3`. */
const FIELD_TARGET = /^(subject|body):(\d+)$/;
/** The presence target of a lead's Drafts row: `draft:3`. */
const ROW_TARGET = /^draft:(\d+)$/;

/** Everything one run holds; dropped by `finish` and `reset`. */
type Run = {
  deps: LeadHuntDeps;
  state: LeadHuntState;
  env: AdapterEnv;
  /** Drafts created and not yet finished or finished (by lead). */
  opened: Set<number>;
  /** Leads whose draft the writer failed on: no further mail ops for them. */
  skipped: Set<number>;
  databaseCreated: boolean;
  closed: boolean;
  /** Agents whose box is shown now, so `finish` can take them down. */
  shown: Set<string>;
  /** Surface changes run one after the other, so two agents never race the route. */
  surfaceQueue: Promise<void>;
  /** The surface last asked for; undefined before the first `open`. */
  requested: LeadSurface | undefined;
  /** Resolves of waits for the drafts to be finished. */
  idleWaiters: Set<() => void>;
  ended: boolean;
};

export type LeadHuntAdapterOptions = {
  /** The writers and surfaces; loaded from `lead-hunt/wire.ts` when left out. */
  deps?: LeadHuntDeps | (() => LeadHuntDeps | Promise<LeadHuntDeps>);
};

type WireModule = {
  createLeadHuntDeps: () => LeadHuntDeps | Promise<LeadHuntDeps>;
};

/**
 * `lead-hunt/wire.ts` builds the real writers. It is found by glob, not
 * imported by name, so this module and its tests load without it, and the
 * plain page carries none of it until a lead-hunt scene starts.
 */
const WIRE_MODULES = import.meta.glob<WireModule>('../../lead-hunt/wire.ts');

async function loadWiredDeps(): Promise<LeadHuntDeps> {
  const load = Object.values(WIRE_MODULES)[0];
  if (!load) {
    throw new Error('lead-hunt: lead-hunt/wire.ts is missing');
  }
  const wire = await load();
  return wire.createLeadHuntDeps();
}

function isLeadOp(op: EditOp): op is LeadOp {
  return typeof op.kind === 'string' && op.kind.startsWith('lead-');
}

function fieldTarget(
  op: EditOp
): { field: EmailField; lead: number } | undefined {
  if (!isInsertOp(op) && !isDeleteOp(op)) return undefined;
  const found = FIELD_TARGET.exec(op.target);
  if (!found) return undefined;
  return { field: found[1] as EmailField, lead: Number(found[2]) };
}

class LeadHuntAdapter implements EditorAdapter {
  readonly kind = 'email' as const;
  private run: Run | undefined;
  private deps: LeadHuntDeps | undefined;

  constructor(
    private readonly base: EditorAdapter | undefined,
    private readonly options: LeadHuntAdapterOptions
  ) {}

  private async depsOf(): Promise<LeadHuntDeps> {
    if (this.deps) return this.deps;
    const given = this.options.deps;
    const deps =
      typeof given === 'function'
        ? await given()
        : (given ?? (await loadWiredDeps()));
    this.deps = deps;
    return deps;
  }

  private baseFor(what: string): EditorAdapter {
    if (!this.base) {
      throw new Error(`lead-hunt adapter: no base adapter for ${what}`);
    }
    return this.base;
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    if (file.id !== leadHuntIds.file) {
      return this.baseFor(`file ${file.id}`).prepare(file, env);
    }
    const deps = await this.depsOf();
    // A second prepare (replay, stop and start) begins from nothing.
    this.dropRun();
    this.purge(deps);

    const state = createLeadHuntState({
      profile: deps.profile(),
      touch: env.touch,
      locale: env.locale,
    });
    await deps.session.start(state);
    if (env.signal.aborted) {
      // Stopped while the session was being made: leave nothing behind.
      deps.session.purge();
      return;
    }
    this.run = {
      deps,
      state,
      env,
      opened: new Set(),
      skipped: new Set(),
      databaseCreated: false,
      closed: false,
      shown: new Set(),
      surfaceQueue: Promise.resolve(),
      requested: undefined,
      idleWaiters: new Set(),
      ended: false,
    };
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    if (file.id !== leadHuntIds.file) {
      return this.baseFor(`file ${file.id}`).open(file, env);
    }
    const run = this.run;
    if (!run) return;
    await this.show(run, 'session', env);
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    const run = this.run;
    const ours = run && (isLeadOp(op) || fieldTarget(op) !== undefined);
    if (!run || !ours) {
      if (isLeadOp(op)) return; // a late op of a run that is over
      return this.baseFor(`op ${op.kind}`).apply(op, agent, env);
    }
    if (run.ended) return;

    if (isLeadOp(op)) {
      await this.applyLead(run, op, agent, env);
      return;
    }
    this.applyTyped(run, op);
  }

  private async applyLead(
    run: Run,
    op: LeadOp,
    agent: AgentSpec,
    env: AdapterEnv
  ): Promise<void> {
    const { state, deps } = run;
    const locale = state.locale;
    await match(op)
      .with({ kind: 'lead-show' }, async ({ surface }) => {
        // The database never appears under a draft that is half written.
        if (surface === 'database') await this.untilDraftsSettled(run, env);
        if (run.ended) return;
        await this.show(run, surface, env);
      })
      .with({ kind: 'lead-note' }, ({ text }) => {
        deps.session.note(pickText(text, locale), agent.name);
      })
      .with({ kind: 'lead-found' }, ({ lead: n }) => {
        const lead = leadOf(state, n);
        if (!lead || state.found.has(n)) return;
        state.found.add(n);
        deps.session.note(
          pickText(state.profile.foundNote(lead), locale),
          agent.name
        );
      })
      .with({ kind: 'lead-score' }, ({ lead: n }) => {
        const lead = leadOf(state, n);
        if (!lead || !state.found.has(n)) return;
        deps.session.note(
          pickText(state.profile.scoredNote(lead), locale),
          agent.name
        );
      })
      .with({ kind: 'lead-draft-open' }, ({ lead: n }) => {
        const lead = leadOf(state, n);
        if (!lead || !state.found.has(n) || run.opened.has(n)) return;
        run.opened.add(n);
        this.guardMail(run, n, () =>
          deps.email.open(lead, deps.viewerFirstName())
        );
      })
      .with({ kind: 'lead-draft-done' }, ({ lead: n }) => {
        if (!run.opened.has(n) || state.drafted.has(n)) return;
        this.guardMail(run, n, () => deps.email.done(n));
        state.drafted.add(n);
        this.releaseIdleWaiters(run);
      })
      .with({ kind: 'lead-db-create' }, async () => {
        if (run.databaseCreated) return;
        await this.untilDraftsSettled(run, env);
        if (run.ended || run.databaseCreated) return;
        run.databaseCreated = true;
        deps.database.create(state);
      })
      .with({ kind: 'lead-db-row' }, ({ lead: n, phase }) => {
        const lead = leadOf(state, n);
        if (!lead || !state.found.has(n) || !run.databaseCreated) return;
        if (phase === 'rest' && !state.rowsBase.has(n)) return;
        if (phase === 'base' && state.rowsBase.has(n)) return;
        deps.database.row(state, lead, phase);
        if (phase === 'base') state.rowsBase.add(n);
      })
      .with({ kind: 'lead-close' }, async () => {
        if (run.closed) return;
        run.closed = true;
        // Where the surfaces are shown one at a time the visitor must be
        // looking at the session while the message streams.
        if (deps.surfaces.showsOneSurface(this.targetOf(state))) {
          await this.show(run, 'session', env);
        }
        if (run.ended) return;
        await deps.session.close(closingMessage(state));
      })
      .exhaustive();
  }

  /** Typed text: appended to or taken off the end of a draft's field. */
  private applyTyped(run: Run, op: EditOp): void {
    const target = fieldTarget(op);
    if (!target || !run.opened.has(target.lead)) return;
    if (run.state.drafted.has(target.lead)) return;
    const { field, lead } = target;
    if (isInsertOp(op)) {
      this.guardMail(run, lead, () =>
        run.deps.email.insert(lead, field, op.text)
      );
    } else if (isDeleteOp(op)) {
      this.guardMail(run, lead, () =>
        run.deps.email.remove(lead, field, op.count)
      );
    }
  }

  /**
   * Runs a mail write. A writer that throws (the visitor sent or discarded the
   * draft) leaves only that lead out of the run, logged once.
   */
  private guardMail(run: Run, lead: number, write: () => void): void {
    if (run.skipped.has(lead)) return;
    try {
      write();
    } catch (cause) {
      run.skipped.add(lead);
      if (run.deps.onSkip) run.deps.onSkip(lead, cause);
      else console.warn(`[demo] lead-hunt: draft ${lead} left out`, cause);
    }
  }

  private targetOf(state: LeadHuntState) {
    return {
      touch: state.touch,
      sessionId: state.sessionId,
      databaseId: state.databaseId,
    };
  }

  /** Shows a surface once; a second request for the one already asked for does nothing. */
  private show(run: Run, surface: LeadSurface, env: AdapterEnv): Promise<void> {
    if (run.requested === surface) {
      // Still wait for an earlier change to this surface that is in flight.
      return run.surfaceQueue;
    }
    run.requested = surface;
    run.state.surface = surface;
    const next = run.surfaceQueue.then(async () => {
      if (run.ended) return;
      await run.deps.surfaces.show(surface, this.targetOf(run.state), {
        signal: env.signal,
      });
    });
    run.surfaceQueue = next;
    return next;
  }

  /** Whether a draft is open that its writer has not finished. */
  private typing(run: Run): boolean {
    for (const n of run.opened) {
      if (!run.state.drafted.has(n) && !run.skipped.has(n)) return true;
    }
    return false;
  }

  private releaseIdleWaiters(run: Run): void {
    if (this.typing(run)) return;
    for (const release of [...run.idleWaiters]) release();
  }

  /**
   * Waits until no writer is still typing, so the database never appears
   * under a draft that is half written. At once when nobody types (fewer
   * agents, or the timeline's own wait was long enough).
   */
  private untilDraftsSettled(run: Run, env: AdapterEnv): Promise<void> {
    if (!this.typing(run)) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const release = () => {
        run.idleWaiters.delete(release);
        env.signal.removeEventListener('abort', release);
        resolve();
      };
      run.idleWaiters.add(release);
      env.signal.addEventListener('abort', release, { once: true });
    });
  }

  presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): void | Promise<void> {
    const run = this.run;
    if (!run) {
      return this.baseFor('presence').presence(agent, position, env);
    }
    const row = position ? ROW_TARGET.exec(position.target) : null;
    const lead = row ? Number(row[1]) : undefined;
    if (lead === undefined || !run.opened.has(lead) || run.ended) {
      run.shown.delete(agent.id);
      env.overlay.place(agent.id, undefined);
      return;
    }
    run.shown.add(agent.id);
    // The row is looked up each time the overlay draws, so the box follows the
    // list as it scrolls and appears as soon as the row renders.
    env.overlay.place(agent.id, {
      kind: 'box',
      rects: () => {
        const rect = run.deps.surfaces.draftRowRect(lead);
        return rect ? [rect] : [];
      },
    });
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    if (file.id !== leadHuntIds.file) {
      return this.baseFor(`file ${file.id}`).reset(file, env);
    }
    const deps = this.run?.deps ?? (await this.depsOf());
    this.dropRun(env);
    this.purge(deps);
  }

  finish(file: LiveFileRef, env: AdapterEnv): void | Promise<void> {
    if (file.id !== leadHuntIds.file) {
      return this.baseFor(`file ${file.id}`).finish(file, env);
    }
    const run = this.run;
    if (!run) return;
    // Drafts, session and database stay for the visitor to open (spec Q10);
    // the next prepare or reset removes them.
    run.deps.email.flushAll();
    this.dropRun(env);
  }

  /** Ends the run object: frees waiters, takes the boxes down. */
  private dropRun(env?: AdapterEnv): void {
    const run = this.run;
    if (!run) return;
    this.run = undefined;
    run.ended = true;
    for (const id of run.shown) (env ?? run.env).overlay.place(id, undefined);
    run.shown.clear();
    for (const release of [...run.idleWaiters]) release();
  }

  private purge(deps: LeadHuntDeps): void {
    deps.email.purge();
    deps.database.purge();
    deps.session.purge();
  }
}

/**
 * The adapter of the lead-hunt scenes. `base` is the generic email adapter of
 * another track, if there is one: files that are not ours go to it.
 */
export function createLeadHuntAdapter(
  base?: EditorAdapter,
  options: LeadHuntAdapterOptions = {}
): EditorAdapter {
  return new LeadHuntAdapter(base, options);
}
