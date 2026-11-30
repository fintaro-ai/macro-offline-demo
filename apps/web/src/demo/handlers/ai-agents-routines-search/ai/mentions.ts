/**
 * Mention tags in prompts and answers: the composer sends `<m-…-mention>`
 * tags, and the agent's Markdown uses them to cite items as chips.
 */
import { DEMO_PEOPLE, type DemoPerson } from '../../../seed/world';
import type { CorpusEntry } from '../shared/corpus';
import type { TurnMention } from './provider';

const TAG = /<m-([a-z-]+)>(.*?)<\/m-\1>/gs;

function parse(json: string): Record<string, unknown> | undefined {
  try {
    const value = JSON.parse(json) as unknown;
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** Mentions in a prompt and the prompt with each replaced by its name. */
export function readPrompt(prompt: string): { text: string; mentions: TurnMention[] } {
  const mentions: TurnMention[] = [];
  const text = prompt.replace(TAG, (_match, tag: string, body: string) => {
    const data = parse(body) ?? {};
    const name = String(
      data.documentName ?? data.displayName ?? data.name ?? data.email ?? ''
    );
    if (tag === 'document-mention' && typeof data.documentId === 'string') {
      mentions.push({
        kind: 'document',
        id: data.documentId,
        name,
        blockName: typeof data.blockName === 'string' ? data.blockName : undefined,
      });
    } else if (tag === 'user-mention' && typeof data.userId === 'string') {
      mentions.push({ kind: 'user', id: data.userId, name });
    } else if (tag === 'contact-mention') {
      mentions.push({ kind: 'contact', id: String(data.contactId ?? data.email ?? ''), name });
    } else if (tag === 'agent-session-mention') {
      mentions.push({ kind: 'agent', id: String(data.sessionId ?? ''), name });
    }
    return name;
  });
  return { text: text.replace(/\s+/g, ' ').trim(), mentions };
}

const BLOCK_NAMES: Record<string, string> = {
  task: 'task',
  email: 'email',
  channel: 'channel',
  channelMessage: 'channel',
  calendarEvent: 'calendar',
  company: 'company',
  contact: 'contact',
  project: 'project',
  initiative: 'project',
  call: 'call',
  agentSession: 'agent',
  chat: 'chat',
};

export function blockNameOf(entry: CorpusEntry): string {
  if (entry.kind === 'document') return entry.fileType || 'md';
  return BLOCK_NAMES[entry.kind] ?? 'unknown';
}

/** A chip that opens the item. */
export function cite(entry: CorpusEntry): string {
  return `<m-document-mention>${JSON.stringify({
    documentId: entry.id,
    blockName: blockNameOf(entry),
    documentName: entry.name,
  })}</m-document-mention>`;
}

export function personTag(person: Pick<DemoPerson, 'userId' | 'name'>): string {
  return `<m-user-mention>${JSON.stringify({
    userId: person.userId,
    displayName: person.name,
  })}</m-user-mention>`;
}

export function personByKey(key: string): DemoPerson | undefined {
  return DEMO_PEOPLE.find((person) => person.key === key);
}

/** `@Sophie` style chips for a person key, or the plain name. */
export function who(key: string): string {
  const person = personByKey(key);
  return person ? personTag(person) : key;
}

export function dateTag(iso: string, display: string): string {
  return `<m-date-mention>${JSON.stringify({ date: iso, displayFormat: display })}</m-date-mention>`;
}
