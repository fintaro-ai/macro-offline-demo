import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPendingWipe } from './lifecycle';
import { writeDemoMeta } from './store/meta';
import { DEMO_TOOLS_STORAGE_KEY } from './tools';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
});
afterEach(() => vi.unstubAllGlobals());

describe('the boot wipe', () => {
  it.each([true, false])(
    'keeps ?demo-tools remembered (keepWorlds: %s)',
    (keepWorlds) => {
      localStorage.setItem(DEMO_TOOLS_STORAGE_KEY, '1');
      localStorage.setItem('interface-language-v1', 'de');
      writeDemoMeta({
        locale: 'en',
        pendingWipe: { scope: 'all', databases: [], keepWorlds },
      });

      applyPendingWipe();

      expect(localStorage.getItem(DEMO_TOOLS_STORAGE_KEY)).toBe('1');
      expect(localStorage.getItem('interface-language-v1')).toBeNull();
      expect(localStorage.getItem('macro-demo:meta')).not.toBeNull();
    }
  );
});
