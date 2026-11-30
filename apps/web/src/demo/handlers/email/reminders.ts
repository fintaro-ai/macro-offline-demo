/**
 * Email reminders (snooze) on DSS: `GET /reminders/email/collection` (the
 * Reminders tab), and `GET|PUT /reminders/email/{threadId}` (Remind me,
 * remove, undo). A reminder takes the thread out of the inbox until it is
 * due; then the thread comes back to the top (`reminderReturnedAt`).
 */
import type { EmailFollowup } from '@service-storage/generated/schemas/emailFollowup';
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { currentUser } from '../auth/model';
import {
  deriveThread,
  type EmailReminderRow,
  emailTables,
  threadAccess,
  viewerLinks,
} from './model';
import { emitRefreshEmail, nowIso, runDueWorkSync } from './ops';

function followupOf(
  ctx: Pick<DemoCtx, 'store'>,
  reminder: EmailReminderRow,
  state?: EmailFollowup['state']
): EmailFollowup {
  const thread = emailTables(ctx.store).threads.get(reminder.threadId);
  return {
    condition: reminder.condition ?? 'regardless',
    linkId: thread?.linkId ?? '',
    remindAt: reminder.remindAt,
    reminderId: reminder.id,
    revision: reminder.revision ?? reminder.updatedAt,
    state: state ?? (reminder.returnedAt ? 'returned' : 'pending'),
    threadId: reminder.threadId,
  };
}

type SetCommand = {
  type: 'set';
  condition: 'if_no_reply' | 'regardless';
  remindAt: string;
  operationId: string;
  expectedRevision?: string | null;
};

type RemoveCommand = {
  type: 'remove';
  expectedRevision: string;
  operationId: string;
  undo?: boolean;
};

defineRoutes(
  'dss',
  (r) => {
    r.get('/reminders/email/collection', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      runDueWorkSync(ctx.store);
      const inboxIds = ctx.query.getAll('inboxIds');
      const noInboxes = ctx.query.get('noInboxes') === 'true';
      const done = ctx.query.get('done');
      const read = ctx.query.get('read');
      const calendar = ctx.query.get('calendar') === 'true';
      const limit = Math.min(Number(ctx.query.get('limit') ?? 50) || 50, 100);
      const offset = Number(ctx.query.get('cursor') ?? 0) || 0;
      const links = new Set(
        viewerLinks(ctx.store, user.id)
          .filter((link) => !inboxIds.length || inboxIds.includes(link.id))
          .map((link) => link.id)
      );
      if (noInboxes) links.clear();
      const tables = emailTables(ctx.store);
      const items = tables.reminders
        .list((reminder) => reminder.userId === user.id && !reminder.returnedAt)
        .flatMap((reminder) => {
          const thread = tables.threads.get(reminder.threadId);
          if (!thread || !links.has(thread.linkId)) return [];
          const facts = deriveThread(ctx.store, thread);
          if (done === 'true' && thread.inboxVisible) return [];
          if (done === 'false' && !thread.inboxVisible) return [];
          if (read === 'true' && !facts.isRead) return [];
          if (read === 'false' && facts.isRead) return [];
          if (calendar && !facts.hasCalendarAttachment) return [];
          return [{ reminder, thread }];
        })
        .sort((a, b) => a.reminder.remindAt.localeCompare(b.reminder.remindAt));
      const page = items.slice(offset, offset + limit);
      return {
        items: page.map(({ reminder }) => ({
          threadId: reminder.threadId,
          followup: followupOf(ctx, reminder),
        })),
        nextCursor: offset + limit < items.length ? String(offset + limit) : null,
      };
    });

    r.get('/reminders/email/:threadId', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      runDueWorkSync(ctx.store);
      const reminder = emailTables(ctx.store).reminders.get(ctx.params.threadId ?? '');
      if (!reminder || reminder.returnedAt) return { followup: null };
      return { followup: followupOf(ctx, reminder) };
    });

    r.put('/reminders/email/:threadId', async (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const tables = emailTables(ctx.store);
      const thread = tables.threads.get(ctx.params.threadId ?? '');
      if (!thread || !threadAccess(ctx.store, user.id, thread)) {
        return status(404, { error: 'thread not found' });
      }
      const command = await ctx.json<SetCommand | RemoveCommand>();
      const now = nowIso();
      const existing = tables.reminders.get(thread.id);

      if (command.type === 'remove') {
        if (!existing) {
          return {
            condition: 'regardless',
            linkId: thread.linkId,
            remindAt: now,
            reminderId: thread.id,
            revision: now,
            state: 'removed',
            threadId: thread.id,
          } satisfies EmailFollowup;
        }
        tables.reminders.remove(thread.id);
        if (command.undo || !existing.returnedAt) {
          // Undo (or removing a pending reminder) puts the thread back where it was.
          tables.threads.update(thread.id, {
            inboxVisible: command.undo ? (existing.wasInInbox ?? true) : true,
          });
        }
        emitRefreshEmail('upsert_message', thread.linkId);
        return followupOf(ctx, { ...existing, revision: now }, 'removed');
      }

      const reminder: EmailReminderRow = {
        id: thread.id,
        threadId: thread.id,
        userId: user.id,
        remindAt: command.remindAt,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        returnedAt: null,
        note: null,
        condition: command.condition,
        revision: now,
        wasInInbox: existing?.wasInInbox ?? thread.inboxVisible,
      };
      tables.reminders.upsert(reminder);
      // Snoozed: out of the inbox until it comes back.
      tables.threads.update(thread.id, { inboxVisible: false, reminderReturnedAt: null });
      emitRefreshEmail('upsert_message', thread.linkId);
      return followupOf(ctx, reminder, 'pending');
    });
  },
  'email'
);
