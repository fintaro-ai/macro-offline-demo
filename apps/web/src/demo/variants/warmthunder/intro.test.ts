import { describe, expect, it } from 'vitest';
import { type DeskLayout, EMPTY_DESK, linkDesk } from '../kit/desk-layout';
import { DEFAULT_SETTINGS } from './catalog';
import {
  advanceIntroRun,
  deskIntroSteps,
  deskLink,
  deskMatchesLink,
  FOCUS_PARAM,
  hashWithLink,
  INTRO_BESIDE_MS,
  INTRO_CALM_MS,
  INTRO_NATIVE_MS,
  INTRO_OVERVIEW_MS,
  INTRO_RAIL_MS,
  INTRO_TAB_MS,
  INTRO_TABS,
  INTRO_WINDOW_MS,
  type IntroRun,
  introDelay,
  introFromFocusMode,
  introSteps,
  introView,
  introWindow,
  LAYOUT_PARAM,
  linkPairs,
  REVEAL_PARAM,
  readIntroLink,
  SPLIT_PARAM,
  searchWithoutLink,
  shouldRunIntro,
  startIntroRun,
  TAB_PARAM,
  THEME_PARAM,
  WINDOWS_PARAM,
} from './intro';
import {
  defaultState,
  loadState,
  SCHEMA,
  saveState,
  validateState,
} from './state';

const LIVE = ['home', 'mail', 'channels', 'calendar', 'tasks', 'documents'];
const SAVED = { active: 'board', split: 'tasks' };

/** Plays a run the way the shell's clock does: each delay, then advance. */
function play(run: IntroRun): { ms: number; seen: string[]; last: IntroRun } {
  let current = run;
  let ms = 0;
  const seen: string[] = [];
  for (;;) {
    const step = current.steps[current.index]!;
    seen.push('id' in step ? step.id : step.kind);
    const delay = introDelay(step);
    if (delay === undefined) return { ms, seen, last: current };
    ms += delay;
    const next = advanceIntroRun(current);
    if (!next) return { ms, seen, last: current };
    current = next;
  }
}

describe('introduction sequence', () => {
  it('starts calm, shows the rail, the first live tabs, a native view, the split', () => {
    expect(introSteps(LIVE)).toEqual([
      { kind: 'calm' },
      { kind: 'rail' },
      { kind: 'tab', id: 'home' },
      { kind: 'tab', id: 'mail' },
      { kind: 'tab', id: 'channels' },
      { kind: 'tab', id: 'calendar' },
      { kind: 'native', id: 'board' },
      { kind: 'split' },
    ]);
    expect(introSteps(['mail'])).toHaveLength(5);
  });

  it('moves on by itself and waits on the last card', () => {
    const { ms, seen, last } = play(startIntroRun(LIVE));
    expect(seen).toEqual([
      'calm',
      'rail',
      'home',
      'mail',
      'channels',
      'calendar',
      'board',
      'split',
    ]);
    expect(ms).toBe(
      INTRO_CALM_MS +
        INTRO_RAIL_MS +
        INTRO_TABS * INTRO_TAB_MS +
        INTRO_NATIVE_MS
    );
    expect(last.index).toBe(last.steps.length - 1);
    expect(introDelay(last.steps[last.index])).toBeUndefined();
    expect(advanceIntroRun(last)).toBeUndefined();
  });

  it('builds the rail up one tab at a time, the tab in front lit', () => {
    const run = startIntroRun(LIVE);
    expect(introView(SAVED, run.steps, 0, true)).toEqual({
      revealed: [],
      active: 'board',
      split: null,
    });
    const second = introView(SAVED, run.steps, 3, true);
    expect(second).toEqual({
      revealed: ['home', 'mail'],
      active: 'mail',
      split: null,
      spotlight: 'mail',
    });
    const native = introView(SAVED, run.steps, 6, true);
    expect(native.revealed).toEqual([
      'home',
      'mail',
      'channels',
      'calendar',
      'board',
      'notes',
      'agenda',
      'config',
    ]);
    expect(native.active).toBe('board');
  });

  it('walks the light through every tab without building up', () => {
    const run = startIntroRun(LIVE);
    const view = introView(SAVED, run.steps, 4, false);
    expect(view.revealed).toBeUndefined();
    expect(view.spotlight).toBe('channels');
  });

  it('ends on the arrangement as it is, without saving anything of its own', () => {
    const run = startIntroRun(LIVE);
    const last = run.steps.length - 1;
    expect(introView(SAVED, run.steps, last, true)).toEqual(SAVED);
    expect(SAVED).toEqual({ active: 'board', split: 'tasks' });
  });
});

describe('introduction on the window desktop', () => {
  it('opens Mail, Calendar beside it, the board, the overview, a last card', () => {
    const run = startIntroRun(LIVE, 'windows');
    expect(run.steps).toEqual([
      { kind: 'calm' },
      { kind: 'rail' },
      { kind: 'window', id: 'mail' },
      { kind: 'beside', id: 'calendar', with: 'mail' },
      { kind: 'native', id: 'board' },
      { kind: 'overview' },
      { kind: 'done' },
    ]);
    const { ms, last } = play(run);
    expect(last.steps[last.index]).toEqual({ kind: 'done' });
    expect(ms).toBe(
      INTRO_CALM_MS +
        INTRO_RAIL_MS +
        INTRO_WINDOW_MS +
        INTRO_BESIDE_MS +
        INTRO_NATIVE_MS +
        INTRO_OVERVIEW_MS
    );
  });

  it('opens Calendar as its own window where windows cannot stand beside', () => {
    expect(startIntroRun(LIVE, 'windows', 'none').steps.slice(2, 4)).toEqual([
      { kind: 'window', id: 'mail' },
      { kind: 'window', id: 'calendar' },
    ]);
    // From 1024 px a tablet takes halves: Calendar stands beside Mail.
    expect(deskIntroSteps(LIVE, 'halves')[3]).toEqual({
      kind: 'beside',
      id: 'calendar',
      with: 'mail',
    });
  });

  it('falls back to the modules the demo lists', () => {
    expect(deskIntroSteps(['tasks', 'documents']).slice(2, 4)).toEqual([
      { kind: 'window', id: 'tasks' },
      { kind: 'beside', id: 'documents', with: 'tasks' },
    ]);
    expect(deskIntroSteps(['calendar']).map((step) => step.kind)).toEqual([
      'calm',
      'rail',
      'window',
      'native',
      'overview',
      'done',
    ]);
    expect(deskIntroSteps([]).map((step) => step.kind)).toEqual([
      'calm',
      'rail',
      'native',
      'overview',
      'done',
    ]);
  });

  it("waits for each step's window, and for nothing else", () => {
    const steps = deskIntroSteps(LIVE);
    expect(steps.map(introWindow)).toEqual([
      undefined,
      undefined,
      'mail',
      'calendar',
      'board',
      undefined,
      undefined,
    ]);
  });

  it('brings the groups in whole with the rail, and lights the window that flies in', () => {
    const steps = deskIntroSteps(LIVE);
    const at = (index: number) => introView(SAVED, steps, index, true);
    expect(at(0).revealed).toEqual([]);
    expect(at(1).revealed).toBeUndefined();
    expect(at(2)).toMatchObject({ active: 'mail', spotlight: 'mail' });
    expect(at(3)).toMatchObject({ active: 'calendar', spotlight: 'calendar' });
    expect(at(5).spotlight).toBeUndefined();
    expect(at(6)).toEqual(SAVED);
    expect(introView(SAVED, steps, 0, false).revealed).toBeUndefined();
  });
});

describe('introduction start and link', () => {
  it('reads the link from the search and the hash query', () => {
    expect(readIntroLink('?demo-tools&wt-intro=1&wt-focus=0')).toEqual({
      intro: true,
      reveal: undefined,
      focusBlur: false,
      tab: undefined,
      split: undefined,
      windows: undefined,
      layout: undefined,
    });
    expect(
      readIntroLink('?demo-tools', '#/variants/warmthunder?wt-reveal=off')
    ).toMatchObject({ intro: undefined, reveal: false, focusBlur: undefined });
    expect(readIntroLink('?wt-intro=0', '#/x?wt-intro=1').intro).toBe(false);
  });

  it('reads a tab and a split, and nothing that is no tab id', () => {
    expect(readIntroLink('?wt-tab=tasks&wt-split=board')).toMatchObject({
      tab: 'tasks',
      split: 'board',
    });
    expect(readIntroLink('?wt-tab=%3Cscript%3E').tab).toBeUndefined();
  });

  it('reads the desk windows and their layout', () => {
    expect(
      readIntroLink(
        '?wt-windows=mail,calendar,,mail,%3Cb%3E,board&wt-layout=halves'
      )
    ).toMatchObject({
      windows: ['mail', 'calendar', 'board'],
      layout: 'halves',
    });
    expect(readIntroLink('?wt-windows=,&wt-layout=spiral')).toMatchObject({
      windows: undefined,
      layout: undefined,
    });
    expect(
      readIntroLink('?wt-windows=a,b,c,d,e,f,g,h,i,j').windows
    ).toHaveLength(8);
  });

  it('runs once per browser, when the link asks, and not under automation', () => {
    expect(
      shouldRunIntro({ link: {}, introSeen: false, automated: false })
    ).toBe(true);
    expect(
      shouldRunIntro({ link: {}, introSeen: true, automated: false })
    ).toBe(false);
    expect(
      shouldRunIntro({ link: {}, introSeen: false, automated: true })
    ).toBe(false);
    expect(
      shouldRunIntro({
        link: { intro: true },
        introSeen: true,
        automated: true,
      })
    ).toBe(true);
    expect(
      shouldRunIntro({
        link: { intro: false },
        introSeen: false,
        automated: false,
      })
    ).toBe(false);
  });
});

describe('focus option', () => {
  it('defaults to on and keeps its settings and the seen mark', () => {
    expect(DEFAULT_SETTINGS.focusBlur).toBe(true);
    expect(DEFAULT_SETTINGS.introReveal).toBe(true);
    expect(defaultState().introSeen).toBe(false);
    const state = validateState({
      schema: SCHEMA,
      introSeen: true,
      settings: { focusBlur: false, introReveal: 'yes' },
    });
    expect(state.introSeen).toBe(true);
    expect(state.settings.focusBlur).toBe(false);
    expect(state.settings.introReveal).toBe(true);
    expect(validateState({ schema: SCHEMA }).introSeen).toBe(false);

    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    saveState(storage, state);
    expect(loadState(storage)).toMatchObject({
      introSeen: true,
      settings: { focusBlur: false },
    });
  });
});

describe('introFromFocusMode', () => {
  it('maps the demo-wide focus mode onto the kit options', () => {
    expect(introFromFocusMode('focus')).toEqual({ focusBlur: true });
    expect(introFromFocusMode('stage')).toEqual({ focusBlur: true });
    expect(introFromFocusMode('reveal')).toEqual({ reveal: true });
    expect(introFromFocusMode('classic')).toEqual({});
    expect(introFromFocusMode('quiet')).toEqual({});
  });
});

describe('the kit address (wt-* in the hash query)', () => {
  const settings = {
    introReveal: DEFAULT_SETTINGS.introReveal,
    focusBlur: DEFAULT_SETTINGS.focusBlur,
    theme: DEFAULT_SETTINGS.theme,
  };
  const halves: DeskLayout = {
    windows: [
      { id: 'mail', href: '/mail', state: 'normal', snap: 'left' },
      { id: 'tasks', href: '/tasks', state: 'normal', snap: 'right' },
    ],
    order: [1, 0],
    focused: 0,
  };

  it('writes nothing for a kit as it comes', () => {
    expect(
      linkPairs({ settings, tabs: { active: 'mail', split: null } })
    ).toEqual([]);
    expect(linkPairs({ settings, desk: EMPTY_DESK })).toEqual([]);
    // The fresh desk's lone front window, placed by the frame.
    const fresh = {
      windows: [
        { id: 'mail', state: 'normal' as const, snap: 'none' as const },
      ],
      order: [0],
      focused: 0,
    };
    expect(linkPairs({ settings, desk: fresh })).toEqual([]);
    expect(
      linkPairs({
        settings,
        desk: { ...fresh, windows: [{ ...fresh.windows[0], id: 'tasks' }] },
      })
    ).toEqual([[WINDOWS_PARAM, 'tasks']]);
  });

  it('writes what differs, in a fixed order', () => {
    expect(
      linkPairs({
        settings: { introReveal: false, focusBlur: false, theme: 'dark' },
        tabs: { active: 'calendar', split: 'board' },
      })
    ).toEqual([
      [TAB_PARAM, 'calendar'],
      [SPLIT_PARAM, 'board'],
      [REVEAL_PARAM, '0'],
      [FOCUS_PARAM, '0'],
      [THEME_PARAM, 'dark'],
    ]);
  });

  it('names the shown windows front first and the layout they stand in', () => {
    expect(deskLink(halves)).toEqual({
      windows: ['mail', 'tasks'],
      layout: 'halves',
    });
    expect(
      deskLink(linkDesk(['board', 'mail', 'tasks', 'calendar'], 'quarters'))
    ).toEqual({
      windows: ['board', 'mail', 'tasks', 'calendar'],
      layout: 'quarters',
    });
    expect(deskLink(linkDesk(['mail', 'tasks'], 'max')).layout).toBe('max');
    // Free boxes are the device's: the link names the windows only.
    expect(deskLink(linkDesk(['tasks', 'mail']))).toEqual({
      windows: ['tasks', 'mail'],
      layout: undefined,
    });
    // A minimized window is not shown, so the link leaves it out.
    const minimized: DeskLayout = {
      ...halves,
      windows: [
        halves.windows[0]!,
        { ...halves.windows[1]!, state: 'min', snap: 'none' },
      ],
    };
    expect(deskLink(minimized).windows).toEqual(['mail']);
    expect(linkPairs({ settings, desk: halves })).toEqual([
      [WINDOWS_PARAM, 'mail,tasks'],
      [LAYOUT_PARAM, 'halves'],
    ]);
  });

  it('matches a saved desk to the link that names it', () => {
    expect(deskMatchesLink(halves, ['mail', 'tasks'], 'halves')).toBe(true);
    expect(deskMatchesLink(halves, ['tasks', 'mail'], 'halves')).toBe(false);
    expect(deskMatchesLink(halves, ['mail', 'tasks'], undefined)).toBe(false);
    expect(deskMatchesLink(EMPTY_DESK, ['mail'], undefined)).toBe(false);
  });

  it('round-trips through the hash query and reads the theme', () => {
    const pairs = linkPairs({
      settings: { ...settings, theme: 'auto', focusBlur: false },
      tabs: { active: 'tasks', split: 'notes' },
    });
    const hash = hashWithLink('#/variants/warmthunder-tabs', pairs);
    expect(hash).toBe(
      '#/variants/warmthunder-tabs?wt-tab=tasks&wt-split=notes&wt-focus=0&wt-theme=auto'
    );
    const link = readIntroLink('', hash);
    expect(link).toMatchObject({
      tab: 'tasks',
      split: 'notes',
      focusBlur: false,
      theme: 'auto',
    });

    const deskHash = hashWithLink(
      '#/variants/warmthunder',
      linkPairs({ settings, desk: halves })
    );
    expect(deskHash).toBe(
      '#/variants/warmthunder?wt-windows=mail,tasks&wt-layout=halves'
    );
    const deskLinkRead = readIntroLink('', deskHash);
    expect(deskLinkRead).toMatchObject({
      windows: ['mail', 'tasks'],
      layout: 'halves',
    });
    expect(
      deskMatchesLink(halves, deskLinkRead.windows ?? [], deskLinkRead.layout)
    ).toBe(true);
  });

  it('reads system as auto and ignores an unknown theme', () => {
    expect(readIntroLink('?wt-theme=system').theme).toBe('auto');
    expect(readIntroLink('?wt-theme=Dark').theme).toBe('dark');
    expect(readIntroLink('?wt-theme=sepia').theme).toBeUndefined();
  });

  it('replaces only its own keys, drops wt-intro and keeps other keys as written', () => {
    expect(
      hashWithLink(
        '#/variants/warmthunder?wt-intro=1&x=a%20b&wt-tab=mail&flag',
        [[TAB_PARAM, 'calendar']]
      )
    ).toBe('#/variants/warmthunder?x=a%20b&flag&wt-tab=calendar');
    expect(hashWithLink('#/variants/warmthunder?wt-intro=0', [])).toBe(
      '#/variants/warmthunder'
    );
  });

  it('moves the parameters out of the query before the hash', () => {
    expect(
      searchWithoutLink(
        '?demo-ui=warmthunder&wt-intro=1&demo-tools&wt-tab=mail'
      )
    ).toBe('?demo-ui=warmthunder&demo-tools');
    expect(searchWithoutLink('?wt-intro=0')).toBe('');
    expect(searchWithoutLink('')).toBe('');
  });
});
