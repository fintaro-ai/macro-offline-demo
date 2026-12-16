/**
 * Which shell draws each UI kit variant of `registry.ts`, the kit it is
 * built from and its layout. `variant-shell.tsx` draws the entry for the
 * route's variant with `<Dynamic>`; a new kit adds one entry here (and one
 * in `registry.ts`), never a `<Match>` there.
 *
 * Several variants can share a kit: `warmthunder` (Macro's panes as
 * floating windows on a desktop) and `warmthunder-tabs` (Macro's modules as
 * tabs on one stage) are one kit in two layouts; phones take the tab
 * layout in both.
 */
import type { Component } from 'solid-js';
import { FensterbankShell } from './fensterbank/shell';
import type { KitLayout, KitShellProps } from './kit/kit-root';
import { KulisseShell } from './kulisse/shell';
import { LotseShell } from './lotse/shell';
import { UixShell } from './uix/shell';
import { WarmthunderShell } from './warmthunder/shell';
import { WerkbankShell } from './werkbank/shell';
import { ZweiklangShell } from './zweiklang/shell';

export type KitShell = {
  kit: string;
  layout: KitLayout;
  component: Component<KitShellProps>;
};

export const SHELLS: Readonly<Record<string, KitShell>> = {
  warmthunder: {
    kit: 'warmthunder',
    layout: 'windows',
    component: WarmthunderShell,
  },
  'warmthunder-tabs': {
    kit: 'warmthunder',
    layout: 'tabs',
    component: WarmthunderShell,
  },
  kulisse: {
    kit: 'kulisse',
    layout: 'windows',
    component: KulisseShell,
  },
  lotse: {
    kit: 'lotse',
    layout: 'windows',
    component: LotseShell,
  },
  fensterbank: {
    kit: 'fensterbank',
    layout: 'windows',
    component: FensterbankShell,
  },
  werkbank: {
    kit: 'werkbank',
    layout: 'windows',
    component: WerkbankShell,
  },
  zweiklang: {
    kit: 'zweiklang',
    layout: 'pane',
    component: ZweiklangShell,
  },
  uix: {
    kit: 'uix',
    layout: 'pane',
    component: UixShell,
  },
  // new-ui-kit: shells
};

/** The shell of variant `id`, if one is registered. */
export function shellOf(id: string | undefined): KitShell | undefined {
  if (id === undefined || !Object.hasOwn(SHELLS, id)) return undefined;
  return SHELLS[id];
}
