/**
 * Fensterbank's saved state and catalog: what is kept, what is dropped, and
 * how the defaults hang together.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PINNED,
  DESKTOP_TILE_IDS,
  isLive,
  MAX_PINNED,
  MAX_RECENT,
} from './catalog';
import { freshState, SCHEMA, STORAGE_KEY, validateState } from './state';

describe('Fensterbank state', () => {
  it('keeps a valid save and drops unknown fields', () => {
    expect(
      validateState({
        schema: SCHEMA,
        active: 'mail',
        followBrand: false,
        theme: 'dark',
        pinned: ['mail', 'tasks'],
        recent: ['tasks'],
        extra: 1,
      })
    ).toEqual({
      schema: SCHEMA,
      active: 'mail',
      followBrand: false,
      theme: 'dark',
      pinned: ['mail', 'tasks'],
      recent: ['tasks'],
    });
  });

  it('starts fresh from another schema or a broken value', () => {
    expect(validateState({ schema: SCHEMA + 1, active: 'mail' })).toEqual(
      freshState()
    );
    expect(validateState('nope')).toEqual(freshState());
    expect(validateState(null)).toEqual(freshState());
    expect(
      validateState({ schema: SCHEMA, active: '<x>', followBrand: 'yes' })
    ).toEqual(freshState());
  });

  it('repairs single fields of a save', () => {
    const state = validateState({
      schema: SCHEMA,
      active: 'mail',
      theme: 'sepia',
      pinned: ['mail', 'mail', 'Bad Id', 7, 'tasks'],
      recent: 'nope',
    });
    expect(state.theme).toBe('system');
    expect(state.pinned).toEqual(['mail', 'tasks']);
    expect(state.recent).toEqual([]);
  });

  it('bounds the pinned and recent lists', () => {
    const many = Array.from({ length: 30 }, (_, index) => `app-${index}`);
    const state = validateState({
      schema: SCHEMA,
      active: 'home',
      pinned: many,
      recent: many,
    });
    expect(state.pinned).toHaveLength(MAX_PINNED);
    expect(state.recent).toHaveLength(MAX_RECENT);
  });

  it('saves under the demo world prefix, so a reset clears it', () => {
    expect(STORAGE_KEY).toBe('macro-demo:world:variant-fensterbank');
  });
});

describe('Fensterbank catalog', () => {
  it('lists every entry in the frame, never a view of its own', () => {
    expect(isLive()).toBe(true);
  });

  it('pins at most what the taskbar holds, each once', () => {
    expect(DEFAULT_PINNED.length).toBeLessThanOrEqual(MAX_PINNED);
    expect(new Set(DEFAULT_PINNED).size).toBe(DEFAULT_PINNED.length);
    expect(freshState().pinned).toEqual([...DEFAULT_PINNED]);
  });

  it('offers each desktop tile once', () => {
    expect(new Set(DESKTOP_TILE_IDS).size).toBe(DESKTOP_TILE_IDS.length);
  });
});

describe('Fensterbank desk width', () => {
  // jsdom has no layout, so the guard reads the rule itself: without an
  // explicit column the root grid is as wide as its widest content, and many
  // taskbar buttons pushed the tray and the windows off a tablet's screen.
  it('keeps the root a single column the page cannot be outgrown by', () => {
    const css = readFileSync(
      join(process.cwd(), 'src/demo/variants/fensterbank/fensterbank.css'),
      'utf8'
    );
    const root = css.match(/\[data-kit='fensterbank'\]\.fb-root \{[^}]*\}/);
    expect(root?.[0]).toContain('grid-template-columns: minmax(0, 1fr);');
  });
});
