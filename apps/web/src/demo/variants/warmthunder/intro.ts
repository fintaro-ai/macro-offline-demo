/**
 * Warmthunder's introduction ("Einstieg") and the kit's link parameters, as
 * plain functions the shell drives and the tests check.
 *
 * The introduction runs once when the kit opens fresh. In the tab layout:
 * a calm start, the rail, then the first live tabs one by one (each really
 * opened in the live frame, so it is fast now), a native view, and a last
 * card that offers the split (a live tab beside a native one). It saves
 * nothing there: the shell shows `introView(…)` instead of the saved
 * arrangement while it runs, so finishing or skipping it leaves that as it
 * was.
 *
 * On the window desktop (`deskIntroSteps`) the windows are real: a calm
 * desktop, the launcher's groups come in, Mail flies in, Calendar snaps
 * right while Mail moves left, the board flies in, a short overview, and a
 * last card that keeps the windows or starts empty. Each window step waits
 * until the frame reports its window (or `INTRO_WINDOW_WAIT_MS`), so a slow
 * first load does not cut a module's time short.
 *
 * Link parameters (before the hash, or in the hash's own query):
 * - `wt-intro=1` runs it now, `wt-intro=0` never on this load;
 * - `wt-reveal=1|0` brings the tabs in one at a time, or not;
 * - `wt-focus=1|0` turns the focus depth on or off;
 * - `wt-tab=<id>` opens a tab (on the window desktop: brings its window to
 *   the front), `wt-split=<id>` puts one beside it (on the desk: snapped
 *   right, with the front window snapped left);
 * - `wt-windows=mail,calendar,board` opens those windows on the desk, the
 *   first in front, and `wt-layout=free|halves|quarters|max` lays them out.
 * - `wt-theme=light|dark|auto` sets the kit's own colour mode.
 * `wt-reveal`, `wt-focus` and `wt-theme` are written into the kit's
 * settings, the others into the arrangement of the layout the link opens.
 * The demo-wide focus mode (`introFromFocusMode`) applies for the load
 * only, and a `wt-*` parameter wins over it.
 *
 * The kit keeps its address current (`linkPairs`, `hashWithLink`): the
 * shell writes every parameter that differs from the kit's defaults into
 * the variant route's hash query (`#/variants/warmthunder?wt-tab=calendar`),
 * through the router with replace, so a reload or a copied address opens
 * the same arrangement. A parameter left out keeps what this browser saved.
 * `wt-intro` is one-shot: it is never written and goes once the kit has
 * read it, and the parameters before the hash move into the hash query.
 */
import type { DemoFocusMode } from '../../focus/mode';
import {
  DESK_LINK_LAYOUTS,
  type DeskLayout,
  type DeskLinkLayout,
  linkDesk,
  WINDOW_SOFT_CAP,
} from '../kit/desk-layout';
import type { DragPolicy } from '../kit/float/geometry';
import {
  DEFAULT_SETTINGS,
  NATIVE_TABS,
  type WtSettings,
  type WtTheme,
} from './catalog';

export const INTRO_PARAM = 'wt-intro';
export const REVEAL_PARAM = 'wt-reveal';
export const FOCUS_PARAM = 'wt-focus';
export const TAB_PARAM = 'wt-tab';
export const SPLIT_PARAM = 'wt-split';
/** The window desktop's windows, front first: `wt-windows=mail,calendar,board`. */
export const WINDOWS_PARAM = 'wt-windows';
/** How a link lays those windows out: `wt-layout=free|halves|quarters|max`. */
export const LAYOUT_PARAM = 'wt-layout';
/** The kit's own colour mode: `wt-theme=light|dark|auto`. */
export const THEME_PARAM = 'wt-theme';

/** Every parameter the kit reads, in the order the address writes them. */
export const LINK_PARAMS = [
  TAB_PARAM,
  SPLIT_PARAM,
  WINDOWS_PARAM,
  LAYOUT_PARAM,
  REVEAL_PARAM,
  FOCUS_PARAM,
  THEME_PARAM,
  INTRO_PARAM,
] as const;

/** The tab in front of a fresh arrangement (`state.ts`, `defaultState`). */
export const DEFAULT_LINK_TAB = 'mail';

export type IntroStep =
  | { kind: 'calm' }
  | { kind: 'rail' }
  | { kind: 'tab'; id: string }
  | { kind: 'native'; id: string }
  | { kind: 'split' }
  /** The window desktop: module `id`'s window flies in from the launcher. */
  | { kind: 'window'; id: string }
  /** Module `id`'s window snaps right, `with`'s window moves left. */
  | { kind: 'beside'; id: string; with: string }
  /** The windows side by side for a moment (the overview). */
  | { kind: 'overview' }
  /** The window desktop's last card: keep the windows, or start empty. */
  | { kind: 'done' };

/** The layout an introduction runs in. */
export type IntroLayout = 'tabs' | 'windows';

/** How long a step stays before the next one; the last waits for a click. */
export const INTRO_CALM_MS = 2400;
export const INTRO_RAIL_MS = 2600;
/** Counted from the frame's first paint: a tab switch takes well under 1 s. */
export const INTRO_TAB_MS = 1800;
export const INTRO_NATIVE_MS = 3200;
/** Live tabs the introduction walks through. */
export const INTRO_TABS = 4;
/** A window's step, counted from the frame's report of that window. */
export const INTRO_WINDOW_MS = 2200;
export const INTRO_BESIDE_MS = 2600;
export const INTRO_OVERVIEW_MS = 2400;
/** A window step whose window the frame never reports moves on after this. */
export const INTRO_WINDOW_WAIT_MS = 5000;
/** The modules the window desktop's introduction opens, when listed. */
export const INTRO_FIRST_WINDOW = 'mail';
export const INTRO_SECOND_WINDOW = 'calendar';

/** Calm, the rail, the first live tabs, a native view, the split. */
export function introSteps(liveIds: readonly string[]): IntroStep[] {
  const native = NATIVE_TABS[0]?.id ?? 'board';
  return [
    { kind: 'calm' },
    { kind: 'rail' },
    ...liveIds
      .slice(0, INTRO_TABS)
      .map((id): IntroStep => ({ kind: 'tab', id })),
    { kind: 'native', id: native },
    { kind: 'split' },
  ];
}

/**
 * The window desktop's steps: calm, the groups, the first module's window
 * (Mail, else the first listed), the second beside it (Calendar, else the
 * next), a kit view's window (the board), the overview, the last card. A
 * desk with one module or none skips what it cannot show. Where windows
 * cannot stand side by side (`policy` 'none', a narrow tablet fills the
 * desk with each), the second one opens as a plain window step.
 */
export function deskIntroSteps(
  liveIds: readonly string[],
  policy: DragPolicy = 'free'
): IntroStep[] {
  const first = liveIds.includes(INTRO_FIRST_WINDOW)
    ? INTRO_FIRST_WINDOW
    : liveIds[0];
  const second =
    first !== INTRO_SECOND_WINDOW && liveIds.includes(INTRO_SECOND_WINDOW)
      ? INTRO_SECOND_WINDOW
      : liveIds.find((id) => id !== first);
  const native = NATIVE_TABS[0]?.id ?? 'board';
  const steps: IntroStep[] = [{ kind: 'calm' }, { kind: 'rail' }];
  if (first) steps.push({ kind: 'window', id: first });
  if (first && second)
    steps.push(
      canStandBeside(policy)
        ? { kind: 'beside', id: second, with: first }
        : { kind: 'window', id: second }
    );
  steps.push({ kind: 'native', id: native }, { kind: 'overview' });
  steps.push({ kind: 'done' });
  return steps;
}

/** A running introduction: its steps, fixed when it starts, and where it is. */
export type IntroRun = { steps: IntroStep[]; index: number };

/** Whether two windows can stand side by side under the page's `policy`. */
export const canStandBeside = (policy: DragPolicy) => policy !== 'none';

export function startIntroRun(
  liveIds: readonly string[],
  layout: IntroLayout = 'tabs',
  policy: DragPolicy = 'free'
): IntroRun {
  return {
    steps:
      layout === 'windows'
        ? deskIntroSteps(liveIds, policy)
        : introSteps(liveIds),
    index: 0,
  };
}

/**
 * On the window desktop: the module or kit view whose window step `step`
 * waits for, if any.
 */
export function introWindow(step: IntroStep | undefined): string | undefined {
  if (!step) return undefined;
  if (
    step.kind === 'window' ||
    step.kind === 'beside' ||
    step.kind === 'native'
  )
    return step.id;
  return undefined;
}

/** The next step, or `undefined` once the last one is done. */
export function advanceIntroRun(run: IntroRun): IntroRun | undefined {
  return run.index + 1 < run.steps.length
    ? { ...run, index: run.index + 1 }
    : undefined;
}

/** Milliseconds until the step moves on by itself; `undefined` waits. */
export function introDelay(step: IntroStep | undefined): number | undefined {
  if (!step) return undefined;
  if (step.kind === 'calm') return INTRO_CALM_MS;
  if (step.kind === 'rail') return INTRO_RAIL_MS;
  if (step.kind === 'tab') return INTRO_TAB_MS;
  if (step.kind === 'native') return INTRO_NATIVE_MS;
  if (step.kind === 'window') return INTRO_WINDOW_MS;
  if (step.kind === 'beside') return INTRO_BESIDE_MS;
  if (step.kind === 'overview') return INTRO_OVERVIEW_MS;
  return undefined;
}

/** What the introduction shows at a step, over the saved arrangement. */
export type IntroView = {
  /** The tabs the rail shows; all of them when undefined. */
  revealed?: readonly string[];
  /** The tab in front, and the one the rail lights up. */
  active: string;
  split: string | null;
  spotlight?: string;
};

/**
 * The view at step `index`. With `reveal` the rail gains each tab as its
 * step comes (the native group with its step); without it every tab is
 * there and the light moves. The last step shows the saved arrangement.
 * On the window desktop the launcher's groups come in whole with the rail
 * step, and the light follows the window that flies in.
 */
export function introView(
  saved: { active: string; split: string | null },
  steps: readonly IntroStep[],
  index: number,
  reveal: boolean
): IntroView {
  const step = steps[index];
  if (!step || step.kind === 'split' || step.kind === 'done')
    return { ...saved };
  const reached = steps.slice(0, index + 1);
  const onDesk = steps.some((entry) => entry.kind === 'done');
  if (onDesk) {
    const revealed =
      reveal && !reached.some((entry) => entry.kind === 'rail')
        ? []
        : undefined;
    if (
      step.kind === 'window' ||
      step.kind === 'beside' ||
      step.kind === 'native'
    )
      return { revealed, active: step.id, split: null, spotlight: step.id };
    return { revealed, active: saved.active, split: null };
  }
  const revealed = reveal
    ? reached.flatMap((entry) => {
        if (entry.kind === 'tab') return [entry.id];
        if (entry.kind === 'native') return NATIVE_TABS.map((tab) => tab.id);
        return [];
      })
    : undefined;
  if (step.kind === 'tab' || step.kind === 'native')
    return { revealed, active: step.id, split: null, spotlight: step.id };
  return { revealed, active: saved.active, split: null };
}

export type IntroLink = {
  intro?: boolean;
  reveal?: boolean;
  focusBlur?: boolean;
  tab?: string;
  split?: string;
  /** The window desktop's windows, front first (`wt-windows`). */
  windows?: string[];
  /** How the window desktop lays them out (`wt-layout`). */
  layout?: DeskLinkLayout;
  /** The kit's own colour mode (`wt-theme`). */
  theme?: WtTheme;
};

/** A tab id from a link, as Macro's nav ids spell them. */
function tabId(value: string | null): string | undefined {
  return value && /^[a-z][a-z0-9-]{0,39}$/.test(value) ? value : undefined;
}

/** Tab ids from a comma list, each once, at most `WINDOW_SOFT_CAP`. */
function tabIds(value: string | null): string[] | undefined {
  if (!value) return undefined;
  const ids = [
    ...new Set(
      value
        .split(',')
        .map((each) => tabId(each.trim()))
        .filter((id): id is string => id !== undefined)
    ),
  ].slice(0, WINDOW_SOFT_CAP);
  return ids.length > 0 ? ids : undefined;
}

/** A colour mode from a link; `system` reads as the kit's `auto`. */
function linkTheme(value: string | null): WtTheme | undefined {
  const text = value?.trim().toLowerCase();
  if (text === 'light' || text === 'dark' || text === 'auto') return text;
  if (text === 'system') return 'auto';
  return undefined;
}

function flag(value: string | null): boolean | undefined {
  if (value === null) return undefined;
  if (['0', 'false', 'off', 'no'].includes(value.toLowerCase())) return false;
  return true;
}

/**
 * What the demo-wide focus mode (`?demo-focus`, stored by `demo/focus`)
 * asks of the kit for this load: focus and stage turn the depth on, reveal
 * brings the tabs in step by step. Classic and quiet ask nothing, so the
 * kit's own settings apply. Nothing of this is saved into the kit.
 */
export function introFromFocusMode(mode: DemoFocusMode): IntroLink {
  if (mode === 'focus' || mode === 'stage') return { focusBlur: true };
  if (mode === 'reveal') return { reveal: true };
  return {};
}

/** What the link asks for, from the search and the hash's query. */
export function readIntroLink(search: string, hash = ''): IntroLink {
  const params = new URLSearchParams(search);
  const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?')) : '';
  for (const [key, value] of new URLSearchParams(hashQuery)) {
    if (!params.has(key)) params.set(key, value);
  }
  return {
    intro: flag(params.get(INTRO_PARAM)),
    reveal: flag(params.get(REVEAL_PARAM)),
    focusBlur: flag(params.get(FOCUS_PARAM)),
    tab: tabId(params.get(TAB_PARAM)),
    split: tabId(params.get(SPLIT_PARAM)),
    windows: tabIds(params.get(WINDOWS_PARAM)),
    layout: DESK_LINK_LAYOUTS.find((each) => each === params.get(LAYOUT_PARAM)),
    theme: linkTheme(params.get(THEME_PARAM)),
  };
}

/** The layouts a desk can be told apart by, free last (it is the default). */
const DERIVED_LAYOUTS: readonly DeskLinkLayout[] = [
  'max',
  'quarters',
  'halves',
];

/**
 * What a link names of `desk`: its shown windows front first (minimized
 * ones stay out, as a screenshot would not show them) and the layout they
 * stand in, when `wt-layout` can say it. Free boxes are this device's.
 */
export function deskLink(desk: DeskLayout): {
  windows?: string[];
  layout?: DeskLinkLayout;
} {
  const indexes = [...desk.order].reverse();
  for (let index = desk.windows.length - 1; index >= 0; index--)
    if (!indexes.includes(index)) indexes.push(index);
  const shown = indexes
    .map((index) => desk.windows[index])
    .filter((win) => win !== undefined && win.state !== 'min' && !!win.id);
  const ids = [...new Set(shown.map((win) => win.id as string))].slice(
    0,
    WINDOW_SOFT_CAP
  );
  if (ids.length === 0) return {};
  const front = ids.map((id) => shown.find((win) => win.id === id)!);
  const layout = DERIVED_LAYOUTS.find((candidate) =>
    linkDesk(ids, candidate).windows.every(
      (win, index) =>
        win.state === front[index]?.state && win.snap === front[index]?.snap
    )
  );
  return { windows: ids, layout };
}

/**
 * Whether opening a link that names `windows` laid out by `layout` would
 * put back `desk` as it is: then the saved desk, with its free boxes and
 * minimized windows, stays.
 */
export function deskMatchesLink(
  desk: DeskLayout,
  windows: readonly string[],
  layout: DeskLinkLayout | undefined
): boolean {
  const named = deskLink(desk);
  const ids = [...new Set(windows)].slice(0, WINDOW_SOFT_CAP);
  return (
    named.windows !== undefined &&
    named.windows.length === ids.length &&
    named.windows.every((id, index) => id === ids[index]) &&
    (named.layout ?? 'free') === (layout ?? 'free')
  );
}

/** What the kit shows that its address carries. */
export type LinkState = {
  settings: Pick<WtSettings, 'introReveal' | 'focusBlur' | 'theme'>;
  /** The tab layout (also the phone): the tab in front and the one beside. */
  tabs?: { active: string; split: string | null };
  /** The window desktop: its windows, as saved. */
  desk?: DeskLayout;
};

/**
 * The address's `wt-*` pairs for `state`, in `LINK_PARAMS` order: only
 * what differs from a fresh kit, so a kit as it comes writes nothing.
 */
export function linkPairs(state: LinkState): [string, string][] {
  const pairs: [string, string][] = [];
  if (state.tabs) {
    if (state.tabs.active !== DEFAULT_LINK_TAB)
      pairs.push([TAB_PARAM, state.tabs.active]);
    if (state.tabs.split) pairs.push([SPLIT_PARAM, state.tabs.split]);
  }
  if (state.desk) {
    const named = deskLink(state.desk);
    // A fresh desk opens its front tab alone, placed by the frame: the same
    // desk a link naming only that window opens, so it writes nothing.
    const fresh =
      !named.layout &&
      named.windows?.length === 1 &&
      named.windows[0] === DEFAULT_LINK_TAB;
    if (named.windows && !fresh)
      pairs.push([WINDOWS_PARAM, named.windows.join(',')]);
    if (named.windows && named.layout) pairs.push([LAYOUT_PARAM, named.layout]);
  }
  const { settings } = state;
  if (settings.introReveal !== DEFAULT_SETTINGS.introReveal)
    pairs.push([REVEAL_PARAM, settings.introReveal ? '1' : '0']);
  if (settings.focusBlur !== DEFAULT_SETTINGS.focusBlur)
    pairs.push([FOCUS_PARAM, settings.focusBlur ? '1' : '0']);
  if (settings.theme !== DEFAULT_SETTINGS.theme)
    pairs.push([THEME_PARAM, settings.theme]);
  return pairs;
}

/** Tab ids and commas stay readable; everything else is encoded. */
const encodeLinkValue = (value: string) =>
  encodeURIComponent(value).replace(/%2C/gi, ',');

/**
 * The parts of a query (`a=1&b`) that are no kit parameter, as written:
 * other keys keep their spelling (a bare `demo-tools` stays bare).
 */
function otherParts(query: string): string[] {
  const keys: readonly string[] = LINK_PARAMS;
  return query.split('&').filter((part) => {
    if (!part) return false;
    const raw = part.split('=')[0] ?? '';
    let key = raw;
    try {
      key = decodeURIComponent(raw.replace(/\+/g, ' '));
    } catch {
      // A malformed key is no kit parameter.
    }
    return !keys.includes(key);
  });
}

/**
 * `hash` with its `wt-*` parameters replaced by `pairs`; the route and any
 * other key of its query stay as written. `wt-intro` goes.
 */
export function hashWithLink(
  hash: string,
  pairs: readonly (readonly [string, string])[]
): string {
  const body = hash.replace(/^#/, '');
  const at = body.indexOf('?');
  const path = at < 0 ? body : body.slice(0, at);
  const parts = [
    ...otherParts(at < 0 ? '' : body.slice(at + 1)),
    ...pairs.map(([key, value]) => `${key}=${encodeLinkValue(value)}`),
  ];
  return `#${path}${parts.length > 0 ? `?${parts.join('&')}` : ''}`;
}

/**
 * `search` without the kit's parameters: once read, they live in the hash
 * query, where the kit keeps them current. Other keys stay as written.
 */
export function searchWithoutLink(search: string): string {
  const parts = otherParts(search.replace(/^\?/, ''));
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

/**
 * Whether the introduction runs as the kit opens: when the link asks, else
 * once per browser. Automated browsers see the kit as it is unless the
 * link asks, so other suites are not held up by it.
 */
export function shouldRunIntro(options: {
  link: IntroLink;
  introSeen: boolean;
  automated: boolean;
}): boolean {
  if (options.link.intro !== undefined) return options.link.intro;
  return !options.introSeen && !options.automated;
}
