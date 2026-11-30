/**
 * "Filter with AI…" in Tasks: a deterministic stand-in for the model that
 * reads German and English requests ("dringende Aufgaben von Anna",
 * "open bugs assigned to me") into the filter reply the app expects. Other
 * completions get a short plain answer. A placeholder: an AI domain that
 * answers `/chat/completions` itself takes over.
 */
import { defineSharedRoutes } from '../../runtime/router';
import { DEMO_PEOPLE } from '../../seed/world';
import { asArray, isRecord, OWNER } from './model';

const STATUS_WORDS: [RegExp, string[]][] = [
  [/\b(offen\w*|open|active|aktiv\w*|unerledigt\w*|unfinished)\b/i, ['not-started', 'in-progress', 'in-review']],
  [/\b(in arbeit|in progress|laufend\w*|begonnen\w*)\b/i, ['in-progress']],
  [/\b(prüfung|review|freigabe)\b/i, ['in-review']],
  [/\b(nicht begonnen|not started|neu\w*|backlog)\b/i, ['not-started']],
  [/\b(erledigt\w*|abgeschlossen\w*|done|completed|finished|fertig\w*)\b/i, ['completed']],
  [/\b(abgebrochen\w*|canceled|cancelled)\b/i, ['canceled']],
];

const PRIORITY_WORDS: [RegExp, string[]][] = [
  [/\b(dringend\w*|urgent|kritisch\w*|critical|wichtig\w*|important)\b/i, ['urgent', 'high']],
  [/\b(hoch\w*|high)\b/i, ['high']],
  [/\b(mittel\w*|medium)\b/i, ['medium']],
  [/\b(niedrig\w*|low)\b/i, ['low']],
];

function tagsFromPrompt(system: string): { id: string; label: string }[] {
  const start = system.indexOf('- tags:');
  if (start === -1) return [];
  const tail = system.slice(start).split('\n').slice(1);
  const tags: { id: string; label: string }[] = [];
  for (const line of tail) {
    const match = /^- ([0-9a-f-]{36}): (.+)$/i.exec(line.trim());
    if (!match) break;
    tags.push({ id: match[1]!, label: match[2]! });
  }
  return tags;
}

function taskFilterReply(query: string, system: string) {
  const text = query.toLocaleLowerCase();
  const status = [...new Set(STATUS_WORDS.flatMap(([pattern, keys]) => (pattern.test(text) ? keys : [])))];
  const priority = [...new Set(PRIORITY_WORDS.flatMap(([pattern, keys]) => (pattern.test(text) ? keys : [])))];
  const assignees: string[] = [];
  const createdBy: string[] = [];
  if (/\b(mir|mich|meine?\w*|me|my|mine)\b/i.test(text)) assignees.push('@viewer');
  for (const person of DEMO_PEOPLE.slice(1)) {
    const first = person.firstName.toLocaleLowerCase();
    if (!new RegExp(`\\b${first}\\b`, 'i').test(text)) continue;
    const created = new RegExp(`\\b(von|by|erstellt von|created by)\\s+${first}\\b`, 'i').test(text);
    (created ? createdBy : assignees).push(person.name);
  }
  const tags = tagsFromPrompt(system)
    .filter((tag) => text.includes(tag.label.toLocaleLowerCase().split('/')[0]!.slice(0, 5)))
    .map((tag) => tag.id);
  const matchedAnything = status.length || priority.length || assignees.length || createdBy.length || tags.length;
  const search = matchedAnything
    ? ''
    : query
        .replace(/\b(aufgaben|tasks?|zeige?|show|alle|all|mit|with|zum thema|about)\b/gi, '')
        .trim();
  return { status, priority, assignees, createdBy, tags, search, unresolved: '' };
}

function completion(content: string) {
  return {
    id: `chatcmpl-demo-${Date.now()}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: 'demo',
    choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content, refusal: null } }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
  };
}

defineSharedRoutes('cognition', (r) => {
  r.post('/chat/completions', async (ctx) => {
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const messages = asArray(body.messages as Record<string, unknown>[]);
    const system = String(messages.find((message) => message.role === 'system')?.content ?? '');
    const user = String([...messages].reverse().find((message) => message.role === 'user')?.content ?? '');
    const format = isRecord(body.response_format) ? body.response_format : {};
    if (format.type === 'json_schema' && system.includes('createdBy')) {
      return completion(JSON.stringify(taskFilterReply(user, system)));
    }
    // A title or short answer: the first words of the text.
    const words = user.split(/\s+/).filter(Boolean);
    const text = words.slice(-12).join(' ');
    return completion(text.split(/\s+/).slice(0, 4).join(' ') || 'Notiz');
  });
}, OWNER);
