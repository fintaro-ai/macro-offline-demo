/**
 * The pure parts of the demo's card views (the overview, `ui/overview.tsx`,
 * the gallery page, `gallery-page.tsx`, and the Branding Studio's gallery,
 * `studio/ui/sections/gallery.tsx`): the thumbnail size steps and the
 * list, the grid each one makes, which section is in view, the search over
 * card names, and what a viewer remembers (the size and the sections they
 * folded).
 *
 * The remembered choices are a per-viewer convenience under the demo's
 * storage prefix. Starts, language switches and the demo's own reset
 * (`resetDemoData`, through `clearShellState`) keep or clear them with the
 * shell's state, so a reset demo greets the next visitor with the default
 * view again.
 */
import { DEMO_STORAGE_PREFIX } from '../store/meta';

export type ThumbSize = 'small' | 'medium' | 'large';

export const THUMB_SIZES: readonly ThumbSize[] = ['small', 'medium', 'large'];

export const DEFAULT_THUMB_SIZE: ThumbSize = 'medium';

/**
 * What the view's size control picks: a card size, or the list, one compact
 * row per entry with a small thumbnail beside its title and hint.
 */
export type ViewSize = ThumbSize | 'list';

export const VIEW_SIZES: readonly ViewSize[] = [...THUMB_SIZES, 'list'];

export function isViewSize(value: unknown): value is ViewSize {
  return VIEW_SIZES.some((size) => size === value);
}

/**
 * The narrowest a card may get, per size, in pixels. Cards fill the row
 * (`minmax(min, 1fr)`), so a wider surface shows more of them and the
 * screenshot keeps its aspect ratio at every width.
 */
export const THUMB_COLUMN_MIN: Record<ThumbSize, number> = {
  small: 150,
  medium: 260,
  large: 400,
};

export type ThumbLayout = {
  /** The grid's `grid-template-columns`. */
  columns: string;
  /** The screenshot sits beside the text (a list row), not above it. */
  row: boolean;
  /** The one-line hint is dropped: the card is only a title and a picture. */
  terse: boolean;
  /** Plain rows with separators instead of cards (the list). */
  list: boolean;
};

/**
 * The grid a size makes. The list is one row per entry everywhere. A phone
 * sheet (`compact`) takes the three card steps as two columns of small cards,
 * the card rows it always had, and one large card per row; wider surfaces
 * fill each row with as many cards as fit.
 */
export function thumbLayout(size: ViewSize, compact: boolean): ThumbLayout {
  if (size === 'list') {
    return { columns: 'minmax(0, 1fr)', row: true, terse: false, list: true };
  }

  if (compact) {
    if (size === 'small') {
      return {
        columns: 'repeat(2, minmax(0, 1fr))',
        row: false,
        terse: true,
        list: false,
      };
    }
    return {
      columns: 'minmax(0, 1fr)',
      row: size === 'medium',
      terse: false,
      list: false,
    };
  }

  return {
    columns: `repeat(auto-fill, minmax(min(100%, ${THUMB_COLUMN_MIN[size]}px), 1fr))`,
    row: false,
    terse: size === 'small',
    list: false,
  };
}

/** The saved choices of one view. */
export type ViewPrefs = {
  /** A card size or the list; values stored before the list still load. */
  size: ViewSize;
  /** Ids of the sections the viewer folded. */
  collapsed: string[];
};

export const OVERVIEW_VIEW_KEY = `${DEMO_STORAGE_PREFIX}overview-view`;
export const GALLERY_VIEW_KEY = `${DEMO_STORAGE_PREFIX}gallery-view`;
/** The Branding Studio's gallery: cards or the list (`size` only). */
export const STUDIO_GALLERY_VIEW_KEY = `${DEMO_STORAGE_PREFIX}studio-gallery-view`;
/** The overview's Modules section: its on/off filter (the view is the overview's). */
export const MODULES_VIEW_KEY = `${DEMO_STORAGE_PREFIX}overview-modules`;

const VIEW_KEYS: readonly string[] = [
  OVERVIEW_VIEW_KEY,
  GALLERY_VIEW_KEY,
  STUDIO_GALLERY_VIEW_KEY,
  MODULES_VIEW_KEY,
];

export function defaultViewPrefs(): ViewPrefs {
  return { size: DEFAULT_THUMB_SIZE, collapsed: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What a stored value says; every field falls back on its own. */
export function parseViewPrefs(raw: string | null): ViewPrefs {
  const prefs = defaultViewPrefs();
  if (!raw) return prefs;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) return prefs;
    if (isViewSize(value.size)) prefs.size = value.size;
    if (Array.isArray(value.collapsed)) {
      prefs.collapsed = value.collapsed.filter(
        (id): id is string => typeof id === 'string'
      );
    }
  } catch {
    // Unreadable choices are the default view.
  }
  return prefs;
}

export function readViewPrefs(key: string): ViewPrefs {
  try {
    return parseViewPrefs(localStorage.getItem(key));
  } catch {
    return defaultViewPrefs();
  }
}

export function writeViewPrefs(key: string, prefs: ViewPrefs): void {
  try {
    localStorage.setItem(key, JSON.stringify({ v: 1, ...prefs }));
  } catch {
    // Without storage the choices hold for this page only.
  }
}

/** Forgets every view's choices (the demo's reset). */
export function clearViewPrefs(): void {
  for (const key of VIEW_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing stored, nothing to clear.
    }
  }
}

/** `ids` with `id` folded when it was open and open when it was folded. */
export function toggleCollapsed(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((each) => each !== id) : [...ids, id];
}

/** `order` without the sections nothing is shown in. */
export function presentSections<T extends string>(
  order: readonly T[],
  present: ReadonlySet<T> | readonly T[]
): T[] {
  const set = new Set<T>(present);
  return order.filter((section) => set.has(section));
}

/**
 * The section the viewer is reading: the first of `order` that touches the
 * reading line, else the one that was active (a gap between sections, or a
 * section that scrolled out while the next has not come in yet).
 */
export function pickActiveSection<T extends string>(
  visible: ReadonlySet<T>,
  order: readonly T[],
  previous: T | undefined
): T | undefined {
  const first = order.find((section) => visible.has(section));
  if (first !== undefined) return first;
  return previous !== undefined && order.includes(previous)
    ? previous
    : order[0];
}

/** Whether `text` holds every word of `query` (case-insensitive). */
export function matchesQuery(text: string, query: string): boolean {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = text.toLocaleLowerCase();
  return words.every((word) => haystack.includes(word));
}

/** A card's name: the title, then the brand unless the two say the same. */
export function joinTitle(title: string, subtitle: string | undefined): string {
  if (!subtitle || subtitle.trim() === title.trim()) return title;
  return `${title} · ${subtitle}`;
}
