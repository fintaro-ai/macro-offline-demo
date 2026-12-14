/**
 * The overview's Modules section (`ui/module-section.tsx`): one card per
 * switchable part of the app (`settings/parts.ts`), grouped like the parts,
 * each with the route that shows it and the screenshot that stands for it.
 * Plain data, so the screenshot script (`scripts/gallery-shots.ts`) shoots
 * the same modules the overview shows.
 *
 * A module's screenshot reuses an existing card's shot where one already
 * shows its route (`feature-mail` for Mail); the rest share a shot per route
 * (`module-home` for every part that lives on Home), which the script takes
 * by opening that route. A module without a route (the live agent, the demo
 * button) has no live view; one without a shot shows its icon instead.
 */
import {
  DEMO_PART_GROUPS,
  DEMO_PARTS,
  type DemoPart,
  type DemoPartGroup,
  partShownIn,
} from '../settings/parts';

type ModuleSpec = {
  /** The hash route that shows the part, for the live view and the shot. */
  route?: string;
  /** An existing card whose shots stand for the part. */
  shot?: string;
  /** No screenshot: the part shows nowhere a page can be photographed. */
  noShot?: true;
};

/**
 * Every part's route and shot. A part missing here fails the tests, so a new
 * part gets its card on purpose.
 */
export const MODULE_SPECS: Readonly<Record<string, ModuleSpec>> = {
  // Start page
  'connect-tools': { route: '/home' },
  'invite-team': { route: '/home' },
  'tutorial-videos': { route: '/drive', shot: 'feature-drive' },
  'view-tours': { route: '/tasks', shot: 'feature-boards' },
  'setup-prompts': { route: '/home' },
  'download-app': { route: '/settings/downloads' },
  billing: { route: '/settings/billing' },
  // Navigation
  mail: { route: '/mail', shot: 'feature-mail' },
  calendar: { route: '/calendar', shot: 'feature-calendar' },
  tasks: { route: '/tasks', shot: 'feature-boards' },
  drive: { route: '/drive', shot: 'feature-drive' },
  databases: { route: '/drive', shot: 'file-database' },
  'drive-types': { route: '/drive', shot: 'feature-drive' },
  channels: { route: '/channels', shot: 'feature-channels' },
  crm: { route: '/companies', shot: 'feature-crm' },
  agents: { route: '/agents', shot: 'feature-agents' },
  routines: { route: '/routines' },
  notifications: { route: '/notifications' },
  scheduling: { route: '/scheduling', shot: 'feature-scheduling' },
  calls: { route: '/calls', shot: 'feature-calls' },
  'for-you': { route: '/for-you' },
  contracts: { route: '/contracts', shot: 'feature-contracts' },
  passwords: { route: '/passwords' },
  reviews: { route: '/reviews' },
  activity: { route: '/activity' },
  external: { route: '/external' },
  favorites: { route: '/home' },
  recents: { route: '/recent' },
  // AI
  'home-composer': { route: '/home' },
  'model-picker': { route: '/agents', shot: 'feature-agents' },
  'voice-input': { route: '/agents', shot: 'feature-agents' },
  'ai-entries': { route: '/home' },
  // Integrations
  'integrations-settings': { route: '/settings/connections' },
  'import-cards': { route: '/home' },
  // Demo layer
  'demo-agent': { shot: 'feature-agent-panel' },
  'demo-studio': { route: '/branding-studio/gallery', shot: 'feature-studio' },
  'demo-booking-simulator': {
    route: '/booking-simulator',
    shot: 'feature-booking',
  },
  'demo-variants': { shot: 'kits-warmthunder-macro-light' },
  'demo-webmcp': { noShot: true },
  'demo-simulation': { noShot: true },
  'demo-start-dialog': { noShot: true },
  'demo-launcher': { noShot: true },
};

/** The shot a route of its own gets: `/settings/billing` is `module-settings-billing`. */
export function moduleShotId(route: string): string {
  const slug = route
    .replace(/^\/+/, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/-+$/, '')
    .toLowerCase();
  return `module-${slug || 'home'}`;
}

export type ModuleCard = {
  /** Stable: `module-<part id>`. */
  id: string;
  part: DemoPart;
  group: DemoPartGroup;
  route?: string;
  /** The manifest card whose shots the module shows; none: its icon. */
  shot?: string;
};

function moduleCard(part: DemoPart): ModuleCard {
  const spec = MODULE_SPECS[part.id] ?? {};
  const shot = spec.noShot
    ? undefined
    : (spec.shot ?? (spec.route ? moduleShotId(spec.route) : undefined));
  return {
    id: `module-${part.id}`,
    part,
    group: part.group,
    route: spec.route,
    shot,
  };
}

/** Every module in the parts' order, grouped as `DEMO_PART_GROUPS`. */
export const MODULE_CARDS: readonly ModuleCard[] = DEMO_PART_GROUPS.flatMap(
  (group) => DEMO_PARTS.filter((part) => part.group === group).map(moduleCard)
);

/**
 * The modules a page offers: the demo layer only with the demo's tools, as
 * the switches of Tailor the demo.
 */
export function offeredModules(tools: boolean): ModuleCard[] {
  return MODULE_CARDS.filter((card) => tools || !card.part.toolsOnly);
}

/** The shots the script takes for modules: one per route no card covers yet. */
export const MODULE_SHOTS: readonly { id: string; route: string }[] = [
  ...new Map(
    MODULE_CARDS.flatMap((card) =>
      card.route && card.shot === moduleShotId(card.route)
        ? [[card.shot, { id: card.shot, route: card.route }] as const]
        : []
    )
  ).values(),
];

export type ModuleState = 'all' | 'on' | 'off';

export const MODULE_STATES: readonly ModuleState[] = ['all', 'on', 'off'];

export type ModuleView = 'gallery' | 'list';

export const MODULE_VIEWS: readonly ModuleView[] = ['gallery', 'list'];

/** Whether the module shows under the stored list of switched parts. */
export function moduleOn(card: ModuleCard, hidden: readonly string[]): boolean {
  return partShownIn(hidden, card.part.id);
}

/**
 * The modules a filter keeps: by state (on, off or both) and by the words of
 * a search, which `text` gives per module (its name and hint in the
 * interface language, and its id).
 */
export function filterModules(
  cards: readonly ModuleCard[],
  filter: { state: ModuleState; query: string },
  hidden: readonly string[],
  text: (card: ModuleCard) => string
): ModuleCard[] {
  const words = filter.query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return cards.filter((card) => {
    const on = moduleOn(card, hidden);
    if (filter.state === 'on' && !on) return false;
    if (filter.state === 'off' && on) return false;
    if (words.length === 0) return true;
    const haystack = text(card).toLocaleLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** How many of the modules are on. */
export function countOn(
  cards: readonly ModuleCard[],
  hidden: readonly string[]
): number {
  return cards.filter((card) => moduleOn(card, hidden)).length;
}

export type ModulePrefs = { state: ModuleState; view: ModuleView };

export function defaultModulePrefs(): ModulePrefs {
  return { state: 'all', view: 'gallery' };
}

/** What a stored value says; every field falls back on its own. */
export function parseModulePrefs(raw: string | null): ModulePrefs {
  const prefs = defaultModulePrefs();
  if (!raw) return prefs;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return prefs;
    const record = value as Record<string, unknown>;
    const state = MODULE_STATES.find((each) => each === record.state);
    const view = MODULE_VIEWS.find((each) => each === record.view);
    if (state) prefs.state = state;
    if (view) prefs.view = view;
  } catch {
    // Unreadable choices are the default view.
  }
  return prefs;
}
