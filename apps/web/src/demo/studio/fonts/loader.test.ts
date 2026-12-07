import type { Span } from '@macro-inc/observability';
import { describe, expect, it } from 'vitest';
import {
  createFontLoader,
  type FontBackend,
  facesFor,
  type LoadableFont,
} from './loader';

type Pending = {
  id: string;
  signal: AbortSignal;
  resolve: (bytes: number) => void;
  reject: (error: Error) => void;
};

/** A backend whose loads stay pending until the test settles them. */
function fakeBackend() {
  const pending: Pending[] = [];
  const started: string[] = [];
  const added: string[] = [];
  const touched: string[] = [];
  const evictListeners: Array<(family: string, weight: string) => void> = [];
  const spans: Array<{ name: string; attrs: Record<string, unknown> }> = [];
  let clock = 0;
  const wait = (id: string, signal: AbortSignal) =>
    new Promise<number>((resolve, reject) => {
      started.push(id);
      const entry = { id, signal, resolve, reject };
      pending.push(entry);
      signal.addEventListener(
        'abort',
        () => {
          pending.splice(pending.indexOf(entry), 1);
          reject(new Error('aborted'));
        },
        { once: true }
      );
    });
  const backend: FontBackend = {
    loadRegistered: (family, weight, signal) =>
      wait(`${family}|${weight}`, signal),
    fetchFile: async (url, signal) => {
      const bytes = await wait(url, signal);
      return new ArrayBuffer(bytes);
    },
    addFace: async (family, _data, weight) => {
      added.push(`${family}|${weight}`);
    },
    touchFace: (family, weight) => {
      touched.push(`${family}|${weight}`);
    },
    onFaceEvicted: (listener) => {
      evictListeners.push(listener);
    },
    now: () => clock,
    span: (name) => {
      const record = { name, attrs: {} as Record<string, unknown> };
      spans.push(record);
      const span = {
        setAttr: (key: string, value: unknown) => {
          record.attrs[key] = value;
          return span;
        },
        error: () => span,
        end: () => undefined,
      };
      return span as unknown as Span;
    },
  };
  const settle = (id: string, bytes = 100) => {
    const index = pending.findIndex((entry) => entry.id === id);
    const entry = pending.splice(index, 1)[0];
    if (!entry) throw new Error(`nothing pending for ${id}`);
    entry.resolve(bytes);
  };
  const fail = (id: string) => {
    const index = pending.findIndex((entry) => entry.id === id);
    const entry = pending.splice(index, 1)[0];
    entry?.reject(new Error('network'));
  };
  return {
    backend,
    pending,
    started,
    added,
    touched,
    evict: (family: string, weight: string) => {
      for (const listener of evictListeners) listener(family, weight);
    },
    spans,
    settle,
    fail,
    tick: (ms: number) => {
      clock += ms;
    },
  };
}

const flush = async () => {
  for (let index = 0; index < 5; index++) await Promise.resolve();
};

function bundled(id: string): LoadableFont {
  return {
    key: `bundled:${id}`,
    cssFamily: id,
    source: 'bundled',
    faces: [
      { weight: '400', bytes: 1000 },
      { weight: '700', bytes: 1200 },
    ],
  };
}

function catalog(id: string): LoadableFont {
  return {
    key: `catalog:${id}`,
    cssFamily: id,
    source: 'catalog',
    faces: [
      { weight: '400', url: `https://cdn/${id}-400.woff2` },
      { weight: '700', url: `https://cdn/${id}-700.woff2` },
    ],
  };
}

describe('facesFor', () => {
  it('loads only the regular face for a sample', () => {
    expect(facesFor(bundled('a'), 'sample').map((f) => f.weight)).toEqual([
      '400',
    ]);
    expect(facesFor(bundled('a'), 'preview')).toHaveLength(2);
  });
});

describe('createFontLoader', () => {
  it('loads a bundled family and answers later requests from memory', async () => {
    const fake = fakeBackend();
    const loader = createFontLoader(fake.backend);
    const font = bundled('Lora');
    const loading = loader.load(font, 'preview');
    await flush();
    fake.tick(25);
    fake.settle('Lora|400');
    fake.settle('Lora|700');
    const result = await loading;
    expect(result._unsafeUnwrap()).toEqual({
      bytes: 2200,
      ms: 25,
      cached: false,
    });
    expect(loader.isLoaded(font, 'preview')).toBe(true);
    const again = await loader.load(font, 'preview');
    expect(again._unsafeUnwrap().cached).toBe(true);
    expect(fake.started).toHaveLength(2);
  });

  it('fetches and adds catalog faces, recording the span', async () => {
    const fake = fakeBackend();
    const loader = createFontLoader(fake.backend);
    const loading = loader.load(catalog('Abel'), 'commit');
    await flush();
    fake.settle('https://cdn/Abel-400.woff2', 300);
    fake.settle('https://cdn/Abel-700.woff2', 500);
    const result = await loading;
    expect(result._unsafeUnwrap().bytes).toBe(800);
    expect(fake.added).toEqual(['Abel|400', 'Abel|700']);
    expect(fake.spans).toEqual([
      {
        name: 'studio.font.load',
        attrs: {
          'font.family': 'Abel',
          'font.source': 'catalog',
          'font.purpose': 'commit',
          'font.faces': 2,
          'font.outcome': 'loaded',
          'font.bytes': 800,
          'font.duration_ms': 0,
        },
      },
    ]);
  });

  it('runs at most `concurrency` faces at once', async () => {
    const fake = fakeBackend();
    const loader = createFontLoader(fake.backend, { concurrency: 2 });
    for (const id of ['A', 'B', 'C', 'D']) {
      fireLoad(loader.load(bundled(id), 'sample'));
    }
    await flush();
    expect(fake.started).toEqual(['A|400', 'B|400']);
    fake.settle('A|400');
    await flush();
    expect(fake.started).toEqual(['A|400', 'B|400', 'C|400']);
  });

  it('lets a preview jump the queue of samples', async () => {
    const fake = fakeBackend();
    const loader = createFontLoader(fake.backend, { concurrency: 1 });
    fireLoad(loader.load(bundled('A'), 'sample'));
    fireLoad(loader.load(bundled('B'), 'sample'));
    fireLoad(loader.load(bundled('C'), 'preview'));
    await flush();
    fake.settle('A|400');
    await flush();
    expect(fake.started[1]).toBe('C|400');
  });

  it('drops a queued face whose only request aborts before it starts', async () => {
    const fake = fakeBackend();
    const loader = createFontLoader(fake.backend, { concurrency: 1 });
    fireLoad(loader.load(bundled('A'), 'sample'));
    const controller = new AbortController();
    const queued = loader.load(bundled('B'), 'sample', controller.signal);
    await flush();
    controller.abort();
    expect((await queued)._unsafeUnwrapErr()).toEqual({ kind: 'aborted' });
    fake.settle('A|400');
    await flush();
    expect(fake.started).toEqual(['A|400']);
  });

  it('aborts a running fetch nobody waits for, and starts afresh later', async () => {
    const fake = fakeBackend();
    const loader = createFontLoader(fake.backend);
    const font = catalog('Abel');
    const controller = new AbortController();
    const first = loader.load(font, 'sample', controller.signal);
    await flush();
    const running = fake.pending[0];
    controller.abort();
    expect((await first)._unsafeUnwrapErr()).toEqual({ kind: 'aborted' });
    expect(running?.signal.aborted).toBe(true);
    expect(fake.pending).toHaveLength(0);

    const second = loader.load(font, 'sample');
    await flush();
    fake.settle('https://cdn/Abel-400.woff2');
    expect((await second).isOk()).toBe(true);
  });

  it('keeps a shared face running while another request still waits', async () => {
    const fake = fakeBackend();
    const loader = createFontLoader(fake.backend);
    const font = bundled('Lora');
    const controller = new AbortController();
    const leaving = loader.load(font, 'sample', controller.signal);
    const staying = loader.load(font, 'sample');
    await flush();
    controller.abort();
    expect((await leaving).isErr()).toBe(true);
    expect(fake.pending[0]?.signal.aborted).toBe(false);
    fake.settle('Lora|400');
    expect((await staying).isOk()).toBe(true);
    expect(fake.started).toHaveLength(1);
  });

  it('reports a failed face as failed and loads it again on the next request', async () => {
    const fake = fakeBackend();
    const loader = createFontLoader(fake.backend);
    const font = bundled('Lora');
    const first = loader.load(font, 'sample');
    await flush();
    fake.fail('Lora|400');
    expect((await first)._unsafeUnwrapErr()).toEqual({
      kind: 'failed',
      reason: 'network',
    });
    expect(fake.spans[0]?.attrs['font.outcome']).toBe('failed');
    const second = loader.load(font, 'sample');
    await flush();
    fake.settle('Lora|400');
    expect((await second).isOk()).toBe(true);
  });
});

/** Starts a load the test does not await. */
function fireLoad(promise: Promise<unknown>): void {
  promise.catch(() => undefined);
}

describe('evicted catalog faces', () => {
  it('touches a cached catalog face and loads an evicted one again', async () => {
    const fake = fakeBackend();
    const loader = createFontLoader(fake.backend);
    const font = catalog('Abel');
    const first = loader.load(font, 'sample');
    await flush();
    fake.settle('https://cdn/Abel-400.woff2');
    await first;
    expect(loader.isLoaded(font, 'sample')).toBe(true);

    await loader.load(font, 'sample');
    expect(fake.touched).toEqual(['Abel|400']);
    const preview = loader.load(font, 'preview');
    await flush();
    expect(fake.touched).toEqual(['Abel|400', 'Abel|400']);
    fake.settle('https://cdn/Abel-700.woff2');
    await preview;

    fake.evict('Abel', '400');
    expect(loader.isLoaded(font, 'sample')).toBe(false);
    expect(loader.isLoaded(font, 'preview')).toBe(false);
    const again = loader.load(font, 'sample');
    await flush();
    expect(
      fake.started.filter((id) => id.endsWith('Abel-400.woff2'))
    ).toHaveLength(2);
    fake.settle('https://cdn/Abel-400.woff2');
    expect((await again).isOk()).toBe(true);
  });
});
