/** The desk toolbar's logic: dock order, tool states, rover keys, commands. */
import { describe, expect, it } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import {
  type CommandEntry,
  dockAction,
  dockItems,
  frontWindow,
  mergeOrder,
  resolveCommand,
  roveStop,
  roveTarget,
  type ToolContext,
  toolStates,
} from './toolbar-model';

function win(
  pane: string,
  patch: Partial<VariantWindowInfo> = {}
): VariantWindowInfo {
  return {
    pane,
    viewId: pane,
    title: pane,
    href: `/${pane}`,
    rect: { left: 0.1, top: 0.1, width: 0.5, height: 0.5 },
    state: 'normal',
    snap: 'none',
    active: false,
    z: 0,
    ...patch,
  };
}

function context(patch: Partial<ToolContext> = {}): ToolContext {
  return {
    desk: true,
    covered: false,
    windows: [win('mail'), win('tasks', { active: true, z: 1 })],
    halves: true,
    overview: false,
    desktop: false,
    ...patch,
  };
}

describe('frontWindow', () => {
  it('is the active window that shows, else the topmost one that shows', () => {
    expect(frontWindow([win('a', { active: true }), win('b')])?.pane).toBe('a');
    expect(
      frontWindow([win('a'), win('b'), win('c', { state: 'min' })])?.pane
    ).toBe('b');
    expect(
      frontWindow([win('a', { active: true, state: 'min' }), win('b')])?.pane
    ).toBe('b');
    expect(frontWindow([win('a', { state: 'min' })])).toBeUndefined();
    expect(frontWindow([])).toBeUndefined();
  });
});

describe('toolStates', () => {
  it('lets every tool run on a desk with two shown windows and room', () => {
    const states = toolStates(context());
    for (const state of Object.values(states)) expect(state.enabled).toBe(true);
  });

  it('blocks all of them off the desk or under a kit view, for that reason', () => {
    for (const patch of [{ desk: false }, { covered: true }]) {
      for (const state of Object.values(toolStates(context(patch)))) {
        expect(state).toEqual({ enabled: false, why: 'desk' });
      }
    }
  });

  it('needs a window to enter overview, desktop and the halves', () => {
    const states = toolStates(context({ windows: [] }));
    expect(states.overview).toEqual({ enabled: false, why: 'window' });
    expect(states.desktop).toEqual({ enabled: false, why: 'window' });
    expect(states.left).toEqual({ enabled: false, why: 'window' });
    expect(states.tidy).toEqual({ enabled: false, why: 'window' });
  });

  it('needs two shown windows to tidy', () => {
    const one = toolStates(
      context({
        windows: [win('a', { active: true }), win('b', { state: 'min' })],
      })
    );
    expect(one.tidy).toEqual({ enabled: false, why: 'window' });
    expect(one.left.enabled).toBe(true);
  });

  it('says a narrow desk needs more room for the halves only', () => {
    const states = toolStates(context({ halves: false }));
    expect(states.left).toEqual({ enabled: false, why: 'wide' });
    expect(states.right).toEqual({ enabled: false, why: 'wide' });
    expect(states.overview.enabled).toBe(true);
    expect(states.tidy.enabled).toBe(true);
  });

  it('only leaves overview or desktop while one is on', () => {
    const overview = toolStates(context({ overview: true }));
    expect(overview.overview.enabled).toBe(true);
    expect(overview.left.enabled).toBe(false);
    expect(overview.tidy.enabled).toBe(false);
    const away = toolStates(context({ desktop: true, windows: [] }));
    expect(away.desktop.enabled).toBe(true);
  });
});

describe('dock', () => {
  it('keeps each window where it was and adds a new one at the end', () => {
    const first = mergeOrder([], [win('a'), win('b')]);
    expect(first).toEqual(['a', 'b']);
    // Stacking changed, the order did not; the same array comes back.
    expect(mergeOrder(first, [win('b'), win('a')])).toBe(first);
    expect(mergeOrder(first, [win('a'), win('c'), win('b')])).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(mergeOrder(['a', 'b', 'c'], [win('c'), win('a')])).toEqual([
      'a',
      'c',
    ]);
  });

  it('names each item front, open or min, with the module for its icon', () => {
    const windows = [
      win('a', { viewId: 'mail', title: 'Mail' }),
      win('b', { active: true, viewId: 'tasks' }),
      win('c', { state: 'min' }),
    ];
    const items = dockItems(['a', 'b', 'c'], windows);
    expect(items.map((item) => item.state)).toEqual(['open', 'front', 'min']);
    expect(items[0]).toMatchObject({ pane: 'a', id: 'mail', title: 'Mail' });
  });

  it('skips a pane the report no longer holds', () => {
    expect(dockItems(['gone', 'a'], [win('a')]).map((i) => i.pane)).toEqual([
      'a',
    ]);
  });

  it('stops at the cap but keeps the window in front', () => {
    const windows = ['a', 'b', 'c', 'd'].map((pane) =>
      win(pane, { active: pane === 'd' })
    );
    const items = dockItems(['a', 'b', 'c', 'd'], windows, 3);
    expect(items.map((item) => item.pane)).toEqual(['a', 'b', 'd']);
    const plain = dockItems(['a', 'b', 'c', 'd'], windows.slice(0, 3), 3);
    expect(plain).toHaveLength(3);
  });

  it('presses like a task bar: restore, minimize the front, raise the rest', () => {
    expect(dockAction('min')).toBe('restore');
    expect(dockAction('front')).toBe('minimize');
    expect(dockAction('open')).toBe('focus');
  });
});

describe('rover keys', () => {
  const ids = ['w:a', 'w:b', 't:overview'];

  it('steps with the arrows and wraps at both ends', () => {
    expect(roveTarget(ids, 'w:a', 'ArrowRight')).toBe('w:b');
    expect(roveTarget(ids, 't:overview', 'ArrowRight')).toBe('w:a');
    expect(roveTarget(ids, 'w:a', 'ArrowLeft')).toBe('t:overview');
    expect(roveTarget(ids, 'w:b', 'ArrowLeft')).toBe('w:a');
  });

  it('jumps with Home and End and ignores other keys', () => {
    expect(roveTarget(ids, 'w:b', 'Home')).toBe('w:a');
    expect(roveTarget(ids, 'w:b', 'End')).toBe('t:overview');
    expect(roveTarget(ids, 'w:b', 'a')).toBeUndefined();
    expect(roveTarget([], undefined, 'Home')).toBeUndefined();
  });

  it('starts from the first item when nothing is current', () => {
    expect(roveTarget(ids, undefined, 'ArrowRight')).toBe('w:a');
  });

  it('keeps the one Tab stop while it exists, else the first item', () => {
    expect(roveStop(ids, 'w:b')).toBe('w:b');
    expect(roveStop(ids, 'w:gone')).toBe('w:a');
    expect(roveStop(ids, undefined)).toBe('w:a');
    expect(roveStop([], 'x')).toBeUndefined();
  });
});

describe('resolveCommand', () => {
  const entries: CommandEntry[] = [
    { id: 'mail', labels: ['Mail', 'Mail'] },
    { id: 'calendar', labels: ['Calendar', 'Kalender'] },
    { id: 'tasks', labels: ['Tasks', 'Aufgaben'] },
    { id: 'lotse-today', labels: ['Today', 'Heute'] },
  ];

  it('opens an entry by name, id or either language, whatever the case', () => {
    expect(resolveCommand('Mail', entries)).toEqual({
      kind: 'open',
      id: 'mail',
    });
    expect(resolveCommand('  KALENDER ', entries)).toEqual({
      kind: 'open',
      id: 'calendar',
    });
    expect(resolveCommand('calendar', entries)).toEqual({
      kind: 'open',
      id: 'calendar',
    });
    expect(resolveCommand('heute', entries)).toEqual({
      kind: 'open',
      id: 'lotse-today',
    });
  });

  it('lets an entry name beat a plan keyword', () => {
    // "mail" is also a keyword of the inbox plan.
    expect(resolveCommand('mail', entries).kind).toBe('open');
    expect(resolveCommand('Mail aufräumen', entries).kind).toBe('plan');
  });

  it('finds the window tools in English and German, with umlauts either way', () => {
    const tool = (text: string) => {
      const command = resolveCommand(text, entries);
      return command.kind === 'tool' ? command.tool : command.kind;
    };
    expect(tool('Overview')).toBe('overview');
    expect(tool('Übersicht')).toBe('overview');
    expect(tool('uebersicht')).toBe('overview');
    expect(tool('Alle Fenster')).toBe('overview');
    expect(tool('Schreibtisch zeigen')).toBe('desktop');
    expect(tool('show desktop')).toBe('desktop');
    expect(tool('links')).toBe('left');
    expect(tool('Snap right')).toBe('right');
    expect(tool('Rechts andocken')).toBe('right');
    expect(tool('Fenster ordnen')).toBe('tidy');
    expect(tool('tile')).toBe('tidy');
  });

  it('takes a tool word inside a longer text for no tool', () => {
    expect(resolveCommand('left behind', entries).kind).toBe('search');
  });

  it('opens the pilot panel', () => {
    expect(resolveCommand('Pilot', entries)).toEqual({ kind: 'pilot' });
    expect(resolveCommand('Assistent', entries)).toEqual({ kind: 'pilot' });
  });

  it('hands a sentence to the pilot as its plan', () => {
    const command = resolveCommand('Clear the inbox', entries);
    expect(command.kind === 'plan' && command.plan.id).toBe('inbox');
    const german = resolveCommand('Woche vorbereiten', entries);
    expect(german.kind === 'plan' && german.plan.id).toBe('week');
    const day = resolveCommand('Plan today', entries);
    expect(day.kind === 'plan' && day.plan.id).toBe('today');
  });

  it('opens the one entry whose name starts with the text', () => {
    expect(resolveCommand('kal', entries)).toEqual({
      kind: 'open',
      id: 'calendar',
    });
    // Two letters are too short a start to mean an entry.
    expect(resolveCommand('ta', entries).kind).toBe('search');
  });

  it('does not take a prefix that more than one entry shares', () => {
    const two: CommandEntry[] = [
      { id: 'a', labels: ['Notes'] },
      { id: 'b', labels: ['Notifications'] },
    ];
    expect(resolveCommand('not', two).kind).toBe('search');
  });

  it('sends anything else to the search, text kept', () => {
    expect(resolveCommand('  order pizza ', entries)).toEqual({
      kind: 'search',
      text: 'order pizza',
    });
  });

  it('knows blank text as nothing', () => {
    expect(resolveCommand('   ', entries)).toEqual({ kind: 'none' });
    expect(resolveCommand('?!', entries)).toEqual({ kind: 'none' });
  });
});
