/**
 * Saved agents (Vertriebsassistent, Support-Triage, Release-Checker) and the
 * agent sessions Lena and her routines had: each session's conversation is
 * a script that the session runtime writes into its log on first read, with
 * the same engine that answers live prompts, so the history cites items that
 * exist in this world.
 */
import { DEFAULT_MODEL, Model } from '@core/component/AI/constant/model';
import { MACRO_NEW_BOT_ID } from '@core/constant/macroNew';
import type { AgentRow } from '../../handlers/ai-agents-routines-search/agents/bots';
import {
  type SessionRow,
  TABLES,
} from '../../handlers/ai-agents-routines-search/shared/tables';
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';

export const AGENT_KEYS = ['sales', 'support', 'release'] as const;
export type AgentKey = (typeof AGENT_KEYS)[number];

export function agentBotId(
  ctx: Pick<DemoSeedContext, 'ids'>,
  key: AgentKey
): string {
  return ctx.ids.uuid(`ai:agent:${key}`);
}

function avatar(initials: string, color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${color}"/><text x="32" y="41" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="600" fill="#fff" text-anchor="middle">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function seedAgents(world: DemoWorld, ctx: DemoSeedContext): void {
  const owner = ctx.people[0]!;
  const sophie = ctx.people.find((person) => person.key === 'sophie') ?? owner;
  const tobias = ctx.people.find((person) => person.key === 'tobias') ?? owner;
  const max = ctx.people.find((person) => person.key === 'max') ?? owner;
  const defs: {
    key: AgentKey;
    name: string;
    handle: string;
    description: { de: string; en: string };
    instructions: { de: string; en: string };
    model: string;
    color: string;
    initials: string;
    creator: string;
    days: number;
  }[] = [
    {
      key: 'sales',
      name: ctx.text({ de: 'Vertriebsassistent', en: 'Sales Assistant' }),
      handle: 'vertrieb',
      description: {
        de: 'Bereitet Kundentermine vor, fasst die Pipeline zusammen und entwirft Angebote im Alpenblick-Ton.',
        en: 'Prepares customer meetings, summarises the pipeline and drafts offers in Alpenblick’s voice.',
      },
      instructions: {
        de: 'Du unterstützt das Vertriebsteam DACH der Alpenblick Software GmbH. Schreibe Kundenkorrespondenz in der Sie-Form, nenne Preise netto in Euro und beziehe dich auf die Preisliste 2027. Fasse dich kurz und schließe mit einem konkreten nächsten Schritt.',
        en: 'You support the DACH sales team at Alpenblick Software GmbH. Write customer correspondence formally, quote prices net in euros and refer to the 2027 price list. Be brief and end with a concrete next step.',
      },
      model: Model.sonnet55,
      color: '#2563eb',
      initials: 'VA',
      creator: sophie.userId,
      days: 64,
    },
    {
      key: 'support',
      name: 'Support-Triage',
      handle: 'support-triage',
      description: {
        de: 'Sortiert neue Supportanfragen nach Dringlichkeit, schlägt Antworten vor und weist Fälle dem richtigen Team zu.',
        en: 'Sorts new support requests by urgency, suggests replies and routes cases to the right team.',
      },
      instructions: {
        de: 'Du triagierst Supportanfragen für Alpenblick Cloud. Priorisiere Ausfälle bei Stadtwerken und Logistikkunden, verweise auf bekannte Lösungen aus dem Wissensbestand und eskaliere Sicherheitsthemen sofort an Tobias Schmid.',
        en: 'You triage support requests for Alpenblick Cloud. Prioritise outages at utilities and logistics customers, point to known fixes from the knowledge base and escalate security issues to Tobias Schmid immediately.',
      },
      model: Model.haiku55,
      color: '#ea580c',
      initials: 'ST',
      creator: tobias.userId,
      days: 41,
    },
    {
      key: 'release',
      name: 'Release-Checker',
      handle: 'release-checker',
      description: {
        de: 'Prüft vor jedem Release Tickets, QA-Status und Release Notes und meldet Risiken.',
        en: 'Checks tickets, QA status and release notes before every release and flags risks.',
      },
      instructions: {
        de: 'Du prüfst den Stand eines Releases von Alpenblick Cloud: offene Tickets, Ergebnisse der QA-Runde, Migrationen und Release Notes. Antworte mit einer Ampel-Tabelle und den drei größten Risiken.',
        en: 'You check the state of an Alpenblick Cloud release: open tickets, QA results, migrations and release notes. Answer with a traffic-light table and the three biggest risks.',
      },
      model: Model.opus55,
      color: '#059669',
      initials: 'RC',
      creator: max.userId,
      days: 23,
    },
  ];

  const agents: Record<string, AgentRow> = {};
  for (const def of defs) {
    const id = agentBotId(ctx, def.key);
    const created = ctx.at({ days: -def.days });
    agents[id] = {
      id,
      bot: {
        id,
        name: def.name,
        handle: def.handle,
        description: ctx.text(def.description),
        avatar_url: avatar(def.initials, def.color),
        kind: 'owned',
        has_agent: true,
        created_by: def.creator,
        owner: { type: 'user', user_id: owner.userId },
        created_at: created,
        updated_at: created,
      },
      channel_ids: [],
      channel_scope: 'all',
      default_model: def.model,
      harness: 'in-memory',
      instructions: ctx.text(def.instructions),
      is_coding: false,
      mcp: { scope: 'owner_connections' },
    } as AgentRow;
  }
  world.tables[TABLES.agents] = agents;
}

type SessionSeed = {
  key: string;
  name: { de: string; en: string };
  /** Minutes before now of each turn. */
  turns: {
    at: { days?: number; hours?: number; minutes?: number };
    prompt: { de: string; en: string };
    intent?: string;
  }[];
  agent?: AgentKey;
  source?: SessionRow['source'];
  visibility?: SessionRow['visibility'];
  archived?: boolean;
  unread?: boolean;
  model?: string;
  routineKey?: string;
};

export const ROUTINE_RUN_SESSIONS = {
  inbox: 'ai:session:routine-inbox',
  weekly: 'ai:session:routine-weekly',
  offers: 'ai:session:routine-offers',
} as const;

const SESSIONS: SessionSeed[] = [
  {
    key: 'ai:session:day',
    name: { de: 'Tagesüberblick', en: 'Daily overview' },
    turns: [
      {
        at: { hours: -1, minutes: -40 },
        prompt: { de: 'Was steht heute an?', en: 'What’s on today?' },
        intent: 'day',
      },
    ],
  },
  {
    key: 'ai:session:donautal',
    name: {
      de: 'Status Donautal Logistik AG',
      en: 'Donautal Logistik AG status',
    },
    turns: [
      {
        at: { hours: -3, minutes: -10 },
        prompt: {
          de: 'Wie steht es um Donautal Logistik?',
          en: 'How are things with Donautal Logistik?',
        },
        intent: 'customer',
      },
      {
        at: { hours: -3, minutes: -4 },
        prompt: {
          de: 'Entwirf eine Antwort an Markus Ebner zu den Staffelpreisen von Donautal.',
          en: 'Draft a reply to Markus Ebner at Donautal about volume pricing.',
        },
        intent: 'email-draft',
      },
    ],
    unread: true,
  },
  {
    key: 'ai:session:jourfixe',
    name: { de: 'Jour fixe zusammengefasst', en: 'Weekly meeting summary' },
    turns: [
      {
        at: { days: -1, hours: -2 },
        prompt: {
          de: 'Fasse das Protokoll vom letzten Jour fixe zusammen.',
          en: 'Summarize the minutes of the last weekly meeting.',
        },
        intent: 'summarize',
      },
    ],
  },
  {
    key: 'ai:session:compare',
    name: { de: 'Angebote im Vergleich', en: 'Offers compared' },
    turns: [
      {
        at: { days: -1, hours: -5 },
        prompt: {
          de: 'Vergleiche die offenen Angebote für Donautal, Feldkirch und Hofmann.',
          en: 'Compare the open offers for Donautal, Feldkirch and Hofmann.',
        },
        intent: 'compare',
      },
    ],
  },
  {
    key: 'ai:session:pipeline',
    name: { de: 'Vertriebspipeline DACH', en: 'DACH sales pipeline' },
    agent: 'sales',
    // The seeded chat favorite (`storage-drive-projects/favorites.ts`, kind
    // `chat`): three turns, six messages, one fixed id.
    turns: [
      {
        at: { days: -2, hours: -1 },
        prompt: {
          de: 'Wie sieht unsere Pipeline für Dezember aus?',
          en: 'What does our pipeline look like for December?',
        },
        intent: 'pipeline',
      },
      {
        at: { days: -2, hours: -1, minutes: 8 },
        prompt: {
          de: 'Vergleiche die offenen Angebote für Donautal, Feldkirch und Hofmann.',
          en: 'Compare the open offers for Donautal, Feldkirch and Hofmann.',
        },
        intent: 'compare',
      },
      {
        at: { days: -2, hours: -1, minutes: 15 },
        prompt: {
          de: 'Was muss ich diese Woche für die Stadtwerke Feldkirch noch erledigen?',
          en: 'What do I still need to do for Stadtwerke Feldkirch this week?',
        },
        intent: 'customer',
      },
    ],
  },
  {
    key: 'ai:session:feldkirch',
    name: {
      de: 'Vorbereitung Stadtwerke Feldkirch',
      en: 'Stadtwerke Feldkirch prep',
    },
    agent: 'sales',
    turns: [
      {
        at: { days: -2, hours: -6 },
        prompt: {
          de: 'Bereite mich auf das Gespräch mit den Stadtwerken Feldkirch vor.',
          en: 'Prepare me for the call with Stadtwerke Feldkirch.',
        },
        intent: 'customer',
      },
    ],
  },
  {
    key: 'ai:session:support',
    name: { de: 'Support-Triage', en: 'Support triage' },
    agent: 'support',
    turns: [
      {
        at: { days: -1, hours: -8 },
        prompt: {
          de: 'Welche Supportfälle sind heute dringend?',
          en: 'Which support cases are urgent today?',
        },
        intent: 'support',
      },
    ],
    unread: true,
  },
  {
    key: 'ai:session:release',
    name: { de: 'Release 4.3 – Stand', en: 'Release 4.3 status' },
    agent: 'release',
    turns: [
      {
        at: { days: -3, hours: -2 },
        prompt: {
          de: 'Wie ist der Stand für Release 4.3 „Gletscher“?',
          en: 'What’s the status of release 4.3 “Gletscher”?',
        },
        intent: 'release',
      },
    ],
  },
  {
    key: ROUTINE_RUN_SESSIONS.inbox,
    name: { de: 'Posteingang zusammengefasst', en: 'Inbox summary' },
    source: 'ROUTINE',
    routineKey: 'inbox',
    turns: [
      {
        at: { hours: -4 },
        prompt: {
          de: 'Fasse meinen Posteingang der letzten 24 Stunden zusammen und markiere, was heute eine Antwort braucht.',
          en: 'Summarize my inbox from the last 24 hours and flag what needs a reply today.',
        },
        intent: 'inbox',
      },
    ],
  },
  {
    key: ROUTINE_RUN_SESSIONS.weekly,
    name: { de: 'Wochenbericht Vertrieb', en: 'Weekly sales report' },
    source: 'ROUTINE',
    routineKey: 'weekly',
    turns: [
      {
        at: { days: -6, hours: -3 },
        prompt: {
          de: 'Erstelle den Wochenbericht Vertrieb für das Team.',
          en: 'Create the weekly sales report for the team.',
        },
        intent: 'weekly',
      },
    ],
  },
  {
    key: ROUTINE_RUN_SESSIONS.offers,
    name: { de: 'Offene Angebote geprüft', en: 'Open offers reviewed' },
    source: 'ROUTINE',
    routineKey: 'offers',
    turns: [
      {
        at: { days: -3, hours: -5 },
        prompt: {
          de: 'Prüfe alle offenen Angebote und nenne die, bei denen wir nachfassen müssen.',
          en: 'Review all open offers and list the ones we need to follow up on.',
        },
        intent: 'compare',
      },
    ],
  },
  {
    key: 'ai:session:suggestion-invoices',
    name: {
      de: 'November-Belege an die Steuerberatung',
      en: 'November receipts to the tax advisor',
    },
    source: 'AGENT',
    visibility: 'UNLISTED',
    turns: [
      {
        at: { hours: -20 },
        prompt: {
          de: 'Sende alle Eingangsrechnungen vom November gesammelt an Moser Steuerberatung.',
          en: 'Send all incoming November invoices to Moser Steuerberatung in one email.',
        },
        intent: 'find',
      },
    ],
  },
  {
    key: 'ai:session:remember',
    name: { de: 'Erinnerung gespeichert', en: 'Memory saved' },
    turns: [
      {
        at: { days: -4, hours: -1 },
        prompt: {
          de: 'Merk dir, dass Angebote an Stadtwerke immer über Sophie Wagner laufen.',
          en: 'Remember that offers to municipal utilities always go through Sophie Wagner.',
        },
        intent: 'remember',
      },
    ],
  },
  {
    key: 'ai:session:kaltenbach',
    name: {
      de: 'Verlängerung Brauerei Kaltenbach',
      en: 'Brauerei Kaltenbach renewal',
    },
    turns: [
      {
        at: { days: -5, hours: -3 },
        prompt: {
          de: 'Wie steht es um die Verlängerung bei der Brauerei Kaltenbach?',
          en: 'Where are we with the Brauerei Kaltenbach renewal?',
        },
        intent: 'customer',
      },
    ],
  },
  {
    key: 'ai:session:inbox',
    name: { de: 'Posteingang am Montag', en: 'Monday inbox' },
    turns: [
      {
        at: { days: -6, hours: -7 },
        prompt: {
          de: 'Fasse meine ungelesenen Mails zusammen.',
          en: 'Summarize my unread email.',
        },
        intent: 'inbox',
      },
    ],
  },
  {
    key: 'ai:session:tasks',
    name: { de: 'Offene Aufgaben', en: 'Open tasks' },
    archived: true,
    turns: [
      {
        at: { days: -8, hours: -2 },
        prompt: {
          de: 'Welche Aufgaben sind diese Woche fällig?',
          en: 'Which tasks are due this week?',
        },
        intent: 'tasks',
      },
    ],
  },
  {
    key: 'ai:session:help',
    name: { de: 'Was Macro kann', en: 'What Macro can do' },
    archived: true,
    turns: [
      {
        at: { days: -12 },
        prompt: {
          de: 'Was kannst du alles für mich tun?',
          en: 'What can you do for me?',
        },
        intent: 'help',
      },
    ],
  },
];

export function sessionId(
  ctx: Pick<DemoSeedContext, 'ids'>,
  key: string
): string {
  return ctx.ids.uuid(key);
}

export function seedSessions(world: DemoWorld, ctx: DemoSeedContext): void {
  const owner = ctx.people[0]!;
  const rows: Record<string, SessionRow> = {};
  for (const seed of SESSIONS) {
    const id = sessionId(ctx, seed.key);
    const turns = seed.turns.map((turn) => ({
      prompt: ctx.text(turn.prompt),
      intent: turn.intent,
      at: ctx.at(turn.at),
    }));
    const first = turns[0]!.at;
    const last = turns[turns.length - 1]!.at;
    const updated = new Date(Date.parse(last) + 70_000).toISOString();
    const routineId = seed.routineKey
      ? ctx.ids.uuid(`ai:routine:${seed.routineKey}`)
      : null;
    rows[id] = {
      id,
      name: ctx.text(seed.name),
      ownerId: owner.userId,
      botId: seed.agent ? agentBotId(ctx, seed.agent) : MACRO_NEW_BOT_ID,
      harness: 'in-memory',
      model:
        seed.model ??
        (seed.agent === 'release'
          ? Model.opus55
          : seed.agent === 'support'
            ? Model.haiku55
            : DEFAULT_MODEL),
      effort: 'medium',
      acpSessionId: `acp-${id}`,
      source: seed.source ?? 'USER',
      visibility: seed.visibility ?? 'LISTED',
      status: 'acp_ready',
      turnState: 'idle',
      createdAt: first,
      updatedAt: updated,
      viewedAt: seed.unread
        ? new Date(Date.parse(first) - 60_000).toISOString()
        : updated,
      archivedAt: seed.archived ? updated : null,
      archivedBy: seed.archived ? 'USER' : null,
      origin: routineId
        ? {
            origin: 'routine',
            routine: routineId,
            firing: { kind: 'scheduled', at: first },
          }
        : { origin: 'requested', by: owner.userId },
      instructions: null,
      named: true,
      queue: [],
      script: { turns },
      routineId,
      suggestionId: null,
    };
  }
  world.tables[TABLES.sessions] = rows;
  world.tables[TABLES.logs] = {};
}
