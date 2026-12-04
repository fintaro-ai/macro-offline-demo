/**
 * Signing links inside the demo (app patches in `features/contracts`,
 * guarded by `DEMO_MODE`). The demo's world lives in one page, and a second
 * tab would keep its own copy, so a link opens in this tab, as a hash route
 * with the secret after it (`#/sign#<secret>`), which the signing page reads
 * like the desktop app's.
 */
import { demoAppUrl } from '../../runtime/app-url';

/** The demo URL of a signing link. */
export function demoSigningUrl(token: string): string {
  return `${demoAppUrl('/sign')}#${token}`;
}

/** Open a link that is still on its way, in this tab. */
export async function openInThisTab(
  url: Promise<string | undefined>
): Promise<boolean> {
  const ready = await url;
  if (ready === undefined) return false;
  window.location.assign(ready);
  return true;
}
