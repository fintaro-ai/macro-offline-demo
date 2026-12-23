/**
 * Row shapes of the documents domain's private tables and the comment rows
 * built from the catalog.
 */
import type { Message } from '@service-storage/generated/schemas/message';
import type { ThreadState } from '@service-storage/generated/schemas/threadState';
import { callAgentUserId } from '../../handlers/channels-calls-notifications/model';
import { HOUSE_AI } from '../channels-calls-notifications/channels';
import type { DemoSeedContext } from '../registry';
import { DEMO_PACK, DEMO_PEOPLE, demoPerson } from '../world';
import { personMention } from './markup';
import type { DemoDocSpec } from './types';

/** kv: catalog key → document id (the same in both locales). */
export const DOC_KEYS_KV = 'documents-editors:keys';

/** Per-document extras: seeded history, comment marks, settings. */
export type DemoDocExtras = {
  id: string;
  key?: string;
  history: { userId: string; at: string; blocks?: number }[];
  /** Comment marks to place in the content: mark id → phrase. */
  marks: { markId: string; phrase: string }[];
  skillDescription: string | null;
  /** The viewer's PDF position. */
  viewLocation: string | null;
  /** PDF annotations (`modificationData`). */
  modificationData: unknown;
};

/** A binary document's stored versions. */
export type DemoDocFile = {
  id: string;
  versions: {
    version: number;
    /** A generated or shipped file (`assets.ts`), by key. */
    asset?: string;
    /** An uploaded blob in the browser's file store. */
    blobKey?: string;
    contentType: string;
    size?: number;
    sha?: string;
    createdAt: string;
  }[];
};

export type DemoDocMessage = Message & { documentId: string };
export type DemoDocThread = ThreadState & { id: string; documentId: string };

export const FILE_CONTENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  png: 'image/png',
  jpg: 'image/jpeg',
  mp4: 'video/mp4',
  psd: 'image/vnd.adobe.photoshop',
  ai: 'application/postscript',
  fig: 'application/x-figma',
  py: 'text/x-python',
  csv: 'text/csv',
};

function userId(key: string): string {
  const personaId = key === HOUSE_AI ? DEMO_PACK.houseAi?.personaId : undefined;
  if (personaId) return callAgentUserId(personaId);
  return demoPerson(key)?.userId ?? DEMO_PEOPLE[0]!.userId;
}

/** `@max` in a comment becomes a user mention chip. */
export function expandCommentMentions(text: string): {
  content: string;
  mentions: { entity_id: string; entity_type: string }[];
} {
  const mentions: { entity_id: string; entity_type: string }[] = [];
  const content = text.replace(
    /(^|\s)@([a-z]+)\b/g,
    (match, lead: string, key: string) => {
      const person = demoPerson(key);
      if (!person) return match;
      mentions.push({ entity_id: person.userId, entity_type: 'user' });
      return `${lead}${personMention(key)}`;
    }
  );
  return { content, mentions };
}

function message(
  id: string,
  documentId: string,
  author: string,
  text: string,
  at: string,
  threadId?: string,
  reactions: Message['reactions'] = []
): DemoDocMessage {
  const { content, mentions } = expandCommentMentions(text);
  return {
    id,
    documentId,
    parent: { type: 'document', id: documentId } as Message['parent'],
    sender_id: userId(author),
    content,
    mentions,
    attachments: [],
    reactions,
    created_at: at,
    updated_at: at,
    ...(threadId ? { thread_id: threadId } : {}),
    kind: 'message',
    visibility: { type: 'public' } as Message['visibility'],
  };
}

export function buildCommentRows(
  documentId: string,
  spec: DemoDocSpec,
  ctx: DemoSeedContext
): {
  messages: DemoDocMessage[];
  threads: DemoDocThread[];
  marks: { markId: string; phrase: string }[];
} {
  const messages: DemoDocMessage[] = [];
  const threads: DemoDocThread[] = [];
  const marks: { markId: string; phrase: string }[] = [];

  for (const comment of spec.comments ?? []) {
    const rootId = ctx.ids.uuid(`doc-comment:${spec.key}:${comment.key}`);
    const markId = ctx.ids.uuid(`doc-mark:${spec.key}:${comment.key}`);
    const at = ctx.at({ hours: -comment.hoursAgo });
    const phrase = comment.phrase ? ctx.text(comment.phrase) : undefined;
    if (phrase) marks.push({ markId, phrase });

    const reactions = (comment.reactions ?? []).map((reaction) => ({
      emoji: reaction.emoji,
      users: reaction.people.map(userId),
    }));
    messages.push(
      message(
        rootId,
        documentId,
        comment.author,
        ctx.text(comment.text),
        at,
        undefined,
        reactions
      )
    );
    for (const [index, reply] of (comment.replies ?? []).entries()) {
      messages.push(
        message(
          ctx.ids.uuid(`doc-comment:${spec.key}:${comment.key}:${index}`),
          documentId,
          reply.author,
          ctx.text(reply.text),
          ctx.at({ hours: -reply.hoursAgo }),
          rootId
        )
      );
    }
    const lastReply = comment.replies?.at(-1);
    threads.push({
      id: rootId,
      documentId,
      root_id: rootId,
      user_id: userId(comment.author),
      created_at: at,
      updated_at: lastReply ? ctx.at({ hours: -lastReply.hoursAgo }) : at,
      resolved: comment.resolved ?? false,
      anchor: phrase
        ? { type: 'markdown', mark_id: markId, marked_text: phrase }
        : null,
      visibility: { type: 'public' } as ThreadState['visibility'],
    });
  }
  return { messages, threads, marks };
}
