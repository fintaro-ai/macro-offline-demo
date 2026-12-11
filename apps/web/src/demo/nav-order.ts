/**
 * The demo's navigation with the flag `demo-all-products-nav` (on in every
 * demo, `flags.ts`): Home and Finance first, followed by communication
 * (notifications, mail, chat, calls, messengers), planning (calendar,
 * scheduling, tasks), work (Drive with its opt-in type entries, agents),
 * customers (CRM, contracts), and
 * the rest (For you, passwords, activity, code reviews); `DEMO_NAV_GROUPS`
 * holds the groups, `DEMO_NAV_ORDER` their ids in order. The single sidebar
 * pins these, the icon rail shows them in this order with nothing hidden, and
 * the phone dock orders its views by them. Flag off, Macro's defaults apply.
 * Saved changes still win (until `?demo-reset`); ids the account can't see are
 * skipped where the list is shown.
 *
 * Import-free on purpose: sidebar and dock modules load it at startup.
 */

/** The groups of `DEMO_NAV_ORDER`, as a UI kit variant's rail heads them. */
export type DemoNavGroupId =
  | 'start'
  | 'communication'
  | 'planning'
  | 'work'
  | 'customers'
  | 'other';

export const DEMO_NAV_GROUPS: readonly {
  id: DemoNavGroupId;
  ids: readonly string[];
}[] = [
  { id: 'start', ids: ['home', 'finance'] },
  {
    id: 'communication',
    ids: ['notifications', 'mail', 'channels', 'calls', 'external'],
  },
  { id: 'planning', ids: ['calendar', 'booking-links', 'tasks'] },
  {
    id: 'work',
    ids: [
      'documents',
      // Drive's types, demo-only entries the opt-in part `drive-types` shows
      // (`drive-types.ts`); skipped while it is off.
      'drive-databases',
      'drive-forms',
      'drive-canvases',
      'drive-spreadsheets',
      'agents',
    ],
  },
  { id: 'customers', ids: ['companies', 'contracts'] },
  { id: 'other', ids: ['for-you', 'passwords', 'activity', 'reviews'] },
];

export const DEMO_NAV_ORDER: readonly string[] = DEMO_NAV_GROUPS.flatMap(
  (group) => group.ids
);

/** Keep the presenter tools after the opening group in both desktop layouts. */
export function demoSidebarOrder(
  tools: readonly string[],
  finance: boolean
): string[] {
  return DEMO_NAV_GROUPS.flatMap((group) => {
    if (group.id !== 'start') return group.ids;
    const start = group.ids.filter((id) => finance || id !== 'finance');
    return [...start, ...tools];
  });
}

/**
 * `ids` in demo order: ids in `DEMO_NAV_ORDER` first, by that order, then the
 * rest in their given order.
 */
export function inDemoNavOrder(ids: readonly string[]): string[] {
  const rank = (id: string) => {
    const index = DEMO_NAV_ORDER.indexOf(id);
    return index === -1 ? DEMO_NAV_ORDER.length : index;
  };
  return ids
    .map((id, index) => ({ id, index }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.index - b.index)
    .map(({ id }) => id);
}
