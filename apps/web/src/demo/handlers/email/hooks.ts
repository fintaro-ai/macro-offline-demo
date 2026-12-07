/**
 * Glue with the shared parts of the demo: seeded favorite threads go into
 * the Drive domain's favorites (one list for every entity type), and the
 * DSS thread endpoints (channel shares, thread settings) answer from the mail
 * store.
 */
import { defineRoutes } from '../../runtime/router';
import { registerLoadHook } from '../../store/hooks';
import { currentUser } from '../auth/model';
import { emailTables, threadAccess } from './model';

const FAVORITES_TABLE = 'drive_favorites';
const FAVORITES_MOVED_KV = 'email:favorites-moved';

type FavoriteRow = {
  id: string;
  favoriteId: string;
  userId: string;
  entityType: string;
  entityId: string;
  sortOrder: number;
  createdAt: string;
};

// Once per world: threads marked `favorited` become favorites (skipping ones
// already listed). The seed marks none: its favorite threads are in the Drive
// seed's list (`seed/storage-drive-projects/favorites.ts`).
registerLoadHook((store) => {
  if (store.kv.get<boolean>(FAVORITES_MOVED_KV)) return;
  const userId = store.session.userId;
  if (!userId) return;
  const favorites = store.table<FavoriteRow>(FAVORITES_TABLE);
  let order = Math.max(0, ...favorites.list().map((row) => row.sortOrder ?? 0));
  for (const thread of emailTables(store).threads.list((row) => row.favorited)) {
    if (!threadAccess(store, userId, thread)) continue;
    const id = `${userId}|EMAIL_THREAD|${thread.id}`;
    if (!favorites.get(id)) {
      order += 1;
      favorites.insert({
        id,
        favoriteId: `${thread.id.slice(0, 8)}-fav`,
        userId,
        entityType: 'EMAIL_THREAD',
        entityId: thread.id,
        sortOrder: order,
        createdAt: thread.updatedAt,
      });
    }
    emailTables(store).threads.update(thread.id, { favorited: false });
  }
  store.kv.set(FAVORITES_MOVED_KV, true);
});

defineRoutes(
  'dss',
  (r) => {
    // Channels this thread was shared into (the share dialog lists them).
    r.get('/threads/:threadId/channel-shares', () => []);

    // Thread settings (project) from the thread's own menu.
    r.patch('/threads/:threadId', async (ctx) => {
      const user = currentUser(ctx);
      const thread = emailTables(ctx.store).threads.get(ctx.params.threadId ?? '');
      if (!user || !thread || !threadAccess(ctx.store, user.id, thread)) {
        return { error: false };
      }
      const body = await ctx.json<{ project_id?: string | null }>();
      if (body && 'project_id' in body) {
        emailTables(ctx.store).threads.update(thread.id, { projectId: body.project_id ?? null });
      }
      return { error: false };
    });
  },
  'email'
);
