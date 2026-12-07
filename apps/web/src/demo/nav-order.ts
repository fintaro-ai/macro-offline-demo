/**
 * The demo's navigation with the flag `demo-all-products-nav` (on with
 * `?demo-tools`, `flags.ts`): every product, grouped (inbox and talk, time,
 * work, customers, the rest). The single sidebar pins these, the icon rail
 * shows them in this order with nothing hidden, and the phone dock orders its
 * views by them. Flag off, Macro's defaults apply. Saved changes still win; ids the account can't
 * see are skipped where the list is shown.
 *
 * Import-free on purpose: sidebar and dock modules load it at startup.
 */
export const DEMO_NAV_ORDER: readonly string[] = [
  'home',
  'notifications',
  'mail',
  'channels',
  'calls',
  'calendar',
  'booking-links',
  'tasks',
  'documents',
  'agents',
  'companies',
  'contracts',
  'for-you',
  'passwords',
  'reviews',
  'activity',
  'external',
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
