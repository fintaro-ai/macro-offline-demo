/**
 * Werkbank's pure rules about the windows of its desk: which one is in
 * front, which one a window key steps to, what a snap key does, what Zoom
 * does and what the dock shows of minimized windows. Everything reads the
 * floating frame's report (`VariantWindowInfo`, back to front); nothing here
 * touches the frame.
 */
import { inEnglish } from '@app/lib/i18n';
import { SIDEBAR_NEXT_NAV_ITEMS } from '@components/app/sidebar-next/nav-items';
import type {
  VariantSnapKey,
  VariantWindowInfo,
  VariantWindowOp,
} from '../frame-messages';
import { navItemOf } from '../kit/launcher';

/**
 * A window's name for the menus and the dock: its module's name in the
 * interface language (Macro's own navigation label), else the title the frame
 * reported, which Macro's panes do not always translate.
 */
export function windowName(win: VariantWindowInfo): string {
  const label = win.viewId ? navItemOf(win.viewId)?.label : undefined;
  return label ?? win.title;
}

/**
 * Macro names a few split roots in English whatever the language; one is not
 * the English name of its module ("Channels" is the Chat module's).
 */
const ROOT_TITLE_MODULE: Readonly<Record<string, string>> = {
  Channels: 'channels',
};

/**
 * A window's title for its title bar: a root window's English pane name
 * becomes Macro's name for its module in the interface language; any other
 * title (a document, a thread) stays as it is. Read where it renders, so it
 * follows the language.
 */
export function localWindowTitle(title: string): string {
  const id = Object.hasOwn(ROOT_TITLE_MODULE, title)
    ? ROOT_TITLE_MODULE[title]
    : undefined;
  const item = SIDEBAR_NEXT_NAV_ITEMS.find(
    (each) => each.id === id || inEnglish(() => each.label) === title
  );
  return item?.label ?? title;
}

/** The module or kit view a window shows, which names its launcher entry. */
export function windowEntry(win: VariantWindowInfo): string | undefined {
  return win.viewId ?? win.native;
}

/** The window in front: the active one that shows, else the top one that does. */
export function frontWindow(
  windows: readonly VariantWindowInfo[]
): VariantWindowInfo | undefined {
  const shown = windows.filter((win) => win.state !== 'min');
  return (
    shown.find((win) => win.active) ?? [...shown].sort((a, b) => b.z - a.z)[0]
  );
}

/** The minimized windows, in the order they were put away (back to front). */
export function minimizedWindows(
  windows: readonly VariantWindowInfo[]
): VariantWindowInfo[] {
  return windows.filter((win) => win.state === 'min');
}

/**
 * The window a step key brings forward: the one that shows furthest back
 * (a step forward), or the one just behind the front (a step back, which
 * brings the front one to the back). Minimized windows are left alone.
 */
export function cyclePane(
  windows: readonly VariantWindowInfo[],
  back: boolean
): string | undefined {
  const shown = windows
    .filter((win) => win.state !== 'min')
    .sort((a, b) => a.z - b.z);
  if (shown.length < 2) return undefined;
  const target = back ? shown[shown.length - 2] : shown[0];
  return target?.pane;
}

/**
 * What a snap key does to the window in front, by its state: left and right
 * snap it to a half, up maximizes it (restores a maximized one), down
 * restores a maximized or snapped one and minimizes a free one.
 */
export function snapKeyAction(
  dir: VariantSnapKey,
  win: Pick<VariantWindowInfo, 'state' | 'snap'>
): 'left' | 'right' | 'maximize' | 'restore' | 'minimize' {
  if (dir === 'left' || dir === 'right') return dir;
  const placed = win.state === 'max' || win.snap !== 'none';
  if (dir === 'up') return win.state === 'max' ? 'restore' : 'maximize';
  return placed ? 'restore' : 'minimize';
}

/** The op of Zoom (the green-less third button): fill the desk, or give it back. */
export function zoomOp(
  win: Pick<VariantWindowInfo, 'pane' | 'state'>
): VariantWindowOp {
  return win.state === 'max'
    ? { op: 'restore', pane: win.pane }
    : { op: 'maximize', pane: win.pane };
}

/**
 * The panes whose launcher box the page has still to set to the dock's
 * minimize target: a window that shows and is in front, and that the page
 * has not told yet. A pane that is minimized drops out of `told`, so the
 * window is told again once it is back.
 */
export function panesToTell(
  windows: readonly VariantWindowInfo[],
  told: ReadonlySet<string>
): { tell: string[]; told: Set<string> } {
  const present = new Set(windows.map((win) => win.pane));
  const next = new Set<string>();
  for (const pane of told) {
    const win = windows.find((each) => each.pane === pane);
    if (present.has(pane) && win?.state !== 'min') next.add(pane);
  }
  const front = frontWindow(windows);
  const tell = front && !next.has(front.pane) ? [front.pane] : [];
  for (const pane of tell) next.add(pane);
  return { tell, told: next };
}
