/**
 * Route registration that never takes the documents domain down: several
 * domains answer parts of the same services (static files, previews,
 * sharing), and `defineRoutes` throws when two of them define one route.
 * Each route is registered on its own, so a collision skips that route only.
 *
 * `shared` routes are placeholders: another domain's own route for the same
 * method and template replaces them silently, so infrastructure several
 * domains may serve (static files, unfurl, permissions) stays theirs when
 * they do.
 */
import {
  type DemoHandler,
  defineRoutes,
  definePlaceholderRoutes,
} from '../../runtime/router';

export const DOMAIN = 'documents-editors';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export type SafeRouteBuilder = Record<
  Method,
  (template: string, handler: DemoHandler) => void
>;

function register(
  service: string,
  method: Method,
  template: string,
  handler: DemoHandler,
  shared: boolean
) {
  try {
    const add = shared ? definePlaceholderRoutes : defineRoutes;
    add(service, (r) => r[method](template, handler), DOMAIN);
  } catch (error) {
    console.warn(
      `[demo] ${DOMAIN}: ${method.toUpperCase()} /${service}${template} is served by another domain`,
      error
    );
  }
}

function builder(service: string, shared: boolean): SafeRouteBuilder {
  const make = (method: Method) => (template: string, handler: DemoHandler) =>
    register(service, method, template, handler, shared);
  return {
    get: make('get'),
    post: make('post'),
    put: make('put'),
    patch: make('patch'),
    delete: make('delete'),
  };
}

/** The domain's own routes; a route another domain defined first is skipped. */
export function docRoutes(
  service: string,
  registerRoutes: (r: SafeRouteBuilder) => void
): void {
  registerRoutes(builder(service, false));
}

/** Routes another domain may own: theirs replace these. */
export function sharedRoutes(
  service: string,
  registerRoutes: (r: SafeRouteBuilder) => void
): void {
  registerRoutes(builder(service, true));
}
