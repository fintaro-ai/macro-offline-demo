import { afterEach, expect, it, vi } from 'vitest';
import { appOrigin, setAppOrigin } from '../utils/appOrigin';

afterEach(() => {
  vi.unstubAllGlobals();
  setAppOrigin(undefined);
});

it('never exports the native webview asset origin as an app link', () => {
  vi.stubGlobal('location', new URL('https://tauri.localhost/app'));
  expect(appOrigin()).toBe('https://workspace.fintaro.ai');
});

it('uses the host app origin for native editor exports', () => {
  vi.stubGlobal('location', new URL('https://tauri.localhost/app'));
  setAppOrigin('https://workspace.example');
  expect(appOrigin()).toBe('https://workspace.example');
});
