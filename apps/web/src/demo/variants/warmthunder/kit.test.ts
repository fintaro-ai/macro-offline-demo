import { describe, expect, it } from 'vitest';
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import { EMPTY_DESK } from '../kit/desk-layout';
import {
  matchCommands,
  normalize,
  type WtCommand,
  windowCommands,
} from './commands';
import {
  COMPACT_MAX_WIDTH,
  canSplit,
  paneDepth,
  pickTab,
  railIsTablet,
  railMode,
  type StageEnv,
  stagePanes,
} from './stage';
import {
  defaultSaved,
  defaultState,
  LEGACY_STORAGE_KEY,
  loadDesk,
  loadState,
  SCHEMA,
  SCHEMA_V1,
  SCHEMA_V2,
  STORAGE_KEY,
  saveDesk,
  saveState,
  stateFor,
  validateSaved,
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
    expect(validateSaved({ schema: 'other' })).toEqual(defaultSaved());
  });

  it('bounds settings and drops a split that cannot stand', () => {
    const data = {
      schema: SCHEMA,
      settings: { gap: 999, accent: 'red', theme: 'dark', motion: 'nope' },
      tabs: { active: 'tasks', split: 'mail' },
      railCollapsed: true,
      wallpaper: 'dune',
    };
    const state = validateState(data);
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
    expect(
      validateState({ schema: SCHEMA, tabs: { active: '<b>' } }).active
    ).toBe('mail');
    expect(validSplit('tasks', 'board')).toBe('board');
    expect(validSplit('board', 'board')).toBeNull();
  });

  it('keeps each layout its own arrangement', () => {
    const saved = validateSaved({
      schema: SCHEMA,
      tabs: { active: 'tasks', split: 'board' },
      windows: {
        active: 'calendar',
        desk: {
          windows: [
            { id: 'mail', href: '/mail', state: 'normal', snap: 'left' },
            {
              id: 'board',
              href: '/wt-native/board',
              state: 'min',
              snap: 'none',
            },
            { href: 'https://example.invalid', state: 'normal' },
          ],
          order: [1, 0],
          focused: 0,
        },
      },
    });
    expect(stateFor(saved, 'tabs')).toMatchObject({
      active: 'tasks',
      split: 'board',
    });
    expect(stateFor(saved, 'windows')).toMatchObject({
      active: 'calendar',
      split: null,
    });
    expect(saved.windows.desk.windows).toHaveLength(2);
    expect(saved.windows.desk.order).toEqual([1, 0]);
  });

  it('turns a v2 arrangement into both tabs and two snapped windows', () => {
    const saved = validateSaved({
      schema: SCHEMA_V2,
      introSeen: true,
      active: 'mail',
      split: 'board',
      railCollapsed: true,
      wallpaper: 'dune',
      settings: { radius: 12 },
    });
    expect(saved.schema).toBe(SCHEMA);
    expect(saved).toMatchObject({
      introSeen: true,
      railCollapsed: true,
      wallpaper: 'dune',
      tabs: { active: 'mail', split: 'board' },
    });
    expect(saved.settings.radius).toBe(12);
    expect(saved.windows.desk).toEqual({
      windows: [
        { id: 'mail', state: 'normal', snap: 'left' },
        {
          id: 'board',
          href: '/wt-native/board',
          state: 'normal',
          snap: 'right',
        },
      ],
      order: [1, 0],
      focused: 0,
    });
    // Without a tab beside it, the front tab is one window the frame places.
    expect(
      validateSaved({ schema: SCHEMA_V2, active: 'tasks' }).windows.desk
    ).toEqual({
      windows: [{ id: 'tasks', state: 'normal', snap: 'none' }],
      order: [0],
      focused: 0,
    });
  });

  it('carries a window desktop save over: seen mark, settings, wallpaper, windows', () => {
    const saved = validateSaved({
      schema: SCHEMA_V1,
      introSeen: true,
      spaceIndex: 1,
      settings: { focusBlur: false, radius: 12 },
      spaces: [
        { id: 'macro', active: 'tasks', wallpaper: 'night' },
        {
          id: 'backend',
          active: 'board',
          wallpaper: 'dune',
          windows: [
            {
              id: 'board',
              geo: { wide: { x: 0.1, y: 0.2, w: 0.5, h: 0.6 } },
              snap: null,
            },
            { id: 'mail', minimized: true, geo: {}, snap: 'right' },
            { id: 'notes', closed: true },
          ],
        },
      ],
    });
    expect(saved.schema).toBe(SCHEMA);
    expect(saved.introSeen).toBe(true);
    expect(saved.settings).toMatchObject({ focusBlur: false, radius: 12 });
    expect(saved.wallpaper).toBe('night');
    expect(saved.tabs).toEqual({ active: 'board', split: null });
    expect(saved.windows.desk).toEqual({
      windows: [
        {
          id: 'board',
          href: '/wt-native/board',
          rect: { left: 0.1, top: 0.2, width: 0.5, height: 0.6 },
          state: 'normal',
          snap: 'none',
        },
        { id: 'mail', state: 'min', snap: 'right' },
      ],
      order: [1, 0],
      focused: 0,
    });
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
    expect(() => saveDesk(broken, EMPTY_DESK)).not.toThrow();
  });

  it('saves one layout without moving the other', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    saveState(storage, { ...defaultState(), active: 'tasks' }, 'tabs');
    saveState(
      storage,
      { ...defaultState(), active: 'calendar', wallpaper: 'dune' },
      'windows'
    );
    const desk = {
      windows: [{ id: 'mail', state: 'max' as const, snap: 'none' as const }],
      order: [0],
      focused: 0,
    };
    saveDesk(storage, desk);
    expect(loadState(storage, 'tabs')).toMatchObject({
      active: 'tasks',
      wallpaper: 'dune',
    });
    expect(loadState(storage, 'windows').active).toBe('calendar');
    expect(loadDesk(storage)).toEqual(desk);
    saveState(storage, { ...defaultState(), active: 'mail' }, 'tabs');
    expect(loadDesk(storage)).toEqual(desk);
  });

  it('keeps its save through a language switch and reads the old key once', () => {
    // The world prefix survives `?demo-locale` and goes with `?demo-reset`.
    expect(STORAGE_KEY.startsWith(LOCAL_STORAGE_WORLD_PREFIX)).toBe(true);
    const values = new Map<string, string>([
      [
        LEGACY_STORAGE_KEY,
        JSON.stringify({ schema: SCHEMA_V2, active: 'tasks' }),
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

  it('lists the window commands, found in German and English', () => {
    const done: string[] = [];
    const commands = windowCommands(
      {
        next: () => done.push('next'),
        overview: () => done.push('overview'),
        desktop: () => done.push('desktop'),
        minimize: () => done.push('minimize'),
        maximize: () => done.push('maximize'),
        snap: (side) => done.push(`snap-${side}`),
        close: () => done.push('close'),
        arrange: (mode) => done.push(`arrange-${mode}`),
        undo: () => done.push('undo'),
        redo: () => done.push('redo'),
      },
      (key) => `label:${key}`
    );
    expect(commands).toHaveLength(14);
    expect(new Set(commands.map((c) => c.id)).size).toBe(14);
    for (const command of commands) command.run();
    expect(done).toEqual([
      'next',
      'overview',
      'desktop',
      'minimize',
      'maximize',
      'snap-left',
      'snap-right',
      'close',
      'arrange-cascade',
      'arrange-tile',
      'arrange-halves',
      'arrange-max',
      'undo',
      'redo',
    ]);
    expect(matchCommands(commands, 'fenster schließen')[0]?.id).toBe(
      'window-close'
    );
    expect(matchCommands(commands, 'übersicht')[0]?.id).toBe('window-overview');
    expect(commands[0]?.label()).toBe('label:next');
  });
});
