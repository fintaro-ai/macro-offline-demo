/**
 * Route registration for this domain. Every route is registered on its own,
 * so one clash with another domain's route never stops the rest of the
 * domain from loading: the clash is reported and the other route wins.
 *
 * `domainRoutes` are the routes this domain owns (agents, routines, search).
 * `sharedRoutes` serve surfaces another domain may also answer (Settings →
 * Integrations, the onboarding steps): they replace placeholders and yield to
 * the other domain's own route (`defineSharedRoutes`).
 */
import { recordDemoIssue } from '../../../runtime/diagnostics';
import {
  type DemoHandler,
  defineRoutes,
  defineSharedRoutes,
  type RouteBuilder,
} from '../../../runtime/router';

export const DOMAIN = 'ai-agents-routines-search';

type Method = keyof RouteBuilder;

function guarded(service: string, inner: RouteBuilder): RouteBuilder {
  const add =
    (method: Method) =>
    (template: string, handler: DemoHandler): void => {
      try {
        inner[method](template, handler);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[demo] ${DOMAIN}: ${message}`);
        recordDemoIssue(
          'handler-error',
          method.toUpperCase(),
          `/${service}${template}`,
          `${DOMAIN} route clash`,
          message
        );
      }
    };
  return {
    get: add('get'),
    post: add('post'),
    put: add('put'),
    patch: add('patch'),
    delete: add('delete'),
  };
}

export function domainRoutes(
  service: string,
  register: (r: RouteBuilder) => void
): void {
  defineRoutes(service, (r) => register(guarded(service, r)), DOMAIN);
}

export function sharedRoutes(
  service: string,
  register: (r: RouteBuilder) => void
): void {
  defineSharedRoutes(service, (r) => register(guarded(service, r)), DOMAIN);
}
