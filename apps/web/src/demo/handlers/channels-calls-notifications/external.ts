/**
 * External chats (`/external-chats`) and the linked WhatsApp account
 * (`/whatsapp`): Lena's account is linked; her chats with the technicians
 * and customers are added. Sending is accepted at once, and the other side
 * answers now and then (`external_chat_changed` on the gateway).
 */
import { defineRoutes, type DemoCtx } from '../../runtime/router';
import { json, status } from '../../runtime/reply';
import { emitGateway } from '../../runtime/ws/gateway';
import { scheduleDemoEvent } from '../../runtime/timing';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import {
  COMMS_KV,
  commsTables,
  ctxViewer,
  type ExternalChatRow,
  type ExternalMessageRow,
  nowIso,
  timeOf,
  viewerId,
} from './model';
import { notify } from './notify';

const OWNER = 'channels-calls-notifications';

type Account = { phone: string; displayName: string; linkedAt: string; status: 'connected' | 'logged_out' };

function account(store: DemoStore): Account | undefined {
  const value = store.kv.get<Account>(COMMS_KV.whatsappAccount);
  return value?.status === 'connected' ? value : undefined;
}

function summary(store: DemoStore, chat: ExternalChatRow) {
  return {
    id: chat.id,
    provider: chat.provider,
    kind: chat.kind,
    name: chat.name,
    canSend: Boolean(account(store)) && chat.canSend,
    unreadCount: chat.unreadCount,
    userId: viewerId(store),
    lastMessageAt: chat.lastMessageAt,
    pictureFileId: null,
    community: chat.community ? { id: ids.uuid(`community:${chat.community}`), name: chat.community, announcements: false } : null,
    sendReason: account(store) ? null : 'account_disconnected',
    backfill: null,
  };
}

function detail(store: DemoStore, chat: ExternalChatRow) {
  const linkedAccount = account(store);
  return {
    ...summary(store, chat),
    accessLevel: 'owner',
    disappearingSeconds: null,
    limits: {
      attachmentLimitBytes: 16_000_000,
      attachmentTypes: ['image/jpeg', 'image/png', 'application/pdf'],
      maxAttachments: 10,
      mutationWindowSeconds: 900,
      mutations: ['reaction', 'edit', 'delete'],
      textLimitBytes: 65_536,
    },
    members:
      chat.kind === 'group'
        ? {
            announce: false,
            name: chat.name,
            observedAt: nowIso(),
            participants: chat.members.map((member, index) => ({
              admin: index === 0,
              jid: member.isMe ? `${account(store)?.phone.replace(/\D/g, '') ?? '436645550101'}@s.whatsapp.net` : `${member.phone.replace(/\D/g, '')}@s.whatsapp.net`,
              name: member.name,
              displayName: member.name,
              pictureFileId: null,
            })),
          }
        : null,
    sendingIdentity: linkedAccount ? `${linkedAccount.phone.replace(/\D/g, '')}@s.whatsapp.net` : null,
    sharePermission: { id: ids.uuid(`share:${chat.id}`), owner: viewerId(store), linkShare: null, teamShareAccessLevel: null, channelSharePermissions: [] },
  };
}

function apiMessage(store: DemoStore, row: ExternalMessageRow) {
  return {
    id: row.id,
    kind: row.kind === 'system' || row.kind === 'call' ? 'system' : 'message',
    body: row.kind === 'image' || row.kind === 'voice' || row.kind === 'document' || row.kind === 'call' ? (row.kind === 'image' ? row.text : '') : row.text,
    // A WhatsApp call: the centred line the original chat draws for it.
    rich: row.kind === 'call' && row.call ? { type: 'system', action: 'call', participants: [], call: row.call } : null,
    deleted: false,
    deliveryState: row.fromMe ? 'accepted' : null,
    editedAt: null,
    forwarded: false,
    mentions: [],
    reactions: (row.reactions ?? []).map((reaction) => ({
      emoji: reaction.emoji,
      mine: reaction.senderName === 'me',
      reactors: [{ name: reaction.senderName === 'me' ? (account(store)?.displayName ?? '') : reaction.senderName, pictureFileId: null }],
    })),
    receivedAt: row.sentAt,
    sentAt: row.sentAt,
    replyTo: null,
    sender: {
      name: row.fromMe ? (account(store)?.displayName ?? row.senderName) : row.senderName,
      personId: row.senderId,
      pictureFileId: null,
      userId: row.fromMe ? viewerId(store) : null,
    },
    viewOnce: false,
    attachments: row.attachment
      ? [
          {
            fileName: row.attachment.name,
            mime: row.attachment.mimeType,
            size: row.attachment.size,
            ordinal: 0,
            state: 'unavailable',
            durationSeconds: row.attachment.durationSeconds ?? null,
            fileId: null,
            width: null,
            height: null,
          },
        ]
      : [],
  };
}

function chatOr404(ctx: DemoCtx): ExternalChatRow | Response {
  const chat = commsTables(ctx.store).externalChats.get(ctx.params.chatId ?? '');
  if (!chat || chat.deletedAt) return status(404, { message: 'chat not found' });
  return chat;
}

function changed(chatId?: string) {
  if (chatId) emitGateway({ type: 'external_chat_changed', data: JSON.stringify({ scope: 'chat', chatId }) });
  emitGateway({ type: 'external_chat_changed', data: JSON.stringify({ scope: 'chats' }) });
}

const ANSWERS: Record<'de' | 'en', string[]> = {
  de: ['Alles klar, danke! 👍', 'Passt, machen wir so.', 'Danke für die schnelle Rückmeldung!', 'Super, bis später.'],
  en: ['All right, thanks! 👍', 'Fine, let us do that.', 'Thanks for the quick reply!', 'Great, talk later.'],
};

let answers = 0;

/** The other side answers a moment later. */
function answerLater(store: DemoStore, chat: ExternalChatRow) {
  const other = chat.members.find((member) => !member.isMe);
  if (!other) return;
  scheduleDemoEvent(6000, () => {
    const at = nowIso();
    const row: ExternalMessageRow = {
      id: ids.fresh(),
      chatId: chat.id,
      senderId: `wa:${other.phone.replace(/\D/g, '')}`,
      senderName: other.name,
      fromMe: false,
      text: ANSWERS[store.locale][answers++ % 4]!,
      sentAt: at,
      kind: 'text',
    };
    commsTables(store).externalMessages.insert(row);
    commsTables(store).externalChats.update(chat.id, (current) => ({ lastMessageAt: at, unreadCount: current.unreadCount + 1 }));
    notify(store, {
      userId: viewerId(store),
      eventType: 'external_chat_message',
      entityType: 'FOREIGN_ENTITY',
      targetEntityType: 'EXTERNAL_CHAT',
      entityId: chat.id,
      senderId: null,
      messageId: row.id,
      metadata: { __typename: 'GraphqlExternalChatMessageMetadata', provider: 'whatsapp', chatName: chat.name, messageId: row.id },
    });
    changed(chat.id);
  });
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/external-chats', (ctx) =>
      commsTables(ctx.store)
        .externalChats.list((chat) => !chat.deletedAt)
        .sort((a, b) => timeOf(b.lastMessageAt) - timeOf(a.lastMessageAt))
        .map((chat) => summary(ctx.store, chat))
    );

    r.post('/external-chats', async (ctx) => {
      const body = await ctx.json<{ provider: 'whatsapp'; remoteId: string; kind: 'group' | 'direct' }>();
      const existing = commsTables(ctx.store).externalChats.list((chat) => chat.remoteId === body.remoteId)[0];
      if (existing) {
        commsTables(ctx.store).externalChats.update(existing.id, { deletedAt: null });
        changed(existing.id);
        return { chatId: existing.id };
      }
      const candidate = AVAILABLE_CHATS(ctx.store).find((chat) => chat.jid === body.remoteId);
      const id = ids.fresh();
      commsTables(ctx.store).externalChats.insert({
        id,
        provider: 'whatsapp',
        kind: body.kind,
        name: candidate?.name ?? body.remoteId,
        remoteId: body.remoteId,
        canSend: true,
        unreadCount: 0,
        lastMessageAt: nowIso(),
        pictureFileId: null,
        community: null,
        members: [
          { id: 'me', name: account(ctx.store)?.displayName ?? '', phone: account(ctx.store)?.phone ?? '', isMe: true },
          { id: `wa:${body.remoteId}`, name: candidate?.name ?? body.remoteId, phone: candidate?.phoneNumber ?? '' },
        ],
        createdAt: nowIso(),
      });
      changed(id);
      return { chatId: id };
    });

    r.get('/external-chats/:chatId', (ctx) => {
      const chat = chatOr404(ctx);
      if (chat instanceof Response) return chat;
      return detail(ctx.store, chat);
    });

    r.delete('/external-chats/:chatId', (ctx) => {
      const chat = chatOr404(ctx);
      if (chat instanceof Response) return chat;
      commsTables(ctx.store).externalChats.update(chat.id, { deletedAt: nowIso() });
      changed();
      return {};
    });

    r.get('/external-chats/:chatId/messages', (ctx) => {
      const chat = chatOr404(ctx);
      if (chat instanceof Response) return chat;
      const before = ctx.query.get('before');
      const limit = Number(ctx.query.get('limit') ?? 50);
      const all = commsTables(ctx.store)
        .externalMessages.list((row) => row.chatId === chat.id && (!before || timeOf(row.sentAt) < timeOf(before)))
        .sort((a, b) => timeOf(b.sentAt) - timeOf(a.sentAt) || b.id.localeCompare(a.id));
      const page = all.slice(0, limit);
      return {
        messages: page.map((row) => apiMessage(ctx.store, row)),
        nextCursor: all.length > limit ? page.at(-1)?.sentAt : null,
      };
    });

    r.post('/external-chats/:chatId/sends', async (ctx) => {
      const chat = chatOr404(ctx);
      if (chat instanceof Response) return chat;
      const body = await ctx.json<{ idempotencyKey: string; message: { type: string; text?: string; caption?: string } }>();
      const at = nowIso();
      const row: ExternalMessageRow = {
        id: ids.fresh(),
        chatId: chat.id,
        senderId: 'me',
        senderName: account(ctx.store)?.displayName ?? '',
        fromMe: true,
        text: body.message.text ?? body.message.caption ?? '',
        sentAt: at,
        kind: 'text',
        status: 'delivered',
      };
      commsTables(ctx.store).externalMessages.insert(row);
      commsTables(ctx.store).externalChats.update(chat.id, { lastMessageAt: at, unreadCount: 0 });
      changed(chat.id);
      answerLater(ctx.store, chat);
      const progress = {
        id: body.idempotencyKey ?? ids.fresh(),
        chatId: chat.id,
        createdAt: at,
        state: 'accepted',
        messageId: row.id,
        payload: body,
        userId: ctxViewer(ctx),
      };
      SENDS.set(progress.id, progress);
      return progress;
    });

    r.post('/external-chats/:chatId/delivery', async (ctx) => {
      const body = await ctx.json<string[]>();
      return (Array.isArray(body) ? body : []).flatMap((id) => (SENDS.has(id) ? [SENDS.get(id)] : []));
    });

    r.post('/external-chats/:chatId/attachments', () => status(415, { message: 'Attachments are not available in the demo.' }));

    r.post('/external-chats/:chatId/read', (ctx) => {
      const chat = chatOr404(ctx);
      if (chat instanceof Response) return chat;
      commsTables(ctx.store).externalChats.update(chat.id, { unreadCount: 0 });
      // Reading a chat answers its notifications.
      const table = commsTables(ctx.store).notifications;
      for (const row of table.list((candidate) => candidate.entityId === chat.id && candidate.state === 'UNSEEN')) {
        table.update(row.id, { state: 'SEEN', viewedAt: nowIso(), updatedAt: nowIso() });
      }
      changed();
      return {};
    });

    r.get('/external-chats/:chatId/permissions', (ctx) => {
      const chat = chatOr404(ctx);
      if (chat instanceof Response) return chat;
      return detail(ctx.store, chat).sharePermission;
    });
    r.patch('/external-chats/:chatId/permissions', async (ctx) => {
      const chat = chatOr404(ctx);
      if (chat instanceof Response) return chat;
      const body = await ctx.json<Record<string, unknown>>();
      return { ...detail(ctx.store, chat).sharePermission, ...body };
    });

    /* WhatsApp account */
    r.get('/whatsapp/account', (ctx) => {
      const value = ctx.store.kv.get<Account>(COMMS_KV.whatsappAccount);
      if (!value) return { account: null };
      return {
        account: {
          id: ids.uuid('whatsapp-account'),
          authorizationGeneration: 1,
          identityJid: `${value.phone.replace(/\D/g, '')}@s.whatsapp.net`,
          state: value.status === 'connected' ? 'connected' : 'logged_out',
          userId: ctxViewer(ctx),
        },
      };
    });
    r.post('/whatsapp/connect', (ctx) => {
      const id = ids.fresh();
      PAIRINGS.set(id, Date.now());
      ctx.store.kv.set(COMMS_KV.whatsappAccount, {
        phone: '+43 664 555 0101',
        displayName: 'Lena Hofer',
        linkedAt: nowIso(),
        status: 'connected',
      } satisfies Account);
      return { id, accountId: ids.uuid('whatsapp-account'), expiresAt: new Date(Date.now() + 120_000).toISOString(), state: 'connected' };
    });
    r.get('/whatsapp/pairing/:pairingId', (ctx) =>
      json(
        {
          id: ctx.params.pairingId,
          accountId: ids.uuid('whatsapp-account'),
          state: 'connected',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
        200,
        { 'cache-control': 'no-store' }
      )
    );
    r.delete('/whatsapp/pairing/:pairingId', () => ({}));
    r.post('/whatsapp/pairing/:pairingId/passkey', () => ({}));
    r.post('/whatsapp/disconnect', (ctx) => {
      const value = ctx.store.kv.get<Account>(COMMS_KV.whatsappAccount);
      if (value) ctx.store.kv.set(COMMS_KV.whatsappAccount, { ...value, status: 'logged_out' });
      changed();
      return { remoteUnlinkRequested: true };
    });
    r.post('/whatsapp/history-import', () => ({ started: 2 }));
    r.get('/whatsapp/chats', (ctx) => ({ chats: AVAILABLE_CHATS(ctx.store) }));
    r.post('/whatsapp/lookups', async (ctx) => {
      const body = await ctx.json<{ phoneNumber?: string }>();
      return { id: ids.fresh(), state: 'found', phoneNumber: body?.phoneNumber ?? '', jid: `${(body?.phoneNumber ?? '').replace(/\D/g, '')}@s.whatsapp.net` };
    });
    r.get('/whatsapp/lookups/:lookupId', (ctx) => ({ id: ctx.params.lookupId, state: 'found' }));
  },
  OWNER
);

const SENDS = new Map<string, unknown>();
const PAIRINGS = new Map<string, number>();

/** WhatsApp chats Lena can still add, beside the ones already added. */
function AVAILABLE_CHATS(store: DemoStore) {
  const added = new Map(commsTables(store).externalChats.list((chat) => !chat.deletedAt).map((chat) => [chat.remoteId, chat]));
  const extra = [
    { jid: '4369955501234@s.whatsapp.net', name: 'Paul Lechner', kind: 'direct', phoneNumber: '+43 699 555 01234' },
    { jid: '120363000000000077@g.us', name: store.locale === 'de' ? 'Laufgruppe Prater' : 'Prater running group', kind: 'group' },
    { jid: '4366455507788@s.whatsapp.net', name: 'Thomas Praxmarer (Bergwerk Outdoor)', kind: 'direct', phoneNumber: '+43 664 555 07788' },
  ];
  const known = commsTables(store)
    .externalChats.list()
    .map((chat) => ({ jid: chat.remoteId, name: chat.name, kind: chat.kind, phoneNumber: chat.kind === 'direct' ? chat.members[1]?.phone : undefined }));
  return [...known, ...extra].map((chat) => {
    const addedChat = added.get(chat.jid);
    return {
      jid: chat.jid,
      name: chat.name,
      kind: chat.kind,
      phoneNumber: chat.phoneNumber ?? null,
      archived: false,
      pinned: Boolean(addedChat),
      canAdd: !addedChat,
      cannotAddReason: addedChat ? 'already_added' : null,
      added: addedChat ? { id: addedChat.id } : null,
      community: null,
      lastActivityAt: addedChat?.lastMessageAt ?? null,
      shared: null,
    };
  });
}
