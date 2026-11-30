/**
 * PDF extras: the preprocessing result (outline and overlays), highlight
 * and placeable-comment anchors with live `comment` gateway frames, and
 * the PDF export job's result.
 */
import { status } from '../../../runtime/reply';
import { emitGateway } from '../../../runtime/ws/gateway';
import type { DemoStore } from '../../../store/store';
import { DOCS_TABLES, viewerId } from '../model';
import { docRoutes } from '../routes';

export type DemoPdfAnchorRow = {
  /** The anchor's uuid. */
  id: string;
  documentId: string;
  anchorType: 'highlight' | 'placeable';
  anchor: Record<string, unknown>;
  deletedAt?: string | null;
};

export function pdfAnchors(store: DemoStore) {
  return store.table<DemoPdfAnchorRow>(DOCS_TABLES.pdfAnchors);
}

function toAnchor(row: DemoPdfAnchorRow) {
  return { ...row.anchor, uuid: row.id, documentId: row.documentId, anchorType: row.anchorType };
}

function pushAnchor(
  documentId: string,
  sender: string,
  updateType: 'create-anchor' | 'edit-anchor' | 'delete-anchor',
  response: unknown
): void {
  emitGateway({
    type: 'comment',
    data: JSON.stringify({ updateType, payload: { documentId, sender, response } }),
  });
}

const PROCESSING_RESULT = JSON.stringify({ overlays: [] });

docRoutes('dss', (r) => {
  r.get('/documents/:id/processing', () => ({
    data: { result: PROCESSING_RESULT },
    error: false,
  }));

  r.get('/documents/:id/processing/:jobId', () => ({
    data: { result: PROCESSING_RESULT },
    error: false,
  }));

  r.get('/annotations/anchors/document/:id', (ctx) => ({
    data: pdfAnchors(ctx.store)
      .list((row) => row.documentId === ctx.params.id && !row.deletedAt)
      .map(toAnchor),
  }));

  r.post('/annotations/anchors/document/:id', async (ctx) => {
    const documentId = ctx.params.id ?? '';
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const { anchorType, fileType: _fileType, uuid, ...anchor } = body;
    const id = typeof uuid === 'string' && uuid ? uuid : crypto.randomUUID();
    const now = ctx.now().toISOString();
    const row: DemoPdfAnchorRow = {
      id,
      documentId,
      anchorType: anchorType === 'placeable' ? 'placeable' : 'highlight',
      anchor: { ...anchor, owner: viewerId(ctx), createdAt: now, updatedAt: now },
    };
    pdfAnchors(ctx.store).upsert(row);
    const response = { ...toAnchor(row), documentId };
    pushAnchor(documentId, viewerId(ctx), 'create-anchor', response);
    return response;
  });

  r.patch('/annotations/anchors', async (ctx) => {
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const id = String(body.uuid ?? '');
    const row = pdfAnchors(ctx.store).get(id);
    if (!row) return status(404, { error: 'not found' });
    const { anchorType: _type, fileType: _fileType, uuid: _uuid, ...patch } = body;
    const updated = pdfAnchors(ctx.store).update(id, {
      anchor: { ...row.anchor, ...patch, updatedAt: ctx.now().toISOString() },
    });
    const response = { ...toAnchor(updated ?? row), documentId: row.documentId };
    pushAnchor(row.documentId, viewerId(ctx), 'edit-anchor', response);
    return response;
  });

  r.delete('/annotations/anchors', async (ctx) => {
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const id = String(body.uuid ?? '');
    const row = pdfAnchors(ctx.store).get(id);
    if (!row) return status(404, { error: 'not found' });
    pdfAnchors(ctx.store).update(id, { deletedAt: ctx.now().toISOString() });
    const response = {
      uuid: id,
      anchorType: row.anchorType,
      fileType: 'pdf',
      documentId: row.documentId,
      rootId: (row.anchor.rootId as string | undefined) ?? null,
    };
    pushAnchor(row.documentId, viewerId(ctx), 'delete-anchor', response);
    return response;
  });
});
