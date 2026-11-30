import { DEMO_HOST } from '../mode';
import { getDemoStore } from '../store/current';
import { type DemoIds, ids } from '../store/ids';
import type { DemoStore } from '../store/store';
import type { DemoLocale } from '../store/types';
import { normalizeIssuePath, recordDemoIssue } from './diagnostics';
import { serveDemoFile } from './files';
import { answerFromOpenApi } from './openapi';
import { json, toResponse } from './reply';
import { delay, demoLatencyMs } from './timing';

export type DemoCtx = {
  /** `auth`, `dss`, `email`, …; `external:<host>` for third-party hosts. */
  service: string;
  method: string;
  url: URL;
  /** The path without the service prefix, e.g. `/user/language`. */
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  headers: Headers;
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
  formData(): Promise<FormData>;
  arrayBuffer(): Promise<ArrayBuffer>;
  store: DemoStore;
  locale: DemoLocale;
  now(): Date;
  /** `ids.uuid('<domain>:<key>')` for seeded rows, `ids.fresh()` for new ones. */
  ids: DemoIds;
};

/** A Response, a reply helper's Response, or any value (sent as JSON 200). */
export type DemoResult = unknown;

export type DemoHandler = (ctx: DemoCtx) => DemoResult | Promise<DemoResult>;

export type RouteBuilder = {
  get(template: string, handler: DemoHandler): void;
  post(template: string, handler: DemoHandler): void;
  put(template: string, handler: DemoHandler): void;
  patch(template: string, handler: DemoHandler): void;
  delete(template: string, handler: DemoHandler): void;
};

type Route = {
  method: string;
  template: string;
  pattern: RegExp;
  keys: string[];
  /** Static segments count most, then parameters; a `*rest` counts least. */
  rank: number;
  handler: DemoHandler;
  /** Placeholder (0) < shared (1) < domain (2): a higher level replaces a lower one. */
  level: RouteLevel;
  owner: string;
};

/**
 * A placeholder answers until anything else defines the route; a shared
 * route (`defineSharedRoutes`) replaces a placeholder and yields to a
 * domain's own route; two domain routes for one template are an error.
 */
type RouteLevel = 0 | 1 | 2;
const PLACEHOLDER: RouteLevel = 0;
const SHARED: RouteLevel = 1;
const DOMAIN: RouteLevel = 2;

const ROUTES = new Map<string, Route[]>();

function escapeSegment(segment: string): string {
  return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** `/items/:type/:id/*rest` → a pattern with named captures and its rank. */
function compileTemplate(template: string) {
  const keys: string[] = [];
  let rank = 0;
  let source = '';
  const segments = template.split('/').filter(Boolean);

  for (const segment of segments) {
    if (segment.startsWith('*')) {
      keys.push(segment.slice(1) || 'rest');
      source += '(?:/(.*))?';
      rank += 1;
      continue;
    }
    if (segment.startsWith(':')) {
      keys.push(segment.slice(1));
      source += '/([^/]+)';
      rank += 10;
      continue;
    }
    source += `/${escapeSegment(segment)}`;
    rank += 100;
  }

  return {
    pattern: new RegExp(`^${source || '/'}/?$`),
    keys,
    rank,
  };
}

function register(
  service: string,
  owner: string,
  level: RouteLevel,
  method: string,
  template: string,
  handler: DemoHandler
) {
  const routes = ROUTES.get(service) ?? [];
  const existing = routes.findIndex(
    (route) => route.method === method && route.template === template
  );
  const route: Route = {
    method,
    template,
    handler,
    level,
    owner,
    ...compileTemplate(template),
  };

  if (existing !== -1) {
    const previous = routes[existing]!;
    if (level === DOMAIN && previous.level === DOMAIN) {
      throw new Error(
        `[demo] ${method} /${service}${template} is defined by ${previous.owner} and ${owner}`
      );
    }
    if (level <= previous.level) return;
    routes[existing] = route;
  } else {
    routes.push(route);
  }

  routes.sort((a, b) => b.rank - a.rank);
  ROUTES.set(service, routes);
}

function builder(
  service: string,
  owner: string,
  level: RouteLevel
): RouteBuilder {
  const add = (method: string) => (template: string, handler: DemoHandler) =>
    register(service, owner, level, method, template, handler);
  return {
    get: add('GET'),
    post: add('POST'),
    put: add('PUT'),
    patch: add('PATCH'),
    delete: add('DELETE'),
  };
}

/**
 * Registers routes for a demo service (`auth`, `dss`, …). Templates are
 * relative to the service prefix: `r.get('/documents/:id', handler)`.
 * Two domains defining the same route is an error.
 */
export function defineRoutes(
  service: string,
  registerRoutes: (r: RouteBuilder) => void,
  owner = service
): void {
  registerRoutes(builder(service, owner, DOMAIN));
}

/**
 * Registers routes two domains may both serve (a settings surface of one,
 * the screens of another): they replace placeholders, yield silently to a
 * domain's own `defineRoutes` for the same route, and never throw.
 */
export function defineSharedRoutes(
  service: string,
  registerRoutes: (r: RouteBuilder) => void,
  owner = service
): void {
  registerRoutes(builder(service, owner, SHARED));
}

/**
 * Registers placeholder answers (empty but valid) that a domain's
 * `defineRoutes` replaces. Used for the boot allow-list of domains that
 * have no handlers yet.
 */
export function definePlaceholderRoutes(
  service: string,
  registerRoutes: (r: RouteBuilder) => void
): void {
  registerRoutes(builder(service, 'placeholder', PLACEHOLDER));
}

/**
 * Registers answers for a third-party host (`api.github.com`). Requests to
 * it are never sent; unmatched ones are recorded and answered 404.
 */
export function defineExternalRoutes(
  host: string,
  registerRoutes: (r: RouteBuilder) => void
): void {
  registerRoutes(builder(`external:${host}`, `external:${host}`, DOMAIN));
}

function findRoute(service: string, method: string, path: string) {
  const routes = ROUTES.get(service) ?? [];
  const lookup = method === 'HEAD' ? 'GET' : method;
  for (const route of routes) {
    if (route.method !== lookup) continue;
    const found = route.pattern.exec(path);
    if (!found) continue;
    const params: Record<string, string> = {};
    route.keys.forEach((key, index) => {
      const value = found[index + 1];
      params[key] = value === undefined ? '' : safeDecode(value);
    });
    return { route, params };
  }
  return undefined;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** `https://demo.invalid/dss/items/soup` → `{ service: 'dss', path: '/items/soup' }`. */
export function splitServicePath(url: URL): { service: string; path: string } {
  if (url.hostname !== DEMO_HOST) {
    return { service: `external:${url.hostname}`, path: url.pathname };
  }
  const [, service = '', ...rest] = url.pathname.split('/');
  return { service, path: `/${rest.join('/')}` };
}

function createContext(
  request: Request,
  url: URL,
  service: string,
  path: string,
  params: Record<string, string>,
  store: DemoStore
): DemoCtx {
  return {
    service,
    method: request.method,
    url,
    path,
    params,
    query: url.searchParams,
    headers: request.headers,
    text: () => request.clone().text(),
    json: async <T>() => {
      const body = await request.clone().text();
      return (body ? JSON.parse(body) : undefined) as T;
    },
    formData: () => request.clone().formData(),
    arrayBuffer: () => request.clone().arrayBuffer(),
    store,
    locale: store.locale,
    now: () => new Date(),
    ids,
  };
}

function abortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

/**
 * Answers one request in the page: a file source (`registerFileSource`), a
 * registered route, else a sample of its OpenAPI response, else
 * `404 { error: 'demo_unhandled' }`. Fallbacks and misses are recorded in
 * `window.__MACRO_DEMO__.unhandled`. Every route waits for `store.ready`.
 */
export async function handleDemoRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const { service, path } = splitServicePath(url);
  const method = request.method.toUpperCase();
  const external = service.startsWith('external:');

  if (request.signal.aborted) throw abortError();
  if (method === 'OPTIONS') return new Response(null, { status: 204 });

  if (!external) {
    const file = await serveDemoFile(request, url);
    if (file) return file;
  }

  await delay(external ? 0 : demoLatencyMs(`${method} ${url.pathname}`));
  if (request.signal.aborted) throw abortError();

  const store = getDemoStore();
  await store.ready;

  const found = findRoute(service, method, path);
  const issueKey = normalizeIssuePath(url.pathname);

  if (found) {
    try {
      const ctx = createContext(
        request,
        url,
        service,
        path,
        found.params,
        store
      );
      return toResponse(await found.route.handler(ctx));
    } catch (error) {
      console.error(`[demo] ${method} ${url.pathname} failed`, error);
      recordDemoIssue(
        'handler-error',
        method,
        issueKey,
        url.href,
        error instanceof Error ? error.message : String(error)
      );
      return json({ error: 'demo_handler_failed' }, 500);
    }
  }

  if (external) {
    recordDemoIssue('external', method, `${url.host}${issueKey}`, url.href);
    return json({ error: 'demo_external_blocked' }, 404);
  }

  const sampled = await answerFromOpenApi(service, method, path);
  if (sampled) {
    recordDemoIssue('openapi-fallback', method, issueKey, url.href);
    return sampled;
  }

  recordDemoIssue('not-found', method, issueKey, url.href);
  return json({ error: 'demo_unhandled', method, path: url.pathname }, 404);
}

/** Whether a domain answers some paths of a third-party host (`defineExternalRoutes`). */
export function hasExternalRoutes(host: string): boolean {
  return (ROUTES.get(`external:${host}`)?.length ?? 0) > 0;
}

/** Routes registered per service, for the README and debugging. */
export function listDemoRoutes(): {
  service: string;
  method: string;
  template: string;
  owner: string;
}[] {
  return [...ROUTES.entries()].flatMap(([service, routes]) =>
    routes.map((route) => ({
      service,
      method: route.method,
      template: route.template,
      owner: route.owner,
    }))
  );
}
