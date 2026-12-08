/**
 * What every UI kit promises, as data: the README headings `kits.test.ts`
 * checks and the budgets `demo/scripts/kit-check.ts --budgets` measures.
 * Plain data without imports, so the bun script can read it.
 */

/** The `##` headings every kit's README has, in this order. */
export const KIT_README_HEADINGS = [
  'Open it',
  'Genre and ideas',
  'Layout and motion',
  'Launcher',
  'Content',
  'Brand and assistant',
  'Phone and tablet',
  'Keys',
  'State',
  'Measured',
  'Map',
] as const;

/**
 * Budgets on a static demo build at 1440x900, cold cache, local. Times run
 * from the frame's address being set (painted, ready) or from the launcher
 * press to the frame reporting the module in front (open, native).
 */
export const KIT_BUDGETS = {
  /** The frame's first view drawn (`VARIANT_PAINTED`). */
  paintedMs: 3_500,
  /** The frame settled (`FRAME_READY`). */
  readyMs: 5_000,
  /** Another Macro module brought to the front (window or tab). */
  openMs: 800,
  /** A kit view (board, notes, agenda) brought to the front. */
  nativeMs: 150,
  /** JS heap after a forced GC with one window or module. */
  heapOneMb: 220,
  /** JS heap after a forced GC with four windows or modules visited. */
  heapFourMb: 280,
} as const;

export type KitBudget = keyof typeof KIT_BUDGETS;
