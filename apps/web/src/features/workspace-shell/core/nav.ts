import { match } from 'ts-pattern';
import type { Persona } from './shell-types';

/**
 * The workplace's screens (level 1) and the frame's navigation, as pure data.
 * Who sees a screen is decided by rights groups (`screen:<id>` rights), not the
 * role; the screen ids stay the original ones so saved rights keep working,
 * and each opens a workspace page.
 */
export type ScreenId =
  | 'chat'
  | 'dashboard'
  | 'wissen'
  | 'sandbox'
  | 'lage'
  | 'manufaktur';

export type NavIcon =
  | 'gauge'
  | 'crown'
  | 'network'
  | 'shield'
  | 'settings'
  | 'layout'
  | 'message'
  | 'users'
  | 'target'
  | 'brain'
  | 'radar'
  | 'monitor'
  | 'hammer'
  | 'key'
  | 'package'
  | 'lieferschein';

export type Screen = {
  id: ScreenId;
  /** The workspace page the screen opens. */
  page: string;
  icon: NavIcon;
};

export const SCREENS: readonly Screen[] = [
  { id: 'chat', page: 'communication', icon: 'message' },
  { id: 'dashboard', page: 'dashboard', icon: 'layout' },
  { id: 'wissen', page: 'brain', icon: 'brain' },
  { id: 'sandbox', page: 'sandbox', icon: 'monitor' },
  { id: 'lage', page: 'cockpit', icon: 'radar' },
  { id: 'manufaktur', page: 'workshop', icon: 'hammer' },
];

export function screenById(id: string | undefined): Screen | undefined {
  return SCREENS.find((s) => s.id === id);
}

/** A screen id from either an original screen id or the page id it opens. */
export function toScreenId(id: string): ScreenId | undefined {
  return SCREENS.find((s) => s.id === id || s.page === id)?.id;
}

/** Which screen a page belongs to (the welcome page is the dashboard's, approvals the brain's). */
export function screenForPage(page: string | undefined): Screen | undefined {
  if (!page) return undefined;
  if (page === 'welcome') return screenById('dashboard');
  if (page === 'brain-approvals') return screenById('wissen');
  return SCREENS.find((s) => s.page === page);
}

export type NavLabel =
  | ScreenId
  | 'overview'
  | 'ceo'
  | 'team'
  | 'approvals'
  | 'rights'
  | 'order'
  | 'setup'
  | 'handover'
  | 'leaver'
  | 'deliveryNotes';

export type NavItem = {
  /** The workspace page it opens. */
  page: string;
  label: NavLabel;
  icon: NavIcon;
  /** Pages that also count as this item (longest match wins). */
  also?: string[];
  /** A divider with a section title before the item. */
  section?: 'myWorkplace';
};

export type NavTitle = 'level1' | 'level2' | 'handover';

type Nav = { title: NavTitle; items: NavItem[] };

export function hasRight(p: Persona, right: string) {
  return p.rechte?.includes(right) ?? false;
}

/** The screens this person may open, in the screens' order. */
export function screensOf(p: Persona, granted: readonly string[]): ScreenId[] {
  const ids = new Set(
    granted.map(toScreenId).filter((id): id is ScreenId => id !== undefined)
  );
  for (const s of SCREENS) if (hasRight(p, `screen:${s.id}`)) ids.add(s.id);
  return SCREENS.filter((s) => ids.has(s.id)).map((s) => s.id);
}

function workplaceItems(
  p: Persona,
  screens: readonly ScreenId[],
  titled: boolean,
  modules: boolean
): NavItem[] {
  const items: NavItem[] = screens.map((id) => {
    const s = screenById(id) as Screen;
    return {
      page: s.page,
      label: s.id,
      icon: s.icon,
      ...(s.id === 'wissen' && p.rolle !== 'hr'
        ? { also: ['brain-approvals'] }
        : {}),
      ...(s.id === 'dashboard' ? { also: ['welcome'] } : {}),
    };
  });
  // Modules (use cases) after the screens, also unlocked by rights groups
  if (modules)
    items.push({
      page: 'delivery-notes',
      label: 'deliveryNotes',
      icon: 'lieferschein',
    });
  const first = items[0];
  if (titled && first) items[0] = { ...first, section: 'myWorkplace' };
  return items;
}

/** The sidebar's title and entries for a person. */
export function navFor(p: Persona, granted: readonly string[]): Nav {
  const screens = screensOf(p, granted);
  // Modules (use cases), unlocked by rights groups like the screens
  const modules =
    granted.includes('delivery-notes') || hasRight(p, 'modul:lieferscheine');
  const level1 = (): Nav => ({
    title: 'level1',
    items: workplaceItems(p, screens, false, modules),
  });
  // The role comes from the backend: an unknown one gets level 1
  return match(p.rolle)
    .returnType<Nav>()
    .with('it-admin', () => ({
      title: 'level2',
      items: [
        { page: 'overview', label: 'overview', icon: 'gauge' },
        { page: 'ceo', label: 'ceo', icon: 'crown' },
        { page: 'team', label: 'team', icon: 'network' },
        { page: 'approvals', label: 'approvals', icon: 'shield' },
        { page: 'rights', label: 'rights', icon: 'key' },
        { page: 'order', label: 'order', icon: 'package' },
        { page: 'setup', label: 'setup', icon: 'settings' },
        ...workplaceItems(p, screens, true, modules),
      ],
    }))
    .with('hr', () => ({
      title: 'handover',
      items: [
        { page: 'handover', label: 'handover', icon: 'users' },
        { page: 'brain-approvals', label: 'approvals', icon: 'shield' },
        ...workplaceItems(p, screens, true, modules),
      ],
    }))
    .with('ausscheidend', () => ({
      title: 'handover',
      items: [{ page: 'leaver-cockpit', label: 'leaver', icon: 'target' }],
    }))
    .with('mitarbeiter', level1)
    .exhaustive(level1);
}

/** Level 1 shows its screens as mini desktops; IT and HR keep their list. */
export function usesStage(p: Persona) {
  return !['it-admin', 'hr', 'ausscheidend'].includes(p.rolle);
}

/** Which entry belongs to the shown page: the longest matching page wins. */
export function activeItem(
  items: readonly NavItem[],
  page: string | undefined
): string | undefined {
  if (!page) return undefined;
  return items.find((i) => i.page === page || i.also?.includes(page))?.page;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
