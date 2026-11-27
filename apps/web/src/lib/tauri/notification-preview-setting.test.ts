import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readHidePreviews,
  writeHidePreviews,
} from './notification-preview-setting';

describe('hide message previews', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stays on for the session when storage rejects the write', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('Storage quota reached', 'QuotaExceededError');
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    writeHidePreviews(true);

    expect(readHidePreviews()).toBe(true);
    writeHidePreviews(false);
    expect(readHidePreviews()).toBe(false);
  });
});
