import { parseInternalAppLink } from '@core/util/macroAppUrl';
import { expect, it, vi } from 'vitest';
import { macroCallUrl } from './macro-call-link';

vi.mock('@core/util/webOrigin', () => ({
  getWebOrigin: () => 'https://workspace.fintaro.ai',
}));

it.each(['workspace.fintaro.ai', 'macro.fintaro.ai', 'macro.servas.ai'])(
  'recognizes meeting and pasted app links on %s after migration',
  (host) => {
    const url = `https://${host}/app/meet/join/01955c94-2576-7f3a-9d60-173d74b7f812`;
    expect(macroCallUrl(`${url}?source=calendar#join`)).toBe(url);
    expect(
      parseInternalAppLink(`https://${host}/app/booking/abc#receipt`)
    ).toEqual({
      path: '/booking/abc',
      query: '',
      fragment: 'receipt',
    });
  }
);

it.each([
  'https://macro.fintaro.ai.evil.example',
  'https://macro.servas.ai:8443',
  'https://workspace.fintaro.ai@evil.example',
  'http://macro.fintaro.ai',
  'http://www.macro.fintaro.ai:8443',
  'ftp://www.workspace.fintaro.ai',
])('rejects links from %s', (origin) => {
  expect(
    macroCallUrl(`${origin}/app/meet/join/01955c94-2576-7f3a-9d60-173d74b7f812`)
  ).toBeUndefined();
  expect(parseInternalAppLink(`${origin}/app/booking/abc`)).toBeNull();
});

it('rejects credential-bearing aliases', () => {
  const url = new URL('https://www.macro.servas.ai/app/booking/abc');
  url.username = 'user';
  expect(parseInternalAppLink(url.toString())).toBeNull();
  expect(macroCallUrl(url.toString())).toBeUndefined();
});
