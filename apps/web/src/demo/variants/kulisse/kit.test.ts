/**
 * Kulisse's pure parts: its saved state, its catalog and how its own views
 * join Macro's modules in the launcher.
 */
import { describe, expect, it } from 'vitest';
import { moduleGroups } from '../kit/launcher';
import { isLive, NATIVE_VIEWS, nativeView } from './catalog';
import { kulisseKeyOf } from './keys';
import {
  freshState,
  kitStore,
  SCHEMA,
  STORAGE_KEY,
  validateState,
} from './state';

describe('Kulisse state', () => {
  it('keeps a valid save and drops unknown fields', () => {
    expect(
      validateState({
        schema: SCHEMA,
        active: 'mail',
        followBrand: false,
        stage: false,
        hideDock: true,
        deck: { front: ['mail', 'tasks'], strip: [['home']] },
        extra: 1,
      })
    ).toEqual({
      schema: SCHEMA,
      active: 'mail',
      followBrand: false,
      stage: false,
      hideDock: true,
      deck: { front: ['mail', 'tasks'], strip: [['home']] },
    });
  });

  it('starts fresh from another schema or a broken value', () => {
    expect(validateState({ schema: SCHEMA + 1, active: 'mail' })).toEqual(
      freshState()
    );
    expect(validateState('nope')).toEqual(freshState());
    expect(validateState([])).toEqual(freshState());
    expect(
      validateState({ schema: SCHEMA, active: '<x>', followBrand: 'yes' })
    ).toEqual(freshState());
  });

  it('checks every field of a current save on its own', () => {
    const state = validateState({
      schema: SCHEMA,
      active: 'mail',
      stage: 'yes',
      hideDock: 1,
      deck: { front: ['<x>'], strip: 'no' },
    });
    expect(state.active).toBe('mail');
    expect(state.stage).toBe(true);
    expect(state.hideDock).toBe(false);
    expect(state.deck).toEqual({ front: [], strip: [] });
  });

  it('migrates the first schema: its choices stay, the stage defaults in', () => {
    expect(
      validateState({
        schema: 1,
        active: 'tasks',
        followBrand: false,
        stage: false,
        deck: { front: ['mail'], strip: [] },
      })
    ).toEqual({ ...freshState(), active: 'tasks', followBrand: false });
  });

  it('round-trips through its own store', () => {
    const storage = new Map<string, string>();
    const fake = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    };
    const state = {
      ...freshState(),
      stage: false,
      deck: { front: ['mail'], strip: [['home', 'tasks']] },
    };
    kitStore.save(fake as unknown as Storage, state);
    expect(kitStore.load(fake as unknown as Storage)).toEqual(state);
    storage.set(STORAGE_KEY, '{broken');
    expect(kitStore.load(fake as unknown as Storage)).toEqual(freshState());
  });
});

describe('Kulisse keys', () => {
  const press = (init: KeyboardEventInit, windows = true) =>
    kulisseKeyOf(new KeyboardEvent('keydown', init), { windows });

  it('reads Alt+digit by key position and Escape on its own', () => {
    expect(press({ key: '€', code: 'Digit3', altKey: true })).toEqual({
      key: 'tab',
      n: 3,
    });
    expect(press({ key: 'Escape' })).toEqual({ key: 'escape' });
    expect(press({ key: 'Escape', altKey: true })).toBeUndefined();
    expect(press({ key: 'a' })).toBeUndefined();
  });

  it('leaves the window keys to a desk of windows', () => {
    const key = { key: 'ArrowRight', code: 'ArrowRight', altKey: true };
    expect(press(key)).toEqual({ key: 'snap', dir: 'right' });
    expect(press(key, false)).toBeUndefined();
  });

  it('leaves Escape to a field being typed in', () => {
    const input = document.createElement('input');
    document.body.append(input);
    let seen: ReturnType<typeof kulisseKeyOf> = { key: 'escape' };
    const listen = (event: KeyboardEvent) => {
      seen = kulisseKeyOf(event, { windows: true });
    };
    window.addEventListener('keydown', listen);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    window.removeEventListener('keydown', listen);
    input.remove();
    expect(seen).toBeUndefined();
  });
});

describe('Kulisse catalog', () => {
  it('names its own views apart from Macro modules', () => {
    for (const view of NATIVE_VIEWS) {
      expect(view.id.startsWith('kulisse-')).toBe(true);
      expect(isLive(view.id)).toBe(false);
      expect(nativeView(view.id)).toBe(view);
    }
    expect(isLive('mail')).toBe(true);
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
