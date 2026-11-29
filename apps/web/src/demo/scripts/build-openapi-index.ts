/**
 * Builds `src/demo/generated/openapi-index.json`: for every operation of the
 * service clients' OpenAPI specs, its demo service prefix, method, path,
 * success status and response schema, plus each spec's response schemas
 * pruned to what the sampler reads. The demo router answers requests it has
 * no handler for with a sample of that schema.
 *
 * Run from apps/web: `bun run demo:openapi`.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

type Schema = Record<string, unknown>;

type Operation = {
  spec: string;
  service: string;
  method: string;
  path: string;
  status: number;
  schema?: Schema;
};

type SpecSchemas = Record<string, Schema>;

const CLIENTS_DIR = resolve(import.meta.dir, '../../lib/service-clients');
const OUTPUT = resolve(import.meta.dir, '../generated/openapi-index.json');

/** Spec directory → the demo service its client calls (see servers.ts). */
const SERVICE_OF_SPEC: Record<string, string> = {
  'service-agent-harness': 'agent-harness',
  'service-auth': 'auth',
  'service-calendar': 'calendar',
  'service-cognition': 'cognition',
  'service-connection': 'connection-gateway',
  'service-contacts': 'contacts',
  'service-email': 'email',
  'service-notification': 'notification',
  // The properties and search clients call the document storage host.
  'service-properties': 'dss',
  'service-scheduled-action': 'scheduled-action',
  'service-search': 'dss',
  'service-static-files': 'static-file',
  'service-storage': 'dss',
  'service-sync': 'sync',
  'service-unfurl': 'unfurl',
};

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

/** Keys the sampler reads; everything else (descriptions, examples) is dropped. */
const KEPT_KEYS = new Set([
  '$ref',
  'additionalProperties',
  'allOf',
  'anyOf',
  'const',
  'default',
  'enum',
  'format',
  'items',
  'minItems',
  'minimum',
  'nullable',
  'oneOf',
  'prefixItems',
  'properties',
  'required',
  'type',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function prune(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(prune);
  if (!isRecord(value)) return value;
  const kept: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    if (!KEPT_KEYS.has(key)) continue;
    const item = value[key];
    // `properties` maps names to schemas; prune the schemas, keep every name.
    kept[key] =
      key === 'properties' && isRecord(item)
        ? Object.fromEntries(
            Object.keys(item)
              .sort()
              .map((name) => [name, prune(item[name])])
          )
        : prune(item);
  }
  return kept;
}

function collectRefs(value: unknown, refs: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, item] of Object.entries(value)) {
    if (key === '$ref' && typeof item === 'string') refs.add(item);
    else collectRefs(item, refs);
  }
}

function successResponse(responses: unknown) {
  if (!isRecord(responses)) return undefined;
  const statuses = Object.keys(responses)
    .filter((code) => /^2\d\d$/.test(code))
    .sort();
  const code = statuses[0];
  if (!code) return undefined;
  const response = responses[code];
  const content = isRecord(response) ? response.content : undefined;
  const media = isRecord(content)
    ? (content['application/json'] ?? content['*/*'])
    : undefined;
  const schema =
    isRecord(media) && isRecord(media.schema) ? media.schema : undefined;
  return { status: Number(code), schema };
}

const operations: Operation[] = [];
const specs: Record<string, { service: string; schemas: SpecSchemas }> = {};

for (const dir of readdirSync(CLIENTS_DIR).sort()) {
  const service = SERVICE_OF_SPEC[dir];
  let raw: string;
  try {
    raw = readFileSync(join(CLIENTS_DIR, dir, 'openapi.json'), 'utf8');
  } catch {
    continue;
  }
  if (!service) {
    console.warn(`skipping ${dir}: no demo service mapped`);
    continue;
  }

  const spec: unknown = JSON.parse(raw);
  if (!isRecord(spec) || !isRecord(spec.paths)) continue;
  const components = isRecord(spec.components) ? spec.components : {};
  const allSchemas = isRecord(components.schemas) ? components.schemas : {};
  const refs = new Set<string>();

  for (const path of Object.keys(spec.paths).sort()) {
    const item = spec.paths[path];
    if (!isRecord(item)) continue;
    for (const method of METHODS) {
      const operation = item[method];
      if (!isRecord(operation)) continue;
      const success = successResponse(operation.responses);
      if (!success) continue;
      const schema = success.schema
        ? (prune(success.schema) as Schema)
        : undefined;
      if (schema) collectRefs(schema, refs);
      operations.push({
        spec: dir,
        service,
        method: method.toUpperCase(),
        path,
        status: success.status,
        ...(schema ? { schema } : {}),
      });
    }
  }

  // Follow references transitively so every reachable schema is kept.
  const kept: SpecSchemas = {};
  const pending = [...refs];
  while (pending.length) {
    const ref = pending.pop()!;
    const name = ref.replace('#/components/schemas/', '');
    if (kept[name] || !isRecord(allSchemas[name])) continue;
    const schema = prune(allSchemas[name]) as Schema;
    kept[name] = schema;
    const nested = new Set<string>();
    collectRefs(schema, nested);
    pending.push(...nested);
  }

  specs[dir] = {
    service,
    schemas: Object.fromEntries(
      Object.keys(kept)
        .sort()
        .map((name) => [name, kept[name]!])
    ),
  };
}

writeFileSync(OUTPUT, `${JSON.stringify({ version: 1, operations, specs })}\n`);
console.log(
  `wrote ${operations.length} operations from ${Object.keys(specs).length} specs to ${OUTPUT}`
);
