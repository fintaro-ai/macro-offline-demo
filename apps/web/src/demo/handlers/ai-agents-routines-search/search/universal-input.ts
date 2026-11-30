/**
 * Cmd+K universal input (`/agent-harness/universal_input/*`): what the typed
 * text is (ask AI, search, email, note, task, calendar, message) and the
 * fields each intent pre-fills, read from German or English text.
 */
import { DEMO_PEOPLE } from '../../../seed/world';
import { fold } from '../shared/corpus';
import { domainRoutes } from '../shared/routes';

const INTENTS = ['ai', 'search', 'email', 'note', 'task', 'calendar', 'message'] as const;
type InputIntent = (typeof INTENTS)[number];

const RULES: [InputIntent, RegExp][] = [
  ['email', /(mail an|e-?mail an|email to|mail to|schreib(e)? .* mail|send an email)/],
  ['calendar', /(termin|meeting|besprechung|treffen|call mit|um \d{1,2}( uhr|:\d{2})|morgen um|at \d{1,2}(:\d{2})? ?(am|pm)?|schedule|kalender)/],
  ['task', /(aufgabe|todo|to-do|erinner|bis (morgen|freitag|montag)|task|remind me|follow up|nachfassen)/],
  ['message', /(^@\w|nachricht an|schreib .* (im|in) #|sag .* bescheid|message to|tell \w+ that|dm )/],
  ['search', /(^such|^finde|wo ist|wo finde|^find|^search|where is|show me|zeig mir)/],
  ['note', /(^notiz|^note|^idee|^idea|gedanke|notes?:)/],
  ['ai', /(\?$|^wie |^was |^warum|^wer |^fasse|^erklaer|^how |^what |^why |^who |^summar|^explain|^entwirf|^draft)/],
];

export function classify(text: string): { intent: InputIntent; score: number }[] {
  const folded = fold(text.trim());
  const scores = new Map<InputIntent, number>(INTENTS.map((intent) => [intent, 0.04]));
  for (const [intent, pattern] of RULES) {
    if (pattern.test(folded)) scores.set(intent, Math.max(scores.get(intent) ?? 0, 0.82));
  }
  const top = [...scores.values()].reduce((max, value) => Math.max(max, value), 0);
  if (top < 0.5) scores.set(folded.split(' ').length > 3 ? 'ai' : 'search', 0.66);
  return INTENTS.map((intent) => ({ intent, score: Math.round((scores.get(intent) ?? 0) * 100) / 100 }));
}

function recipients(text: string): string[] {
  const folded = fold(text);
  return DEMO_PEOPLE.filter(
    (person) => folded.includes(fold(person.firstName)) || folded.includes(fold(person.lastName))
  ).map((person) => person.email);
}

function startFrom(text: string, referenceTime: string | undefined): string | null {
  const folded = fold(text);
  const base = referenceTime ? new Date(referenceTime) : new Date();
  const time = /(\d{1,2})(?::(\d{2}))?\s*(uhr|am|pm)?/.exec(folded);
  if (!time) return null;
  let hour = Number(time[1]);
  if (time[3] === 'pm' && hour < 12) hour += 12;
  const start = new Date(base);
  if (/(morgen|tomorrow)/.test(folded)) start.setDate(start.getDate() + 1);
  if (/(uebermorgen)/.test(folded)) start.setDate(start.getDate() + 1);
  start.setHours(hour, Number(time[2] ?? 0), 0, 0);
  return start.toISOString();
}

function firstClause(text: string): string {
  return text.split(/[,.;:\n]| um | at /)[0]!.trim().slice(0, 80);
}

export function extract(intent: InputIntent, text: string, revision: number, referenceTime?: string) {
  switch (intent) {
    case 'search':
      return { revision, intent, suggestions: { type: 'all', query: text.replace(/^(suche?|finde|find|search( for)?)\s+/i, '') } };
    case 'email':
      return { revision, intent, suggestions: { subject: firstClause(text.replace(/^(e-?mail|mail) an \S+\s*/i, '')), body: null, recipients: recipients(text), cc: [], bcc: [] } };
    case 'note':
      return { revision, intent, suggestions: { title: firstClause(text), body: null } };
    case 'task': {
      const due = startFrom(text, referenceTime);
      return { revision, intent, suggestions: { title: firstClause(text), body: null, due_date: due ? due.slice(0, 10) : null, properties: [] } };
    }
    case 'calendar': {
      const start = startFrom(text, referenceTime);
      const end = start ? new Date(Date.parse(start) + 30 * 60_000).toISOString() : null;
      return {
        revision,
        intent,
        suggestions: { title: firstClause(text), body: null, start, start_assumption: null, end, location: null, guests: recipients(text), recurrence: null },
      };
    }
    case 'message':
      return { revision, intent, suggestions: { body: text.replace(/^@\S+\s*/, ''), recipients: recipients(text) } };
    default:
      return { revision, intent: 'ai', suggestions: {} };
  }
}

domainRoutes('agent-harness', (r) => {
  r.post('/universal_input/classify', async (ctx) => {
    const body = (await ctx.json<{ text?: string; revision?: number }>()) ?? {};
    return { revision: body.revision ?? 0, scores: classify(body.text ?? '') };
  });
  r.post('/universal_input/extract', async (ctx) => {
    const body = (await ctx.json<{ text?: string; intent?: InputIntent; revision?: number; reference_time?: string }>()) ?? {};
    const intent = INTENTS.includes(body.intent as InputIntent) ? (body.intent as InputIntent) : 'ai';
    return extract(intent, body.text ?? '', body.revision ?? 0, body.reference_time);
  });
});
