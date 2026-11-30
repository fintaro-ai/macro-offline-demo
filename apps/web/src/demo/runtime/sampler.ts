import { ids } from '../store/ids';

/** The subset of JSON Schema (OpenAPI 3.0/3.1) the index keeps. */
export type JsonSchema = {
  $ref?: string;
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema | JsonSchema[];
  prefixItems?: JsonSchema[];
  additionalProperties?: boolean | JsonSchema;
  enum?: unknown[];
  const?: unknown;
  default?: unknown;
  format?: string;
  nullable?: boolean;
  minimum?: number;
  minItems?: number;
  oneOf?: JsonSchema[];
  anyOf?: JsonSchema[];
  allOf?: JsonSchema[];
};

export type SampleOptions = {
  resolve(ref: string): JsonSchema | undefined;
  /** Seeds deterministic uuids, e.g. the request's method and path. */
  seed: string;
  now: Date;
  email: string;
};

/** Objects with at most this many properties are sampled whole. */
const FEW_PROPERTIES = 3;
const MAX_DEPTH = 12;

function isNullSchema(schema: JsonSchema): boolean {
  return schema.type === 'null' || schema.const === null;
}

function typesOf(schema: JsonSchema): string[] {
  if (Array.isArray(schema.type)) return schema.type;
  return schema.type ? [schema.type] : [];
}

function sampleString(
  schema: JsonSchema,
  pointer: string,
  options: SampleOptions
): string {
  if (schema.format === 'uuid') return ids.uuid(`${options.seed}:${pointer}`);
  if (schema.format === 'date-time') return options.now.toISOString();
  if (schema.format === 'date') return options.now.toISOString().slice(0, 10);
  if (schema.format === 'email') return options.email;
  if (schema.format === 'uri' || schema.format === 'url') {
    return 'https://demo.invalid/';
  }
  return '';
}

/**
 * A deterministic minimal value of `schema`: required properties only (all
 * of them when there are few), empty arrays, `null` wherever null is
 * allowed, the first enum value or `oneOf`/`anyOf` branch, format-aware
 * strings, and 0 / false for numbers and booleans.
 */
export function sampleSchema(
  schema: JsonSchema | undefined,
  options: SampleOptions,
  pointer = '#',
  depth = 0,
  refs: ReadonlySet<string> = new Set()
): unknown {
  if (!schema || depth > MAX_DEPTH) return null;

  if (schema.$ref) {
    // A cycle ends in null rather than recursing forever.
    if (refs.has(schema.$ref)) return null;
    const next = new Set(refs).add(schema.$ref);
    return sampleSchema(
      options.resolve(schema.$ref),
      options,
      pointer,
      depth + 1,
      next
    );
  }

  if (schema.default !== undefined) return structuredClone(schema.default);
  if (schema.const !== undefined) return schema.const;
  if (schema.enum?.length)
    return schema.enum.find((value) => value !== null) ?? null;
  if (schema.nullable) return null;

  const branches = schema.oneOf ?? schema.anyOf;
  if (branches?.length) {
    if (branches.some(isNullSchema)) return null;
    return sampleSchema(branches[0], options, pointer, depth + 1, refs);
  }

  if (schema.allOf?.length) {
    const merged: Record<string, unknown> = {};
    for (const part of schema.allOf) {
      const value = sampleSchema(part, options, pointer, depth + 1, refs);
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        Object.assign(merged, value);
      }
    }
    return merged;
  }

  const types = typesOf(schema);
  if (types.includes('null')) return null;
  const type = types[0] ?? (schema.properties ? 'object' : undefined);

  if (type === 'object') {
    const properties = schema.properties ?? {};
    const names = Object.keys(properties);
    const chosen =
      names.length <= FEW_PROPERTIES
        ? names
        : names.filter((name) => schema.required?.includes(name));
    const value: Record<string, unknown> = {};
    for (const name of chosen) {
      value[name] = sampleSchema(
        properties[name],
        options,
        `${pointer}/${name}`,
        depth + 1,
        refs
      );
    }
    return value;
  }

  if (type === 'array') {
    const count = schema.minItems ?? 0;
    const items = Array.isArray(schema.items) ? schema.items[0] : schema.items;
    return Array.from({ length: count }, (_, index) =>
      sampleSchema(items, options, `${pointer}/${index}`, depth + 1, refs)
    );
  }

  if (type === 'string') return sampleString(schema, pointer, options);
  if (type === 'integer' || type === 'number') return schema.minimum ?? 0;
  if (type === 'boolean') return false;
  return null;
}
