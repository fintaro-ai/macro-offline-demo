/**
 * The visitor's own data around an example: back when it is left, whatever
 * was going on, and saved again from then on.
 *
 *   bunx vitest run --project demo src/demo/agent/show/practice/example.test.ts
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DemoStore } from '../../../store/store';
import type { DemoRows, DemoWorld } from '../../../store/types';
import type { AgentScene, CallContext } from '../../core/script';
import { showChapter } from '../chapter';
import type { Show, ShowAct } from '../define';
import { closeStage } from '../state';
import { createExample } from './example';

// The refresh reaches app modules; here nothing is on screen.
const told = vi.hoisted(() => vi.fn());
vi.mock('../../../variants/bridge-refresh', () => ({
  refreshAfterRewind: told,
}));
vi.mock('../../../variants/soup-patches', () => ({
  soupTypes: () => new Map(),
}));
vi.mock('../sidebars', () => ({ foldSidebars: () => () => undefined }));

type Note = { id: string; text: string };

const saved = vi.fn<(key: string, world: DemoWorld) => Promise<void>>(
  async () => undefined
);
let store: DemoStore;

const notes = () => store.table<Note>('notes');
const mine = () => notes().get('mine')?.text;
const write = (text: string) => {
  notes().upsert({ id: 'mine', text });
};

async function savesAgain(): Promise<boolean> {
  saved.mockClear();
  notes().upsert({ id: 'later', text: 'written after it' });
  await store.flush();
  return saved.mock.calls.length > 0;
}

beforeEach(async () => {
  store = new DemoStore('de');
  await store.load({
    locale: 'de',
    version: 1,
    hooks: [],
    persistence: {
      kind: 'memory',
      read: async () => undefined,
      write: saved,
    },
    seed: (locale, now) => ({
      version: 1,
      locale,
      seededAt: now.toISOString(),
      session: { signedIn: true, userId: null },
      tables: { notes: { mine: { id: 'mine', text: 'own' } } },
      kv: {},
    }),
  });
  await store.flush();
});

describe('an example', () => {
  it('saves nothing of its own, and everything afterwards', async () => {
    const example = createExample(store);
    await example.begin(() => write('example'));
    expect(await savesAgain()).toBe(false);

    await example.leave();
    expect(mine()).toBe('own');
    expect(await savesAgain()).toBe(true);
  });

  it('gives the data back when it is left while its first case begins', async () => {
    const example = createExample(store);
    const begins = example.begin(() => write('example'));
    await example.leave();
    await begins;

    expect(mine()).toBe('own');
    expect(await savesAgain()).toBe(true);
  });

  it('gives the data back when it is left while a later case begins', async () => {
    const example = createExample(store);
    await example.begin(() => write('first'));
    const begins = example.begin(() => write('second'));
    await example.leave();
    await begins;

    expect(mine()).toBe('own');
    expect(await savesAgain()).toBe(true);
  });

  it('begins every case with the rows its story needs', async () => {
    const fresh = async (_: DemoStore, tables: DemoRows) => ({
      ...tables,
      notes: { ...tables.notes, story: { id: 'story' } },
    });
    const example = createExample(store, fresh);
    const story = () => notes().get('story');
    for (const words of ['first', 'second']) {
      await example.begin(() => write(words));
      expect(story()).toBeDefined();
      expect(mine()).toBe(words);
      notes().remove('story');
    }

    await example.leave();
    expect(story()).toBeUndefined();
    expect(mine()).toBe('own');
  });

  it('tells the app once, when the case has begun and not on the way', async () => {
    const example = createExample(store);
    await example.begin(() => write('first'));
    write('done by the visitor');
    notes().upsert({ id: 'theirs', text: 'written in the case' });
    const seen: (string | undefined)[] = [];
    told.mockReset().mockImplementation(() => seen.push(mine()));

    await example.begin(async () => {
      await Promise.resolve();
      write('second');
    });
    expect(seen).toEqual(['second']);
    expect(told.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({ op: 'update', id: 'mine' }),
      expect.objectContaining({ op: 'remove', id: 'theirs' }),
    ]);
    await example.leave();
  });

  it('begins only the case chosen last', async () => {
    const example = createExample(store);
    const first = vi.fn(() => write('first'));
    const begins = example.begin(first);
    await example.begin(() => write('second'));
    await begins;

    expect(first).not.toHaveBeenCalled();
    expect(mine()).toBe('second');
    await example.leave();
  });
});

describe('the example of a show', () => {
  const act = (id: string): ShowAct => ({
    id,
    title: { de: id, en: id },
    enter: 'fly',
    lesson: {
      can: { de: id, en: id },
      context: { de: id, en: id },
      given: () => write(`given for ${id}`),
    },
    prepare: () => [],
    play: () => [],
  });
  const SHOW: Show = { id: 'probe', acts: [act('one'), act('two')] };

  function screen(): CallContext {
    const context: Partial<CallContext> = {
      locale: 'de',
      language: 'de',
      store,
      animate: async (_, frame) => frame?.(1),
      unmark: () => undefined,
      perform: async (step) => {
        if (step.kind !== 'call' || step.when?.(screen()) === false) return;
        await step.run(screen());
      },
    };
    return context as CallContext;
  }

  async function play(act: AgentScene | undefined): Promise<void> {
    for (const step of act?.steps ?? []) await screen().perform(step);
  }

  const chapter = () =>
    showChapter(SHOW, {
      titleKey: 'demo.agentShowDayTitle',
      summaryKey: 'demo.agentShowDaySummary',
    });

  beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: true })));
  afterEach(() => {
    closeStage();
    vi.unstubAllGlobals();
  });

  it('is given back by a show that starts again while it runs', async () => {
    const show = chapter();
    const [first] = show.build(screen());
    await play(first);
    write('changed by the show');

    // The new run is written before the old one has ended.
    show.build(screen());
    await show.after?.(screen());

    expect(mine()).toBe('own');
    expect(await savesAgain()).toBe(true);
  });

  it('begins at whichever act is the first, and goes on from there', async () => {
    const show = chapter();
    const [first, second] = show.build(screen());
    await play(second);
    expect(mine()).toBe('given for two');

    write('changed by the show');
    await play(first);
    expect(mine()).toBe('changed by the show');

    await show.after?.(screen());
    expect(mine()).toBe('own');
    expect(await savesAgain()).toBe(true);
  });
});
