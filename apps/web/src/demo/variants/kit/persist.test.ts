import { describe, expect, it } from 'vitest';
import { createKitStore } from './persist';

type Saved = { n: number };

const memory = (entries: [string, string][] = []) => {
  const values = new Map(entries);
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
};

const store = createKitStore<Saved>({
  key: 'kit',
  legacyKeys: ['kit-old'],
  validate: (data) => {
    const n = (data as { n?: unknown } | null)?.n;
    return { n: typeof n === 'number' ? n : 0 };
  },
  fresh: () => ({ n: -1 }),
});

describe('createKitStore', () => {
  it('round-trips a state and makes a stored one safe', () => {
    const storage = memory();
    store.save(storage, { n: 3 });
    expect(store.load(storage)).toEqual({ n: 3 });
    storage.values.set('kit', JSON.stringify({ n: 'x' }));
    expect(store.load(storage)).toEqual({ n: 0 });
  });

  it('reads a legacy key once and drops it on the next save', () => {
    const storage = memory([['kit-old', JSON.stringify({ n: 7 })]]);
    expect(store.load(storage)).toEqual({ n: 7 });
    store.save(storage, { n: 8 });
    expect(storage.values.has('kit-old')).toBe(false);
    expect(store.load(storage)).toEqual({ n: 8 });
  });

  it('falls back to fresh for nothing, broken JSON and blocked storage', () => {
    expect(store.load(undefined)).toEqual({ n: -1 });
    expect(store.load(memory())).toEqual({ n: -1 });
    expect(store.load(memory([['kit', '{']]))).toEqual({ n: -1 });
    const blocked = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(store.load(blocked)).toEqual({ n: -1 });
    expect(() => store.save(blocked, { n: 1 })).not.toThrow();
  });
});
