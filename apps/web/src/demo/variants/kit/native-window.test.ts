import { describe, expect, it } from 'vitest';
import { nativeViewOf, nativeWindowHref } from './native-window';

describe('native windows', () => {
  it('gives each kit view its own pane route and reads it back', () => {
    expect(nativeWindowHref('board')).toBe('/wt-native/board');
    expect(nativeViewOf('/wt-native/agenda')).toBe('agenda');
    expect(nativeViewOf('/wt-native/notes?s0.x=1')).toBe('notes');
    expect(nativeViewOf('/wt-native/mail')).toBeUndefined();
    expect(nativeViewOf('/mail')).toBeUndefined();
    expect(nativeViewOf('/x/wt-native/board')).toBeUndefined();
  });
});
