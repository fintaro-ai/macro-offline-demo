/**
 * The static file service (`https://demo.invalid/static-file`): images and
 * files pasted into documents, canvases and messages. Reserving an upload
 * returns an upload URL; the bytes are kept in the browser's file store and
 * served at `/file/{id}` (also as `<img src>`, through the media patch).
 * Registered as shared routes: a domain with its own static file service
 * replaces them.
 */
import { DEMO_ORIGIN } from '../../../mode';
import { bytes, noContent, status } from '../../../runtime/reply';
import type { DemoStore } from '../../../store/store';
import { DOCS_TABLES, viewerId } from '../model';
import { sharedRoutes } from '../routes';
import { assetBlob } from './assets';
import { UPLOADS } from './storage';

export type DemoStaticFileRow = {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  owner: string;
  createdAt: string;
  /** Uploaded bytes (`UPLOADS`), or a seeded asset. */
  blobKey?: string;
  asset?: string;
};

function staticFiles(store: DemoStore) {
  return store.table<DemoStaticFileRow>(DOCS_TABLES.staticFiles);
}

const BASE = `${DEMO_ORIGIN}/static-file`;

function metadata(row: DemoStaticFileRow) {
  return {
    id: row.id,
    file_name: row.fileName,
    content_type: row.contentType,
    content_length: row.size,
    owner_id: row.owner,
    created_at: row.createdAt,
  };
}

async function blobOf(store: DemoStore, row: DemoStaticFileRow) {
  if (row.blobKey) return UPLOADS.get(row.blobKey);
  if (row.asset) return assetBlob(row.asset, store.locale, row.contentType);
  return undefined;
}

sharedRoutes('static-file', (r) => {
  r.put('/api/file', async (ctx) => {
    const body = await ctx.json<{
      file_name?: string;
      content_type?: string;
      content_length?: number;
    }>();
    const id = ctx.ids.fresh();
    staticFiles(ctx.store).insert({
      id,
      fileName: body?.file_name ?? 'upload',
      contentType: body?.content_type ?? 'application/octet-stream',
      size: body?.content_length ?? 0,
      owner: viewerId(ctx),
      createdAt: ctx.now().toISOString(),
    });
    return {
      id,
      upload_url: `${BASE}/upload/${id}`,
      file_location: `${BASE}/file/${id}`,
    };
  });

  r.put('/upload/:id', async (ctx) => {
    const id = ctx.params.id ?? '';
    const row = staticFiles(ctx.store).get(id);
    if (!row) return status(404, { error: 'unknown upload' });
    const contentType = ctx.headers.get('content-type') || row.contentType;
    const blob = new Blob([await ctx.arrayBuffer()], { type: contentType });
    await UPLOADS.put(`static/${id}`, blob);
    staticFiles(ctx.store).update(id, {
      blobKey: `static/${id}`,
      size: blob.size,
      contentType,
    });
    return noContent();
  });

  r.get('/file/:id', async (ctx) => {
    const row = staticFiles(ctx.store).get(ctx.params.id ?? '');
    if (!row) return status(404, { error: 'not found' });
    const blob = await blobOf(ctx.store, row);
    if (!blob) return status(404, { error: 'not uploaded' });
    return bytes(blob, row.contentType || blob.type || 'application/octet-stream');
  });

  r.get('/api/file/metadata/:id', (ctx) => {
    const row = staticFiles(ctx.store).get(ctx.params.id ?? '');
    return row ? metadata(row) : status(404, { error: 'not found' });
  });

  r.delete('/api/file/:id', async (ctx) => {
    const id = ctx.params.id ?? '';
    const row = staticFiles(ctx.store).get(id);
    if (row?.blobKey) await UPLOADS.remove(row.blobKey);
    staticFiles(ctx.store).remove(id);
    return noContent();
  });

  r.post('/api/file/bulk-delete', async (ctx) => {
    const body = await ctx.json<{ ids?: string[]; file_ids?: string[] }>();
    for (const id of body?.ids ?? body?.file_ids ?? []) {
      staticFiles(ctx.store).remove(id);
    }
    return noContent();
  });
});
