/**
 * What the agent does on request with documents, the sales pipeline, the
 * search and the colour scheme: the commands of the chapters "dokumente",
 * "crm", "suche" and "einstellungen".
 */
import { DEMO_COMPANIES } from '../../seed/world';
import type { AgentCommand, Choice, CommandGroup } from '../core/catalogue';
import {
  call,
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byData, byRole } from '../core/target';
import {
  dealRow,
  openPipelineSteps,
  pickStageSteps,
  pipelineWords,
  stageCell,
} from '../scripts/crm';
import {
  documentRoute,
  openDriveSteps,
  writtenDocuments,
} from '../scripts/dokument-steps';
import {
  modeRadio,
  openAppearanceSteps,
  pickModeSteps,
  type SchemeMode,
} from '../scripts/einstellungen';
import { openDocumentSteps } from '../scripts/share-steps';
import { searchSteps } from '../scripts/suche';

/** The stages of the demo's sales pipeline, in order, with what they are called. */
const STAGES = [
  { id: 'lead', de: ['Lead'], en: ['Lead'], names: ['lead', 'leads'] },
  {
    id: 'qualified',
    de: ['Qualifiziert'],
    en: ['Qualified'],
    names: ['qualifiziert*', 'qualified'],
  },
  {
    id: 'proposal',
    de: ['Angebot'],
    en: ['Proposal'],
    names: ['angebot*', 'proposal'],
  },
  {
    id: 'negotiation',
    de: ['Verhandlung'],
    en: ['Negotiation'],
    names: ['verhandlung*', 'negotiation'],
  },
  {
    id: 'won',
    de: ['Gewonnen'],
    en: ['Won'],
    names: ['gewonnen', 'gewinn*', 'won', 'win'],
  },
  {
    id: 'lost',
    de: ['Verloren'],
    en: ['Lost'],
    names: ['verloren', 'lost'],
  },
] as const;

function stageLabel(
  context: ScriptContext,
  stage: (typeof STAGES)[number]
): string {
  return context.text({ de: stage.de[0], en: stage.en[0] });
}

const THEMES: readonly {
  id: SchemeMode;
  de: string;
  en: string;
  names: readonly string[];
}[] = [
  {
    id: 'dark',
    de: 'dunkel',
    en: 'dark',
    names: ['dunkel*', 'dunkl*', 'dark', 'nacht*', 'night'],
  },
  {
    id: 'light',
    de: 'hell',
    en: 'light',
    names: ['hell*', 'light', 'tag', 'day'],
  },
  {
    id: 'system',
    de: 'System',
    en: 'system',
    names: ['system', 'automatisch*', 'auto', 'automatic'],
  },
];

const OPEN_DOCUMENT: AgentCommand = {
  id: 'open-document',
  titleKey: 'demo.agentCommandOpenDocument',
  exampleKeys: ['demo.agentExampleOpenDocument'],
  keywords: [
    ['oeffne*', 'oeffnen', 'zeig*', 'open', 'show', 'display'],
    ['dokument', 'document', 'datei', 'file'],
  ],
  params: [
    {
      name: 'document',
      labelKey: 'demo.agentParamDocument',
      kind: 'choice',
      source: 'workDocuments',
      required: true,
    },
  ],
  touch: true,
  reply: (params, context) =>
    context.t('demo.agentReplyOpenDocument', {
      document: context.label('workDocuments', params.document),
    }),
  build: (params, context) => {
    const document = writtenDocuments(context).find(
      (row) => row.id === params.document
    );
    if (!document) return [];
    const done = say(
      context.t('demo.agentSayOpenDocument', { document: document.name })
    );
    // A phone has no sidebar with favourites: the search leads to any
    // document by its name.
    const steps = context.touch
      ? [
          ...searchSteps(context, document.name),
          click(byRole('button', document.name, { nth: 0 }), {
            label: `open ${document.name}`,
          }),
          waitFor({ route: documentRoute(context, document.id), idle: true }),
        ]
      : [...openDriveSteps(context), ...openDocumentSteps(document)];
    return [
      scene('open', context.t('demo.agentCommandOpenDocument'), [
        ...steps,
        done,
      ]),
    ];
  },
};

const MOVE_DEAL: AgentCommand = {
  id: 'move-deal',
  titleKey: 'demo.agentCommandMoveDeal',
  exampleKeys: ['demo.agentExampleMoveDeal'],
  keywords: [
    ['deal', 'deals'],
    [
      'verschieb*',
      'schieb*',
      'setz*',
      'beweg*',
      'weiter*',
      'move',
      'set',
      'advance',
      'push',
      'shift',
    ],
  ],
  hints: ['phase', 'stage', 'pipeline'],
  params: [
    {
      name: 'company',
      labelKey: 'demo.agentParamDealCompany',
      kind: 'choice',
      source: 'dealCompanies',
      required: true,
    },
    {
      name: 'stage',
      labelKey: 'demo.agentParamDealStage',
      kind: 'choice',
      source: 'dealStages',
    },
  ],
  touch: false,
  reply: (params, context) =>
    params.stage
      ? context.t('demo.agentReplyMoveDeal', {
          company: context.label('dealCompanies', params.company),
          stage: context.label('dealStages', params.stage),
        })
      : context.t('demo.agentReplyMoveDealNext', {
          company: context.label('dealCompanies', params.company),
        }),
  build: (params, context) => {
    const company = context.label('dealCompanies', params.company);
    const named = STAGES.find((stage) => stage.id === params.stage);
    let target = named ? stageLabel(context, named) : '';
    const words = pipelineWords(context);

    return [
      scene('move', context.t('demo.agentCommandMoveDeal'), [
        ...openPipelineSteps(context),
        click(
          byRole('button', words.allDeals, {
            within: byData('view-shell-main'),
          }),
          {
            label: 'show the table of all deals',
          }
        ),
        waitFor({ target: dealRow(company) }),
        call(
          (screen) => {
            if (named) return;
            // Without a stage the deal goes one stage on.
            const cell = screen.find(stageCell(company));
            const current = (cell?.getAttribute('aria-label') ?? '')
              .split(': ')
              .slice(1)
              .join(': ');
            const labels = STAGES.map((stage) => stageLabel(context, stage));
            const index = labels.indexOf(current);
            target = labels[Math.min(index + 1, labels.length - 1)] ?? current;
          },
          { label: 'read the stage of the deal' }
        ),
        moveTo(dealRow(company)),
        ...pickStageSteps(company, () => target),
        call(
          async (screen) => {
            await screen.perform(
              say(
                context.t('demo.agentSayMoveDeal', { company, stage: target })
              )
            );
          },
          { label: 'say what happened', timeoutMs: 20_000 }
        ),
      ]),
    ];
  },
};

const SEARCH: AgentCommand = {
  id: 'search',
  titleKey: 'demo.agentCommandSearch',
  exampleKeys: ['demo.agentExampleSearch'],
  keywords: [['such*', 'search', 'find*', 'finde*', 'look']],
  params: [
    {
      name: 'text',
      labelKey: 'demo.agentParamSearch',
      kind: 'text',
      required: true,
      cues: ['nach', 'for', 'suche', 'search', 'finde', 'find'],
    },
  ],
  touch: true,
  reply: (params, context) =>
    context.t('demo.agentReplySearch', { text: params.text ?? '' }),
  build: (params, context) => {
    const query = params.text ?? '';
    return [
      scene('search', context.t('demo.agentCommandSearch'), [
        ...searchSteps(context, query),
        say(context.t('demo.agentSaySearch', { text: query })),
      ]),
    ];
  },
};

const SWITCH_THEME: AgentCommand = {
  id: 'switch-theme',
  titleKey: 'demo.agentCommandSwitchTheme',
  exampleKeys: ['demo.agentExampleSwitchTheme'],
  keywords: [
    [
      'modus',
      'mode',
      'theme',
      'darstellung',
      'appearance',
      'dunkel*',
      'dunkl*',
      'dark',
      'hell*',
      'light',
      'nachtmodus',
    ],
  ],
  params: [
    {
      name: 'theme',
      labelKey: 'demo.agentParamTheme',
      kind: 'choice',
      source: 'themes',
      required: true,
    },
  ],
  touch: true,
  reply: (params, context) =>
    context.t('demo.agentReplySwitchTheme', {
      theme: context.label('themes', params.theme),
    }),
  build: (params, context) => {
    const mode = (THEMES.find((theme) => theme.id === params.theme)?.id ??
      'dark') as SchemeMode;
    return [
      scene('theme', context.t('demo.agentCommandSwitchTheme'), [
        ...openAppearanceSteps(context),
        ...pickModeSteps(context, () => mode),
        moveTo(modeRadio(context, mode)),
        say(
          context.t('demo.agentSaySwitchTheme', {
            theme: context.label('themes', mode),
          })
        ),
      ]),
    ];
  },
};

function shortName(name: string): string[] {
  const bare = name.replace(/\s+(AG|GmbH|KG|SE|OG|GesmbH)$/u, '');
  const first = bare.split(/\s+/u)[0] ?? bare;
  return [...new Set([name, bare, ...(first.length >= 5 ? [first] : [])])];
}

export const ARBEIT_COMMANDS: CommandGroup = {
  commands: [OPEN_DOCUMENT, MOVE_DEAL, SEARCH, SWITCH_THEME],
  sources: {
    workDocuments: (context): Choice[] =>
      writtenDocuments(context).map((row) => {
        const [short = row.name] = row.name.split(/ – | - | \(/);
        return { id: row.id, label: row.name, names: [row.name, short] };
      }),
    dealCompanies: (): Choice[] =>
      DEMO_COMPANIES.filter((company) =>
        STAGES.some((stage) => stage.id === company.stage)
      ).map((company) => ({
        id: company.key,
        label: company.name,
        names: shortName(company.name),
      })),
    dealStages: (context): Choice[] =>
      STAGES.map((stage) => ({
        id: stage.id,
        label: stageLabel(context, stage),
        names: stage.names,
      })),
    themes: (context): Choice[] =>
      THEMES.map((theme) => ({
        id: theme.id,
        label: context.text({ de: theme.de, en: theme.en }),
        names: theme.names,
      })),
  },
};
