/**
 * Which shell draws each UI kit variant of `registry.ts`, the kit it is
 * built from and its layout. `variant-shell.tsx` draws the entry for the
 * route's variant with `<Dynamic>`; a new kit adds one entry here (and one
 * in `registry.ts`), never a `<Match>` there.
 *
 * Several variants can share a kit: `warmthunder` and `warmthunder-tabs` are
 * one kit in two layouts. Until Warmthunder's window desktop lands, both
 * show its tab layout.
 */
import type { Component } from 'solid-js';
import type { KitLayout, KitShellProps } from './kit/kit-root';
import { WarmthunderShell } from './warmthunder/shell';

export type KitShell = {
  kit: string;
  layout: KitLayout;
  component: Component<KitShellProps>;
};

export const SHELLS: Readonly<Record<string, KitShell>> = {
  warmthunder: {
    kit: 'warmthunder',
    // The floating-window desktop replaces the tabs here when it lands.
    layout: 'tabs',
    component: WarmthunderShell,
  },
  'warmthunder-tabs': {
    kit: 'warmthunder',
    layout: 'tabs',
    component: WarmthunderShell,
  },
  // new-ui-kit: shells
};

/** The shell of variant `id`, if one is registered. */
export function shellOf(id: string | undefined): KitShell | undefined {
  if (id === undefined || !Object.hasOwn(SHELLS, id)) return undefined;
  return SHELLS[id];
}
