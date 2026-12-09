/**
 * Werkbank's rules about the windows of its desk: the one in front, the
 * window a step key brings forward, snap keys, Zoom and what the dock is told.
 */
import { interfaceLanguageReady, setInterfaceLanguage } from '@app/lib/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import {
  cyclePane,
  frontWindow,
  localWindowTitle,
  minimizedWindows,
  panesToTell,
  snapKeyAction,
  windowEntry,
  windowName,
  zoomOp,
} from './desk';

function win(
  pane: string,
  z: number,
  extra: Partial<VariantWindowInfo> = {}
): VariantWindowInfo {
  return {
    pane,
    viewId: 'mail',
    title: pane,
    href: '/mail',
    rect: { left: 0, top: 0, width: 0.5, height: 0.5 },
    state: 'normal',
    snap: 'none',
    active: false,
    z,
    ...extra,
  };
}

describe('frontWindow', () => {
  it('is the active window that shows', () => {
    const list = [win('a', 0, { active: true }), win('b', 1)];
    expect(frontWindow(list)?.pane).toBe('a');
  });

  it('skips a minimized active window for the top one that shows', () => {
    const list = [
      win('a', 0),
      win('b', 1),
      win('c', 2, { active: true, state: 'min' }),
    ];
    expect(frontWindow(list)?.pane).toBe('b');
  });

  it('is none without a window showing', () => {
    expect(frontWindow([win('a', 0, { state: 'min' })])).toBeUndefined();
    expect(frontWindow([])).toBeUndefined();
  });
});

describe('windows put away and entries', () => {
  it('lists the minimized windows', () => {
    const list = [win('a', 0), win('b', 1, { state: 'min' })];
    expect(minimizedWindows(list).map((each) => each.pane)).toEqual(['b']);
  });

  it('names a window by its module or its kit view', () => {
    expect(windowEntry(win('a', 0))).toBe('mail');
    expect(
      windowEntry(win('a', 0, { viewId: undefined, native: 'x-view' }))
    ).toBe('x-view');
  });
});

describe('cyclePane', () => {
  const list = [win('a', 0), win('b', 1), win('c', 2, { state: 'min' })];

  it('steps forward to the window furthest back', () => {
    expect(cyclePane(list, false)).toBe('a');
  });

  it('steps back to the window just behind the front', () => {
    const three = [win('a', 0), win('b', 1), win('c', 2)];
    expect(cyclePane(three, true)).toBe('b');
  });

  it('does nothing with fewer than two windows showing', () => {
    expect(cyclePane([win('a', 0)], false)).toBeUndefined();
  });
});

describe('snapKeyAction and zoomOp', () => {
  it('snaps halves, maximizes up, and minimizes or restores down', () => {
    const free = { state: 'normal', snap: 'none' } as const;
    expect(snapKeyAction('left', free)).toBe('left');
    expect(snapKeyAction('up', free)).toBe('maximize');
    expect(snapKeyAction('up', { state: 'max', snap: 'none' })).toBe('restore');
    expect(snapKeyAction('down', free)).toBe('minimize');
    expect(snapKeyAction('down', { state: 'normal', snap: 'left' })).toBe(
      'restore'
    );
  });

  it('zooms a free window to fill the desk and a filled one back', () => {
    expect(zoomOp({ pane: 'a', state: 'normal' })).toEqual({
      op: 'maximize',
      pane: 'a',
    });
    expect(zoomOp({ pane: 'a', state: 'max' })).toEqual({
      op: 'restore',
      pane: 'a',
    });
  });
});

describe('panesToTell', () => {
  it('tells the window in front once, and again after it was minimized', () => {
    const first = panesToTell([win('a', 0, { active: true })], new Set());
    expect(first.tell).toEqual(['a']);
    const second = panesToTell([win('a', 0, { active: true })], first.told);
    expect(second.tell).toEqual([]);
    const away = panesToTell([win('a', 0, { state: 'min' })], second.told);
    expect(away.told.has('a')).toBe(false);
    const back = panesToTell([win('a', 0, { active: true })], away.told);
    expect(back.tell).toEqual(['a']);
  });

  it('forgets a pane that closed', () => {
    const closed = panesToTell([win('b', 0, { active: true })], new Set(['a']));
    expect(closed.told.has('a')).toBe(false);
    expect(closed.tell).toEqual(['b']);
  });
});

describe('windowName', () => {
  it('names a module window by its module, else by the reported title', () => {
    expect(
      windowName(win('a', 0, { viewId: 'mail', title: 'Posteingang' }))
    ).toBe('Email');
    expect(
      windowName(win('a', 0, { viewId: 'no-such-module', title: 'Sketch' }))
    ).toBe('Sketch');
    expect(
      windowName(win('a', 0, { viewId: undefined, title: 'Sketch' }))
    ).toBe('Sketch');
  });
});

describe('localWindowTitle', () => {
  afterEach(() => setInterfaceLanguage('en'));

  it('names a root window in the interface language, and leaves other titles', async () => {
    setInterfaceLanguage('de');
    await interfaceLanguageReady(5000);
    expect(localWindowTitle('Tasks')).toBe('Aufgaben');
    expect(localWindowTitle('Calendar')).toBe('Kalender');
    expect(localWindowTitle('Email')).toBe('E-Mail');
    expect(localWindowTitle('Channels')).toBe('Chat');
    expect(localWindowTitle('Quarterly plan')).toBe('Quarterly plan');
    setInterfaceLanguage('en');
    expect(localWindowTitle('Tasks')).toBe('Tasks');
    expect(localWindowTitle('Quarterly plan')).toBe('Quarterly plan');
  });
});
