/**
 * Zweiklang's pure parts: its saved state, its catalog and how its own views
 * join Macro's modules in the launcher.
 */
import { describe, expect, it } from 'vitest';
import { moduleGroups } from '../kit/launcher';
import {
  entryLabel,
  isLive,
  NATIVE_VIEWS,
  nativeView,
  TODAY_VIEW,
} from './catalog';
import {
  clampLeft,
  freshState,
  kitStore,
  LEFT_DEFAULT,
  LEFT_MAX,
  LEFT_MIN,
  SCHEMA,
  validateState,
} from './state';

describe('Zweiklang state', () => {
  it('starts with Today pinned, three modules and the scripted chats', () => {
    const fresh = freshState();
    expect(fresh.schema).toBe(SCHEMA);
    expect(fresh.tabs[0]).toEqual({ id: TODAY_VIEW, pinned: true });
    expect(fresh.tabs.map((tab) => tab.id)).toEqual([
      TODAY_VIEW,
      'mail',
      'tasks',
      'calendar',
    ]);
    expect(fresh.active).toBe(TODAY_VIEW);
    expect(fresh.chats).toHaveLength(4);
    expect(fresh.chat).toBe(fresh.chats[0].id);
    expect(fresh.theme).toBe('dark');
  });

  it('keeps a valid save and drops unknown fields', () => {
    const state = validateState({
      schema: SCHEMA,
      tabs: [
        { id: 'mail', pinned: false },
        { id: TODAY_VIEW, pinned: true },
      ],
      active: 'mail',
      leftWidth: 400,
      leftHidden: true,
      phonePanel: 'chat',
      theme: 'light',
      followBrand: false,
      extra: 1,
    });
    expect(state.tabs.map((tab) => tab.id)).toEqual([TODAY_VIEW, 'mail']);
    expect(state.active).toBe('mail');
    expect(state.leftWidth).toBe(400);
    expect(state.leftHidden).toBe(true);
    expect(state.phonePanel).toBe('chat');
    expect(state.theme).toBe('light');
    expect(state.followBrand).toBe(false);
    expect('extra' in state).toBe(false);
  });

  it('keeps the column width between its limits', () => {
    expect(clampLeft(100)).toBe(LEFT_MIN);
    expect(clampLeft(900)).toBe(LEFT_MAX);
    expect(clampLeft(Number.NaN)).toBe(LEFT_DEFAULT);
    expect(validateState({ schema: SCHEMA, leftWidth: 9999 }).leftWidth).toBe(
      LEFT_MAX
    );
  });

  it('starts fresh from another schema or a broken value', () => {
    expect(validateState({ schema: SCHEMA + 1, active: 'mail' })).toEqual(
      freshState()
    );
    expect(validateState('nope')).toEqual(freshState());
    expect(validateState(null)).toEqual(freshState());
  });

  it('repairs fields of a current save one by one', () => {
    const state = validateState({
      schema: SCHEMA,
      tabs: [{ id: '<x>', pinned: true }, { id: 'tasks' }],
      active: 'gone',
      theme: 'pink',
      phonePanel: 'x',
      followBrand: 'yes',
      chats: 'broken',
      chat: 7,
    });
    expect(state.tabs.map((tab) => tab.id)).toEqual(['tasks']);
    expect(state.active).toBe('tasks');
    expect(state.theme).toBe('dark');
    expect(state.phonePanel).toBe('views');
    expect(state.followBrand).toBe(true);
    expect(state.chats).toHaveLength(4);
    expect(state.chat).toBe(state.chats[0].id);
  });

  it('migrates schema 1: the entry shown last becomes a tab', () => {
    const state = validateState({
      schema: 1,
      active: 'documents',
      followBrand: false,
    });
    expect(state.schema).toBe(SCHEMA);
    expect(state.active).toBe('documents');
    expect(state.tabs.map((tab) => tab.id)).toContain('documents');
    expect(state.tabs[0].pinned).toBe(true);
    expect(state.followBrand).toBe(false);
    expect(validateState({ schema: 1, active: '<x>' }).active).toBe(TODAY_VIEW);
  });

  it('round-trips through its own storage key', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
    };
    const state = { ...freshState(), theme: 'light' as const, leftWidth: 360 };
    kitStore.save(storage, state);
    expect(data.has(kitStore.key)).toBe(true);
    expect(kitStore.load(storage)).toEqual(state);
  });
});

describe('Zweiklang catalog', () => {
  it('names its own views apart from Macro modules', () => {
    for (const view of NATIVE_VIEWS) {
      expect(view.id.startsWith('zweiklang-')).toBe(true);
      expect(isLive(view.id)).toBe(false);
      expect(nativeView(view.id)).toBe(view);
    }
    expect(isLive('mail')).toBe(true);
  });

  it('keeps to three own views and labels each', () => {
    expect(NATIVE_VIEWS).toHaveLength(3);
    for (const view of NATIVE_VIEWS)
      expect(entryLabel(view.id).length).toBeGreaterThan(0);
  });

  it('lists its own views after Macro modules', () => {
    const groups = moduleGroups(
      [
        { id: 'home', href: '/home' },
        { id: 'mail', href: '/mail' },
      ],
      NATIVE_VIEWS.map((view) => view.id)
    );
    const ids = groups.flatMap((group) => group.ids);
    expect(ids.slice(0, 2)).toEqual(['home', 'mail']);
    expect(ids.slice(2)).toEqual(NATIVE_VIEWS.map((view) => view.id));
  });
});
