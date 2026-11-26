import { resolveBranch, type SplitRoutesManifest } from './manifest';
import type { PathToken } from './path';
import type { SplitRouteState } from './types';

/** A value that names a kind of page (`channel`), not a thing (an id, a name). */
const KIND_VALUE = /^[a-z][a-z-]{1,24}$/;

function tokenText(token: PathToken, kind: string | undefined): string {
  if (token.type === 'static') return token.value;
  if (token.type === 'param') return kind ?? `:${token.name}`;
  return `*${token.name}`;
}

/**
 * The route's canonical path with parameters as `:name`, never their values:
 * `/channel/:id`. Read from the route definitions, so it holds no ids, tokens
 * or search text. A route without a path contributes nothing.
 *
 * `kindParams` names parameters that hold a page kind (the legacy `:type`),
 * shown by value when it is a short lowercase word.
 */
export function routePatternPath(
  routes: SplitRoutesManifest,
  route: SplitRouteState,
  kindParams: readonly string[] = []
): string {
  const segments = resolveBranch(routes, route).flatMap((node, depth) =>
    node.pattern.canonical.map((token) => {
      const value =
        token.type === 'param' && kindParams.includes(token.name)
          ? route.matches[depth]?.params[token.name]
          : undefined;
      const kind =
        typeof value === 'string' && KIND_VALUE.test(value) ? value : undefined;
      return tokenText(token, kind);
    })
  );
  return `/${segments.join('/')}`;
}
