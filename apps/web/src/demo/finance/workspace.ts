import type { EmailMessageRow } from '../handlers/email/model';
import type { DemoPersistence } from '../store/persistence';

/** Old Macro demos use the same origin, even across HTML files in Chromium.
 * Keep their mailbox intact. Only resume a previous Fintaro review if its
 * original invoice is already linked to Drive, regardless of draft status. */
export function invoiceWorkspace(
  storage: DemoPersistence,
  version: number,
  requestId: string,
  brand: 'fintaro-workspace' | 'fimura' = 'fintaro-workspace'
): DemoPersistence {
  const suffix = brand === 'fimura' ? ':fimura' : ':fintaro';
  return {
    kind: storage.kind,
    async read(key) {
      const current = await storage.read(key + suffix);
      if (current || brand === 'fimura') return current;
      const previous = await storage.read(key);
      if (previous?.version !== version) return;
      const request = previous.tables.email_messages?.[requestId] as
        EmailMessageRow | undefined;
      return request?.attachments?.[0]?.documentId ? previous : undefined;
    },
    write: (key, world) => storage.write(key + suffix, world),
  };
}
