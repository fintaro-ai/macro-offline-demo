/**
 * Document routes the Drive domain owns (sharing, access requests,
 * previews, view history). These are placeholders: the Drive domain's own
 * routes replace them; without it, documents still share, preview and
 * record views from the `documents` table.
 */
import { status } from '../../../runtime/reply';
import {
  accessLevelFor,
  documentsTable,
  findDocument,
  viewerId,
} from '../model';
import { sharedRoutes } from '../routes';

sharedRoutes('dss', (r) => {
  r.get('/documents/:id/permissions', (ctx) => {
    const doc = findDocument(ctx, ctx.params.id ?? '');
    if (!doc) return status(404, { error: 'not found' });
    return {
      documentPermissions: {
        id: doc.id,
        owner: doc.ownerId,
        linkShare: null,
        linkShareAccessLevel: null,
        teamShareAccessLevel: doc.teamAccess,
        channelSharePermissions: [],
      },
    };
  });

  r.get('/entities/document/:id/access-requests', (ctx) => {
    const doc = findDocument(ctx, ctx.params.id ?? '');
    const level = doc ? accessLevelFor(ctx, doc) : 'view';
    return {
      canReview: level === 'owner' || level === 'edit',
      entityName: doc?.name ?? '',
      pendingCount: 0,
      requests: [],
      supportedLevels: ['view', 'comment', 'edit'],
      owner: doc?.ownerId,
      accessLevel: level,
    };
  });

  r.get('/entities/document/:id/direct-access', () => []);

  r.post('/documents/preview', async (ctx) => {
    const body = await ctx.json<{ document_ids?: string[] }>();
    return {
      previews: (body?.document_ids ?? []).map((id) => {
        const doc = findDocument(ctx, id);
        if (!doc) return { type: 'does_not_exist', document_id: id };
        return {
          type: 'access',
          document_id: doc.id,
          document_name: doc.name,
          file_type: doc.fileType ?? undefined,
          owner: doc.ownerId,
          sub_type: doc.subType ? { type: doc.subType } : null,
          updated_at: doc.updatedAt,
        };
      }),
    };
  });

  r.post('/history/:type/:id', (ctx) => {
    const id = ctx.params.id ?? '';
    if (documentsTable(ctx.store).get(id)) {
      documentsTable(ctx.store).update(id, {
        viewedAt: ctx.now().toISOString(),
      });
    }
    return { data: { id, success: true } };
  });

  r.delete('/history/:type/:id', (ctx) => ({
    data: { id: ctx.params.id ?? '', success: true },
  }));

  r.get('/documents/:id/team_share', (ctx) => ({
    shareWithTeam: findDocument(ctx, ctx.params.id ?? '')?.ownerId !== viewerId(ctx),
  }));

  r.put('/documents/:id/team_share', async (ctx) => {
    const body = await ctx.json<{ shareWithTeam?: boolean }>();
    return { shareWithTeam: body?.shareWithTeam ?? true };
  });

  r.post('/channels/mentions', () => ({ id: crypto.randomUUID() }));
  r.delete('/channels/mentions/:mentionId', () => ({ success: true }));
});
