import { describe, expect, it } from 'vitest';
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import { matchCommands, normalize, type WtCommand } from './commands';
import {
  appendLog,
  emptyStacks,
  recordChange,
  redoChange,
  UNDO_LIMIT,
  undoChange,
} from './history';
import {
  COMPACT_MAX_WIDTH,
  canSplit,
  paneDepth,
  pickTab,
  railIsTablet,
  railMode,
  restartRoute,
  type StageEnv,
  stagePanes,
} from './stage';
import {
  defaultState,
  LEGACY_STORAGE_KEY,
  loadState,
  SCHEMA,
  SCHEMA_V1,
  STORAGE_KEY,
  saveState,
  validateState,
  validSplit,
} from './state';

const WIDE: StageEnv = { width: 1440, compact: false };
const NARROW: StageEnv = { width: 900, compact: false };
const PHONE: StageEnv = { width: 390, compact: true };

describe('stage', () => {
  it('shows one tab, the live frame in its pane', () => {
    expect(stagePanes({ active: 'mail', split: null }, WIDE)).toEqual({
      primary: 'mail',
      secondary: undefined,
      liveArea: 'a',
    });
    expect(stagePanes({ active: 'board', split: null }, WIDE).liveArea).toBe(
      null
    );
  });

  it('puts a live tab beside a native one, the frame where the live one is', () => {
    expect(stagePanes({ active: 'board', split: 'tasks' }, WIDE)).toEqual({
      primary: 'board',
      secondary: 'tasks',
      liveArea: 'b',
    });
    expect(stagePanes({ active: 'notes', split: 'board' }, WIDE)).toEqual({
      primary: 'notes',
      secondary: 'board',
      liveArea: null,
    });
  });

  it('never splits two live tabs, a narrow stage or a phone', () => {
    expect(canSplit('mail', 'tasks', WIDE)).toBe(false);
    expect(canSplit('mail', 'board', WIDE)).toBe(true);
    expect(canSplit('board', 'board', WIDE)).toBe(false);
    expect(canSplit('mail', 'board', NARROW)).toBe(false);
    expect(canSplit('mail', 'board', PHONE)).toBe(false);
    expect(
      stagePanes({ active: 'mail', split: 'board' }, NARROW).secondary
    ).toBeUndefined();
  });

  it('brings a picked tab forward and swaps with the one beside', () => {
    const state = { active: 'board', split: 'tasks' };
    expect(pickTab(state, 'board')).toBe(state);
    expect(pickTab(state, 'tasks')).toEqual({
      active: 'tasks',
      split: 'board',
    });
    expect(pickTab(state, 'notes')).toEqual({
      active: 'notes',
      split: 'tasks',
    });
    // A second live tab would share the one frame: the split goes.
    expect(pickTab(state, 'mail')).toEqual({ active: 'mail', split: null });
  });

  it('collapses the rail on request or below its width, hides it in Focus', () => {
    const open = { railCollapsed: false, focus: false };
    expect(railMode(1440, open)).toBe('expanded');
    expect(railMode(1100, open)).toBe('collapsed');
    expect(railMode(1440, { ...open, railCollapsed: true })).toBe('collapsed');
    expect(railMode(1440, { ...open, focus: true })).toBe('hidden');
  });

  it('gives tablets an icon rail that opens over the stage, phones a tab bar', () => {
    const open = { railCollapsed: false, focus: false };
    // Phone: the tab bar, whatever else is asked.
    expect(railMode(390, open)).toBe('bar');
    expect(railMode(390, { ...open, focus: true, overlay: true })).toBe('bar');
    expect(railMode(COMPACT_MAX_WIDTH, open)).toBe('bar');
    // Tablet: icons, or the full rail laid over the stage.
    expect(railMode(900, open)).toBe('collapsed');
    expect(railMode(900, { ...open, overlay: true })).toBe('overlay');
    expect(railMode(1100, { ...open, overlay: true })).toBe('overlay');
    expect(railMode(1100, { ...open, focus: true })).toBe('hidden');
    // Desktop: the overlay is a tablet's only.
    expect(railMode(1440, { ...open, overlay: true })).toBe('expanded');
    expect(railIsTablet(390)).toBe(false);
    expect(railIsTablet(900)).toBe(true);
    expect(railIsTablet(1100)).toBe(true);
    expect(railIsTablet(1440)).toBe(false);
  });

  it('splits from 1024 px on, never on a phone', () => {
    const at = (width: number) => ({
      width,
      compact: width <= COMPACT_MAX_WIDTH,
    });
    expect(canSplit('tasks', 'board', at(1023))).toBe(false);
    expect(canSplit('tasks', 'board', at(1024))).toBe(true);
    expect(canSplit('board', 'notes', at(390))).toBe(false);
    expect(
      stagePanes({ active: 'tasks', split: 'board' }, at(390)).secondary
    ).toBeUndefined();
  });

  describe('restartRoute (the window crosses 700 px)', () => {
    const frame = {
      tab: 'mail',
      frameAt: 'mail',
      settled: true,
      location: '/mail/inbox/thread-7',
      href: '/mail',
    };

    it('keeps the route the settled frame showed', () => {
      expect(restartRoute(frame)).toBe('/mail/inbox/thread-7');
    });

    it('starts at the new tab while a switch to it is in flight', () => {
      // The old frame still reports the module being left.
      const leaving = {
        ...frame,
        tab: 'tasks',
        frameAt: 'tasks',
        settled: false,
        href: '/tasks',
      };
      expect(restartRoute(leaving)).toBe('/tasks');
    });

    it('starts at the new tab while its press is held for the bridge', () => {
      expect(
        restartRoute({
          ...frame,
          tab: 'tasks',
          frameAt: 'tasks',
          settled: false,
          location: '',
          href: '/tasks',
        })
      ).toBe('/tasks');
    });

    it('opens a route asked and not yet reported, sent or held', () => {
      expect(
        restartRoute({ ...frame, settled: false, askedRoute: '/mail/drafts' })
      ).toBe('/mail/drafts');
      expect(restartRoute({ ...frame, askedRoute: '/mail/drafts' })).toBe(
        '/mail/drafts'
      );
    });

    it('falls back to the tab when the frame is elsewhere or reported nothing', () => {
      expect(restartRoute({ ...frame, frameAt: 'channels' })).toBe('/mail');
      expect(restartRoute({ ...frame, location: '' })).toBe('/mail');
    });
  });

  it('dims only the pane out of focus, with two panes and the setting on', () => {
    expect(paneDepth('b', 'a', true, true)).toBe('back');
    expect(paneDepth('a', 'a', true, true)).toBeUndefined();
    expect(paneDepth('b', 'a', false, true)).toBeUndefined();
    expect(paneDepth('b', 'a', true, false)).toBeUndefined();
  });
});

describe('state', () => {
  it('falls back to the defaults for anything unreadable', () => {
    expect(validateState(null)).toEqual(defaultState());
    expect(validateState({ schema: 'other' })).toEqual(defaultState());
  });

  it('bounds settings and drops a split that cannot stand', () => {
    const state = validateState({
      schema: SCHEMA,
      settings: { gap: 999, accent: 'red', theme: 'dark', motion: 'nope' },
      active: 'tasks',
      split: 'mail',
      railCollapsed: true,
      wallpaper: 'dune',
    });
    expect(state.settings).toMatchObject({
      gap: 32,
      accent: '#327B82',
      theme: 'dark',
      motion: 'silk',
    });
    expect(state.active).toBe('tasks');
    expect(state.split).toBeNull();
    expect(state.railCollapsed).toBe(true);
    expect(state.wallpaper).toBe('dune');
    expect(validateState({ schema: SCHEMA, active: '<b>' }).active).toBe(
      'mail'
    );
    expect(validSplit('tasks', 'board')).toBe('board');
    expect(validSplit('board', 'board')).toBeNull();
  });

  it('carries a window desktop save over: seen mark, settings, wallpaper, front', () => {
    const state = validateState({
      schema: SCHEMA_V1,
      introSeen: true,
      spaceIndex: 1,
      settings: { focusBlur: false, radius: 12 },
      spaces: [
        { id: 'macro', active: 'tasks', wallpaper: 'night' },
        { id: 'backend', active: 'board', wallpaper: 'dune' },
      ],
    });
    expect(state.schema).toBe(SCHEMA);
    expect(state.introSeen).toBe(true);
    expect(state.settings).toMatchObject({ focusBlur: false, radius: 12 });
    expect(state.wallpaper).toBe('night');
    expect(state.active).toBe('board');
    expect(state.split).toBeNull();
  });

  it('round-trips through storage and survives a broken one', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    const state = { ...defaultState(), active: 'board', split: 'tasks' };
    saveState(storage, state);
    expect(values.has(STORAGE_KEY)).toBe(true);
    expect(loadState(storage)).toMatchObject({
      active: 'board',
      split: 'tasks',
    });
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(loadState(broken)).toEqual(defaultState());
    expect(() => saveState(broken, state)).not.toThrow();
  });

  it('keeps its save through a language switch and reads the old key once', () => {
    // The world prefix survives `?demo-locale` and goes with `?demo-reset`.
    expect(STORAGE_KEY.startsWith(LOCAL_STORAGE_WORLD_PREFIX)).toBe(true);
    const values = new Map<string, string>([
      [
        LEGACY_STORAGE_KEY,
        JSON.stringify({ ...defaultState(), active: 'tasks' }),
      ],
    ]);
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
      removeItem: (key: string) => {
        values.delete(key);
      },
    };
    const state = loadState(storage);
    expect(state.active).toBe('tasks');
    saveState(storage, state);
    expect(values.has(LEGACY_STORAGE_KEY)).toBe(false);
    expect(loadState(storage).active).toBe('tasks');
  });
});

describe('history', () => {
  it('undoes and redoes snapshots', () => {
    let stacks = recordChange(emptyStacks<number>(), 1);
    stacks = recordChange(stacks, 2);
    const back = undoChange(stacks, 3)!;
    expect(back.restore).toBe(2);
    const forward = redoChange(back.stacks, 2)!;
    expect(forward.restore).toBe(3);
    expect(undoChange(emptyStacks<number>(), 0)).toBeUndefined();
    expect(redoChange(recordChange(back.stacks, 9), 9)).toBeUndefined();
  });

  it('keeps a bounded undo stack and newest-first log', () => {
    let stacks = emptyStacks<number>();
    for (let i = 0; i < UNDO_LIMIT + 10; i++) stacks = recordChange(stacks, i);
    expect(stacks.undo).toHaveLength(UNDO_LIMIT);
    const log = appendLog(
      appendLog([], { title: 'a', detail: '', at: new Date() }),
      {
        title: 'b',
        detail: '',
        at: new Date(),
      }
    );
    expect(log.map((entry) => entry.title)).toEqual(['b', 'a']);
  });
});

describe('commands', () => {
  const command = (
    id: string,
    label: string,
    keywords: string[] = []
  ): WtCommand => ({
    id,
    label: () => label,
    keywords,
    run: () => {},
  });
  const all = [
    command('overview', 'Übersicht', ['overview', 'alle']),
    command('split', 'Open beside', ['split', 'nebeneinander']),
    command('mail', 'Mail', ['email', 'post']),
  ];

  it('normalizes accents, case and spaces', () => {
    expect(normalize('  ÜberSicht  Ä ')).toBe('ubersicht a');
  });

  it('finds commands by label and keyword, best first', () => {
    expect(matchCommands(all, 'uber').map((c) => c.id)).toEqual(['overview']);
    expect(matchCommands(all, 'split').map((c) => c.id)).toEqual(['split']);
    expect(matchCommands(all, 'mail').map((c) => c.id)[0]).toBe('mail');
    expect(matchCommands(all, '')).toHaveLength(3);
    expect(matchCommands(all, 'xyz')).toEqual([]);
  });
});
