/**
 * The Markdown "Edit with AI" popup: the ai-editing worker (a third-party
 * host for the app, answered here and never contacted) returns document ops
 * the editor applies locally (`applyAiOps`), so the change lands in the
 * person's undo stack and syncs like their own edit.
 */
import { delay } from '../../../runtime/timing';
import { defineExternalRoutes } from '../../../runtime/router';
import type { DemoCtx } from '../../../runtime/router';
import type { DemoStore } from '../../../store/store';
import { fold } from '../shared/corpus';
import { sharedRoutes } from '../shared/routes';

type Op = Record<string, unknown>;

/** The text of a Lexical node with this `$.id`, anywhere in the store. */
function nodeText(store: DemoStore, nodeId: string): string | undefined {
  let found: string | undefined;
  const textOf = (node: unknown): string => {
    if (!node || typeof node !== 'object') return '';
    const record = node as Record<string, unknown>;
    if (typeof record.text === 'string') return record.text;
    if (Array.isArray(record.children)) return record.children.map(textOf).join('');
    return '';
  };
  const visit = (value: unknown, depth: number): void => {
    if (found !== undefined || depth > 40 || !value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    const record = value as Record<string, unknown>;
    const meta = record.$ as { id?: unknown } | undefined;
    if (meta && meta.id === nodeId) {
      found = textOf(record);
      return;
    }
    for (const item of Object.values(record)) visit(item, depth + 1);
  };
  for (const rows of Object.values(store.world.tables)) {
    visit(rows, 0);
    if (found !== undefined) break;
  }
  return found;
}

function shorten(text: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/);
  if (sentences.length > 1) return sentences.slice(0, Math.max(1, Math.ceil(sentences.length / 2))).join(' ');
  const words = text.split(/\s+/);
  return words.length > 12 ? `${words.slice(0, Math.ceil(words.length * 0.6)).join(' ')} …` : text;
}

function formal(text: string): string {
  return text
    .replace(/\bdu\b/g, 'Sie')
    .replace(/\bDu\b/g, 'Sie')
    .replace(/\bdich\b/g, 'Sie')
    .replace(/\bdir\b/g, 'Ihnen')
    .replace(/\bdein(e[nmrs]?)?\b/g, (_m, suffix: string | undefined) => `Ihr${suffix ?? ''}`)
    .replace(/\bhast\b/g, 'haben')
    .replace(/\bbist\b/g, 'sind')
    .replace(/\bkannst\b/g, 'können')
    .replace(/\bHallo\b/g, 'Guten Tag')
    .replace(/\bLG\b|\bVG\b/g, 'Mit freundlichen Grüßen');
}

export function editOps(store: DemoStore, locale: 'de' | 'en', prompt: string): { ops: Op[]; clarification?: string } {
  const instruction = /Request:\s*([\s\S]*?)(\nUser is selecting|$)/.exec(prompt)?.[1]?.trim() ?? prompt.trim();
  const nodeIds = (/selecting nodes ([^\n.]+)/.exec(prompt)?.[1] ?? '').split(/\s+/).filter(Boolean);
  if (!instruction) {
    return {
      ops: [],
      clarification:
        locale === 'de'
          ? 'Was soll ich an der Auswahl ändern? Zum Beispiel „kürzer“, „formeller“ oder „als Aufzählung“.'
          : 'What should I change in the selection? For example “shorter”, “more formal” or “as a bullet list”.',
    };
  }
  const want = fold(instruction);
  const last = nodeIds[nodeIds.length - 1];
  const ops: Op[] = [];
  const texts = nodeIds.map((id) => ({ id, text: nodeText(store, id) }));
  const known = texts.filter((item): item is { id: string; text: string } => Boolean(item.text?.trim()));

  if (known.length && /(kuerz|short|knapp|concise|zusammenfass|summar)/.test(want)) {
    for (const { id, text } of known) ops.push({ kind: 'setText', node: id, text: shorten(text) });
    return { ops };
  }
  if (known.length && /(formell|formal|professionell|professional|sie-form|hoeflich|polite)/.test(want)) {
    for (const { id, text } of known) ops.push({ kind: 'setText', node: id, text: formal(text) });
    return { ops };
  }
  if (known.length && /(aufzaehlung|liste|bullet|list)/.test(want)) {
    const items = known.flatMap(({ text }) => text.split(/(?<=[.!?;])\s+/).map((part) => part.trim()).filter(Boolean));
    ops.push({ kind: 'insertNode', ref: 'demo-list', spec: { block: 'list', list: 'bullet', items }, at: last ? { after: last } : { appendToRoot: true } });
    return { ops };
  }

  // Nothing to rewrite in place: add what was asked for after the selection.
  const text = /(zusammenfass|summar|tl;?dr)/.test(want)
    ? locale === 'de'
      ? 'Kurz zusammengefasst: Die Punkte oben sind abgestimmt; offen sind nur noch Termin und Verantwortliche – beides klärt Sophie Wagner bis Freitag.'
      : 'In short: the points above are agreed; only the date and the owners are open – Sophie Wagner will settle both by Friday.'
    : /(naechste schritte|next steps|to-?do|aufgaben)/.test(want)
      ? locale === 'de'
        ? 'Nächste Schritte: Angebot finalisieren (Sophie Wagner), technische Abnahme planen (Maximilian Gruber), Termin mit dem Kunden bestätigen (Lena Hofer).'
        : 'Next steps: finalise the offer (Sophie Wagner), plan the technical acceptance (Maximilian Gruber), confirm the date with the customer (Lena Hofer).'
      : locale === 'de'
        ? `Ergänzt nach Ihrer Anweisung „${instruction}“: Die Ausführung ist mit dem Team abgestimmt und wird bis Ende der Woche umgesetzt.`
        : `Added as you asked (“${instruction}”): the team has agreed on it and will implement it by the end of the week.`;
  ops.push({ kind: 'insertNode', ref: 'demo-paragraph', spec: { block: 'paragraph', text }, at: last ? { after: last } : { appendToRoot: true } });
  return { ops };
}

async function answerEdit(ctx: DemoCtx) {
  const body = (await ctx.json<{ prompt?: string }>()) ?? {};
  await delay(1800);
  return editOps(ctx.store, ctx.locale, body.prompt ?? '');
}

for (const host of [
  'ai-editing-worker.macroverse.workers.dev',
  'ai-editing-worker-dev.macroverse.workers.dev',
]) {
  try {
    defineExternalRoutes(host, (r) => {
      r.post('/edit', answerEdit);
    });
  } catch (error) {
    console.warn('[demo] ai-edit route', error);
  }
}

// The worker's document token; the documents domain may answer it for sync.
sharedRoutes('dss', (r) => {
  r.post('/documents/permissions_token/:id', (ctx) => ({ token: `demo-token-${ctx.params.id}` }));
});
