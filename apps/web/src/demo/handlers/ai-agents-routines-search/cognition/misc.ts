/**
 * Smaller AI endpoints on cognition: "Filter with AI" on Tasks and other
 * completions, database questions, memory, citations, mention previews,
 * sidebar setup-card dismissals and the read-only legacy chats.
 */
import { status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import { delay } from '../../../runtime/timing';
import { DEMO_PEOPLE } from '../../../seed/world';
import { memoryContent } from '../ai/scripted';
import { corpus, fold } from '../shared/corpus';
import { domainRoutes, sharedRoutes } from '../shared/routes';
import { KV, viewerIdOf } from '../shared/tables';

type ChatMessage = { role: string; content: unknown };
type CompletionBody = {
  model?: string;
  messages?: ChatMessage[];
  response_format?: { type?: string; json_schema?: { name?: string } };
};

function lastUser(body: CompletionBody): string {
  const message = [...(body.messages ?? [])].reverse().find((item) => item.role === 'user');
  return typeof message?.content === 'string' ? message.content : '';
}

/** "Filter with AI": status, priority, people and search from a sentence. */
export function taskFilterReply(query: string) {
  const text = fold(query);
  const statuses: string[] = [];
  if (/(offen|open|aktiv|active|unfinished|unerledigt|nicht erledigt)/.test(text)) statuses.push('not-started', 'in-progress', 'in-review');
  if (/(in arbeit|in progress|laufend)/.test(text)) statuses.push('in-progress');
  if (/(review|pruefung)/.test(text)) statuses.push('in-review');
  if (/(erledigt|fertig|done|completed|abgeschlossen)/.test(text) && !/nicht erledigt/.test(text)) statuses.push('completed');
  const priority: string[] = [];
  if (/(dringend|urgent|wichtig|important|kritisch|critical)/.test(text)) priority.push('urgent', 'high');
  if (/(hohe? prio|high)/.test(text)) priority.push('high');
  const assignees: string[] = [];
  if (/(meine|mine|my |mir |me\b)/.test(text)) assignees.push('@viewer');
  for (const person of DEMO_PEOPLE) {
    if (text.includes(fold(person.firstName)) && !assignees.includes(person.name)) assignees.push(person.name);
  }
  const subject = /(?:zu|about|zum|zur|fuer|for)\s+([\p{L}\d\- ]{3,40})$/u.exec(query.trim());
  return {
    status: [...new Set(statuses)],
    priority: [...new Set(priority)],
    assignees,
    createdBy: [],
    tags: [],
    search: subject?.[1]?.trim() ?? '',
    unresolved: '',
  };
}

function completion(content: string, model: string) {
  return {
    id: `chatcmpl-demo-${Date.now()}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, finish_reason: 'stop', logprobs: null, message: { role: 'assistant', content, refusal: null } }],
    usage: { prompt_tokens: 420, completion_tokens: 60, total_tokens: 480 },
  };
}

function memory(ctx: DemoCtx) {
  return ctx.store.kv.get<{ content: string; revision: number }>(KV.memory) ?? {
    content: memoryContent(ctx.locale),
    revision: 4,
  };
}

domainRoutes('cognition', (r) => {
  // Named yes/no classification (channel triage, meeting intent in mail): no
  // model runs here, so every question answers "no" under its own key.
  r.post('/decisions', async (ctx) => {
    const body = await ctx.json<{ questions?: Record<string, unknown> }>();
    const probabilities = Object.fromEntries(
      Object.keys(body?.questions ?? {}).map((key) => [key, 0])
    );
    return { probabilities };
  });

  r.post('/chat/completions', async (ctx) => {
    const body = (await ctx.json<CompletionBody>()) ?? {};
    const model = body.model ?? 'demo';
    const query = lastUser(body);
    await delay(700);
    if (body.response_format?.json_schema?.name === 'task_filters') {
      return completion(JSON.stringify(taskFilterReply(query)), model);
    }
    const title = query.replace(/\s+/g, ' ').trim().split(' ').slice(0, 5).join(' ');
    return completion(title || (ctx.locale === 'de' ? 'Neue Unterhaltung' : 'New conversation'), model);
  });

  r.post('/structured-completion', async (ctx) => {
    await delay(500);
    return { value: {}, usage: null };
  });

  r.post('/database-query', async (ctx) => {
    const body = (await ctx.json<{ question?: string; sql?: string; databaseId?: string }>()) ?? {};
    await delay(1200);
    const question = body.question ?? '';
    return {
      answerable: true,
      sql: body.sql ?? 'SELECT * FROM rows ORDER BY updated_at DESC LIMIT 50',
      explanation:
        ctx.locale === 'de'
          ? `Ich habe die Tabelle nach „${question}“ ausgewertet und die passenden Zeilen ausgewählt.`
          : `I evaluated the table for “${question}” and selected the matching rows.`,
      title: question.slice(0, 60) || (ctx.locale === 'de' ? 'Auswertung' : 'Analysis'),
      displayMode: 'table',
      ...(body.databaseId ? { databaseId: body.databaseId } : {}),
    };
  });

  r.get('/memory', (ctx) => ({ explicit: memory(ctx), generated: null }));
  r.get('/memory/explicit', (ctx) => memory(ctx));
  r.patch('/memory/explicit', async (ctx) => {
    const body = (await ctx.json<{ content?: string; revision?: number }>()) ?? {};
    const next = { content: body.content ?? '', revision: (body.revision ?? memory(ctx).revision) + 1 };
    ctx.store.kv.set(KV.memory, next);
    return next;
  });
  r.get('/memory/activity', () => ({ items: [] }));

  r.get('/citations/:id', (ctx) => {
    const entry = corpus(ctx.store, viewerIdOf(ctx)).find((item) => item.id === ctx.params.id);
    return entry
      ? { id: entry.id, documentId: entry.id, text: entry.text.slice(0, 600), type: 'text' }
      : status(404, { error: 'not found' });
  });

  r.post('/stream/chat/message/stop', () => ({ stopped: false }));
  r.get('/chats/:id', () => status(404, { error: 'not found' }));
  r.get('/chats/:id/permissions', () => status(404, { error: 'not found' }));
});

// Sidebar setup cards (Connect tools, Invite team) remember being dismissed.
sharedRoutes('cognition', (r) => {
  r.get('/onboarding/prompts', (ctx) => ({
    dismissed: ctx.store.kv.get<string[]>(KV.promptDismissals) ?? [],
  }));
  r.post('/onboarding/prompts/:id/dismiss', (ctx) => {
    const current = ctx.store.kv.get<string[]>(KV.promptDismissals) ?? [];
    const id = ctx.params.id ?? '';
    if (!current.includes(id)) ctx.store.kv.set(KV.promptDismissals, [...current, id]);
    return { dismissed: [...current, id] };
  });
});
