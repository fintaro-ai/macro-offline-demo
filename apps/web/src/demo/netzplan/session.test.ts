import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sourceKind } from './model';
import {
  createSnapshotSession,
  POLL_MS,
  type SessionState,
  type SnapshotFile,
} from './session';

/** Ten systems in a row of nine links, as a file would hold them. */
const SPECIMEN = {
  version: 1,
  title: 'Test',
  observedAt: '1970-01-01T00:00:00.000Z',
  nodes: Array.from({ length: 10 }, (_, index) => ({
    id: String(index),
    label: `Service ${index}`,
    group: 'Test',
    col: index % 4,
    row: Math.floor(index / 4),
    value: 1,
    max: 4,
    unit: 'Pods',
    state: 'warn',
  })),
  links: Array.from({ length: 9 }, (_, index) => [
    String(index),
    String(index + 1),
  ]),
};

const TEXT = JSON.stringify(SPECIMEN);

let clock = 0;
let states: SessionState[] = [];

function latest(): SessionState {
  const state = states.at(-1);
  if (!state) throw new Error('no state yet');
  return state;
}

function kind(): string {
  const state = latest();
  return state.map
    ? sourceKind(state.map, state.watching, state.checkedAt)
    : 'example';
}

function session() {
  return createSnapshotSession({
    onChange: (state) => states.push(state),
    now: () => clock,
    hidden: () => false,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  clock = 1_000;
  states = [];
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a snapshot session', () => {
  it('reads a file, never marks it live, and forgets it on discard', async () => {
    const netzplan = session();
    await netzplan.openFile({
      size: TEXT.length,
      lastModified: 1,
      text: async () => TEXT,
    });
    expect(latest().map?.title).toBe('Test');
    expect(latest().map?.links).toHaveLength(9);
    expect(kind()).toBe('snapshot');

    netzplan.discard();
    expect(latest().map).toBeUndefined();
    expect(latest().error).toBeUndefined();
  });

  it('says why a file did not open and keeps what was shown', async () => {
    const netzplan = session();
    await netzplan.openFile({
      size: TEXT.length,
      lastModified: 1,
      text: async () => TEXT,
    });
    await netzplan.openFile({
      size: 300_000,
      lastModified: 2,
      text: async () => TEXT,
    });
    expect(latest().error).toBe('too-large');
    expect(latest().map?.title).toBe('Test');

    await netzplan.openFile({
      size: 3,
      lastModified: 3,
      text: async () => '{x',
    });
    expect(latest().error).toBe('unreadable');

    await netzplan.openFile({
      size: 3,
      lastModified: 4,
      text: async () => '{}',
    });
    expect(latest().error).toBe('invalid');

    await netzplan.openFile({
      size: 3,
      lastModified: 5,
      text: async () => {
        throw new Error('gone');
      },
    });
    expect(latest().error).toBe('unavailable');
  });

  it('ignores a picked file once the Netzplan was discarded', async () => {
    const netzplan = session();
    let finish: (handle: { getFile(): Promise<SnapshotFile> }) => void = () =>
      undefined;
    const pending = netzplan.openHandle(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    netzplan.discard();
    const getFile = vi.fn(async (): Promise<SnapshotFile> => {
      throw new Error('obsolete');
    });
    finish({ getFile });
    await pending;
    expect(getFile).not.toHaveBeenCalled();
    expect(latest().error).toBeUndefined();
    expect(latest().map).toBeUndefined();
  });

  it('ignores a cancelled picker', async () => {
    const netzplan = session();
    await netzplan.openHandle(async () => {
      throw new DOMException('cancelled', 'AbortError');
    });
    expect(states).toHaveLength(0);
  });

  it('ignores a slow read that fails after a newer file opened', async () => {
    const netzplan = session();
    let fail: (error: Error) => void = () => undefined;
    const late = netzplan.openFile({
      size: 10,
      lastModified: 1,
      text: () =>
        new Promise<string>((_, reject) => {
          fail = reject;
        }),
    });
    const wide = structuredClone(SPECIMEN);
    wide.title = 'Wide';
    if (wide.nodes[0]) wide.nodes[0].col = 19;
    await netzplan.openFile({
      size: TEXT.length,
      lastModified: 2,
      text: async () => JSON.stringify(wide),
    });
    fail(new Error('obsolete'));
    await late;
    expect(latest().error).toBeUndefined();
    expect(latest().map?.title).toBe('Wide');
  });

  it('turns live only for a newer query reading and drops it when stale or imported', async () => {
    const netzplan = session();
    let updated = 1_000;
    let origin = 'kubectl-query';
    const handle = {
      getFile: async (): Promise<SnapshotFile> => {
        const text = JSON.stringify({
          ...SPECIMEN,
          observedAt: new Date(updated).toISOString(),
          source: origin,
        });
        return {
          size: text.length,
          lastModified: updated,
          text: async () => text,
        };
      },
    };
    await netzplan.openHandle(async () => handle);
    expect(kind()).toBe('snapshot');

    updated = 16_000;
    clock = 16_000;
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(kind()).toBe('live');

    clock = 46_000;
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(kind()).toBe('snapshot');

    updated = 47_000;
    clock = 47_000;
    origin = 'import';
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(kind()).toBe('import');

    netzplan.dispose();
    const count = states.length;
    updated = 60_000;
    await vi.advanceTimersByTimeAsync(POLL_MS * 2);
    expect(states).toHaveLength(count);
  });

  it('stops watching when the file turns unreadable', async () => {
    const netzplan = session();
    let broken = false;
    const handle = {
      getFile: async (): Promise<SnapshotFile> => {
        if (broken) throw new Error('moved');
        return { size: TEXT.length, lastModified: 1, text: async () => TEXT };
      },
    };
    await netzplan.openHandle(async () => handle);
    broken = true;
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(latest().error).toBe('unavailable');
    expect(latest().map?.title).toBe('Test');

    broken = false;
    const count = states.length;
    await vi.advanceTimersByTimeAsync(POLL_MS * 2);
    expect(states).toHaveLength(count);
  });
});
