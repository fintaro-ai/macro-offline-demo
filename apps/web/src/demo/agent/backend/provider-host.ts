/**
 * The only addresses outside the page the demo may ever contact: the model
 * provider's API, for a live agent the presenter gave a key (`key.ts`).
 * `runtime/network.ts` refuses anything else before a request starts, and
 * the page's Content-Security-Policy (`../../vite-plugin.ts`) allows this one
 * origin in `connect-src` as a second net. Pure.
 */

export const ANTHROPIC_API_ORIGIN = 'https://api.anthropic.com';

/** The endpoints the client calls: a message, and the key check. */
const ANTHROPIC_PATHS = ['/v1/messages', '/v1/models'];

/**
 * Whether `url` is one of the provider endpoints, exactly: https, the API
 * host with no port or credentials, one of the paths, no fragment.
 */
export function isModelProviderUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.origin === ANTHROPIC_API_ORIGIN &&
    !parsed.username &&
    !parsed.password &&
    !parsed.hash &&
    ANTHROPIC_PATHS.includes(parsed.pathname)
  );
}
