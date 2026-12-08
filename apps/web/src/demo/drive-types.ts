/**
 * Drive types as navigation entries: with the opt-in demo part `drive-types`
 * (`settings/parts.ts`), Databases, Forms, Canvases and Spreadsheets get their
 * own entries in the rail, the single sidebar, More and the phone dock, right
 * after Drive (`nav-order.ts`). The original app has no list view for these
 * types, so each entry opens the original Drive at its root with the Type
 * filter set and the source set to all files, the way the legacy sidebar's
 * Documents entry opens Drive filtered to Markdown.
 *
 * App code reaches this module only behind `DEMO_MODE`:
 * `sidebar-next/nav-items.ts` (the entries), `app-sidebar/sidebar.tsx`
 * (content and search), `sidebar-next/list-nav.tsx` and `view-switcher.tsx`
 * (which entry is active), `mobile/mobile-dock-views.ts` and
 * `mobile/use-mobile-nav.ts` (the phone dock).
 */
import { LIST_VIEW_PATHS } from '@app/constants/list-views';
import type { TranslationKey } from '@app/lib/i18n';
import { t } from '@app/lib/i18n';
import type { SidebarNextNavItem } from '@components/app/sidebar-next/nav-items';
import ClipboardTextIcon from '@icon/system/regular/clipboard-text.svg';
import DatabaseIcon from '@icon/system/regular/database.svg';
import ShapesIcon from '@icon/system/regular/shapes.svg';
import TableIcon from '@icon/system/regular/table.svg';
import ClipboardTextFillIcon from '@phosphor-fill/clipboard-text-fill.svg';
import DatabaseFillIcon from '@phosphor-fill/database-fill.svg';
import ShapesFillIcon from '@phosphor-fill/shapes-fill.svg';
import TableFillIcon from '@phosphor-fill/table-fill.svg';
import { demoNavShown, demoShows } from './settings/access';
import type { DRIVE_TYPE_NAV_IDS } from './settings/parts';

export type DriveTypeNavId = (typeof DRIVE_TYPE_NAV_IDS)[number];

type DriveTypeEntry = {
  id: DriveTypeNavId;
  /** The option id of Drive's Type filter (`use-drive-filters.tsx`). */
  facet: string;
  labelKey: TranslationKey;
  icon: SidebarNextNavItem['icon'];
  iconActive: SidebarNextNavItem['iconActive'];
};

export const DRIVE_TYPE_ENTRIES: readonly DriveTypeEntry[] = [
  {
    id: 'drive-databases',
    facet: 'database',
    labelKey: 'demoSettings.driveTypeDatabases',
    icon: DatabaseIcon,
    iconActive: DatabaseFillIcon,
  },
  {
    id: 'drive-forms',
    facet: 'form',
    labelKey: 'demoSettings.driveTypeForms',
    icon: ClipboardTextIcon,
    iconActive: ClipboardTextFillIcon,
  },
  {
    id: 'drive-canvases',
    facet: 'doc-canvas',
    labelKey: 'demoSettings.driveTypeCanvases',
    icon: ShapesIcon,
    iconActive: ShapesFillIcon,
  },
  {
    id: 'drive-spreadsheets',
    facet: 'doc-spreadsheet',
    labelKey: 'demoSettings.driveTypeSpreadsheets',
    icon: TableIcon,
    iconActive: TableFillIcon,
  },
];

function entryOf(id: string): DriveTypeEntry | undefined {
  return DRIVE_TYPE_ENTRIES.find((entry) => entry.id === id);
}

export function isDriveTypeNavId(id: string): id is DriveTypeNavId {
  return entryOf(id) !== undefined;
}

/** The catalog entries, placed after Drive by `nav-items.ts`. */
export const DRIVE_TYPE_NAV_ITEMS: readonly SidebarNextNavItem[] =
  DRIVE_TYPE_ENTRIES.map((entry) => ({
    id: entry.id,
    get label() {
      return t(entry.labelKey);
    },
    href: LIST_VIEW_PATHS.documents,
    // Seeds the filter where an entry opens without route search (Open in
    // new split from the right-click menu).
    params: { initialFacets: { type: [entry.facet] } },
    icon: entry.icon,
    iconActive: entry.iconActive,
  }));

/** The phone dock's label for an entry. */
export function driveTypeLabel(id: DriveTypeNavId): string {
  const entry = entryOf(id);
  return entry ? t(entry.labelKey) : '';
}

/**
 * Drive's route search for a nav entry: a type entry opens Drive filtered to
 * its type across all files; Drive itself, while the type entries show, opens
 * without a type filter, so it never resumes on a type entry's list.
 * Undefined leaves the app's own navigation unchanged.
 */
export function demoDriveSearch(
  viewId: string
): Record<string, Record<string, string[]>> | undefined {
  const entry = entryOf(viewId);
  if (entry) return { drive: { type: [entry.facet], scope: ['all'] } };
  if (
    viewId === 'documents' &&
    (demoShows('drive-types') ||
      DRIVE_TYPE_ENTRIES.some((each) => demoNavShown(each.id)))
  )
    return { drive: {} };
  return undefined;
}

type LocationLike = { search?: Record<string, Record<string, string[]>> };

/**
 * The type entry a Drive location shows: Drive filtered to exactly one type
 * whose entry is shown. Undefined for any other Drive list.
 */
export function driveTypeNavIdOf(
  location: unknown
): DriveTypeNavId | undefined {
  const types = (location as LocationLike | undefined)?.search?.drive?.type;
  if (types?.length !== 1) return undefined;
  const entry = DRIVE_TYPE_ENTRIES.find((each) => each.facet === types[0]);
  return entry && demoNavShown(entry.id) ? entry.id : undefined;
}

type ContentLike = { type: string; id: string; entryMetadata?: unknown };

/**
 * Whether a nav entry is the active one while Drive shows: a type entry when
 * Drive is filtered to its type, and Drive itself only when no type entry
 * is. Undefined leaves the decision to the app.
 */
export function demoDriveNavActive(
  itemId: string,
  content: ContentLike | undefined
): boolean | undefined {
  if (!isDriveTypeNavId(itemId) && itemId !== 'documents') return undefined;
  if (content?.type !== 'component' || content.id !== 'documents') {
    return isDriveTypeNavId(itemId) ? false : undefined;
  }
  const typeId = driveTypeNavIdOf(content.entryMetadata);
  if (isDriveTypeNavId(itemId)) return itemId === typeId;
  return typeId ? false : undefined;
}
