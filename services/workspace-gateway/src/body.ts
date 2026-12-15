/**
 * Request bodies at the boundary. A missing body counts as `{}` (writes
 * without a body send `{}` or nothing); malformed JSON and non-object JSON
 * answer 400 everywhere, which the demo backend did not do.
 */
import type { Context } from 'hono';
import { z } from 'zod';
import { badRequest } from './errors';

export type JsonObject = Record<string, unknown>;

const JSON_OBJECT = z.record(z.string(), z.unknown());

/** The body as a JSON object; 400 for malformed JSON or a non-object. */
export async function jsonObject(c: Context): Promise<JsonObject> {
  const raw = await c.req.text();
  if (!raw.trim()) return {};

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw badRequest('Ungültiges JSON');
  }

  const parsed = JSON_OBJECT.safeParse(value);
  if (!parsed.success) throw badRequest('JSON-Objekt erwartet');
  return parsed.data;
}

/** The body checked against `schema`; 400 with `message` when it does not fit. */
export async function parseBody<Schema extends z.ZodType>(
  c: Context,
  schema: Schema,
  message: string
): Promise<z.infer<Schema>> {
  const result = schema.safeParse(await jsonObject(c));
  if (!result.success) throw badRequest(message);
  return result.data;
}
