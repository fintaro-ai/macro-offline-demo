import { JSDOM } from 'jsdom';
import { afterEach, expect, test, vi } from 'vitest';
import {
  directOidcLogoutUrl,
  directOidcSessionState,
  markDirectOidcSessionEnding,
  usesDirectOidcSession,
} from './direct-oidc-session';

afterEach(() => vi.unstubAllGlobals());

test('the routing hint is restricted to an exact secure test origin and one exact marker', () => {
  expect(
    usesDirectOidcSession(
      'https://macro-test.servas.ai',
      'x=1; macro-auth-next=1'
    )
  ).toBe(true);
  for (const origin of [
    'http://macro-test.servas.ai',
    'https://macro-test.servas.ai.evil',
    'https://macro.fintaro.ai',
  ])
    expect(usesDirectOidcSession(origin, 'macro-auth-next=1')).toBe(false);
  for (const cookie of [
    '',
    'macro-auth-next=0',
    'macro-auth-next=1=evil',
    'macro-auth-next=1; macro-auth-next=0',
  ])
    expect(usesDirectOidcSession('https://macro-test.servas.ai', cookie)).toBe(
      false
    );
});

test('direct logout stays on the exact test origin before provider navigation', () => {
  vi.stubGlobal('location', { origin: 'https://macro-test.servas.ai' });
  vi.stubGlobal('document', { cookie: 'macro-auth-next=1' });
  expect(directOidcLogoutUrl()).toBe(
    'https://macro-test.servas.ai/auth/logout'
  );
  vi.stubGlobal('location', { origin: 'https://legacy.example' });
  expect(directOidcLogoutUrl()).toBeUndefined();
});

test('logout metadata crosses document contexts without containing credentials', () => {
  const dom = new JSDOM('', { url: 'https://macro-test.servas.ai' });
  vi.stubGlobal('document', dom.window.document);
  document.cookie =
    '__Host-macro_session_epoch=11111111-1111-4111-8111-111111111111; path=/; Secure; SameSite=Lax';
  const before = directOidcSessionState();
  expect(before.ending).toBe(false);
  markDirectOidcSessionEnding();
  const after = directOidcSessionState();
  expect(after.ending).toBe(true);
  expect(after.epoch).toBeDefined();
  expect(after.epoch).not.toBe(before.epoch);
  document.cookie =
    '__Host-macro_session_epoch=22222222-2222-4222-8222-222222222222; path=/; Secure; SameSite=Lax';
  document.cookie = '__Host-macro_session_ending=; path=/; Secure; max-age=0';
  expect(directOidcSessionState()).toEqual({
    epoch: '22222222-2222-4222-8222-222222222222',
    ending: false,
  });
  dom.window.close();
});
