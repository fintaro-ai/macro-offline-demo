/**
 * The sync service's HTTP API (`https://demo.invalid/sync/document/{id}/…`):
 * exists / initialize for binary documents, the full snapshot for the
 * history timeline, the peer → user map, blame and the raw Lexical JSON.
 */
import { InitializeFromSnapshotRequest } from '@macro-inc/collaboration/sync-service/generated/schema';
import { bytes, json, noContent, status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import { docRoutes } from '../routes';
import { openRoom, roomIfExists } from './rooms';

function userOf(ctx: DemoCtx): string | undefined {
  const header = ctx.headers.get('authorization') ?? '';
  const payload = header.replace(/^Bearer\s+/i, '').split('.')[1];
  if (payload) {
    try {
      const claims = JSON.parse(
        atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
      ) as { user_id?: string };
      if (claims.user_id) return claims.user_id;
    } catch {
      // Fall back to the session.
    }
  }
  return ctx.store.session.userId ?? undefined;
}

docRoutes('sync', (r) => {
  r.get('/document/:id/exists', async (ctx) => {
    const room = await openRoom(ctx.params.id ?? '', ctx.store);
    return room.initialized ? json({}) : status(404, { error: 'not found' });
  });

  r.post('/document/:id/initialize', async (ctx) => {
    const room = await openRoom(ctx.params.id ?? '', ctx.store);
    if (room.initialized) return status(409, { error: 'already initialized' });
    const body = new Uint8Array(await ctx.arrayBuffer());
    let snapshot: Uint8Array;
    try {
      snapshot = InitializeFromSnapshotRequest.decode(body).snapshot.slice();
    } catch {
      return status(400, { error: 'invalid snapshot' });
    }
    room.initialize(snapshot, userOf(ctx));
    return noContent();
  });

  r.get('/document/:id/snapshot', async (ctx) => {
    const room = await openRoom(ctx.params.id ?? '', ctx.store);
    if (!room.initialized) return status(404, { error: 'not found' });
    // The export may sit on WASM memory; a Blob takes a copy on its own buffer.
    return bytes(new Uint8Array(room.snapshot()), 'application/octet-stream');
  });

  r.get('/document/:id/metadata', async (ctx) => {
    const id = ctx.params.id ?? '';
    const room = await openRoom(id, ctx.store);
    const frontiers = room.doc.frontiers();
    return {
      id,
      peers: Object.entries(room.peers).map(([peer_id, user_id]) => ({
        peer_id,
        user_id,
        actor: null,
      })),
      version_id: frontiers
        .map((frontier) => `${frontier.counter}@${frontier.peer}`)
        .join('|'),
    };
  });

  r.get('/document/:id/blame/:nodeId', async (ctx) => {
    const room = await roomIfExists(ctx.params.id ?? '', ctx.store);
    const entry = room?.blame?.[ctx.params.nodeId ?? ''];
    if (!room || !entry) return status(404, { error: 'not found' });
    const peer =
      Object.entries(room.peers).find(
        ([, user]) => user === entry.userId
      )?.[0] ?? '0';
    return {
      peer_id: peer,
      user_id: entry.userId,
      actor: null,
      timestamp_ms: Date.parse(entry.at),
    };
  });

  r.get('/document/:id/raw', async (ctx) => {
    const room = await openRoom(ctx.params.id ?? '', ctx.store);
    if (!room.initialized) return status(404, { error: 'not found' });
    return room.doc.toJSON();
  });

  r.get('/document/:id/wakeup', () => ({}));
});
