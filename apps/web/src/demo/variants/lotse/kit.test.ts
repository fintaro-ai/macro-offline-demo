/**
 * Lotse's pure parts: its saved state (validation and the move up from
 * schema 1), its catalog and how its own view joins Macro's modules in the
 * launcher.
 */
import { describe, expect, it } from 'vitest';
import { moduleGroups } from '../kit/launcher';
import { isLive, NATIVE_VIEWS, nativeView, TODAY_VIEW_ID } from './catalog';
import { freshState, LOG_KEEP, SCHEMA, validateState } from './state';

describe('Lotse state', () => {
  it('keeps a valid save and drops unknown fields', () => {
    expect(
      validateState({
        schema: SCHEMA,
        active: 'mail',
        followBrand: false,
        panel: false,
        watching: false,
        log: [{ plan: 'week', at: 1000, extra: 1 }],
        extra: 1,
      })
    ).toEqual({
      schema: SCHEMA,
      active: 'mail',
      followBrand: false,
      panel: false,
      watching: false,
      log: [{ plan: 'week', at: 1000 }],
    });
  });

  it('starts fresh from an unknown schema or a broken value', () => {
    expect(validateState({ schema: SCHEMA + 1, active: 'mail' })).toEqual(
      freshState()
    );
    expect(validateState('nope')).toEqual(freshState());
    expect(
      validateState({ schema: SCHEMA, active: '<x>', followBrand: 'yes' })
    ).toEqual(freshState());
  });

  it('moves a schema 1 save up and keeps what it held', () => {
    expect(
      validateState({
        schema: 1,
        active: 'tasks',
        followBrand: false,
        panel: false,
        log: [{ plan: 'week', at: 5 }],
      })
    ).toEqual({
      ...freshState(),
      active: 'tasks',
      followBrand: false,
    });
  });

  it('drops log entries that name no plan or no real time, and caps the log', () => {
    const entries = [
      { plan: 'nope', at: 1 },
      { plan: 'week', at: -3 },
      { plan: 'week', at: Number.NaN },
      { plan: 'inbox', at: '5' },
      'text',
      ...Array.from({ length: LOG_KEEP + 5 }, (_, at) => ({
        plan: 'today',
        at,
      })),
    ];
    const log = validateState({ schema: SCHEMA, log: entries }).log;
    expect(log).toHaveLength(LOG_KEEP);
    expect(log.every((entry) => entry.plan === 'today')).toBe(true);
  });
});

describe('Lotse catalog', () => {
  it('names its own views apart from Macro modules', () => {
    for (const view of NATIVE_VIEWS) {
      expect(view.id.startsWith('lotse-')).toBe(true);
      expect(isLive(view.id)).toBe(false);
      expect(nativeView(view.id)).toBe(view);
    }
    expect(NATIVE_VIEWS.map((view) => view.id)).toEqual([TODAY_VIEW_ID]);
    expect(isLive('mail')).toBe(true);
  });

  it('lists its own view after Macro modules', () => {
    const groups = moduleGroups(
      [
        { id: 'home', href: '/home' },
        { id: 'mail', href: '/mail' },
      ],
      NATIVE_VIEWS.map((view) => view.id)
    );
    const ids = groups.flatMap((group) => group.ids);
    expect(ids).toEqual(['home', 'mail', TODAY_VIEW_ID]);
    expect(groups.at(-1)?.id).toBe('native');
  });
});
