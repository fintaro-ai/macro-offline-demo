/** Explicit dashboard commands in a native agent session, using the editor's
 * own private artifacts, block catalog and version checks. No model calls. */
import { z } from 'zod';
import { DEMO_ORIGIN } from '../../../mode';
import { handleDemoRequest } from '../../../runtime/router';
import { getDemoStore } from '../../../store/current';
import { DASHBOARD_BLOCKS } from '../../documents-editors/generate/artifacts/dashboard-catalog';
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

// Require the whole list to be understood. A question, a negation or a second
// instruction must never turn into a partial write for a matching keyword.
function blockList(text: string) {
  const ids = new Set<BlockId>();
  for (const part of normalize(text).split(/[,;+&]|\bund\b|\band\b/)) {
    if (!part.trim()) continue;
    const block = DASHBOARD_BLOCKS.find(({ id, label }) =>
      [id, label.de, label.en, ...aliases[id]].some(
        (name) =>
          normalize(name) === part.trim().replace(/^[„“"«](.+)[“”"»]$/, '$1')
      )
    );
    if (!block) return [];
    ids.add(block.id);
  }
  return [...ids];
}

type Command =
  | { action: 'create'; title: string; blocks: string[] }
  | { action: 'add' | 'remove' | 'first'; id: string; blocks: string[] };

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

  // A direct reference overrides conversation context, including a reference
  // to an unrelated document. Never fall back to the last dashboard in Drive.
  const previous = turn.history.findLast((entry) => entry.role === 'assistant');
  const targets = turn.mentions.length
    ? turn.mentions
    : readPrompt(previous?.text ?? '').mentions;
  const target = targets[0];
  if (
    targets.length !== 1 ||
    target?.kind !== 'document' ||
    target.blockName !== 'artifact'
  )
    return;
  const add =
    /^(?:ergänze?|ergaenze?|füge?|fuege?|add) (.+?)(?: hinzu)?$/i.exec(text);
  const remove = /^(?:entferne?|lösche?|remove|delete) (.+)$/i.exec(text);
  const first =
    /^(?:(?:verschiebe|schiebe|move) )?(.+?) (?:nach oben|ganz nach oben|to the top|first)$/i.exec(
      text
    );
  const list = first?.[1] ?? add?.[1] ?? remove?.[1];
  if (!list) return;
  const blocks = blockList(list);
  if (!blocks.length) return;
  return {
    action: first ? 'first' : add ? 'add' : 'remove',
    id: target.id,
    blocks,
  };
}

function modifiedBlocks(old: string[], command: Command): string[] {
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

async function apply(turn: AiTurn, command: Command): Promise<Beat[]> {
  const de = turn.locale === 'de';
  const reply = (german: string, english: string): Beat[] => [
    {
      kind: 'text',
      text:
        (de ? german : english) +
        (de
          ? '\n\n_Offline-Demo mit festen Regeln und Beispieldaten._'
          : '\n\n_Rule-based offline demo with sample data._'),
    },
  ];
  const unavailable = () =>
    reply(
      'Dieses Dashboard ist für Sie gerade nicht verfügbar.',
      'This dashboard is not available to you right now.'
    );
  if (!sameViewer(turn)) return unavailable();
  if (!command.blocks.length) {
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
  const current = dashboards.find((entry) =>
    command.action === 'create'
      ? normalize(entry.title) === normalize(command.title)
      : entry.id === command.id
  );
  const title = command.action === 'create' ? command.title : current?.title;
  if (!title) return unavailable();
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
  const mention =
    '<m-document-mention>' +
    JSON.stringify({
      documentId: saved.id,
      documentName: saved.title,
      blockName: 'artifact',
    }).replace(/</g, '\\u003c') +
    '</m-document-mention>';
  const labels = saved.blocks
    .map(
      (id) =>
        DASHBOARD_BLOCKS.find((block) => block.id === id)?.label[turn.locale]
    )
    .join(', ');
  return [
    { kind: 'open', path: '/artifact/' + saved.id },
    ...reply(
      mention +
        (unchanged ? ' bleibt unverändert.' : ' ist gespeichert.') +
        ' Version ' +
        saved.version +
        ' enthält ' +
        labels +
        '.',
      mention +
        (unchanged ? ' is unchanged.' : ' is saved.') +
        ' Version ' +
        saved.version +
        ' includes ' +
        labels +
        '.'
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
            ? 'Die Offline-Demo konnte den Dashboard-Stand nicht bestätigen. Bitte prüfen Sie ihn in der Seitenleiste.'
            : 'The offline demo could not confirm the dashboard version. Please check the sidebar.',
      },
    ]);
  },
};
