import { afterEach, describe, expect, it } from 'vitest';
import {
  applyFocusBootParam,
  DEMO_FOCUS_MODES,
  DEMO_FOCUS_STORAGE_KEY,
  focusModeRequest,
  isDemoFocusMode,
  readFocusMode,
  writeFocusMode,
} from './mode';

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
});

describe('focusModeRequest', () => {
  it('reads every mode by its id', () => {
    for (const mode of DEMO_FOCUS_MODES) {
      expect(focusModeRequest(mode)).toBe(mode);
    }
  });

  it('reads the German words and ignores case and spaces', () => {
    expect(focusModeRequest(' Aufbauen ')).toBe('reveal');
    expect(focusModeRequest('FOKUS')).toBe('focus');
    expect(focusModeRequest('bühne')).toBe('stage');
    expect(focusModeRequest('ruhig')).toBe('quiet');
    expect(focusModeRequest('klassisch')).toBe('classic');
  });

  it('refuses what it does not know', () => {
    expect(focusModeRequest('blur')).toBeUndefined();
    expect(focusModeRequest('')).toBeUndefined();
    expect(focusModeRequest(null)).toBeUndefined();
    expect(isDemoFocusMode('fokus')).toBe(false);
  });
});

describe('the stored mode', () => {
  it('is classic without storage and for an unknown value', () => {
    expect(readFocusMode()).toBe('classic');
    localStorage.setItem(DEMO_FOCUS_STORAGE_KEY, 'blur');
    expect(readFocusMode()).toBe('classic');
  });

  it('keeps a chosen mode and leaves nothing behind for classic', () => {
    writeFocusMode('stage');
    expect(readFocusMode()).toBe('stage');
    writeFocusMode('classic');
    expect(localStorage.getItem(DEMO_FOCUS_STORAGE_KEY)).toBeNull();
  });
});

describe('applyFocusBootParam', () => {
  it("stores the link's mode and keeps the parameter", () => {
    history.replaceState(null, '', '/?demo-focus=fokus&demo-tools#/mail');
    applyFocusBootParam();
    expect(readFocusMode()).toBe('focus');
    const params = new URLSearchParams(location.search);
    expect(params.get('demo-focus')).toBe('fokus');
    expect(params.has('demo-tools')).toBe(true);
    expect(location.hash).toBe('#/mail');
  });

  it('ignores an unknown value and keeps the stored mode', () => {
    writeFocusMode('quiet');
    history.replaceState(null, '', '/?demo-focus=nope');
    applyFocusBootParam();
    expect(readFocusMode()).toBe('quiet');
    expect(location.search).toBe('?demo-focus=nope');
  });

  it('changes nothing without the parameter', () => {
    writeFocusMode('reveal');
    history.replaceState(null, '', '/?demo-tools');
    applyFocusBootParam();
    expect(readFocusMode()).toBe('reveal');
    expect(location.search).toBe('?demo-tools');
  });
});
