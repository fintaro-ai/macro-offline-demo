/**
 * Settings-like endpoints (preferences, per-item options): a read answers
 * what was last written, else the schema's sample; a write merges the body
 * into it and answers the result.
 */
import { answerFromOpenApi } from '../../../runtime/openapi';
import type { DemoCtx } from '../../../runtime/router';

async function sample(ctx: DemoCtx, method = 'GET'): Promise<unknown> {
  const response = await answerFromOpenApi(ctx.service, method, ctx.path);
  if (!response || response.status === 204) return {};
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function readStored(ctx: DemoCtx, key: string, fallback?: unknown): Promise<unknown> {
  const stored = ctx.store.kv.get<unknown>(key);
  if (stored !== undefined) return stored;
  return fallback ?? (await sample(ctx));
}

export async function writeStored(ctx: DemoCtx, key: string, fallback?: unknown): Promise<unknown> {
  const body = (await ctx.json<Record<string, unknown>>()) ?? {};
  const current = (await readStored(ctx, key, fallback)) as Record<string, unknown>;
  const next =
    current && typeof current === 'object' && !Array.isArray(current)
      ? { ...current, ...body }
      : body;
  ctx.store.kv.set(key, next);
  return next;
}

/** The schema's sample for this request, as a value. */
export function schemaSample(ctx: DemoCtx, method?: string): Promise<unknown> {
  return sample(ctx, method ?? ctx.method);
}
