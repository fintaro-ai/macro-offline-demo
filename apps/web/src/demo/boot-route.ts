/**
 * Whether the address shows a route yet, for the boot parameters that open
 * one (`?demo-ui`, `?demo-gallery`, `?demo-map`): they put the page on
 * their route only when it shows none, so a reload, or an address copied
 * from another view, keeps the view it names. Import-free, so the installer
 * runs it at boot.
 */

/** Whether `hash` names no route: empty, `#` or `#/`, with a query or not. */
export function hashHasNoRoute(hash: string): boolean {
  const path = hash.replace(/^#/, '').split('?')[0] ?? '';
  return path === '' || path === '/';
}
