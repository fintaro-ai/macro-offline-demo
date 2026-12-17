/** Explicit dashboard commands in a native agent session, using the editor's
 * own private artifacts, block catalog and version checks. No model calls. */
import { z } from 'zod';
import { DEMO_ORIGIN } from '../../../mode';
import { changeSummary } from '../../../my-dashboards/version-diff';
import { handleDemoRequest } from '../../../runtime/router';
import { getDemoStore } from '../../../store/current';
import { dashboardScenes } from '../../documents-editors/dss/dashboard-scenes';
import {
  DASHBOARD_BLOCKS,
  EXAMPLE_BLOCKS,
  MODULE_BLOCKS,
} from '../../documents-editors/generate/artifacts/dashboard-catalog';
import { readPrompt } from './mentions';
import type { AiProvider, AiTurn, Beat } from './provider';

const ENDPOINT = DEMO_ORIGIN + '/dss/my-dashboards';
const dashboard = z.object({
  id: z.uuid(),
  title: z.string(),
  blocks: z.array(z.string()),
  version: z.number().int().positive(),
});
type Dashboard = z.infer<typeof dashboard>;
type BlockId = (typeof DASHBOARD_BLOCKS)[number]['id'];

const aliases: Record<BlockId, string[]> = {
  contracts: ['verträge', 'vertraege'],
  routines: ['routinen', 'automatisierungen'],
  'tasks-projects': ['eigene projekte', 'project list'],
  artifacts: ['artefakte', 'artifacts'],
  regionen: ['region', 'regions'],
  umfrage: ['poll', 'umfragen'],
  mail: ['emails', 'e-mails', 'postfach', 'email', 'inbox', 'mails'],
  tasks: ['aufgaben', 'task'],
  calendar: ['termine', 'kalender', 'events'],
  notifications: ['meldungen'],
  channels: ['chat', 'chats', 'kanäle', 'channels'],
  calls: ['anrufe', 'telefonie'],
  external: ['messenger', 'whatsapp'],
  'booking-links': ['buchungen', 'zeitplanung', 'bookings'],
  documents: ['drive', 'dateien', 'dokumente'],
  'drive-databases': ['database'],
  'drive-forms': ['formulare', 'forms'],
  'drive-canvases': ['canvas', 'canvases'],
  'drive-spreadsheets': ['sheets', 'tabellenkalkulation'],
  agents: ['agenten', 'ki-chats'],
  companies: ['crm', 'kunden', 'kundenstamm', 'firmen', 'customers'],
  reviews: ['pull requests', 'prs'],
  stornos: ['storno', 'stornierungen', 'cancellations'],
  montage: ['montag', 'montage vergleichen', 'mondays'],
  umsatz: ['umsätze', 'revenue', 'sales revenue'],
  pipeline: ['vertriebspipeline'],
  support: ['tickets'],
  projekte: ['projektstatus', 'projects'],
  cashflow: ['cash flow', 'liquidität'],
  roi: ['rendite'],
};

function normalize(text: string) {
  return text.toLowerCase().replace(/[-‑–]/g, ' ').trim();
}

const QUOTES = /^[„“"«](.+)[“”"»]$/;

function listParts(text: string) {
  return normalize(text)
    .split(/[,;+&]|\bund\b|\band\b/)
    .map((part) => part.trim().replace(QUOTES, '$1'))
    .filter(Boolean);
}

function findBlock(part: string) {
  return DASHBOARD_BLOCKS.find(({ id, label }) =>
    [id, label.de, label.en, ...aliases[id]].some(
      (name) => normalize(name) === part
    )
  );
}

// Require the whole list to be understood. A question, a negation or a second
// instruction must never turn into a partial write for a matching keyword.
function blockList(text: string) {
  const ids = new Set<BlockId>();
  for (const part of listParts(text)) {
    const block = findBlock(part);
    if (!block) return [];
    ids.add(block.id);
  }
  return [...ids];
}

const ARTICLES = new Set(
  'der die das den dem des ein eine einen einem einer mein meine meinen meinem the a an my'.split(
    ' '
  )
);
const FILLERS = new Set('kachel baustein block tile card'.split(' '));
const PREPOSITIONS = new Set(
  'zu zum zur in im ins an am auf für mit von vom aus to into on for with from of'.split(
    ' '
  )
);

// Only a short noun phrase can name a block ("die Cashflow-Planung"). A
// second article or a preposition means another instruction, such as "Füge
// dem Teamkalender einen Termin hinzu", which belongs to another provider.
function blockPhrase(part: string) {
  const words = part.split(/\s+/);
  const articles = words.filter((word) => ARTICLES.has(word)).length;
  if (articles > 1 || words.some((word) => PREPOSITIONS.has(word))) return;
  const content = words.filter(
    (word) => !ARTICLES.has(word) && !FILLERS.has(word)
  );
  return content.length && content.length <= 2 ? content : undefined;
}

// An equal word counts double. A contained word counts once, which covers
// compounds such as "Liquiditätsplanung" and plurals such as "Termine".
function likeness(a: string, b: string) {
  if (a === b) return 2;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.includes(short) ? 1 : 0;
}

/** The blocks that share the most words with the parts of a list that no
 * block name matched, at most three; none when a part is not a block phrase. */
function similarBlocks(text: string): BlockId[] {
  const unknown = listParts(text).filter((part) => !findBlock(part));
  const phrases = unknown.map(blockPhrase);
  if (!phrases.length || phrases.some((words) => !words)) return [];
  const asked = phrases.flatMap((words) => words ?? []);
  const scored = DASHBOARD_BLOCKS.map(({ id, label }) => {
    const names = [id, label.de, label.en, ...aliases[id]].flatMap((name) =>
      normalize(name).split(/\s+/)
    );
    const score = asked.reduce(
      (sum, word) =>
        sum + Math.max(0, ...names.map((name) => likeness(word, name))),
      0
    );
    return { id, score };
  });
  const best = Math.max(...scored.map(({ score }) => score));
  if (!best) return [];
  return scored
    .filter(({ score }) => score === best)
    .slice(0, 3)
    .map(({ id }) => id);
}

type Edit = 'add' | 'remove' | 'first';
type Command =
  | { action: 'create'; title: string; blocks: string[] }
  | { action: Edit; id: string; blocks: string[] }
  // The verb was understood but not the block: ask with similar blocks.
  | { action: 'suggest'; id: string; edit: Edit; options: BlockId[] }
  // Blocks have no size of their own.
  | { action: 'size'; id: string; blocks: string[] }
  // A complete edit without a dashboard in the prompt or the conversation.
  | { action: 'choose'; edit: Edit; blocks: string[] };

function parseCommand(turn: AiTurn): Command | undefined {
  // Never interpret a document's name as an instruction or a block.
  const text = turn.prompt
    .replace(/<m-document-mention>.*?<\/m-document-mention>/gs, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:bitte|please)\s+/i, '')
    .replace(/[.!]$/, '');
  if (!text || /[?<>]|\b(?:nicht|kein\w*|not|never|don't)\b/i.test(text))
    return;
  const create =
    /^(?:erstelle?|baue?|mache?|create|build|make) (?:(?:mir|bitte|me|ein|das|mein|neues|a|the|my|new) )*dashboard\b\s*(.*)$/i.exec(
      text
    );
  if (create) {
    const rest = create[1] ?? '';
    const parts =
      /^(?:(?:[„“"«]([^“”"»]+)[“”"»]|(.+?))\s+)?(?:mit|with)\s+(.+)$/i.exec(
        rest
      );
    const title = (parts?.[1] ?? parts?.[2] ?? '').trim();
    return {
      action: 'create',
      title:
        title || (turn.locale === 'de' ? 'Mein Dashboard' : 'My dashboard'),
      blocks: blockList(parts?.[3] ?? ''),
    };
  }

  const add =
    /^(?:ergänze?|ergaenze?|füge?|fuege?|add) (.+?)(?: hinzu)?$/i.exec(text);
  const remove = /^(?:entferne?|lösche?|remove|delete) (.+)$/i.exec(text);
  const first =
    /^(?:(?:verschiebe|schiebe|move) )?(.+?) (?:nach oben|ganz nach oben|to the top|first)$/i.exec(
      text
    );
  const size =
    /^(.+?) (?:größer|groesser|kleiner|breiter|bigger|larger|smaller|wider)$/i.exec(
      text
    );
  const edit: Edit | undefined = first
    ? 'first'
    : add
      ? 'add'
      : remove
        ? 'remove'
        : undefined;
  const list = first?.[1] ?? add?.[1] ?? remove?.[1] ?? size?.[1];
  if (!list) return;
  const blocks = blockList(list);

  // A direct reference overrides conversation context, including a reference
  // to an unrelated document. Never fall back to the last dashboard in Drive.
  const previous = turn.history.findLast((entry) => entry.role === 'assistant');
  const targets = turn.mentions.length
    ? turn.mentions
    : readPrompt(previous?.text ?? '').mentions;
  if (!targets.length) {
    return edit && blocks.length
      ? { action: 'choose', edit, blocks }
      : undefined;
  }
  const target = targets[0];
  if (
    targets.length !== 1 ||
    target?.kind !== 'document' ||
    target.blockName !== 'artifact'
  )
    return;
  if (!edit)
    return blocks.length
      ? { action: 'size', id: target.id, blocks }
      : undefined;
  if (blocks.length) return { action: edit, id: target.id, blocks };
  const options = similarBlocks(list);
  if (!options.length) return;
  return { action: 'suggest', id: target.id, edit, options };
}

function modifiedBlocks(
  old: string[],
  command: Extract<Command, { action: 'create' | Edit }>
): string[] {
  if (command.action === 'create') return command.blocks;
  const rest = old.filter((id) => !command.blocks.includes(id));
  if (command.action === 'remove') return rest;
  if (command.action === 'add')
    return [...new Set([...old, ...command.blocks])];
  return [...command.blocks.filter((id) => old.includes(id)), ...rest];
}

function sameViewer(turn: AiTurn) {
  return (
    !turn.signal.aborted &&
    getDemoStore() === turn.store &&
    turn.store.session.signedIn &&
    turn.store.session.userId === turn.viewerId
  );
}

function mentionOf(board: { id: string; title: string }) {
  return (
    '<m-document-mention>' +
    JSON.stringify({
      documentId: board.id,
      documentName: board.title,
      blockName: 'artifact',
    }).replace(/</g, '\\u003c') +
    '</m-document-mention>'
  );
}

const labelOf = (id: string, locale: AiTurn['locale']) =>
  DASHBOARD_BLOCKS.find((block) => block.id === id)?.label[locale] ?? id;

/** The command a person would type for one block, in the answer's language. */
function commandFor(edit: Edit, id: string, locale: AiTurn['locale']) {
  const label = labelOf(id, locale);
  const de = locale === 'de';
  if (edit === 'add') return (de ? 'Ergänze ' : 'Add ') + label;
  if (edit === 'remove') return (de ? 'Entferne ' : 'Remove ') + label;
  return label + (de ? ' nach oben' : ' to the top');
}

function quoted(texts: string[], locale: AiTurn['locale']) {
  const [open, close] = locale === 'de' ? ['„', '“'] : ['“', '”'];
  const items = texts.map((text) => open + text + close);
  const or = locale === 'de' ? ' oder ' : ' or ';
  return items.length > 1
    ? items.slice(0, -1).join(', ') + or + items.at(-1)
    : (items[0] ?? '');
}

// Two commands that work on this dashboard as saved: a sample block it
// lacks (sample blocks need no access check) and moving its last block up.
function nextSteps(blocks: string[], locale: AiTurn['locale']) {
  const missing = [...EXAMPLE_BLOCKS, ...MODULE_BLOCKS]
    .filter((block) => !blocks.includes(block.id))
    .map((block) => block.id);
  const last = blocks.at(-1);
  const steps = [
    ...missing.slice(0, 1).map((id) => commandFor('add', id, locale)),
    ...(last && blocks.length > 1
      ? [commandFor('first', last, locale)]
      : missing.slice(1, 2).map((id) => commandFor('add', id, locale))),
  ];
  if (!steps.length) return '';
  return (
    (locale === 'de'
      ? '\n\nAls Nächstes zum Beispiel: '
      : '\n\nNext, for example: ') +
    quoted(steps, locale) +
    '.'
  );
}

// The page tabs a dashboard shows beside its overview, by block id.
function pageTabs(blocks: string[], locale: AiTurn['locale']) {
  return new Map(
    dashboardScenes(locale, blocks).map((page): [string, string] => [
      page.id,
      page.title[locale],
    ])
  );
}

async function apply(turn: AiTurn, command: Command): Promise<Beat[]> {
  const de = turn.locale === 'de';
  const reply = (german: string, english: string): Beat[] => [
    { kind: 'text', text: de ? german : english },
  ];
  const unavailable = () =>
    reply(
      'Dieses Dashboard ist für Sie gerade nicht verfügbar.',
      'This dashboard is not available to you right now.'
    );
  if (!sameViewer(turn)) return unavailable();
  if (command.action === 'create' && !command.blocks.length) {
    const labels = DASHBOARD_BLOCKS.map(({ label }) => label[turn.locale]).join(
      ', '
    );
    return reply(
      'Welche Bausteine soll ich verwenden? Zur Auswahl stehen ' + labels + '.',
      'Which blocks should I use? You can choose from ' + labels + '.'
    );
  }

  const headers = {
    'content-type': 'application/json',
    'x-dashboard-viewer': turn.viewerId,
  };
  const signal = turn.signal;
  const response = await handleDemoRequest(
    new Request(ENDPOINT, { headers, signal })
  );
  if (!response.ok) return unavailable();
  const dashboards = dashboard
    .array()
    .parse((await response.json()).dashboards);
  if (!sameViewer(turn)) return unavailable();

  if (command.action === 'choose') {
    const example = quoted(
      [commandFor(command.edit, command.blocks[0] ?? '', turn.locale)],
      turn.locale
    );
    if (!dashboards.length) {
      // Module names such as "E-Mails" or "Termine" are ordinary requests
      // for someone without a dashboard; leave them to the other providers.
      if (command.blocks.some((id) => MODULE_BLOCKS.some((b) => b.id === id)))
        return [];
      return reply(
        'Sie haben noch kein Dashboard. Erstellen Sie zuerst eines, zum Beispiel mit: Erstelle das Dashboard „Mein Dashboard“ mit ' +
          labelOf(command.blocks[0] ?? '', 'de') +
          '.',
        'You have no dashboard yet. Create one first, for example with: Create dashboard “My dashboard” with ' +
          labelOf(command.blocks[0] ?? '', 'en') +
          '.'
      );
    }
    const mentions = dashboards.slice(0, 5).map(mentionOf).join(', ');
    return dashboards.length === 1
      ? reply(
          'Meinen Sie ' +
            mentions +
            '? Dann schreiben Sie noch einmal ' +
            example +
            '.',
          'Do you mean ' + mentions + '? Then send ' + example + ' again.'
        )
      : reply(
          'Welches Dashboard meinen Sie? ' +
            mentions +
            '. Erwähnen Sie es mit @ und schreiben Sie dazu ' +
            example +
            '.',
          'Which dashboard do you mean? ' +
            mentions +
            '. Mention it with @ and add ' +
            example +
            '.'
        );
  }

  const current = dashboards.find((entry) =>
    command.action === 'create'
      ? normalize(entry.title) === normalize(command.title)
      : entry.id === command.id
  );
  const title = command.action === 'create' ? command.title : current?.title;
  if (!title) return unavailable();

  if (command.action === 'suggest' || command.action === 'size') {
    if (!current) return unavailable();
    const mention = mentionOf(current);
    if (command.action === 'size') {
      const example = quoted(
        [commandFor('first', command.blocks[0] ?? '', turn.locale)],
        turn.locale
      );
      return reply(
        mention +
          ': Die Größe eines Bausteins lässt sich nicht ändern. Sie können Bausteine ergänzen, entfernen oder nach oben schieben, zum Beispiel ' +
          example +
          '.',
        mention +
          ': Blocks have no adjustable size. You can add, remove or move blocks to the top, for example ' +
          example +
          '.'
      );
    }
    const options = quoted(
      command.options.map((id) => labelOf(id, turn.locale)),
      turn.locale
    );
    const example = quoted(
      [commandFor(command.edit, command.options[0] ?? '', turn.locale)],
      turn.locale
    );
    return reply(
      mention +
        ': Welchen Baustein meinen Sie? Ähnlich sind ' +
        options +
        '. Schreiben Sie zum Beispiel ' +
        example +
        '.',
      mention +
        ': Which block do you mean? Similar blocks are ' +
        options +
        '. For example, send ' +
        example +
        '.'
    );
  }

  const blocks = modifiedBlocks(current?.blocks ?? [], command);
  if (!blocks.length)
    return reply(
      'Ein Dashboard braucht mindestens einen Baustein. Ich habe nichts entfernt.',
      'A dashboard needs at least one block. I kept it unchanged.'
    );

  const unchanged =
    current &&
    blocks.length === current.blocks.length &&
    blocks.every((id, i) => current.blocks[i] === id);
  let saved: Dashboard;
  if (current && unchanged) {
    saved = current;
  } else {
    if (command.action === 'create' && current)
      return reply(
        'Diesen Dashboard-Namen gibt es schon. Bitte wählen Sie einen anderen Namen.',
        'That dashboard name already exists. Please choose another one.'
      );
    const body = current
      ? { id: current.id, expectedVersion: current.version, title, blocks }
      : { title, blocks };
    const result = await handleDemoRequest(
      new Request(ENDPOINT, {
        method: 'POST',
        headers,
        signal,
        body: JSON.stringify(body),
      })
    );
    if (result.status === 409)
      return reply(
        'Das Dashboard wurde inzwischen geändert. Bitte versuchen Sie es noch einmal.',
        'The dashboard was updated in the meantime. Please try again.'
      );
    if (!result.ok) return unavailable();
    saved = dashboard.parse(await result.json());
  }
  if (!sameViewer(turn)) return unavailable();
  const mention = mentionOf(saved);
  const labels = saved.blocks.map((id) => labelOf(id, turn.locale)).join(', ');
  const version = ' Version ' + saved.version;

  // A new version says only what changed; the first one lists its blocks,
  // and so does a change made only of ids the catalog no longer knows.
  let changes: string[] = [];
  if (current && !unchanged) {
    const before = pageTabs(current.blocks, turn.locale);
    const after = pageTabs(saved.blocks, turn.locale);
    changes = changeSummary(
      { number: current.version, blocks: current.blocks },
      { number: saved.version, blocks: saved.blocks },
      turn.locale,
      (id) => {
        const tab = after.get(id === 'umsatz' ? 'pipeline' : id);
        if (!tab || before.has(id === 'umsatz' ? 'pipeline' : id)) return;
        return (de ? 'neuer Tab ' : 'new tab ') + tab;
      }
    );
  }
  const summary = changes.length ? changes.join(', ') : labels;
  const next = nextSteps(saved.blocks, turn.locale);
  return [
    { kind: 'open', path: '/artifact/' + saved.id },
    ...reply(
      mention +
        (unchanged ? ' bleibt unverändert.' : ' ist gespeichert.') +
        version +
        (changes.length ? ': ' : ' enthält ') +
        summary +
        '.' +
        next,
      mention +
        (unchanged ? ' is unchanged.' : ' is saved.') +
        version +
        (changes.length ? ': ' : ' includes ') +
        summary +
        '.' +
        next
    ),
  ];
}

export const DASHBOARD_PROVIDER: AiProvider = {
  id: 'dashboard-artifacts',
  priority: 20,
  answer(turn) {
    const command = parseCommand(turn);
    if (!command) return;
    return apply(turn, command).catch((): Beat[] => [
      {
        kind: 'text',
        text:
          turn.locale === 'de'
            ? 'Ich konnte den Stand des Dashboards nicht bestätigen. Bitte prüfen Sie ihn in der Seitenleiste.'
            : 'I could not confirm the dashboard’s current version. Please check it in the sidebar.',
      },
    ]);
  },
};
