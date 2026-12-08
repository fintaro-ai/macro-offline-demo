/**
 * The root element every UI kit's shell draws, and what it shares about the
 * window: which variant and kit it is, its layout, the viewport class and
 * the resolved theme.
 *
 * - `data-demo-variant` names the route's variant (`registry.ts`); the gate
 *   check (`agent/e2e/gate.ts`) reports it.
 * - `data-kit` names the kit, which several variants can share
 *   (`warmthunder` and `warmthunder-tabs`), and is the marker the gate check
 *   looks for; scope a kit's page styles under it.
 * - `data-kit-layout` is the variant's layout (`shells.ts`).
 * - `data-kit-viewport` is `phone` (700 px and below), `tablet` (below
 *   1200 px) or `desktop`, the breakpoints every kit shares.
 * - `data-theme` is the kit's resolved theme; `createSystemDark` follows the
 *   system's for a kit set to follow it.
 */
import {
  createSignal,
  type JSX,
  onCleanup,
  onMount,
  splitProps,
} from 'solid-js';

/** At or below this width a kit takes its phone layout. */
export const KIT_PHONE_MAX_WIDTH = 700;
/** From this width a kit takes its desktop layout; below it, a tablet's. */
export const KIT_DESKTOP_MIN_WIDTH = 1200;

export type KitViewport = 'phone' | 'tablet' | 'desktop';

export function kitViewport(width: number): KitViewport {
  if (width <= KIT_PHONE_MAX_WIDTH) return 'phone';
  if (width < KIT_DESKTOP_MIN_WIDTH) return 'tablet';
  return 'desktop';
}

export type KitTheme = 'light' | 'dark';

/**
 * How a kit lays out Macro: `tabs` (one stage of tabs over the one frame),
 * `windows` (Macro's panes as floating windows in the one frame) or `pane`
 * (the frame in one fixed pane of the kit's own layout).
 */
export type KitLayout = 'tabs' | 'windows' | 'pane';

/** What every kit's shell receives from the variants' route (`shells.ts`). */
export type KitShellProps = {
  /** The route's variant id. */
  variant: string;
  /** The kit the variant is built from. */
  kit: string;
  layout: KitLayout;
  /** Leaves the kit for Macro's own interface. */
  onExit: () => void;
};

function prefersDark(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-color-scheme: dark)').matches
  );
}

/** Whether the system asks for dark, following changes while mounted. */
export function createSystemDark(): () => boolean {
  const [dark, setDark] = createSignal(prefersDark());
  onMount(() => {
    if (typeof matchMedia !== 'function') return;
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => setDark(scheme.matches);
    scheme.addEventListener('change', onScheme);
    onCleanup(() => scheme.removeEventListener('change', onScheme));
  });
  return dark;
}

export type KitRootProps = Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'data-theme'
> & {
  /** The route's variant id. */
  variant: string;
  /** The kit the variant is built from. */
  kit: string;
  layout: KitLayout;
  /** The window's width, for `data-kit-viewport`. */
  width: number;
  theme: KitTheme;
};

export function KitRoot(props: KitRootProps) {
  const [own, rest] = splitProps(props, [
    'variant',
    'kit',
    'layout',
    'width',
    'theme',
    'children',
  ]);
  return (
    <div
      {...rest}
      data-demo-variant={own.variant}
      data-kit={own.kit}
      data-kit-layout={own.layout}
      data-kit-viewport={kitViewport(own.width)}
      data-theme={own.theme}
    >
      {own.children}
    </div>
  );
}
