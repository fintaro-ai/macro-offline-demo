/**
 * The transport a UI of its own uses to reach Macro: the document storage
 * service's GraphQL endpoint and its JSON routes, signed in by the session
 * cookie, as the SDK does. In the offline demo the demo network answers the
 * same URLs, so nothing leaves the browser.
 */
import { SERVER_HOSTS } from '@core/constant/servers';
import type { MacroTransport } from './macro-backend';

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error(`Macro answered ${response.status}`);
  return response.json();
}

export function httpTransport(
  base: string = SERVER_HOSTS['document-storage-service']
): MacroTransport {
  return {
    async graphql(query, variables) {
      const response = await fetch(`${base}/items/soup/graphql`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
      });
      return readJson(response);
    },
    async rest(method, path, body) {
      const response = await fetch(`${base}${path}`, {
        method,
        credentials: 'include',
        headers:
          body === undefined
            ? undefined
            : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return readJson(response);
    },
  };
}
