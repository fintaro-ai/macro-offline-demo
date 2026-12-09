/**
 * The demo launcher: the faint button at the bottom right that opens the
 * demo controls (`panel.tsx`), and Alt+Shift+D, which opens them from any
 * page (`launcher-hotkey.ts`). The rules here are pure, so they are tested
 * without a page; nothing here imports an app module.
 */

/** Opens (or closes) the demo controls; Alt+Shift+D, ⌥⇧D on a Mac. */
export const DEMO_LAUNCHER_HOTKEY = 'opt+shift+d';

/** How long a mouse rests on the button before a click opens the controls. */
export const LAUNCHER_DWELL_MS = 300;

/** How long a first, quick press keeps the button awake for the second. */
export const LAUNCHER_WAKE_MS = 3000;

export type LauncherVisibility = {
  /** The `demo-launcher` part (`settings/parts.ts`). */
  partShown: boolean;
  /** The guide sheet covers the right edge the button sits on. */
  guideOpen: boolean;
  /** A guide spotlight chapter is running. */
  chapterRunning: boolean;
};

/**
 * Whether the button shows. The shell around it already shows only with the
 * demo's tools (`demoShellVisible`); the controls stay reachable through
 * Alt+Shift+D and the phone's More menu while the button is hidden.
 */
export function demoLauncherShown(visibility: LauncherVisibility): boolean {
  return (
    visibility.partShown && !visibility.guideOpen && !visibility.chapterRunning
  );
}

/** What a press on the button is: who pressed it and how. */
export type LauncherPress = {
  /** False for the live agent's dispatched events. */
  trusted: boolean;
  /** Enter or Space on the focused button (a click with `detail` 0). */
  keyboard: boolean;
  /** A browser under automation (`navigator.webdriver`). */
  automated: boolean;
};

/** `open` opens the controls; `wake` only shows the button is ready. */
export type LauncherDecision = 'open' | 'wake';

export type LauncherGuard = {
  /** A mouse entered the button. */
  enter: () => void;
  /** A mouse left the button. */
  leave: () => void;
  /** A finger went down on the button. */
  hold: () => void;
  /**
   * The finger came up (or the browser's long-press menu came): true when
   * it was held for `LAUNCHER_DWELL_MS`, once per press. The click after it
   * then opens too.
   */
  release: () => boolean;
  /** Decides what a press does. */
  press: (press: LauncherPress) => LauncherDecision;
};

/**
 * Keeps a passing pointer from opening the controls. A press opens them when
 * a mouse rested on the button for `LAUNCHER_DWELL_MS`, when a finger held
 * it that long (measured from down to up: on touch the pointer leaves
 * before the click), or when it follows a quick first press within
 * `LAUNCHER_WAKE_MS` (a double tap). The keyboard, the live agent and
 * automated browsers open them at once.
 */
export function createLauncherGuard(
  now: () => number = () => performance.now()
): LauncherGuard {
  let enteredAt: number | undefined;
  let downAt: number | undefined;
  let heldLong = false;
  let awakeUntil = Number.NEGATIVE_INFINITY;
  return {
    enter: () => {
      enteredAt ??= now();
    },
    leave: () => {
      enteredAt = undefined;
    },
    hold: () => {
      downAt = now();
      heldLong = false;
    },
    release: () => {
      if (downAt === undefined) return false;
      heldLong = now() - downAt >= LAUNCHER_DWELL_MS;
      downAt = undefined;
      return heldLong;
    },
    press: (press) => {
      const time = now();
      const rested =
        heldLong ||
        (enteredAt !== undefined && time - enteredAt >= LAUNCHER_DWELL_MS);
      heldLong = false;
      if (
        !press.trusted ||
        press.keyboard ||
        press.automated ||
        rested ||
        time < awakeUntil
      ) {
        awakeUntil = Number.NEGATIVE_INFINITY;
        return 'open';
      }
      awakeUntil = time + LAUNCHER_WAKE_MS;
      return 'wake';
    },
  };
}

/** Reads a press from the click event the button got. */
export function launcherPressOf(event: MouseEvent): LauncherPress {
  return {
    trusted: event.isTrusted,
    keyboard: event.detail === 0,
    automated: navigator.webdriver === true,
  };
}

/** The URL parameters `tools.ts` and `visibility.ts` read. */
const TOOLS_PARAM = 'demo-tools';
const CLEAN_PARAM = 'demo-clean';
const SHELL_PARAM = 'demo-shell';

/**
 * The address that opens this page again with the demo's tools on: with
 * `?demo-tools`, without `?demo-clean` (which hides the shell) and, under
 * automation, with `?demo-shell` (which the shell needs there). The hash
 * route stays.
 */
export function demoToolsUrl(href: string, automated: boolean): string {
  const url = new URL(href);
  url.searchParams.set(TOOLS_PARAM, '');
  url.searchParams.delete(CLEAN_PARAM);
  if (automated) url.searchParams.set(SHELL_PARAM, '');
  // `?demo-tools=` reads as on, but the bare flag is what the README shows.
  url.search = url.searchParams
    .toString()
    .replace(/(^|&)(demo-tools|demo-shell)=(?=&|$)/g, '$1$2');
  return url.toString();
}

/** The parameter that marks a UI kit's live frame (`variants/frame-env.ts`). */
const KIT_FRAME_PARAM = 'demo-variant-frame';

/**
 * Whether this document is a UI kit's live frame: the kit's page answers
 * Alt+Shift+D there (the frame passes it on, `frameKeyOf`), so the frame
 * never opens the demo controls, which would load the frame itself again.
 */
export function isKitFrame(search: string, framed: boolean): boolean {
  return framed && new URLSearchParams(search).has(KIT_FRAME_PARAM);
}
