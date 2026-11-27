import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readHidePreviews,
  writeHidePreviews,
} from './notification-preview-setting';

describe('hide message previews', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the saved value when storage rejects the write', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => 'true',
      setItem: () => {
        throw new DOMException('Storage quota reached', 'QuotaExceededError');
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => writeHidePreviews(false)).toThrow('Storage quota reached');
    expect(readHidePreviews()).toBe(true);
  });

  it('protects previews when storage cannot be read or is missing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    expect(readHidePreviews()).toBe(true);
    vi.stubGlobal('localStorage', undefined);
    expect(readHidePreviews()).toBe(true);
    expect(() => writeHidePreviews(false)).toThrow();
  });
});
