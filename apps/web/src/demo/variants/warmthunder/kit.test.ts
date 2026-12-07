import { describe, expect, it } from 'vitest';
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
  baseBox,
  computeLayout,
  duoIds,
  frontIds,
  type LayoutEnv,
  sceneClipPath,
  snapZoneAt,
} from './layout';
import {
  defaultState,
  loadState,
  SCHEMA,
  STORAGE_KEY,
  saveState,
  validateState,
  type WtSpace,
} from './state';

const WIDE: LayoutEnv = {
  W: 1300,
  H: 820,
  viewportWidth: 1400,
  compact: false,
};
const PHONE: LayoutEnv = { W: 372, H: 680, viewportWidth: 390, compact: true };

function space(patch: Partial<WtSpace> = {}): WtSpace {
  return { ...defaultState().spaces[0]!, ...patch };
}

function layout(env: LayoutEnv, s: WtSpace, overview = false) {
  return computeLayout({
    env,
    space: s,
    overview,
    gap: 16,
    stageLabels: true,
    stagePage: 0,
  });
}

describe('layout', () => {
  it('puts the active window on stage and the rest as thumbnails', () => {
    const result = layout(WIDE, space());
    expect(result.targets.get('mail')?.type).toBe('active');
    const thumbs = [...result.targets.values()].filter(
      (t) => t.type === 'stage'
    );
    expect(thumbs).toHaveLength(4);
    for (const thumb of thumbs) expect(thumb.scale).toBeLessThan(0.3);
    expect(result.stageCount).toBe(4);
    expect(result.captions.size).toBe(4);
  });

  it('pages the stage on phones, three at a time', () => {
    const result = layout(PHONE, space());
    expect(result.pages).toBe(2);
    expect(
      [...result.targets.values()].filter((t) => t.type === 'stage')
    ).toHaveLength(3);
  });

  it('shows two windows side by side in duo', () => {
    const s = space({ mode: 'duo', active: 'tasks' });
    expect(duoIds(s)).toEqual(['tasks', 'mail']);
    const result = layout(WIDE, s);
    const left = result.targets.get('tasks')!;
    const right = result.targets.get('mail')!;
    expect(left.type).toBe('active');
    expect(right.type).toBe('free');
    expect(right.x).toBeCloseTo(left.x + left.w + 16);
    expect(left.h).toBe(right.h);
  });

  it('stacks duo windows on phones', () => {
    const result = layout(PHONE, space({ mode: 'duo' }));
    const [a, b] = duoIds(space({ mode: 'duo' })).map(
      (id) => result.targets.get(id)!
    );
    expect(a!.x).toBe(b!.x);
    expect(b!.y).toBeGreaterThan(a!.y + a!.h);
  });

  it('puts the active duo window first on phones, above the other in z', () => {
    const s = space({ mode: 'duo', active: 'tasks' });
    const targets = layout(PHONE, s).targets;
    const other = duoIds(s).find((id) => id !== 'tasks')!;
    // Phone duo stacks the second window above the active one.
    expect(targets.get(other)!.z).toBeGreaterThan(targets.get('tasks')!.z);
    // With one live frame on phones, the active window must come first.
    expect(frontIds(targets, 'tasks')).toEqual(['tasks', other]);
  });

  it('fills the safe area when maximized and hides minimized windows', () => {
    const s = space({ view: 'max' });
    s.windows = s.windows.map((w) =>
      w.id === 'documents' ? { ...w, minimized: true } : w
    );
    const result = layout(WIDE, s);
    expect(result.targets.get('mail')).toMatchObject({
      x: 21,
      y: 80,
      type: 'active',
    });
    expect(result.targets.get('documents')?.type).toBe('hidden');
  });

  it('lays every open window out in the overview grid', () => {
    const result = layout(WIDE, space(), true);
    const types = [...result.targets.values()].map((t) => t.type);
    expect(types.every((type) => type === 'overview')).toBe(true);
    expect(result.captions.get('mail')?.overview).toBe(true);
  });

  it('puts everything on the stage on the desktop', () => {
    const result = layout(WIDE, space({ desktop: true }));
    expect(result.targets.get('mail')?.type).toBe('stage');
  });

  it('keeps free windows inside the workspace', () => {
    const s = space({ mode: 'free' });
    s.windows[0] = {
      ...s.windows[0]!,
      geo: { wide: { x: 0.98, y: 0.95, w: 1, h: 1 } },
    };
    const t = layout(WIDE, s).targets.get('mail')!;
    expect(t.x + t.w).toBeLessThanOrEqual(WIDE.W);
    expect(t.y + t.h).toBeLessThanOrEqual(WIDE.H);
  });

  it('snaps near the edges on wide screens only', () => {
    expect(snapZoneAt(WIDE, 10)).toBe('left');
    expect(snapZoneAt(WIDE, WIDE.W - 5)).toBe('right');
    expect(snapZoneAt(WIDE, 600)).toBeNull();
    expect(snapZoneAt(PHONE, 5)).toBeNull();
  });

  it('cuts the scene out around dock and command bar, not on phones', () => {
    expect(sceneClipPath(WIDE, 400, 440)).toMatch(/^path\("M 35 0/);
    expect(sceneClipPath(PHONE, 300, 300)).toBeUndefined();
    const box = baseBox(WIDE);
    expect(box.w).toBeLessThanOrEqual(1080);
  });
});

describe('state', () => {
  it('falls back to the defaults for anything unreadable', () => {
    expect(validateState(null)).toEqual(defaultState());
    expect(validateState({ schema: 'other' })).toEqual(defaultState());
  });

  it('bounds settings and drops unknown or doubled windows', () => {
    const state = validateState({
      schema: SCHEMA,
      spaceIndex: 9,
      settings: { gap: 999, accent: 'red', theme: 'dark', motion: 'nope' },
      spaces: [
        {
          id: 'macro',
          active: 'ghost',
          mode: 'free',
          wallpaper: 'dune',
          windows: [
            { id: 'mail' },
            { id: 'mail' },
            { id: 'ghost' },
            { id: 'tasks', snap: 'left' },
          ],
        },
      ],
    });
    expect(state.spaceIndex).toBe(1);
    expect(state.settings).toMatchObject({
      gap: 32,
      accent: '#327B82',
      theme: 'dark',
      motion: 'silk',
    });
    const macro = state.spaces[0]!;
    expect(macro.windows.map((w) => w.id)).toEqual(['mail', 'tasks']);
    expect(macro.active).toBe('mail');
    expect(macro.mode).toBe('free');
    expect(macro.windows[1]?.snap).toBe('left');
    expect(state.spaces[1]).toEqual(defaultState().spaces[1]);
  });

  it('round-trips through storage and survives a broken one', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    const state = defaultState();
    state.spaceIndex = 1;
    saveState(storage, state);
    expect(values.has(STORAGE_KEY)).toBe(true);
    expect(loadState(storage).spaceIndex).toBe(1);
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
    command('duo', 'Duo-Layout', ['split', 'nebeneinander']),
    command('mail', 'Mail', ['email', 'post']),
  ];

  it('normalizes accents, case and spaces', () => {
    expect(normalize('  ÜberSicht  Ä ')).toBe('ubersicht a');
  });

  it('finds commands by label and keyword, best first', () => {
    expect(matchCommands(all, 'uber').map((c) => c.id)).toEqual(['overview']);
    expect(matchCommands(all, 'split').map((c) => c.id)).toEqual(['duo']);
    expect(matchCommands(all, 'mail').map((c) => c.id)[0]).toBe('mail');
    expect(matchCommands(all, '')).toHaveLength(3);
    expect(matchCommands(all, 'xyz')).toEqual([]);
  });
});
