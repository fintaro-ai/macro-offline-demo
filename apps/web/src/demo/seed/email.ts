import {
  EMAIL_TABLES,
  type EmailLabelRow,
  type EmailLinkRow,
} from '../handlers/email/model';
import { registerSeed } from './registry';
import { buildThread, createClock } from './email/build';
import { CUSTOMER_THREADS } from './email/threads-customers';
import { kiraDay, mergeByKey } from './kira-day';

const labelNames: Record<string, [string, string]> = {
  kunden: ['Kunden', 'Customers'],
  angebote: ['Angebote', 'Proposals'],
  rechnungen: ['Rechnungen', 'Invoices'],
  vertraege: ['Verträge', 'Contracts'],
  partner: ['Partner', 'Partners'],
  finanzen: ['Finanzen', 'Finance'],
  intern: ['Intern', 'Internal'],
  messe: ['Messe', 'Trade show'],
  recruiting: ['Recruiting', 'Recruiting'],
};

registerSeed(
  'email',
  (world, ctx) => {
    const owner = ctx.people[0];
    const link = Object.values(world.tables[EMAIL_TABLES.links] ?? {})
      .map((row) => row as EmailLinkRow)
      .find((row) => row.macro_id === owner.userId && row.is_primary);
    if (!link) throw new Error('The synthetic mailbox requires its primary demo link');

    const labels = (world.tables[EMAIL_TABLES.labels] ??= {});
    const messages = (world.tables[EMAIL_TABLES.messages] ??= {});
    const threads = (world.tables[EMAIL_TABLES.threads] ??= {});
    const reminders = (world.tables[EMAIL_TABLES.reminders] ??= {});
    const clock = createClock(ctx.now);
    const mailbox = { linkId: link.id, ownerId: owner.userId, address: owner.email };
    const labelId = (key: string) => {
      const id = ctx.ids.uuid('email-label:' + key);
      if (!labels[id]) {
        const names = labelNames[key];
        const name = names
          ? names[ctx.locale === 'de' ? 0 : 1]
          : key
              .split('-')
              .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
              .join('/');
        labels[id] = {
          id,
          linkId: link.id,
          providerLabelId: key,
          name,
          type: 'User',
          labelListVisibility: 'LabelShow',
          messageListVisibility: 'Show',
          createdAt: link.created_at,
        } satisfies EmailLabelRow;
      }
      return key;
    };
    for (const spec of mergeByKey(
      CUSTOMER_THREADS,
      kiraDay(ctx.pack)?.threads
    )) {
      const built = buildThread(spec, ctx, clock, mailbox, labelId, () => null);
      threads[built.thread.id] = built.thread;
      for (const message of built.messages) messages[message.id] = message;
      if (built.reminder)
        reminders[built.thread.id] = {
          id: built.thread.id,
          threadId: built.thread.id,
          userId: owner.userId,
          ...built.reminder,
          createdAt: built.thread.createdAt,
          updatedAt: built.thread.updatedAt,
          note: null,
        };
    }
  },
  // 3: the Kira world's example day.
  { version: 5 }
);
