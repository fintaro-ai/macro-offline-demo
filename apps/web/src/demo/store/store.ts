import { updateDemoMeta } from './meta';
import { type DemoPersistence, openDemoPersistence } from './persistence';
import { createTable, type DemoTable } from './table';
import { shiftTimestamps, TIME_SHIFT_THRESHOLD_MS } from './time-shift';
import type {
  DemoChange,
  DemoLocale,
  DemoRow,
  DemoSession,
  DemoWorld,
} from './types';

const SAVE_DEBOUNCE_MS = 300;

/** Runs on every world load, after seeding and the time shift. */
export type DemoLoadHook = (store: DemoStore) => void;

export type DemoStoreLoadOptions = {
  locale: DemoLocale;
  persistence?: DemoPersistence;
  /** Bumped when seeds change: an older saved world is reseeded. */
  version: number;
  seed: (locale: DemoLocale, now: Date) => DemoWorld;
  /** The cast the world is made of; a pack other than the default has its own saved world. */
  worldPack?: string;
  /** The session the meta carried over (from the other locale or a start). */
  session?: DemoSession;
  hooks: readonly DemoLoadHook[];
};

const DEFAULT_PACK_ID = 'alpenblick';

/**
 * The default cast keeps the original key, so worlds saved before packs
 * existed are found again; another pack saves beside it.
 */
export function worldKey(locale: DemoLocale, pack?: string): string {
  return pack && pack !== DEFAULT_PACK_ID
    ? `v1:${locale}:${pack}`
    : `v1:${locale}`;
}

/**
 * The demo's state: one world per locale, persisted (IndexedDB, else
 * localStorage, else memory), with change events. Handlers reach it as
 * `ctx.store` after the router has awaited `ready`.
 */
export class DemoStore {
  readonly ready: Promise<void>;
  persistenceKind: DemoPersistence['kind'] | 'loading' = 'loading';

  private resolveReady: () => void = () => {};
  private rejectReady: (error: unknown) => void = () => {};
  private loaded: DemoWorld | undefined;
  private packId: string | undefined;
  private persistence: DemoPersistence | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private saving: Promise<void> = Promise.resolve();
  private saveHolds = 0;
  private readonly listeners = new Set<(change: DemoChange) => void>();
  private readonly tables = new Map<string, DemoTable<DemoRow>>();

  constructor(readonly locale: DemoLocale) {
    this.ready = new Promise<void>((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });
  }

  /** Rejects `ready` when the demo could not load (it never resolves otherwise). */
  fail(error: unknown): void {
    if (!this.loaded) this.rejectReady(error);
  }

  /** The loaded world. Only valid after `ready`. */
  get world(): DemoWorld {
    if (!this.loaded) throw new Error('[demo] store used before ready');
    return this.loaded;
  }

  get session(): DemoSession {
    return this.world.session;
  }

  setSession(session: DemoSession): void {
    this.world.session = session;
    updateDemoMeta({ session });
    this.changed({ table: 'session', op: 'update', id: 'session' });
  }

  table<T extends DemoRow>(name: string): DemoTable<T> {
    let table = this.tables.get(name);
    if (!table) {
      table = createTable<DemoRow>(this.world, name, (change) =>
        this.changed(change)
      );
      this.tables.set(name, table);
    }
    // Each table name has one row type, chosen by its owning domain.
    return table as unknown as DemoTable<T>;
  }

  readonly kv = {
    get: <T>(key: string): T | undefined => this.world.kv[key] as T | undefined,
    set: (key: string, value: unknown): void => {
      this.world.kv[key] = value;
      this.changed({ table: 'kv', op: 'update', id: key });
    },
    delete: (key: string): void => {
      if (!(key in this.world.kv)) return;
      delete this.world.kv[key];
      this.changed({ table: 'kv', op: 'remove', id: key });
    },
  };

  /** Listens to every write; returns the unsubscribe function. */
  on(listener: (change: DemoChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Keeps what is written from now on out of the saved world until the
   * returned function runs: a reload meanwhile opens the world as it was.
   */
  holdSaves(): () => void {
    this.saveHolds += 1;
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      this.saveHolds -= 1;
      this.scheduleSave();
    };
  }

  /** Saves now instead of after the debounce; resolves once written. */
  async flush(): Promise<void> {
    if (this.saveTimer !== undefined) {
      clearTimeout(this.saveTimer);
      this.saveTimer = undefined;
      this.saving = this.write();
    }
    await this.saving;
  }

  async load(options: DemoStoreLoadOptions): Promise<void> {
    try {
      this.persistence = options.persistence ?? (await openDemoPersistence());
      this.persistenceKind = this.persistence.kind;

      const now = new Date();
      this.packId = options.worldPack;
      const saved = await this.persistence.read(
        worldKey(options.locale, options.worldPack)
      );
      const fresh = !saved || saved.version !== options.version;
      const world = fresh ? options.seed(options.locale, now) : saved;

      if (!fresh) {
        const age = now.getTime() - Date.parse(world.seededAt);
        if (age > TIME_SHIFT_THRESHOLD_MS) {
          shiftTimestamps(world.tables, age);
          shiftTimestamps(world.kv, age);
          world.seededAt = now.toISOString();
        }
      }

      if (options.session) world.session = options.session;
      this.loaded = world;

      for (const hook of options.hooks) hook(this);
      if (fresh) this.scheduleSave();
      this.resolveReady();
    } catch (error) {
      console.error('[demo] store failed to load', error);
      this.rejectReady(error);
    }
  }

  private changed(change: DemoChange): void {
    for (const listener of this.listeners) {
      try {
        listener(change);
      } catch (error) {
        console.error('[demo] store listener failed', error);
      }
    }
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (this.saveTimer !== undefined) clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (this.saveHolds > 0) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = undefined;
      this.saving = this.write();
    }, SAVE_DEBOUNCE_MS);
  }

  private async write(): Promise<void> {
    const persistence = this.persistence;
    const world = this.loaded;
    if (!persistence || !world) return;
    await this.saving.catch(() => undefined);
    try {
      await persistence.write(worldKey(world.locale, this.packId), world);
    } catch (error) {
      console.error('[demo] could not save the demo world', error);
    }
  }
}
