import { afterEach, expect, it, vi } from 'vitest';
import { storeListingUrl } from '../mobile/native-update-link';

afterEach(() => vi.unstubAllEnvs());

it('uses the configured store listing for each platform', () => {
  vi.stubEnv('VITE_IOS_APP_STORE_URL', 'https://example.com/ios');
  vi.stubEnv('VITE_ANDROID_PLAY_STORE_URL', 'https://example.com/android');

  expect(storeListingUrl('ios')).toBe('https://example.com/ios');
  expect(storeListingUrl('android')).toBe('https://example.com/android');
});
