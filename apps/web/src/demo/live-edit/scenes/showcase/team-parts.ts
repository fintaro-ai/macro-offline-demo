/**
 * The five files of the agent team and which agent writes which. Plain data
 * with no editor code, so the board, the adapter, the scene and the tests all
 * read one description. Ids are deterministic: a rerun, a reload and a second
 * visitor of the same page address the same files, so nothing is created twice.
 */
import { ids } from '../../../store/ids';
import type { LiveFileRef, LiveText } from '../../types';
import { text } from './offer-data';

export const TEAM_SCENE_ID = 'agent-team';

export const TEAM_PART_IDS = [
  'offer',
  'prices',
  'mail',
  'dashboard',
  'tasks',
] as const;
export type TeamPartId = (typeof TEAM_PART_IDS)[number];

/** Which editor plays a part: the note and the task list are Markdown notes, the cover mail a Mail draft. */
export type TeamPartKind = 'markdown' | 'sheet' | 'html' | 'mail';

export type TeamPart = {
  id: TeamPartId;
  /** The agent who writes it (`AgentSpec.id`). */
  agent: string;
  kind: TeamPartKind;
  /**
   * The team plays without it when its editor cannot be prepared: the agent
   * is shown as unavailable and its steps are skipped. Only the offer text,
   * the file the run opens first, is required.
   */
  optional: boolean;
  /** The file's name without the project, short enough to tell the rows of the board apart. */
  label: LiveText;
  file: LiveFileRef;
};

const idOf = (what: string): string => ids.uuid(`live-edit:agent-team:${what}`);

const OFFER_ID = idOf('offer');
const PRICES_ID = idOf('prices');
const DASHBOARD_ID = idOf('dashboard');
const TASKS_ID = idOf('tasks');
/** The cover mail's thread and message ids (a Drafts row of Mail). */
export const MAIL_THREAD_ID = idOf('mail-thread');
export const MAIL_DRAFT_ID = idOf('mail-draft');

/** The route that shows the Drafts tab of Mail (`lead-hunt/surfaces.ts` documents it). */
export const MAIL_DRAFTS_ROUTE = '/mail?s0.mail.tab=drafts';

/** The blocks of the offer note that Mara fills (block 0 is the title). */
export const OFFER_SECTIONS = {
  situation: 'seed:1',
  scope: 'seed:2',
  price: 'seed:3',
  next: 'seed:4',
} as const;

/** The task list's blocks: the checklist Pavel ticks and the heading he adds under. */
export const TASK_BLOCKS = { open: 'seed:2', added: 'seed:3' } as const;

/** The tasks the list starts with, in the order Pavel ticks them. */
export const TASK_SEEDS: readonly LiveText[] = [
  text('Angebotstext gegenlesen', 'Proofread the offer text'),
  text('Preise nachrechnen', 'Check the prices'),
  text('Begleitmail freigeben', 'Approve the cover mail'),
  text('Übersichtsseite prüfen', 'Review the overview page'),
];

const OFFER_NAME = text(
  'Angebot Donautal – Angebotstext',
  'Donautal offer – offer text'
);
const TASKS_NAME = text(
  'Angebot Donautal – Aufgaben',
  'Donautal offer – tasks'
);

function notePath(kind: 'md', id: string, touch: boolean): string {
  return touch ? `/${kind}/${id}` : `/drive/${kind}/${id}`;
}

export const TEAM_PARTS: readonly TeamPart[] = [
  {
    id: 'offer',
    agent: 'mara',
    kind: 'markdown',
    optional: false,
    label: text('Angebotstext', 'Offer text'),
    file: {
      id: OFFER_ID,
      fileType: 'md',
      name: OFFER_NAME,
      created: true,
      seed: text(
        `# ${OFFER_NAME.de}\n\n## Ausgangslage\n\n## Leistungsumfang\n\n## Preis und Zeitplan\n\n## Nächste Schritte`,
        `# ${OFFER_NAME.en}\n\n## Starting point\n\n## Scope\n\n## Price and schedule\n\n## Next steps`
      ),
      route: ({ touch }) => notePath('md', OFFER_ID, touch),
    },
  },
  {
    id: 'prices',
    agent: 'noor',
    kind: 'sheet',
    optional: true,
    label: text('Preistabelle', 'Price table'),
    file: {
      id: PRICES_ID,
      fileType: 'spreadsheet',
      name: text(
        'Angebot Donautal – Preistabelle',
        'Donautal offer – price table'
      ),
      created: true,
      route: ({ touch }) =>
        touch ? `/spreadsheet/${PRICES_ID}` : `/drive/spreadsheet/${PRICES_ID}`,
    },
  },
  {
    id: 'mail',
    agent: 'lena',
    kind: 'mail',
    optional: true,
    label: text('Begleitmail', 'Cover mail'),
    file: {
      id: MAIL_THREAD_ID,
      fileType: 'email',
      name: text(
        'Angebot Donautal – Begleitmail',
        'Donautal offer – cover mail'
      ),
      created: true,
      route: () => MAIL_DRAFTS_ROUTE,
    },
  },
  {
    id: 'dashboard',
    agent: 'elias',
    kind: 'html',
    optional: true,
    label: text('Übersichtsseite', 'Overview page'),
    file: {
      id: DASHBOARD_ID,
      fileType: 'html',
      name: text(
        'Angebot Donautal – Übersichtsseite',
        'Donautal offer – overview page'
      ),
      created: true,
      route: ({ touch }) =>
        touch ? `/code/${DASHBOARD_ID}` : `/drive/code/${DASHBOARD_ID}`,
    },
  },
  {
    id: 'tasks',
    agent: 'pavel',
    kind: 'markdown',
    optional: true,
    label: text('Aufgabenliste', 'Task list'),
    file: {
      id: TASKS_ID,
      fileType: 'md',
      name: TASKS_NAME,
      created: true,
      seed: text(
        `# ${TASKS_NAME.de}\n\n## Offen\n\n${TASK_SEEDS.map((task) => `- [ ] ${task.de}`).join('\n')}\n\n## Neu dazu`,
        `# ${TASKS_NAME.en}\n\n## Open\n\n${TASK_SEEDS.map((task) => `- [ ] ${task.en}`).join('\n')}\n\n## Added`
      ),
      route: ({ touch }) => notePath('md', TASKS_ID, touch),
    },
  },
];

/**
 * The file each checklist item of the task list waits for, in the order of
 * `TASK_SEEDS`: Pavel ticks an item once the agent who writes that file is done.
 */
export const TASK_TICK_PARTS: readonly TeamPartId[] = [
  'offer',
  'prices',
  'mail',
  'dashboard',
];

/** The part an agent writes, if it writes one. */
export function partOfAgent(agentId: string): TeamPart | undefined {
  return TEAM_PARTS.find((part) => part.agent === agentId);
}

export function partById(id: string): TeamPart | undefined {
  return TEAM_PARTS.find((part) => part.id === id);
}

/** The run opens this file first. */
export function primaryPart(): TeamPart {
  const first = TEAM_PARTS[0];
  if (!first) throw new Error('agent team: no parts');
  return first;
}
