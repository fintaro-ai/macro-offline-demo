import { DEMO_VIEWER } from '../seed/world';
import { json, noContent } from './reply';
import { type JsonSchema, sampleSchema } from './sampler';

type IndexedOperation = {
  spec: string;
  service: string;
  method: string;
  path: string;
  status: number;
  schema?: JsonSchema;
};

type OpenApiIndex = {
  version: number;
  operations: IndexedOperation[];
  specs: Record<
    string,
    { service: string; schemas: Record<string, JsonSchema> }
  >;
};

type CompiledOperation = IndexedOperation & { pattern: RegExp; rank: number };

type LoadedIndex = {
  byService: Map<string, CompiledOperation[]>;
  specs: OpenApiIndex['specs'];
};

let loading: Promise<LoadedIndex> | undefined;

function compile(operation: IndexedOperation): CompiledOperation {
  let rank = 0;
  const source = operation.path
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      if (/^\{[^}]+\}$/.test(segment)) {
        rank += 10;
        return '/[^/]+';
      }
      rank += 100;
      return `/${segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`;
    })
    .join('');
  return { ...operation, pattern: new RegExp(`^${source}/?$`), rank };
}

async function loadIndex(): Promise<LoadedIndex> {
  // The index is ~650 KB: it loads on the first request without a handler.
  const { default: raw } = await import('../generated/openapi-index.json?raw');
  const parsed = JSON.parse(raw) as OpenApiIndex;
  const byService = new Map<string, CompiledOperation[]>();
  for (const operation of parsed.operations) {
    const list = byService.get(operation.service) ?? [];
    list.push(compile(operation));
    byService.set(operation.service, list);
  }
  for (const list of byService.values()) list.sort((a, b) => b.rank - a.rank);
  return { byService, specs: parsed.specs };
}

/**
 * A schema-valid answer sampled from the operation's OpenAPI response;
 * `undefined` when no operation matches. The router uses it for requests no
 * route handles (and records them); a handler may return it on purpose as an
 * empty-but-valid answer: `answerFromOpenApi(ctx.service, ctx.method, ctx.path)`.
 */
export async function answerFromOpenApi(
  service: string,
  method: string,
  path: string
): Promise<Response | undefined> {
  loading ??= loadIndex();
  const index = await loading;
  const operations = index.byService.get(service) ?? [];
  const lookup = method === 'HEAD' ? 'GET' : method;
  const operation = operations.find(
    (candidate) => candidate.method === lookup && candidate.pattern.test(path)
  );
  if (!operation) return undefined;
  if (operation.status === 204 || !operation.schema) return noContent();

  const schemas = index.specs[operation.spec]?.schemas ?? {};
  const body = sampleSchema(operation.schema, {
    resolve: (ref) => schemas[ref.replace('#/components/schemas/', '')],
    seed: `${method} /${service}${path}`,
    now: new Date(),
    email: DEMO_VIEWER.email,
  });
  return json(body, operation.status);
}
