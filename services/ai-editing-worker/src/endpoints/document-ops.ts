import { zValidator } from '@hono/zod-validator';
import { Telemetry } from '@macro-inc/observability';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import * as z from 'zod';
import type { DocumentOp } from '../ai-editing/editor/ops';
import { tokenAccessLevel } from '../document-token';
import { runDocumentOps } from '../document-ops/run';
import { type Bindings, getEnv } from '../env';
import { createWorkerSyncSource } from '../sources';

const id = z.string().min(1).max(100);
const text = z.string().max(100_000);
const match = z.string().min(1).max(10_000);
const ref = z.string().regex(/^[A-Za-z0-9_-]{1,32}$/);
const scope = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('all') }).strict(),
    z.object({ kind: z.literal('nth'), n: z.number().int().min(0) }).strict(),
  ])
  .default({ kind: 'all' });
const format = z.enum(['bold', 'italic', 'underline', 'strike', 'code']);
const list = z.enum(['bullet', 'number', 'check']);
const index = z.number().int().min(0).max(10_000);
const position = z.union([
  z.object({ after: id }).strict(),
  z.object({ before: id }).strict(),
  z.object({ appendToRoot: z.literal(true) }).strict(),
  z.object({ prependToRoot: z.literal(true) }).strict(),
]);
const spec = z.discriminatedUnion('block', [
  z.object({ block: z.literal('paragraph'), text: text.optional() }).strict(),
  z
    .object({
      block: z.literal('heading'),
      level: z.union([1, 2, 3, 4, 5, 6].map((n) => z.literal(n))),
      text: text.optional(),
    })
    .strict(),
  z.object({ block: z.literal('quote'), text: text.optional() }).strict(),
  z
    .object({
      block: z.literal('code'),
      language: z.string().min(1).max(50),
      text: text.optional(),
    })
    .strict(),
  z
    .object({
      block: z.literal('list'),
      list,
      items: z.array(text).min(1).max(500),
    })
    .strict(),
  z
    .object({
      block: z.literal('table'),
      rows: z.array(z.array(text).min(1).max(50)).min(1).max(500),
    })
    .strict(),
  z.object({ block: z.literal('divider') }).strict(),
]);

/** The deterministic subset of DocumentOp: text, formatting, blocks, lists
 *  and tables. Media, mentions and embeds stay with the AI edit path. */
const op = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('setText'), node: id, text }).strict(),
  z.object({ kind: z.literal('appendText'), node: id, text }).strict(),
  z.object({ kind: z.literal('prependText'), node: id, text }).strict(),
  z
    .object({ kind: z.literal('insertText'), node: id, at: index, text })
    .strict(),
  z
    .object({
      kind: z.literal('removeText'),
      node: id,
      at: index,
      len: z.number().int().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal('replaceText'),
      node: id,
      find: match,
      to: text,
      scope,
    })
    .strict(),
  z
    .object({
      kind: z.literal('formatText'),
      node: id,
      match,
      format,
      on: z.boolean().default(true),
      scope,
    })
    .strict(),
  z
    .object({
      kind: z.literal('clearFormat'),
      node: id,
      match: match.optional(),
      scope,
    })
    .strict(),
  z
    .object({
      kind: z.literal('linkText'),
      node: id,
      match,
      url: z.url().max(2_000).nullable(),
      scope,
    })
    .strict(),
  z
    .object({
      kind: z.literal('formatNode'),
      node: id,
      format,
      on: z.boolean().default(true),
    })
    .strict(),
  z.object({ kind: z.literal('clearNodeFormat'), node: id }).strict(),
  z
    .object({
      kind: z.literal('setBlockType'),
      node: id,
      block: z.enum(['paragraph', 'heading', 'quote', 'code']),
      level: z.number().int().min(1).max(6).optional(),
      language: z.string().min(1).max(50).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('setListType'),
      nodes: z.array(id).min(1).max(500),
      list,
    })
    .strict(),
  z
    .object({ kind: z.literal('setChecked'), node: id, checked: z.boolean() })
    .strict(),
  z
    .object({
      kind: z.literal('setIndent'),
      node: id,
      indent: z.union([z.number().int().min(0).max(10), z.enum(['in', 'out'])]),
    })
    .strict(),
  z
    .object({ kind: z.literal('insertNode'), ref, spec, at: position })
    .strict(),
  z.object({ kind: z.literal('moveNode'), node: id, at: position }).strict(),
  z.object({ kind: z.literal('removeNode'), node: id }).strict(),
  z
    .object({
      kind: z.literal('mergeBlocks'),
      nodes: z.array(id).min(2).max(500),
      separator: z.string().max(10).default(' '),
    })
    .strict(),
  ...(['insertListItemAfter', 'insertListItemBefore'] as const).map((kind) =>
    z
      .object({
        kind: z.literal(kind),
        ref,
        node: id,
        text,
        list: list.default('bullet'),
      })
      .strict()
  ),
  ...(['appendListItem', 'prependListItem'] as const).map((kind) =>
    z
      .object({
        kind: z.literal(kind),
        ref,
        node: id,
        text,
        checked: z.boolean().optional(),
      })
      .strict()
  ),
  z.object({ kind: z.literal('removeListItem'), node: id }).strict(),
  z
    .object({
      kind: z.literal('setCell'),
      table: id,
      row: index,
      col: index,
      text,
    })
    .strict(),
  z
    .object({ kind: z.literal('addRow'), table: id, at: index.optional() })
    .strict(),
  z
    .object({ kind: z.literal('addColumn'), table: id, at: index.optional() })
    .strict(),
  z
    .object({ kind: z.literal('removeRow'), table: id, row: index })
    .strict(),
  z
    .object({ kind: z.literal('removeColumn'), table: id, col: index })
    .strict(),
]);

export const DocumentOpsBody = z
  .object({
    documentId: z.uuid(),
    documentToken: z.string().min(1).max(10_000),
    expectedRevision: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    ops: z.array(op).max(200),
  })
  .strict();

const documentOps = new Hono<{ Bindings: Bindings }>();
documentOps.use('*', bodyLimit({ maxSize: 1024 * 1024 }));

/**
 * Apply structured edits to a markdown document without a model: every op
 * applies or none does. An empty `ops` list only reads the current revision.
 * 409 when `expectedRevision` is stale, 422 when an op does not apply.
 */
documentOps.post('/', zValidator('json', DocumentOpsBody), async (c) => {
  const env = getEnv(c.env);
  const { documentToken, documentId, expectedRevision, ops } =
    c.req.valid('json');
  if (
    ops.length > 0 &&
    !['edit', 'owner'].includes(tokenAccessLevel(documentToken) ?? '')
  )
    return c.json({ error: 'Editing a document requires edit access.' }, 403);
  const signal = AbortSignal.any([
    c.req.raw.signal,
    AbortSignal.timeout(30_000),
  ]);
  try {
    const wsUrl = `${env.SYNC_WS_BASE}/document/${documentId}/connect?token=${documentToken}`;
    const result = await Telemetry.span('document_ops.apply', async (span) => {
      span.setAttr('document.id', documentId);
      span.setAttr('document_ops.count', ops.length);
      span.setAttr('document_ops.has_expected_revision', !!expectedRevision);
      const result = await runDocumentOps(
        createWorkerSyncSource(wsUrl, documentId, signal),
        documentId,
        { ops: ops as DocumentOp[], expectedRevision }
      );
      if ('reason' in result) span.setAttr('document_ops.refused', result.reason);
      return result;
    });
    if ('reason' in result)
      return c.json(
        { error: result.message, ...result },
        result.reason === 'conflict' ? 409 : 422
      );
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('document ops failed:', message);
    return c.json({ error: message }, signal.aborted ? 504 : 502);
  }
});

export default documentOps;
