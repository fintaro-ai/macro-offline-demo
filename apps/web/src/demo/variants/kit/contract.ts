/**
 * What every UI kit promises, as data: the README headings `kits.test.ts`
 * checks and the budgets `demo/scripts/kit-check.ts --budgets` measures.
 * Plain data and one lookup, without imports, so the bun script can read it.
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
 * Budgets on a static demo build at 1440x900, cold cache, local: the floor
 * every kit keeps. Times run from the frame's address being set (painted,
 * ready), from the launcher press to the frame reporting the module in
 * front (open), to a kit view's root drawn (native), or from a window op
 * sent to the frame reporting its effect (window op).
 */
export const KIT_BUDGETS = {
  /** The frame's first view drawn (`VARIANT_PAINTED`). */
  paintedMs: 3_500,
  /** The frame settled (`FRAME_READY`). */
  readyMs: 5_000,
  /** Another Macro module brought to the front (window or tab). */
  openMs: 800,
  /**
   * A kit view (board, notes, agenda) drawn: its `[data-kit-view]` root
   * with content, two animation frames later.
   */
  nativeMs: 150,
  /** Focus, minimize, restore, maximize or snap of one window. */
  windowOpMs: 100,
  /** JS heap after a forced GC with one window or module. */
  heapOneMb: 220,
  /** JS heap after a forced GC with four windows or modules visited. */
  heapFourMb: 280,
  /** JS heap after a forced GC with eight windows open (window desktop). */
  heapEightMb: 400,
} as const;

export type KitBudget = keyof typeof KIT_BUDGETS;
export type KitBudgets = Record<KitBudget, number>;

/**
 * Tighter budgets a kit holds itself to, by kit (`data-kit`). Warmthunder's
 * are its plan's acceptance targets.
 */
export const KIT_BUDGET_OVERRIDES: Partial<
  Record<string, Partial<KitBudgets>>
> = {
  warmthunder: {
    paintedMs: 3_100,
    readyMs: 4_500,
    windowOpMs: 50,
    heapOneMb: 190,
    heapFourMb: 260,
    heapEightMb: 330,
  },
};

/** The budgets `kit` is measured against: the floor and its overrides. */
export function kitBudgets(kit: string | null | undefined): KitBudgets {
  return { ...KIT_BUDGETS, ...(kit ? KIT_BUDGET_OVERRIDES[kit] : undefined) };
}
