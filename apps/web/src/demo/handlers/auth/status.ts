/**
 * The platform status banner (`/system-status`). The demo is operational;
 * setting a status (the staff page, or `__MACRO_DEMO__.emit` in a test)
 * pushes it over the connection gateway as the server would.
 */
import type { CurrentSystemStatus } from '@service-auth/generated/schemas/currentSystemStatus';
import type { StatusUpdate } from '@service-auth/generated/schemas/statusUpdate';
import type { SystemStatus } from '@service-auth/generated/schemas/systemStatus';
import { status } from '../../runtime/reply';
import { defineRoutes } from '../../runtime/router';
import { emitGateway } from '../../runtime/ws/gateway';
import { AUTH_KV, currentUser } from './model';

function statusFrom(
  body: { status?: string; message?: string } | undefined
): SystemStatus {
  const message = body?.message ?? '';
  if (body?.status === 'degraded') return { status: 'degraded', message };
  if (body?.status === 'major_outage')
    return { status: 'major_outage', message };
  return { status: 'operational' };
}

defineRoutes(
  'auth',
  (r) => {
    r.get(
      '/system-status',
      (ctx): CurrentSystemStatus =>
        ctx.store.kv.get<CurrentSystemStatus>(AUTH_KV.systemStatus) ?? {
          status: 'operational',
        }
    );

    r.get('/system-status/history', (ctx) => ({
      updates:
        ctx.store.kv.get<StatusUpdate[]>(AUTH_KV.systemStatusHistory) ?? [],
    }));

    r.post('/system-status', async (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const update = statusFrom(await ctx.json());
      const id = ctx.ids.fresh();
      const createdAt = ctx.now().toISOString();

      const record: StatusUpdate = {
        ...update,
        id,
        createdAt,
        userId: user.id,
      };
      const history =
        ctx.store.kv.get<StatusUpdate[]>(AUTH_KV.systemStatusHistory) ?? [];
      ctx.store.kv.set(AUTH_KV.systemStatusHistory, [record, ...history]);

      const current: CurrentSystemStatus = {
        ...update,
        id,
        updatedAt: createdAt,
      };
      ctx.store.kv.set(AUTH_KV.systemStatus, current);
      emitGateway({ type: 'system_status', data: current });
      return record;
    });
  },
  'auth/status'
);
