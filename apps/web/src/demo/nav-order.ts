/**
 * The demo's navigation with the flag `demo-all-products-nav` (on in every
 * demo, `flags.ts`): every product, Home first, then grouped: communication
 * (notifications, mail, chat, calls, messengers), planning (calendar,
 * scheduling, tasks), work (Drive with its opt-in type entries, agents),
 * customers (CRM, contracts), and
 * the rest (For you, passwords, activity, code reviews). The single sidebar
 * pins these, the icon rail shows them in this order with nothing hidden, and
 * the phone dock orders its views by them. Flag off, Macro's defaults apply.
 * Saved changes still win (until `?demo-reset`); ids the account can't see are
 * skipped where the list is shown.
 *
 * Import-free on purpose: sidebar and dock modules load it at startup.
 */
export const DEMO_NAV_ORDER: readonly string[] = [
  'home',
  // Communication
  'notifications',
  'mail',
  'channels',
  'calls',
  'external',
  // Planning
  'calendar',
  'booking-links',
  'tasks',
  // Work
  'documents',
  // Drive's types, demo-only entries the opt-in part `drive-types` shows
  // (`drive-types.ts`); skipped while it is off.
  'drive-databases',
  'drive-forms',
  'drive-canvases',
  'drive-spreadsheets',
  'agents',
  // Customers
  'companies',
  'contracts',
  // The rest
  'for-you',
  'passwords',
  'activity',
  'reviews',
];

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
