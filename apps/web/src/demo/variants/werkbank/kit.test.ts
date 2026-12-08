/**
 * Werkbank's pure parts: its saved state, its catalog and how its own views
 * join Macro's modules in the launcher.
 */
import { describe, expect, it } from 'vitest';
import { moduleGroups } from '../kit/launcher';
import { isLive, NATIVE_VIEWS, nativeView } from './catalog';
import { freshState, SCHEMA, validateState } from './state';

describe('Werkbank state', () => {
  it('keeps a valid save and drops unknown fields', () => {
    expect(
      validateState({
        schema: SCHEMA,
        active: 'mail',
        followBrand: false,
        theme: 'dark',
        extra: 1,
      })
    ).toEqual({
      schema: SCHEMA,
      active: 'mail',
      followBrand: false,
      theme: 'dark',
    });
  });

  it('starts fresh from another schema or a broken value', () => {
    expect(validateState({ schema: SCHEMA + 1, active: 'mail' })).toEqual(
      freshState()
    );
    expect(validateState('nope')).toEqual(freshState());
    expect(
      validateState({ schema: SCHEMA, active: '<x>', followBrand: 'yes' })
    ).toEqual(freshState());
  });
});

describe('Werkbank state, field by field', () => {
  it('keeps the other fields when one is broken', () => {
    expect(
      validateState({
        schema: SCHEMA,
        active: 'tasks',
        followBrand: false,
        theme: 'sepia',
      })
    ).toEqual({
      schema: SCHEMA,
      active: 'tasks',
      followBrand: false,
      theme: 'auto',
    });
  });

  it("reads the scaffold's first save without a theme", () => {
    expect(
      validateState({ schema: SCHEMA, active: 'mail', followBrand: true })
    ).toEqual({
      schema: SCHEMA,
      active: 'mail',
      followBrand: true,
      theme: 'auto',
    });
  });
});

describe('Werkbank catalog', () => {
  it('names its own views apart from Macro modules', () => {
    for (const view of NATIVE_VIEWS) {
      expect(view.id.startsWith('werkbank-')).toBe(true);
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
