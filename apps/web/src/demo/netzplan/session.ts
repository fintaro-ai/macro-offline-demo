/**
 * Opening snapshot files in the Netzplan: one file from the file input, or a
 * file handle from the browser's file picker (File System Access), which is
 * then read again every 5 s while the page is visible. Only a newer reading
 * from the watched file turns the live mark on (`sourceKind`). The files stay
 * in this tab's memory; nothing is sent or stored.
 *
 * Every open, discard and close starts a new generation: a pick or a read
 * that finishes after it is dropped, so a slow file never replaces what the
 * viewer chose since, and its failure says nothing.
 */
import { fireAndForget } from '@core/util/fireAndForget';
import {
  type NetworkMap,
  parseSnapshot,
  SNAPSHOT_LIMITS,
  SnapshotError,
  type SnapshotErrorReason,
} from './model';

/** How often a watched file is read again. */
export const POLL_MS = 5_000;

export type SnapshotFile = {
  size: number;
  lastModified: number;
  text(): Promise<string>;
};

export type SnapshotHandle = { getFile(): Promise<SnapshotFile> };

export type SessionState = {
  /** The opened snapshot; none shows the example. */
  map: NetworkMap | undefined;
  /** The watched file brought a newer reading. */
  watching: boolean;
  /** Why the last open failed, until the next one. */
  error: SnapshotErrorReason | undefined;
  /** When the state was last checked: the live mark's age is taken here. */
  checkedAt: number;
};

export type SnapshotSession = {
  /** Reads one file, which is not watched. */
  openFile(file: SnapshotFile): Promise<void>;
  /** Picks a file handle, reads it and watches it; a cancelled pick changes nothing. */
  openHandle(pick: () => Promise<SnapshotHandle | undefined>): Promise<void>;
  /** Back to the example: stops watching and forgets the file. */
  discard(): void;
  /** Takes the time again, so a stale reading loses its live mark. */
  touch(): void;
  /** Stops watching for good (the view closes). */
  dispose(): void;
};

/** A file of at most 250 KB, as a map. */
export async function readSnapshotFile(
  file: SnapshotFile,
  now: number
): Promise<NetworkMap> {
  if (file.size > SNAPSHOT_LIMITS.bytes) throw new SnapshotError('too-large');
  return parseSnapshot(await file.text(), now);
}

function reasonOf(error: unknown): SnapshotErrorReason {
  return error instanceof SnapshotError ? error.reason : 'unavailable';
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function createSnapshotSession(options: {
  onChange: (state: SessionState) => void;
  now?: () => number;
  /** Whether the page is hidden; a hidden page reads nothing. */
  hidden?: () => boolean;
}): SnapshotSession {
  const now = options.now ?? Date.now;
  const hidden = options.hidden ?? (() => document.hidden);
  let generation = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let state: SessionState = {
    map: undefined,
    watching: false,
    error: undefined,
    checkedAt: now(),
  };

  const update = (patch: Partial<SessionState>) => {
    state = { ...state, ...patch };
    options.onChange(state);
  };

  /** Ends the current generation: pending picks and reads no longer apply. */
  const stop = () => {
    generation += 1;
    clearInterval(timer);
    timer = undefined;
  };

  /** Reads `file` for generation `current`; false when it no longer applies. */
  const load = async (file: SnapshotFile, current: number) => {
    const map = await readSnapshotFile(file, now());
    if (current !== generation) return false;
    update({ map, error: undefined, checkedAt: now() });
    return true;
  };

  const fail = (error: unknown, current: number) => {
    if (current !== generation) return;
    stop();
    update({ watching: false, error: reasonOf(error), checkedAt: now() });
  };

  /**
   * Reads the handle again every `POLL_MS`. A changed file replaces the map;
   * it is live only when its reading is newer than the one before.
   */
  const watch = (
    handle: SnapshotHandle,
    current: number,
    lastModified: number
  ) => {
    let modified = lastModified;
    let busy = false;
    const poll = async () => {
      if (busy || hidden() || current !== generation) return;
      busy = true;
      try {
        const next = await handle.getFile();
        if (current !== generation) return;
        if (next.lastModified !== modified) {
          const previous = state.map?.observedAt;
          if (!(await load(next, current))) return;
          const latest = state.map?.observedAt;
          const newer =
            previous !== undefined &&
            latest !== undefined &&
            Date.parse(latest) > Date.parse(previous);
          modified = next.lastModified;
          update({ watching: newer });
        }
        update({ checkedAt: now() });
      } catch (error) {
        fail(error, current);
      } finally {
        busy = false;
      }
    };
    timer = setInterval(
      () => fireAndForget(poll(), 'demo-netzplan-poll'),
      POLL_MS
    );
  };

  return {
    async openFile(file) {
      stop();
      const current = generation;
      update({ watching: false });
      try {
        await load(file, current);
      } catch (error) {
        fail(error, current);
      }
    },

    async openHandle(pick) {
      let current = generation;
      let handle: SnapshotHandle | undefined;
      try {
        handle = await pick();
      } catch (error) {
        if (!isAbort(error)) fail(error, current);
        return;
      }
      // Closed, discarded or opened another file while the picker was up.
      if (!handle || current !== generation) return;

      stop();
      current = generation;
      update({ watching: false });
      try {
        const file = await handle.getFile();
        if (current !== generation) return;
        if (!(await load(file, current))) return;
        watch(handle, current, file.lastModified);
      } catch (error) {
        fail(error, current);
      }
    },

    discard() {
      stop();
      update({ map: undefined, watching: false, error: undefined });
    },

    touch() {
      update({ checkedAt: now() });
    },

    dispose() {
      stop();
    },
  };
}
