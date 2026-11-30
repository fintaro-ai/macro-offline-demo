/**
 * Search hits in the search service's wire shapes (`UnifiedSearchResponseItem`),
 * which the agent's ContentSearch tool returns too.
 */
import type { SearchHit } from './engine';

type Item = Record<string, unknown>;

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function highlightOf(hit: SearchHit, index = 0): Item {
  const content = hit.snippets.length ? [hit.snippets[index] ?? hit.snippets[0]!] : [];
  return {
    ...(hit.nameHighlight ? { name: hit.nameHighlight } : {}),
    content,
  };
}

function results<T>(hit: SearchHit, build: (snippet: Item, index: number) => T): T[] {
  if (hit.snippets.length === 0) return [build(highlightOf(hit), 0)];
  return hit.snippets.map((_snippet, index) => build(highlightOf(hit, index), index));
}

function metadataTimes(hit: SearchHit): Item {
  const { entry } = hit;
  return {
    created_at: entry.createdAt || entry.updatedAt,
    updated_at: entry.updatedAt || entry.createdAt,
    ...(entry.viewedAt ? { viewed_at: entry.viewedAt } : {}),
  };
}

/** One hit as the search service answers it, or undefined for kinds it has no item for. */
export function toSearchItem(hit: SearchHit, teamId: string | undefined): Item | undefined {
  const { entry } = hit;
  const raw = entry.entity;
  const score = Math.round(hit.score * 10) / 10;
  switch (entry.kind) {
    case 'document':
    case 'task':
      return {
        type: 'document',
        id: entry.id,
        document_id: entry.id,
        name: entry.name,
        document_name: entry.name,
        owner_id: entry.ownerId,
        file_type: entry.fileType ?? null,
        sub_type: entry.subType ? entry.subType.toLowerCase() : null,
        document_search_results: results(hit, (highlight) => ({ highlight, score })),
        metadata: {
          ...metadataTimes(hit),
          project_id: entry.projectId ?? null,
          deleted_at: null,
        },
      };
    case 'email': {
      const senders = Array.isArray(raw.senders) ? (raw.senders as Item[]) : [];
      const participants = senders.map((sender) => ({
        email: str(sender.email),
        name: str(sender.name) || null,
      }));
      const senderEmail = str(raw.senderEmail, participants[0]?.email ?? '');
      const senderName = str(raw.senderName, participants[0]?.name ?? senderEmail);
      return {
        type: 'email',
        id: entry.id,
        thread_id: entry.id,
        link_id: str(raw.linkId),
        owner_id: entry.ownerId,
        user_id: entry.ownerId,
        name: entry.name,
        subject: entry.name,
        participants,
        email_message_search_results: results(hit, (highlight) => ({
          highlight: { ...highlight, sender: senderEmail },
          sender: senderEmail,
          pretty_sender: senderName,
          recipients: [],
          cc: [],
          bcc: [],
          labels: [],
          sent_at: entry.updatedAt,
          score,
        })),
        ...metadataTimes(hit),
        snippet: str(raw.snippet) || null,
        inbox_visible: raw.inboxVisible !== false,
        is_draft: raw.isDraft === true,
        is_important: raw.isImportant === true,
        is_read: raw.isRead !== false,
        has_received_mail: true,
      };
    }
    case 'channel':
      return {
        type: 'channel',
        id: entry.id,
        channel_id: entry.id,
        channel_type: str(raw.channelType, 'public'),
        owner_id: entry.ownerId || null,
        highlight: { name: hit.nameHighlight ?? entry.name, content: hit.snippets.slice(0, 1) },
        score,
        metadata: {
          viewed_at: entry.viewedAt ?? null,
          interacted_at: str(raw.interactedAt) || null,
        },
      };
    case 'channelMessage':
      return {
        type: 'channelMessage',
        id: entry.id,
        message_id: entry.id,
        channel_id: str(raw.channelId),
        channel_type: 'public',
        sender_id: str(raw.senderId),
        owner_id: str(raw.senderId) || null,
        thread_id: str(raw.threadId) || null,
        highlight: { content: hit.snippets.length ? hit.snippets.slice(0, 1) : [entry.name] },
        score,
        created_at: entry.createdAt,
        updated_at: entry.updatedAt,
        deleted_at: null,
      };
    case 'project':
      return {
        type: 'project',
        id: entry.id,
        name: entry.name,
        owner_id: entry.ownerId,
        created_at: entry.createdAt,
        updated_at: entry.updatedAt,
        project_search_results: results(hit, (highlight) => ({ highlight, score })),
        metadata: { ...metadataTimes(hit), parent_id: str(raw.parentId) || null, deleted_at: null },
      };
    case 'company':
      return {
        type: 'company',
        id: entry.id,
        name: entry.name,
        nameHighlighted: hit.nameHighlight ?? null,
        description: str(raw.description) || null,
        domains: (Array.isArray(raw.domains) ? (raw.domains as string[]) : []).map((domain) => ({
          domain,
          isPrimary: true,
        })),
        hidden: raw.hidden === true,
        teamId: str(raw.teamId, teamId ?? ''),
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
      };
    case 'calendarEvent':
      return {
        type: 'calendarEvent',
        id: entry.id,
        name: entry.name,
        owner_id: entry.ownerId,
        created_at: entry.createdAt,
        updated_at: entry.updatedAt,
        calendar_event_search_results: results(hit, (highlight) => ({ highlight, score })),
        metadata: {
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          isReadOnly: raw.isReadOnly === true,
          isRecurring: false,
          status: str(raw.status, 'confirmed'),
          time: raw.time ?? null,
          description: str(raw.description) || null,
          conferenceUrl: str(raw.conferenceUrl) || null,
        },
      };
    case 'agentSession':
      return {
        type: 'agentSession',
        id: entry.id,
        name: entry.name,
        owner_id: entry.ownerId,
        bot_id: str(raw.botId),
        created_at: entry.createdAt,
        updated_at: entry.updatedAt,
        agent_session_search_results: results(hit, (highlight) => ({ highlight, score })),
      };
    case 'call':
      return {
        type: 'call',
        id: entry.id,
        call_id: entry.id,
        name: entry.name || null,
        owner_id: str(raw.createdBy, entry.ownerId),
        channel_id: str(raw.channelId) || null,
        participant_ids: Array.isArray(raw.participantIds) ? raw.participantIds : [],
        call_search_results: results(hit, (highlight) => ({ highlight, score })),
        metadata: {
          attended: raw.attended !== false,
          channel_name: str(raw.channelName) || null,
          created_by: str(raw.createdBy, entry.ownerId),
          duration_ms: typeof raw.durationMs === 'number' ? raw.durationMs : 0,
          started_at: str(raw.startedAt, entry.createdAt),
          ended_at: str(raw.endedAt, entry.updatedAt),
          status: str(raw.status, 'ended'),
          updated_at: entry.updatedAt,
        },
      };
    default:
      return undefined;
  }
}
