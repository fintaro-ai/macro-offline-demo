import { describe, expect, it } from 'vitest';
import {
  allowedProperties,
  isSafeToken,
  UMAMI_MAX_EVENT_NAME,
  UMAMI_MAX_PROPERTIES,
  umamiEventName,
} from './properties';

const UUID = '0197a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a6b';

describe('allowedProperties', () => {
  it('keeps closed-set labels, numbers and flags', () => {
    expect(
      allowedProperties({
        entityType: 'md',
        source: 'mobile_dock',
        index: 3,
        enabled: true,
      })
    ).toEqual({
      entityType: 'md',
      source: 'mobile_dock',
      index: 3,
      enabled: true,
    });
  });

  it('drops keys that are not on the list, even with harmless values', () => {
    expect(
      allowedProperties({ entityId: 'task', viewId: 'home', query: 'x' })
    ).toEqual({});
  });

  it('never lets an email, a UUID or free text through an allowed key', () => {
    const kept = allowedProperties({
      source: 'jane.doe@example.com',
      entityType: UUID,
      step: 'Quarterly numbers for ACME',
      action: '01J8ZQ4M7K2N5P6R8S9T0V1W2X',
      method: 'a1b2c3d4e5f6a7b8c9d0',
      reason: 'ticket 1234567',
    });
    expect(kept).toEqual({});
    for (const value of Object.values(kept)) {
      expect(String(value)).not.toMatch(/@/);
      expect(String(value)).not.toContain(UUID);
    }
  });

  it('drops non-finite numbers and objects', () => {
    expect(
      allowedProperties({ index: Number.NaN, rows: Infinity, scope: { a: 1 } })
    ).toEqual({});
  });

  it('keeps at most the properties Umami accepts', () => {
    expect(
      Object.keys(allowedProperties({ index: 1 })).length
    ).toBeLessThanOrEqual(UMAMI_MAX_PROPERTIES);
  });

  it('handles no data', () => {
    expect(allowedProperties(undefined)).toEqual({});
  });
});

describe('umamiEventName', () => {
  it("passes event names that fit inside Umami's limit", () => {
    expect(umamiEventName('open_view')).toBe('open_view');
    expect(
      umamiEventName('sidebar_click_with_a_long_name')?.length
    ).toBeLessThanOrEqual(UMAMI_MAX_EVENT_NAME);
  });

  it('refuses names longer than a token', () => {
    expect(umamiEventName(`a${'b'.repeat(60)}`)).toBeUndefined();
  });

  it('refuses names that are not tokens', () => {
    expect(umamiEventName("opened Jane Doe's doc")).toBeUndefined();
    expect(umamiEventName(UUID)).toBeUndefined();
  });
});

describe('isSafeToken', () => {
  it('rejects empty and long text', () => {
    expect(isSafeToken('')).toBe(false);
    expect(isSafeToken('a'.repeat(41))).toBe(false);
  });
});
