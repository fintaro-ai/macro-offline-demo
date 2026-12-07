import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './catalog';
import {
  advanceIntroRun,
  frameDepth,
  INTRO_CALM_MS,
  INTRO_WINDOW_MS,
  type IntroRun,
  introDelay,
  introFromFocusMode,
  introSteps,
  introView,
  readIntroLink,
  shouldRunIntro,
  startIntroRun,
} from './intro';
import { computeLayout, type LayoutEnv } from './layout';
import {
  defaultState,
  loadState,
  SCHEMA,
  saveState,
  validateState,
  type WtSpace,
} from './state';

const WIDE: LayoutEnv = {
  W: 1300,
  H: 820,
  viewportWidth: 1400,
  compact: false,
};

function macroSpace(patch: Partial<WtSpace> = {}): WtSpace {
  return { ...defaultState().spaces[0]!, ...patch };
}

function targetsAt(space: WtSpace, run: IntroRun, reveal: boolean) {
  return computeLayout({
    env: WIDE,
    space: introView(space, run.steps, run.index, reveal),
    overview: false,
    gap: 16,
    stageLabels: true,
    stagePage: 0,
  }).targets;
}

/** Plays a run the way the shell's clock does: each delay, then advance. */
function play(run: IntroRun): { ms: number; seen: string[]; last: IntroRun } {
  let current = run;
  let ms = 0;
  const seen: string[] = [];
  for (;;) {
    const step = current.steps[current.index]!;
    seen.push(step.kind === 'window' ? step.id : step.kind);
    const delay = introDelay(step);
    if (delay === undefined) return { ms, seen, last: current };
    ms += delay;
    const next = advanceIntroRun(current);
    if (!next) return { ms, seen, last: current };
    current = next;
  }
}

describe('introduction sequence', () => {
  it('starts calm, shows every shown window in order, then the spaces', () => {
    const space = macroSpace();
    space.windows = space.windows.map((win) =>
      win.id === 'tasks' ? { ...win, minimized: true } : win
    );
    expect(introSteps(space)).toEqual([
      { kind: 'calm' },
      { kind: 'window', id: 'mail' },
      { kind: 'window', id: 'documents' },
      { kind: 'window', id: 'channels' },
      { kind: 'window', id: 'calendar' },
      { kind: 'spaces' },
    ]);
  });

  it('moves on by itself and waits on the last card', () => {
    const { ms, seen, last } = play(startIntroRun(macroSpace()));
    expect(seen).toEqual([
      'calm',
      'mail',
      'documents',
      'channels',
      'tasks',
      'calendar',
      'spaces',
    ]);
    expect(ms).toBe(INTRO_CALM_MS + 5 * INTRO_WINDOW_MS);
    expect(last.index).toBe(last.steps.length - 1);
    expect(introDelay(last.steps[last.index])).toBeUndefined();
    expect(advanceIntroRun(last)).toBeUndefined();
  });

  it('builds the desktop up one window at a time', () => {
    const space = macroSpace({ mode: 'duo', active: 'calendar' });
    const run = startIntroRun(space);

    const calm = targetsAt(space, run, true);
    expect([...calm.values()].every((t) => t.type === 'hidden')).toBe(true);

    const second = { ...run, index: 2 };
    const targets = targetsAt(space, second, true);
    expect(targets.get('documents')?.type).toBe('active');
    expect(targets.get('mail')?.type).toBe('stage');
    expect(targets.get('channels')?.type).toBe('hidden');
    expect(targets.get('calendar')?.type).toBe('hidden');
  });

  it('walks the focus through every window without building up', () => {
    const space = macroSpace();
    const run = startIntroRun(space);
    const calm = targetsAt(space, run, false);
    expect([...calm.values()].every((t) => t.type === 'stage')).toBe(true);
    const third = targetsAt(space, { ...run, index: 3 }, false);
    expect(third.get('channels')?.type).toBe('active');
    expect(third.get('calendar')?.type).toBe('stage');
  });

  it('ends on the space as it is, without saving anything of its own', () => {
    const space = macroSpace({ mode: 'free', view: 'max', active: 'tasks' });
    const run = startIntroRun(space);
    const last = run.steps.length - 1;
    expect(introView(space, run.steps, last, true)).toBe(space);
    const mid = introView(space, run.steps, 1, true);
    // A replay over a maximized free space shows the stage, not max/free.
    expect(mid.mode).toBe('stage');
    expect(mid.view).toBe('normal');
    expect(space.mode).toBe('free');
    expect(space.view).toBe('max');
    expect(space.windows.every((win) => !win.closed)).toBe(true);
  });
});

describe('introduction start and link', () => {
  it('reads the link from the search and the hash query', () => {
    expect(readIntroLink('?demo-tools&wt-intro=1&wt-focus=0')).toEqual({
      intro: true,
      reveal: undefined,
      focusBlur: false,
    });
    expect(
      readIntroLink('?demo-tools', '#/variants/warmthunder?wt-reveal=off')
    ).toEqual({ intro: undefined, reveal: false, focusBlur: undefined });
    expect(readIntroLink('?wt-intro=0', '#/x?wt-intro=1').intro).toBe(false);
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
  it('steps back the windows out of focus only while it is on', () => {
    expect(frameDepth('stage', false, true)).toBe('back');
    expect(frameDepth('free', false, true)).toBe('back');
    expect(frameDepth('active', false, true)).toBeUndefined();
    expect(frameDepth('overview', true, true)).toBeUndefined();
    expect(frameDepth('stage', true, true)).toBeUndefined();
    expect(frameDepth('stage', false, false)).toBeUndefined();
  });

  it('defaults to on and keeps its settings and the seen mark', () => {
    expect(DEFAULT_SETTINGS.focusBlur).toBe(true);
    expect(DEFAULT_SETTINGS.introReveal).toBe(true);
    expect(defaultState().introSeen).toBe(false);
    const state = validateState({
      schema: SCHEMA,
      introSeen: true,
      settings: { focusBlur: false, introReveal: 'yes' },
      spaces: [],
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
