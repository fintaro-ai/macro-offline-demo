/**
 * The comms domain's state: channels, messages (any parent: channels,
 * calls, and the discussions of other domains that do not serve their own),
 * timeline activity, notifications, sections, mutes, calls, meetings and
 * external (WhatsApp) chats. Every table is `comms_*`; rows hold REST-shaped
 * snake_case only where they are served unchanged.
 */
import type { DemoCtx } from '../../runtime/router';
import {
  DEMO_NEW_HIRE,
  DEMO_PEOPLE,
  type DemoPerson,
  findDemoPerson,
} from '../../seed/world';
import { macroUserId } from '../../store/ids';
import type { DemoStore } from '../../store/store';

export const COMMS_TABLES = {
  channels: 'comms_channels',
  messages: 'comms_messages',
  activities: 'comms_activities',
  notifications: 'comms_notifications',
  sections: 'comms_sections',
  unsubscribes: 'comms_unsubscribes',
  channelSettings: 'comms_channel_notification_settings',
  accessRequests: 'comms_access_requests',
  calls: 'comms_calls',
  meetings: 'comms_meetings',
  externalChats: 'comms_external_chats',
  externalMessages: 'comms_external_messages',
  inboxClears: 'comms_inbox_clears',
  bots: 'comms_channel_bots',
  agentApprovals: 'comms_agent_approvals',
} as const;

export const COMMS_KV = {
  disabledTypes: 'comms:disabled-notification-types',
  sectionSettings: 'comms:section-notification-settings',
  whatsappAccount: 'comms:whatsapp-account',
  /** Undo tokens of inbox / work feed dones: token → notification ids. */
  undo: 'comms:undo',
  scripted: 'comms:scripted',
  /** Read and done state of other domains' notifications. */
  foreignStates: 'comms:foreign-notification-states',
  /** The Dialpad call sync (`dialpad.ts`): state and the connected line. */
  dialpad: 'comms:dialpad',
} as const;

export type ChannelType = 'public' | 'private' | 'direct_message' | 'team';
export type ParticipantRole = 'owner' | 'admin' | 'member';

export type ChannelParticipant = {
  userId: string;
  role: ParticipantRole;
  joinedAt: string;
  leftAt: string | null;
};

export type ChannelRow = {
  id: string;
  /** Null for DMs and unnamed group chats (named from their people). */
  name: string | null;
  channelType: ChannelType;
  ownerId: string;
  teamId: string | null;
  autoJoinTeam: boolean;
  createdAt: string;
  updatedAt: string;
  participants: ChannelParticipant[];
  /** Static file id of the channel picture (a `data:` URL source). */
  profilePictureId: string | null;
  /** Per user. */
  viewedAt: Record<string, string>;
  interactedAt: Record<string, string>;
  joinCode: string;
  description?: string | null;
  /** Colleagues who are "looking at" the channel (presence avatars). */
  watchers?: string[];
  deletedAt?: string | null;
};

export type SimpleMention = { entity_type: string; entity_id: string };

export type MessageAttachmentRow = {
  id: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
  width?: number | null;
  height?: number | null;
};

export type ReactionRow = { emoji: string; users: string[] };

export type ParentType =
  | 'channel'
  | 'call'
  | 'document'
  | 'initiative'
  | 'crm_company'
  | 'crm_contact'
  | string;

export type MessageRow = {
  id: string;
  parentType: ParentType;
  parentId: string;
  threadId: string | null;
  kind: 'message' | 'call_root';
  senderId: string;
  content: string;
  mentions: SimpleMention[];
  attachments: MessageAttachmentRow[];
  reactions: ReactionRow[];
  createdAt: string;
  updatedAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  guestName?: string | null;
  resolved?: boolean;
};

export type ActivityRow = {
  id: string;
  parentType: ParentType;
  parentId: string;
  actorId: string;
  occurredAt: string;
  action: string;
  payload: Record<string, unknown>;
};

/** What SyncLogin shows about an approval beyond the question on the card. */
export type ApprovalDetails = {
  /** What the agent uses for the person: `Email`. */
  service: string;
  operation: string;
  operationId: string;
  /** What the operation does to its target, in one word. */
  action: 'change' | 'send';
  /** What the operation can do, in one line. */
  effect: string;
  risk: 'low' | 'medium' | 'high' | 'very_high';
  target: string;
  /** The agent's own statement: label and value. */
  values: { label: string; value: string }[];
  /** The code the agent shows too, so people compare the two. */
  code: string;
};

/** What the agent does with the answer, in the channel and in a mail draft. */
export type ApprovalFollowUp = {
  approved: string;
  declined: string;
  /**
   * The open point of a mail draft and what either answer puts there, each
   * with what the agent adds to its message once the draft says so.
   */
  draft?: {
    threadId: string;
    open: string;
    answer: string;
    /** Commits to nothing, so that the draft can go out without an approval. */
    declined: string;
    /** Open points answered since, filled in with either answer. */
    known?: { open: string; answer: string }[];
    approvedNote: string;
    declinedNote: string;
  };
};

/** The passages of a mail draft that an answer to its request changes. */
export function answerSwaps(
  draft: NonNullable<ApprovalFollowUp['draft']>,
  approved: boolean
): { from: string; to: string }[] {
  const { open, answer, declined, known = [] } = draft;
  const point = approved
    ? [{ from: open, to: answer }]
    : [open, answer].map((from) => ({ from, to: declined }));
  return [
    ...known.map((other) => ({ from: other.open, to: other.answer })),
    ...point,
  ].filter(({ from, to }) => from !== to);
}

/**
 * An agent's yes/no question before a risky action (`agent_requested` in the
 * channel's timeline, `features/agent-requests`). Its card in the channel and
 * its SyncLogin page (`demo/synclogin/requests`) read and answer this row.
 */
export type AgentApprovalRow = {
  id: string;
  /** The channel the card is in; none for a request SyncLogin alone lists. */
  channelId: string | null;
  agentUserId: string;
  /** The agent's own words. */
  purpose: string;
  addressedTo: string[];
  /** `revoked`: approved, then taken back in SyncLogin. */
  status: 'open' | 'approved' | 'declined' | 'revoked';
  createdAt: string;
  expiresAt: string;
  answeredBy: string | null;
  answeredAt: string | null;
  /** How long the approval holds, when given for a time instead of once. */
  windowMinutes: number | null;
  details: ApprovalDetails;
  followUp: ApprovalFollowUp | null;
};

export type NotificationState = 'UNSEEN' | 'SEEN' | 'DONE';

export type NotificationRow = {
  id: string;
  /** The recipient. */
  userId: string;
  eventType: string;
  /** `GraphqlSoupEntityType` the notification is filed under. */
  entityType: string;
  /** `GraphqlEntityType` (also covers external chats). */
  targetEntityType: string;
  entityId: string;
  state: NotificationState;
  createdAt: string;
  updatedAt: string;
  viewedAt: string | null;
  senderId: string | null;
  sent: boolean;
  /** `GraphqlNotifEvent` member with `__typename`. */
  metadata: Record<string, unknown>;
  /** Thread root for replies and thread mentions. */
  threadId: string | null;
  messageId: string | null;
  /** Inbox clears hide rows they took; undo restores. */
  clearedBy?: string | null;
};

export type SectionRow = {
  id: string;
  name: string;
  sortOrder: number;
  scope: 'personal' | 'team';
  teamId: string | null;
  ownerId: string;
  channelIds: string[];
  rule: { attribute: 'name'; contains: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type UnsubscribeRow = {
  /** `<item_type>:<item_id>` */
  id: string;
  userId: string;
  item_id: string;
  item_type: string;
  mentions_only?: boolean;
  snoozed_until?: string | null;
};

export type AccessRequestRow = {
  id: string;
  channel_id: string;
  requester_id: string;
  status: 'pending' | 'approved' | 'denied' | 'cancelled';
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
};

export type TranscriptSegment = {
  transcriptId: string;
  sequenceNum: number;
  speakerId: string;
  content: string;
  startedAt: string;
  endedAt: string | null;
};

export type CallRow = {
  id: string;
  channelId: string | null;
  customName: string | null;
  createdBy: string;
  startedAt: string;
  endedAt: string | null;
  isActive: boolean;
  participants: { userId: string; joinedAt: string; leftAt: string | null }[];
  guests: {
    id: string;
    displayName: string;
    joinedAt: string;
    leftAt: string | null;
    /** A caller's number: Dialpad imports and phone participants. */
    phone?: string;
  }[];
  /** Who was invited (rang): missed when they never joined. */
  invitees: string[];
  declinedBy: string[];
  summary: string | null;
  transcript: TranscriptSegment[];
  shareWithTeam: boolean;
  discussion: 'channel_thread' | 'call_chat';
  meetingId: string | null;
  recording: boolean;
  /** Colleagues present in a live call (synthetic). */
  liveColleagues?: string[];
  /** This call's own live dialogue; without it the generic one plays (`live-transcript.ts`). */
  liveScript?: { speakerId: string; content: string }[];
  /**
   * When the live dialogue's first line starts: the call's start for calls
   * started in the demo, set on the first look for one seeded as running.
   */
  liveScriptFrom?: string;
  /** Where the call came from; absent for Macro's own calls. */
  provider?: 'macro' | 'dialpad';
  /** Not held yet in the day's story: only its own page shows it. */
  unlisted?: boolean;
};

export type MeetingRow = {
  id: string;
  title: string;
  shareToken: string;
  callId: string | null;
  createdBy: string;
  createdAt: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  invitees: string[];
  cancelled?: boolean;
};

export type ExternalChatRow = {
  id: string;
  provider: 'whatsapp';
  kind: 'group' | 'direct';
  name: string;
  remoteId: string;
  canSend: boolean;
  unreadCount: number;
  lastMessageAt: string | null;
  pictureFileId: string | null;
  community: string | null;
  members: { id: string; name: string; phone: string; isMe?: boolean }[];
  createdAt: string;
  deletedAt?: string | null;
};

export type ExternalMessageRow = {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  fromMe: boolean;
  text: string;
  sentAt: string;
  kind: 'text' | 'image' | 'voice' | 'system' | 'document' | 'call';
  /** A WhatsApp call (`kind: 'call'`), drawn as a centred line. */
  call?: {
    outcome: 'answered' | 'missed' | 'rejected';
    video: boolean;
    durationSeconds?: number;
  };
  replyTo?: string | null;
  reactions?: { emoji: string; senderName: string }[];
  attachment?: {
    name: string;
    mimeType: string;
    size: number;
    url?: string;
    durationSeconds?: number;
  } | null;
  status?: 'sent' | 'delivered' | 'read';
};

/** Call agents' addresses end here; other agent accounts are not called. */
export const CALL_AGENT_DOMAIN = 'call-agents.demo.invalid';

/** The account of a brand's AI (`call-agents.ts` creates it on load). */
export function callAgentUserId(personaId: string): string {
  return macroUserId(`${personaId}@${CALL_AGENT_DOMAIN}`);
}

export function commsTables(store: DemoStore) {
  return {
    channels: store.table<ChannelRow>(COMMS_TABLES.channels),
    messages: store.table<MessageRow>(COMMS_TABLES.messages),
    activities: store.table<ActivityRow>(COMMS_TABLES.activities),
    notifications: store.table<NotificationRow>(COMMS_TABLES.notifications),
    sections: store.table<SectionRow>(COMMS_TABLES.sections),
    unsubscribes: store.table<UnsubscribeRow>(COMMS_TABLES.unsubscribes),
    accessRequests: store.table<AccessRequestRow>(COMMS_TABLES.accessRequests),
    calls: store.table<CallRow>(COMMS_TABLES.calls),
    meetings: store.table<MeetingRow>(COMMS_TABLES.meetings),
    externalChats: store.table<ExternalChatRow>(COMMS_TABLES.externalChats),
    externalMessages: store.table<ExternalMessageRow>(
      COMMS_TABLES.externalMessages
    ),
    agentApprovals: store.table<AgentApprovalRow>(COMMS_TABLES.agentApprovals),
  };
}

/** The signed-in user, or Lena when the demo is signed out. */
export function viewerId(store: DemoStore): string {
  return store.session.userId ?? DEMO_PEOPLE[0]!.userId;
}

export function ctxViewer(ctx: Pick<DemoCtx, 'store'>): string {
  return viewerId(ctx.store);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function personOf(userId: string): DemoPerson | undefined {
  return findDemoPerson(userId);
}

export const ALL_PEOPLE: readonly DemoPerson[] = [
  ...DEMO_PEOPLE,
  DEMO_NEW_HIRE,
];

/** How a demo account that is not a seed person is shown: its name and picture. */
export type DemoAccountLabel = { name: string; avatarUrl: string | null };

const accountLabels = new Map<string, DemoAccountLabel>();

/**
 * Names an account that is not a seed person (the brand's house AI, a call
 * agent): every surface that shows the user by name (DM titles, mentions,
 * notifications, call tiles) reads it here. `undefined` forgets it.
 */
export function setDemoAccountLabel(
  userId: string,
  label: DemoAccountLabel | undefined
): void {
  if (label) accountLabels.set(userId, label);
  else accountLabels.delete(userId);
}

export function displayNameOf(userId: string | null | undefined): string {
  if (!userId) return '';
  const person = personOf(userId);
  if (person) return person.name;
  const account = accountLabels.get(userId);
  if (account) return account.name;
  if (userId.startsWith('macro|'))
    return userId.slice(6).split('@')[0] ?? userId;
  return userId;
}

export function avatarOf(userId: string | null | undefined): string | null {
  if (!userId) return null;
  return (
    personOf(userId)?.avatarUrl ?? accountLabels.get(userId)?.avatarUrl ?? null
  );
}

/** `<m-user-mention>` markup the composer writes for a person. */
export function userMention(userId: string): string {
  const person = personOf(userId);
  const data = {
    userId,
    email: person?.email ?? userId.replace(/^macro\|/, ''),
    displayName: person?.name ?? displayNameOf(userId),
  };
  return `<m-user-mention>${JSON.stringify(data)}</m-user-mention>`;
}

const MENTION = /<m-user-mention>(\{[^<]*?\})<\/m-user-mention>/g;

/** User ids the content mentions. */
export function mentionedUserIds(content: string): string[] {
  const found = new Set<string>();
  for (const match of content.matchAll(MENTION)) {
    try {
      const data = JSON.parse(match[1] ?? '{}') as { userId?: string };
      if (data.userId) found.add(data.userId);
    } catch {
      // Not a mention we can read.
    }
  }
  return [...found];
}

/** The message as notification preview text: markup reduced to names. */
export function plainText(content: string, max = 280): string {
  const text = content
    .replace(MENTION, (_all, json: string) => {
      try {
        return `@${(JSON.parse(json) as { displayName?: string }).displayName ?? ''}`;
      } catch {
        return '@';
      }
    })
    .replace(
      /<m-document-mention>(\{[^<]*?\})<\/m-document-mention>/g,
      (_all, json: string) => {
        try {
          return (
            (JSON.parse(json) as { documentName?: string }).documentName ?? ''
          );
        } catch {
          return '';
        }
      }
    )
    .replace(/<m-[a-z-]+>[\s\S]*?<\/m-[a-z-]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function activeParticipants(channel: ChannelRow): ChannelParticipant[] {
  return channel.participants.filter((participant) => !participant.leftAt);
}

export function isParticipant(channel: ChannelRow, userId: string): boolean {
  return channel.participants.some(
    (participant) => participant.userId === userId && !participant.leftAt
  );
}

/** The name a DM or unnamed group shows: the other people. */
export function channelDisplayName(
  channel: ChannelRow,
  viewer: string
): string {
  if (channel.name) return channel.name;
  const others = activeParticipants(channel)
    .map((participant) => participant.userId)
    .filter((id) => id !== viewer)
    .map((id) => displayNameOf(id));
  return others.join(', ') || displayNameOf(viewer);
}

export function timeOf(iso: string | null | undefined): number {
  if (!iso) return 0;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? 0 : time;
}

export function byNewest<T>(time: (row: T) => string, id: (row: T) => string) {
  return (a: T, b: T) =>
    timeOf(time(b)) - timeOf(time(a)) || id(b).localeCompare(id(a));
}
