/**
 * The registry: scenes are data a list can show, ids are checked when a scene
 * registers, adapters load once and only when asked for.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  agentCountFor,
  hasLiveAdapter,
  LIVE_SCENES,
  liveScene,
  liveSceneCards,
  loadLiveAdapter,
  registerLiveAdapter,
  registerLiveScene,
} from './registry';
import type { EditorAdapter, LiveScene } from './types';

function scene(overrides: Partial<LiveScene> = {}): LiveScene {
  return {
    id: 'reg-test',
    kind: 'sheet',
    titleKey: 'demoLiveEdit.title',
    descriptionKey: 'demoLiveEdit.hint',
    agents: [
      { id: 'a', name: 'Ana', color: 'blue', role: 'analyst' },
      { id: 'b', name: 'Ben', color: 'green', role: 'editor' },
      { id: 'c', name: 'Cem', color: 'orange', role: 'reviewer' },
    ],
    timelines: [{ agent: 'a', steps: [] }],
    file: {
      id: 'f',
      fileType: 'xlsx',
      name: { de: 'Tabelle', en: 'Sheet' },
      created: true,
      route: () => '/drive',
    },
    parallel: true,
    ...overrides,
  };
}

const undo: (() => void)[] = [];
afterEach(() => {
  for (const fn of undo.splice(0)) fn();
});
const add = (value: LiveScene) => {
  undo.push(registerLiveScene(value));
  return value;
};

describe('scenes', () => {
  it('registers, finds by id in any case, and removes again', () => {
    const added = add(scene());
    expect(LIVE_SCENES).toContain(added);
    expect(liveScene('reg-test')).toBe(added);
    expect(liveScene(' REG-Test ')).toBe(added);
    expect(liveScene('nope')).toBeUndefined();
    expect(liveScene(null)).toBeUndefined();
    undo.pop()?.();
    expect(liveScene('reg-test')).toBeUndefined();
  });

  it('replaces a scene registered twice under one id', () => {
    add(scene());
    const again = add(scene({ parallel: false }));
    expect(LIVE_SCENES.filter((each) => each.id === 'reg-test')).toHaveLength(
      1
    );
    expect(liveScene('reg-test')).toBe(again);
  });

  it('refuses a malformed scene when it registers', () => {
    expect(() => registerLiveScene(scene({ id: 'Not Kebab' }))).toThrow(
      /kebab/
    );
    expect(() => registerLiveScene(scene({ agents: [] }))).toThrow(/no agents/);
    expect(() =>
      registerLiveScene(scene({ timelines: [{ agent: 'ghost', steps: [] }] }))
    ).toThrow(/ghost/);
    expect(() =>
      registerLiveScene(
        scene({
          agents: [
            { id: 'a', name: 'A', color: 'blue', role: 'writer' },
            { id: 'a', name: 'B', color: 'green', role: 'writer' },
          ],
        })
      )
    ).toThrow(/twice/);
    expect(() => registerLiveScene(scene({ minAgents: 9 }))).toThrow(
      /minAgents/
    );
  });

  it('lists cards for a gallery without loading an adapter', () => {
    add(scene({ parallel: false }));
    const card = liveSceneCards().find((each) => each.id === 'reg-test');
    expect(card).toEqual({
      id: 'reg-test',
      kind: 'sheet',
      titleKey: 'demoLiveEdit.title',
      descriptionKey: 'demoLiveEdit.hint',
      agentCount: 3,
      minAgents: 1,
      parallel: false,
      fileType: 'xlsx',
    });
  });
});

describe('agent counts', () => {
  const three = scene();
  it('plays every agent without a number and keeps a number within the scene', () => {
    expect(agentCountFor(three, undefined)).toBe(3);
    expect(agentCountFor(three, 2)).toBe(2);
    expect(agentCountFor(three, 9)).toBe(3);
    expect(agentCountFor(three, 0)).toBe(1);
    expect(agentCountFor(three, 2.9)).toBe(2);
    expect(agentCountFor(three, Number.NaN)).toBe(3);
  });

  it('respects the fewest agents a scene needs', () => {
    expect(agentCountFor(scene({ minAgents: 2 }), 1)).toBe(2);
  });
});

describe('adapters', () => {
  const adapter = (kind: EditorAdapter['kind']): EditorAdapter => ({
    kind,
    prepare: async () => undefined,
    open: async () => undefined,
    apply: () => undefined,
    presence: () => undefined,
    reset: async () => undefined,
    finish: () => undefined,
  });

  it('loads an adapter once per kind, only when asked for', async () => {
    const loader = vi.fn(async () => adapter('slides'));
    registerLiveAdapter('slides', loader);
    expect(hasLiveAdapter('slides')).toBe(true);
    expect(loader).not.toHaveBeenCalled();
    const [first, second] = await Promise.all([
      loadLiveAdapter('slides'),
      loadLiveAdapter('slides'),
    ]);
    expect(first).toBe(second);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('rejects for a kind without an adapter, and retries a failed load', async () => {
    expect(hasLiveAdapter('calendar')).toBe(false);
    await expect(loadLiveAdapter('calendar')).rejects.toThrow(
      /no live-edit adapter/
    );

    let attempts = 0;
    registerLiveAdapter('email', async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('chunk failed');
      return adapter('email');
    });
    await expect(loadLiveAdapter('email')).rejects.toThrow('chunk failed');
    await expect(loadLiveAdapter('email')).resolves.toMatchObject({
      kind: 'email',
    });
  });
});
