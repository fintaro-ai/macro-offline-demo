/**
 * Contracts on the signing engine (`crates/contracts`, mounted by the
 * document storage service under `/contracts`): the sender's workspace,
 * packets, documents and databases, and the routes the holder of a signing
 * link uses. Every change runs the web module's own lifecycle, so packets
 * here behave as the engine's do. Mail the engine would send (invitations,
 * reminders, completion copies) is not sent and not shown.
 */
import type { ContractDatabase } from '@app/features/contracts/core/database';
import {
  nextDatabaseColor,
  STARTER_DATABASES,
} from '@app/features/contracts/core/database';
import {
  acceptDisclosure,
  createDraft,
  type DraftInput,
  declinePacket,
  markSignedOffline,
  mergePackets,
  type PacketError,
  recordLinkIssued,
  recordView,
  remindPending,
  replaceDocument,
  type SigningInput,
  sendPacket,
  setFields,
  signPacket,
  voidPacket,
} from '@app/features/contracts/core/lifecycle';
import {
  findRecipient,
  MAX_DOCUMENT_BYTES,
  type Packet,
  type PacketDocument,
  type PacketField,
  type RecipientRole,
  type SigningOrder,
} from '@app/features/contracts/core/packet';
import { isInFlight, packetStatus } from '@app/features/contracts/core/status';
import type { Result } from 'neverthrow';
import { bytes, noContent } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { delay, scheduleDemoEvent } from '../../runtime/timing';
import type { DemoCompanyRow } from '../../seed/world';
import { getDemoStore } from '../../store/current';
import { registerLoadHook } from '../../store/hooks';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { currentUser, type DemoUserRow } from '../auth/model';
import {
  counterpartSigns,
  isCounterpartPacket,
  markCounterpart,
  nextCounterpartAt,
} from './counterpart';
import { documentBytes, dropUpload, keepUpload } from './documents';
import {
  CHANGES_LIMIT,
  type ContractDocumentRow,
  type ContractPacketRow,
  databasesTable,
  digestBytes,
  documentsTable,
  lifecycleContext,
  listedPacket,
  MAX_DATABASE_NAME,
  MAX_DATABASES,
  MAX_DOCUMENT_NAME,
  MAX_PAGES,
  newSecret,
  PAGE_SIZE,
  packetForParty,
  packetForSigner,
  packetsTable,
  rechain,
  recordIsIntact,
  refuse,
  refusePacket,
  sealPacket,
  tokensTable,
  upkeep,
  watermark,
  wholePacket,
  wirePacket,
} from './model';
import { refreshContractViews } from './refresh';

const SIGNING_LINK_HEADER = 'x-macro-signing-link';
const DOCUMENT_NAME_HEADER = 'x-macro-document-name';
/** Where a signer acts from, as the engine records it (a documentation range). */
const SIGNER_ADDRESS = '192.0.2.24';
const PDF = 'application/pdf';

// ---------------------------------------------------------------- helpers

const nowOf = (ctx: DemoCtx) => ctx.now().toISOString();
const contextOf = (ctx: DemoCtx) =>
  lifecycleContext(nowOf(ctx), () => ctx.ids.fresh());

function displayName(user: DemoUserRow): string {
  return `${user.firstName} ${user.lastName}`.trim() || user.email;
}

/** What a contact writes into a text field when signing: their role. */
function roleOf(store: DemoStore, email: string): string | undefined {
  const address = email.toLowerCase();
  for (const company of store.table<DemoCompanyRow>('companies').list()) {
    const contact = company.contacts.find(
      (entry) => entry.email.toLowerCase() === address
    );
    if (contact) return contact.role[store.locale === 'de' ? 'de' : 'en'];
  }
  return undefined;
}

/**
 * A packet's row, brought up to date with what is due by `now`: expiry,
 * reminders, and the simulated counterpart's signature (`counterpart.ts`).
 */
function settle(
  store: DemoStore,
  row: ContractPacketRow,
  now: string
): ContractPacketRow {
  const context = lifecycleContext(now, () => ids.fresh());
  let kept = upkeep(row.packet, context);
  if (isCounterpartPacket(store, row.id)) {
    kept = counterpartSigns(
      kept,
      context,
      (signer) => roleOf(store, signer.email) ?? signer.name
    );
  }
  if (kept === row.packet) return row;
  const next = { ...row, packet: kept, updatedAt: now };
  packetsTable(store).upsert(next);
  return next;
}

function current(ctx: DemoCtx, row: ContractPacketRow): ContractPacketRow {
  return settle(ctx.store, row, nowOf(ctx));
}

/**
 * Wakes the open workspace when the packet's next outside signer is due, so
 * their signature shows without waiting for the workspace's own refresh.
 */
function watchCounterpart(store: DemoStore, row: ContractPacketRow): void {
  if (!isCounterpartPacket(store, row.id)) return;
  const now = Date.now();
  const due = nextCounterpartAt(row.packet, new Date(now).toISOString());
  if (due === undefined) return;
  scheduleDemoEvent(Math.max(0, due - now) + 250, () => {
    if (getDemoStore() !== store) return;
    const stored = packetsTable(store).get(row.id);
    if (!stored) return;
    const next = settle(store, stored, new Date().toISOString());
    if (next !== stored) {
      refreshContractViews();
      watchCounterpart(store, next);
    }
  });
}

/** Keep a changed packet, sealed, and answer it as the engine does. */
function save(ctx: DemoCtx, row: ContractPacketRow, packet: Packet): Packet {
  const sealed = sealPacket(packet);
  const next = { ...row, packet: sealed, updatedAt: nowOf(ctx) };
  packetsTable(ctx.store).upsert(next);
  watchCounterpart(ctx.store, next);
  return sealed;
}

/** The sender's packets, newest first. */
function ownPackets(ctx: DemoCtx, ownerId: string): ContractPacketRow[] {
  return packetsTable(ctx.store)
    .list((row) => row.ownerId === ownerId)
    .map((row) => current(ctx, row))
    .sort(
      (a, b) =>
        b.packet.createdAt.localeCompare(a.packet.createdAt) ||
        b.id.localeCompare(a.id)
    );
}

/** The sender's databases, with the starter set made on first use. */
function ownDatabases(ctx: DemoCtx, ownerId: string): ContractDatabase[] {
  const table = databasesTable(ctx.store);
  let rows = table.list((row) => row.ownerId === ownerId);
  if (rows.length === 0) {
    STARTER_DATABASES.forEach((starter, position) =>
      table.insert({ ...starter, id: ctx.ids.fresh(), ownerId, position })
    );
    rows = table.list((row) => row.ownerId === ownerId);
  }
  return rows
    .sort((a, b) => a.position - b.position)
    .map(({ id, name, color }) => ({ id, name, color }));
}

/** One page of packets after `before` (a packet id), and where the next starts. */
function page(rows: ContractPacketRow[], before?: string) {
  const start = before ? rows.findIndex((row) => row.id === before) + 1 : 0;
  const slice =
    start > 0 || !before ? rows.slice(start, start + PAGE_SIZE) : [];
  const more = start + PAGE_SIZE < rows.length;
  return {
    packets: slice.map((row) => listedPacket(row.packet)),
    ...(more && slice.length > 0 ? { next: slice[slice.length - 1]?.id } : {}),
  };
}

type Sender = { user: DemoUserRow; ctx: DemoCtx };

/** Run a sender route as the signed-in account, or refuse it. */
function asSender(
  handler: (sender: Sender) => unknown
): (ctx: DemoCtx) => Promise<unknown> {
  return async (ctx) => {
    const user = currentUser(ctx);
    if (!user) return refuse('unauthorized');
    await delay(120);
    return handler({ user, ctx });
  };
}

/** The sender's own packet named by the route, or nothing. */
function ownPacket(
  ctx: DemoCtx,
  user: DemoUserRow
): ContractPacketRow | undefined {
  const row = packetsTable(ctx.store).get(ctx.params.packetId ?? '');
  return row && row.ownerId === user.id ? current(ctx, row) : undefined;
}

/** Apply one lifecycle step to the route's packet and answer the result. */
function step(
  sender: Sender,
  change: (packet: Packet) => Result<Packet, PacketError>
): unknown {
  const row = ownPacket(sender.ctx, sender.user);
  if (!row) return refuse('not_found');
  const next = change(row.packet);
  if (next.isErr()) return refusePacket(next.error);
  return wirePacket(save(sender.ctx, row, next.value));
}

async function readJson<T>(ctx: DemoCtx): Promise<T | undefined> {
  try {
    return await ctx.json<T>();
  } catch {
    return undefined;
  }
}

/** A recipient as the sender typed them; the engine decides who is the sender. */
type NewRecipient = {
  id: string;
  name: string;
  email: string;
  role: RecipientRole;
};

type NewPacket = {
  title: string;
  documents: string[];
  recipients: NewRecipient[];
  signingOrder: SigningOrder;
  databaseIds: string[];
  company?: string | null;
  expirationDays?: number;
  reminderDays?: number | null;
};

function isValidNewPacket(body: NewPacket | undefined): body is NewPacket {
  return (
    !!body &&
    typeof body.title === 'string' &&
    body.title.trim().length > 0 &&
    body.title.length <= 200 &&
    Array.isArray(body.documents) &&
    Array.isArray(body.recipients) &&
    body.recipients.length <= 50 &&
    Array.isArray(body.databaseIds) &&
    (body.signingOrder === 'parallel' || body.signingOrder === 'sequential')
  );
}

/** A document the sender stored and no packet holds yet. */
function freeDocument(
  ctx: DemoCtx,
  user: DemoUserRow,
  id: string
): ContractDocumentRow | undefined {
  const row = documentsTable(ctx.store).get(id);
  return row && row.ownerId === user.id && !row.packetId ? row : undefined;
}

function packetDocument(row: ContractDocumentRow): PacketDocument {
  return {
    id: row.id,
    name: row.name,
    pageCount: row.pageCount,
    source: row.source,
    ...(row.convertedFrom ? { convertedFrom: row.convertedFrom } : {}),
    sha256: row.sha256,
  };
}

function takeDocuments(ctx: DemoCtx, ids: string[], packetId: string) {
  for (const id of ids) {
    documentsTable(ctx.store).update(id, { packetId });
  }
}

// ---------------------------------------------------------------- sender

defineRoutes(
  'dss',
  (r) => {
    r.get(
      '/contracts/workspace',
      asSender(({ user, ctx }) => {
        const databases = ownDatabases(ctx, user.id);
        return {
          databases,
          ...page(ownPackets(ctx, user.id)),
          asOf: watermark(ctx.now()),
        };
      })
    );

    r.get(
      '/contracts/packets',
      asSender(({ user, ctx }) =>
        page(ownPackets(ctx, user.id), ctx.query.get('before') ?? undefined)
      )
    );

    r.get(
      '/contracts/packets/changes',
      asSender(({ user, ctx }) => {
        const since = ctx.query.get('since') ?? '';
        const changed = ownPackets(ctx, user.id)
          .filter((row) => row.updatedAt > since)
          .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
          .slice(0, CHANGES_LIMIT);
        const full = changed.length >= CHANGES_LIMIT;
        const asOf = full
          ? (changed[changed.length - 1]?.updatedAt ?? since)
          : watermark(ctx.now());
        return {
          packets: changed.map((row) => listedPacket(row.packet)),
          // Never back in time: the next question starts where this one did.
          asOf: asOf < since ? since : asOf,
        };
      })
    );

    r.post(
      '/contracts/packets',
      asSender(async ({ user, ctx }) => {
        const body = await readJson<NewPacket>(ctx);
        if (!isValidNewPacket(body)) return refuse('invalid');
        const documents = body.documents.map((id) =>
          freeDocument(ctx, user, id)
        );
        if (documents.some((each) => !each)) return refuse('not_found');
        const owned = new Set(
          ownDatabases(ctx, user.id).map((each) => each.id)
        );
        if (body.databaseIds.some((id) => !owned.has(id))) {
          return refuse('not_found');
        }

        const senderEmail = user.email.toLowerCase();
        const input: DraftInput = {
          title: body.title.trim(),
          owner: { id: user.id, name: displayName(user) },
          documents: documents.flatMap((each) =>
            each ? [packetDocument(each)] : []
          ),
          recipients: body.recipients.map((recipient) => ({
            id: recipient.id || ctx.ids.fresh(),
            name: recipient.name.trim(),
            email: recipient.email.trim(),
            role: recipient.role,
            isSender: recipient.email.trim().toLowerCase() === senderEmail,
          })),
          signingOrder: body.signingOrder,
          databaseIds: body.databaseIds,
          ...(body.company?.trim() ? { company: body.company.trim() } : {}),
          expirationDays: body.expirationDays ?? 30,
          reminderDays: body.reminderDays ?? null,
        };
        const created = createDraft(input, contextOf(ctx));
        if (created.isErr()) return refusePacket(created.error);

        const packet = sealPacket(created.value);
        packetsTable(ctx.store).insert({
          id: packet.id,
          ownerId: user.id,
          packet,
          updatedAt: nowOf(ctx),
        });
        takeDocuments(ctx, body.documents, packet.id);
        return wirePacket(packet);
      })
    );

    r.get(
      '/contracts/packets/:packetId',
      asSender(({ user, ctx }) => {
        const row = ownPacket(ctx, user);
        return row ? wholePacket(row.packet) : refuse('not_found');
      })
    );

    r.delete(
      '/contracts/packets/:packetId',
      asSender(async ({ user, ctx }) => {
        const row = ownPacket(ctx, user);
        if (!row) return refuse('not_found');
        if (packetStatus(row.packet, nowOf(ctx)) !== 'draft') {
          return refusePacket({ kind: 'not_draft' });
        }
        packetsTable(ctx.store).remove(row.id);
        for (const document of documentsTable(ctx.store).list(
          (each) => each.packetId === row.id
        )) {
          documentsTable(ctx.store).remove(document.id);
          if (document.blobKey) await dropUpload(document.blobKey);
        }
        return noContent();
      })
    );

    r.put(
      '/contracts/packets/:packetId/fields',
      asSender(async (sender) => {
        const body = await readJson<{ fields?: PacketField[] }>(sender.ctx);
        if (!body || !Array.isArray(body.fields)) return refuse('invalid');
        const fields = body.fields;
        return step(sender, (packet) =>
          setFields(packet, fields, contextOf(sender.ctx))
        );
      })
    );

    r.post(
      '/contracts/packets/:packetId/send',
      asSender((sender) => {
        // A packet sent here is signed by its outside signers on their own.
        const id = sender.ctx.params.packetId ?? '';
        if (ownPacket(sender.ctx, sender.user)) {
          markCounterpart(sender.ctx.store, id);
        }
        return step(sender, (packet) =>
          sendPacket(packet, contextOf(sender.ctx))
        );
      })
    );

    r.post(
      '/contracts/packets/:packetId/remind',
      asSender((sender) =>
        step(sender, (packet) => remindPending(packet, contextOf(sender.ctx)))
      )
    );

    r.post(
      '/contracts/packets/:packetId/signed-offline',
      asSender((sender) =>
        step(sender, (packet) =>
          markSignedOffline(
            packet,
            displayName(sender.user),
            contextOf(sender.ctx)
          )
        )
      )
    );

    r.post(
      '/contracts/packets/:packetId/void',
      asSender(async (sender) => {
        const body = await readJson<{ reason?: string }>(sender.ctx);
        const reason = body?.reason?.trim() ?? '';
        if (reason.length > 2000) return refuse('invalid');
        return step(sender, (packet) =>
          voidPacket(packet, reason, contextOf(sender.ctx))
        );
      })
    );

    r.post(
      '/contracts/packets/:packetId/merge',
      asSender(async ({ user, ctx }) => {
        const body = await readJson<{ sourceId?: string }>(ctx);
        const target = ownPacket(ctx, user);
        const sourceRow = packetsTable(ctx.store).get(body?.sourceId ?? '');
        if (!target || !sourceRow || sourceRow.ownerId !== user.id) {
          return refuse('not_found');
        }
        const source = current(ctx, sourceRow);
        const merged = mergePackets(
          target.packet,
          source.packet,
          contextOf(ctx)
        );
        if (merged.isErr()) return refusePacket(merged.error);
        packetsTable(ctx.store).remove(source.id);
        for (const document of documentsTable(ctx.store).list(
          (each) => each.packetId === source.id
        )) {
          documentsTable(ctx.store).update(document.id, {
            packetId: target.id,
          });
        }
        return wirePacket(save(ctx, target, merged.value));
      })
    );

    r.post(
      '/contracts/packets/:packetId/documents/:documentId/replace',
      asSender(async (sender) => {
        const { ctx, user } = sender;
        const body = await readJson<{ replacementId?: string }>(ctx);
        const replacement = freeDocument(ctx, user, body?.replacementId ?? '');
        if (!replacement) return refuse('not_found');
        const documentId = ctx.params.documentId ?? '';
        const answer = step(sender, (packet) =>
          replaceDocument(
            packet,
            documentId,
            packetDocument(replacement),
            contextOf(ctx)
          )
        );
        if (!(answer instanceof Response)) {
          takeDocuments(ctx, [replacement.id], ctx.params.packetId ?? '');
        }
        return answer;
      })
    );

    r.post(
      '/contracts/packets/:packetId/recipients/:recipientId/signing-link',
      asSender(({ user, ctx }) => {
        const row = ownPacket(ctx, user);
        if (!row) return refuse('not_found');
        const packet = row.packet;
        const signer = findRecipient(packet, ctx.params.recipientId ?? '');
        if (!signer) return refusePacket({ kind: 'unknown_recipient' });

        if (signer.isSender) {
          if (!isInFlight(packetStatus(packet, nowOf(ctx)))) {
            return refusePacket({ kind: 'not_in_flight' });
          }
          if (!signer.access || signer.role !== 'signer') {
            return refusePacket({ kind: 'not_your_turn' });
          }
        } else {
          const recorded = recordLinkIssued(packet, signer.id, contextOf(ctx));
          if (recorded.isErr()) return refusePacket(recorded.error);
          save(ctx, row, recorded.value);
        }

        const token = newSecret();
        tokensTable(ctx.store).insert({
          id: token,
          packetId: packet.id,
          recipientId: signer.id,
          grant: 'sign',
          ...(signer.access ? { tokenId: signer.access.tokenId } : {}),
        });
        return { token };
      })
    );

    r.get(
      '/contracts/packets/:packetId/audit-check',
      asSender(({ user, ctx }) => {
        const row = ownPacket(ctx, user);
        return row
          ? { intact: recordIsIntact(row.packet) }
          : refuse('not_found');
      })
    );

    r.post(
      '/contracts/databases',
      asSender(async ({ user, ctx }) => {
        const body = await readJson<{ name?: string }>(ctx);
        const name = body?.name?.trim() ?? '';
        if (name.length === 0 || name.length > MAX_DATABASE_NAME) {
          return refuse('invalid');
        }
        const existing = ownDatabases(ctx, user.id);
        if (existing.length >= MAX_DATABASES) return refuse('invalid');
        const database = {
          id: ctx.ids.fresh(),
          name,
          color: nextDatabaseColor(existing),
        };
        databasesTable(ctx.store).insert({
          ...database,
          ownerId: user.id,
          position: existing.length,
        });
        return database;
      })
    );

    r.post(
      '/contracts/documents',
      asSender(async ({ user, ctx }) => {
        const rawName = ctx.headers.get(DOCUMENT_NAME_HEADER) ?? '';
        let name: string;
        try {
          name = decodeURIComponent(rawName).trim();
        } catch {
          return refuse('invalid');
        }
        const pageCount = Number(ctx.query.get('pageCount'));
        const source = ctx.query.get('source') === 'drive' ? 'drive' : 'upload';
        const convertedFrom =
          ctx.query.get('convertedFrom') === 'docx' ? 'docx' : undefined;
        if (name.length === 0 || [...name].length > MAX_DOCUMENT_NAME) {
          return refuse('invalid');
        }
        if (
          !Number.isInteger(pageCount) ||
          pageCount < 1 ||
          pageCount > MAX_PAGES
        ) {
          return refuse('invalid');
        }

        const body = await ctx.arrayBuffer();
        if (body.byteLength > MAX_DOCUMENT_BYTES) return refuse('too_large');
        const head = new TextDecoder('latin1').decode(
          new Uint8Array(body.slice(0, 1024))
        );
        if (!head.includes('%PDF-')) return refuse('not_pdf');

        const id = ctx.ids.fresh();
        await keepUpload(id, body);
        const row: ContractDocumentRow = {
          id,
          name,
          pageCount,
          source,
          ...(convertedFrom ? { convertedFrom } : {}),
          sha256: digestBytes(new Uint8Array(body)),
          ownerId: user.id,
          blobKey: id,
          createdAt: nowOf(ctx),
        };
        documentsTable(ctx.store).insert(row);
        return packetDocument(row);
      })
    );

    r.get(
      '/contracts/documents/:documentId',
      asSender(async ({ user, ctx }) => {
        const row = documentsTable(ctx.store).get(ctx.params.documentId ?? '');
        if (!row || row.ownerId !== user.id) return refuse('not_found');
        const blob = await documentBytes(row);
        return blob ? bytes(blob, PDF) : refuse('not_found');
      })
    );

    r.delete(
      '/contracts/documents/:documentId',
      asSender(async ({ user, ctx }) => {
        const row = documentsTable(ctx.store).get(ctx.params.documentId ?? '');
        // Only a document no packet holds can be discarded.
        if (!row || row.ownerId !== user.id || row.packetId) {
          return refuse('not_found');
        }
        documentsTable(ctx.store).remove(row.id);
        if (row.blobKey) await dropUpload(row.blobKey);
        return noContent();
      })
    );
  },
  'contracts'
);

// ---------------------------------------------------------------- signing

type Opened =
  | {
      ok: true;
      row: ContractPacketRow;
      recipientId: string;
      mode: 'sign' | 'view';
    }
  | { ok: false; answer: Response };

/** What the link in the request opens right now. */
function openLink(ctx: DemoCtx): Opened {
  const unavailable = {
    ok: false as const,
    answer: refuse('link_unavailable'),
  };
  const secret = ctx.headers.get(SIGNING_LINK_HEADER) ?? '';
  const token = tokensTable(ctx.store).get(secret);
  if (!token) return unavailable;
  const stored = packetsTable(ctx.store).get(token.packetId);
  if (!stored) return unavailable;
  const row = current(ctx, stored);
  const now = nowOf(ctx);
  const recipient = findRecipient(row.packet, token.recipientId);
  if (!recipient) return unavailable;

  if (token.grant === 'view') {
    const complete = packetStatus(row.packet, now) === 'signed';
    if (!complete || !token.expiresAt || token.expiresAt <= now) {
      return unavailable;
    }
    return { ok: true, row, recipientId: recipient.id, mode: 'view' };
  }
  const inFlight = isInFlight(packetStatus(row.packet, now));
  if (!inFlight || recipient.access?.tokenId !== token.tokenId) {
    return unavailable;
  }
  return { ok: true, row, recipientId: recipient.id, mode: 'sign' };
}

function sessionOf(
  row: ContractPacketRow,
  recipientId: string,
  mode: 'sign' | 'view'
) {
  return {
    mode,
    recipientId,
    packet:
      mode === 'sign'
        ? packetForSigner(row.packet, recipientId)
        : packetForParty(row.packet),
  };
}

/** A short name for the browser a signer acts from, as the log shows it. */
function browserLabel(): string {
  const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  return agent.slice(0, 256) || 'Browser';
}

/** One step by the holder of a sign link. */
async function signerStep(
  ctx: DemoCtx,
  change: (packet: Packet, token: string) => Result<Packet, PacketError>
): Promise<
  | { ok: true; row: ContractPacketRow; packet: Packet; recipientId: string }
  | { ok: false; answer: Response }
> {
  await delay(150);
  const opened = openLink(ctx);
  if (!opened.ok) return opened;
  if (opened.mode !== 'sign') {
    return { ok: false, answer: refuse('link_unavailable') };
  }
  const recipient = findRecipient(opened.row.packet, opened.recipientId);
  const token = recipient?.access?.token ?? '';
  const next = change(opened.row.packet, token);
  if (next.isErr()) return { ok: false, answer: refusePacket(next.error) };
  const withAddress: Packet = {
    ...next.value,
    recipients: next.value.recipients.map((each) =>
      each.id === opened.recipientId
        ? { ...each, ipAddress: SIGNER_ADDRESS }
        : each
    ),
  };
  const packet = save(ctx, opened.row, withAddress);
  return { ok: true, row: opened.row, packet, recipientId: opened.recipientId };
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/contracts/signing/session', async (ctx) => {
      await delay(150);
      const opened = openLink(ctx);
      if (!opened.ok) return opened.answer;
      return sessionOf(opened.row, opened.recipientId, opened.mode);
    });

    r.get('/contracts/signing/documents/:documentId', async (ctx) => {
      const opened = openLink(ctx);
      if (!opened.ok) return opened.answer;
      const documentId = ctx.params.documentId ?? '';
      if (!opened.row.packet.documents.some((each) => each.id === documentId)) {
        return refuse('not_found');
      }
      const row = documentsTable(ctx.store).get(documentId);
      const blob = row ? await documentBytes(row) : undefined;
      return blob ? bytes(blob, PDF) : refuse('not_found');
    });

    r.post('/contracts/signing/view', async (ctx) => {
      const done = await signerStep(ctx, (packet, token) =>
        recordView(packet, token, browserLabel(), contextOf(ctx))
      );
      return done.ok ? noContent() : done.answer;
    });

    r.post('/contracts/signing/disclosure', async (ctx) => {
      const done = await signerStep(ctx, (packet, token) =>
        acceptDisclosure(packet, token, contextOf(ctx))
      );
      return done.ok ? noContent() : done.answer;
    });

    r.post('/contracts/signing/sign', async (ctx) => {
      const input = await readJson<SigningInput>(ctx);
      if (
        !input ||
        typeof input.values !== 'object' ||
        !input.signature ||
        !input.initials
      ) {
        return refuse('invalid');
      }
      const done = await signerStep(ctx, (packet, token) =>
        signPacket(packet, token, input, contextOf(ctx))
      );
      if (!done.ok) return done.answer;
      return sessionOf(
        { ...done.row, packet: done.packet },
        done.recipientId,
        'sign'
      );
    });

    r.post('/contracts/signing/decline', async (ctx) => {
      const body = await readJson<{ reason?: string }>(ctx);
      const reason = body?.reason?.trim() ?? '';
      if (reason.length > 2000) return refuse('invalid');
      const done = await signerStep(ctx, (packet, token) =>
        declinePacket(packet, token, reason, contextOf(ctx))
      );
      return done.ok ? noContent() : done.answer;
    });
  },
  'contracts-signing'
);

// A world loaded later has every timestamp moved forward; the log's hashes
// include them, so they are chained again.
registerLoadHook((store: DemoStore) => {
  const table = packetsTable(store);
  for (const row of table.list()) {
    if (recordIsIntact(row.packet)) continue;
    table.upsert({ ...row, packet: rechain(row.packet) });
  }
});
