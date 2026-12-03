/**
 * The catalogue of what the agent does on request. Each command says which
 * words select it, which parameters it takes and which scenes it plays; the
 * matcher (`core/matcher.ts`) and the optional local model choose among
 * these and nothing else.
 */
import { formatLocale } from '@app/lib/i18n';
import { findDemoPerson } from '../../seed/world';
import type { AgentCommand, CommandContext } from '../core/catalogue';
import { parseIsoDay } from '../core/dates';
import {
  type AgentScene,
  call,
  click,
  pause,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byRole } from '../core/target';
import { rememberAfterReload } from '../runtime/resume';
import { tourScenes } from '../scripts';
import { openArea } from '../scripts/areas';
import { applyBrandSteps } from '../scripts/branding';
import { createTaskSteps, openCreatedTaskSteps } from '../scripts/task-steps';

function formatDay(day: Date): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(day);
}

const SHOW_AREA: AgentCommand = {
  id: 'show-area',
  titleKey: 'demo.agentCommandShowArea',
  exampleKeys: ['demo.agentExampleShowPipeline', 'demo.agentExampleShowMail'],
  keywords: [],
  hints: [
    'zeig*',
    'oeffne*',
    'geh*',
    'wechsl*',
    'show',
    'open',
    'go',
    'navigate',
  ],
  params: [
    {
      name: 'area',
      labelKey: 'demo.agentParamArea',
      kind: 'choice',
      source: 'areas',
      required: true,
    },
  ],
  touch: true,
  reply: (params, context) =>
    context.t('demo.agentReplyShowArea', {
      area: context.label('areas', params.area),
    }),
  build: (params, context) => {
    const area = params.area ?? '';
    const label = context.label('areas', area);
    return [
      scene('show', label, [
        ...openArea(context, area),
        say(context.t('demo.agentSayShowArea', { area: label })),
      ]),
    ];
  },
};

function taskReply(
  context: CommandContext,
  title: string,
  name: string | undefined,
  due: Date | undefined
): string {
  const date = due ? formatDay(due) : '';
  if (name && due) {
    return context.t('demo.agentReplyTaskForDue', { title, name, date });
  }
  if (name) return context.t('demo.agentReplyTaskFor', { title, name });
  if (due) return context.t('demo.agentReplyTaskDue', { title, date });
  return context.t('demo.agentReplyTask', { title });
}

const CREATE_TASK: AgentCommand = {
  id: 'create-task',
  titleKey: 'demo.agentCommandCreateTask',
  exampleKeys: ['demo.agentExampleCreateTask'],
  keywords: [
    [
      'leg*',
      'anleg*',
      'erstell*',
      'mach*',
      'neue*',
      'create',
      'add',
      'new',
      'make',
    ],
    ['aufgabe*', 'task*', 'todo*', 'to do'],
  ],
  params: [
    {
      name: 'title',
      labelKey: 'demo.agentParamTitle',
      kind: 'text',
      required: true,
      cues: ['namens', 'mit dem titel', 'titel', 'called', 'titled', 'named'],
    },
    {
      name: 'assignee',
      labelKey: 'demo.agentParamAssignee',
      kind: 'choice',
      source: 'people',
    },
    { name: 'due', labelKey: 'demo.agentParamDue', kind: 'date' },
  ],
  touch: true,
  reply: (params, context) =>
    taskReply(
      context,
      params.title ?? '',
      params.assignee ? context.label('people', params.assignee) : undefined,
      params.due ? parseIsoDay(params.due) : undefined
    ),
  build: (params, context) => {
    const title = params.title ?? '';
    const assignee = params.assignee
      ? findDemoPerson(params.assignee)
      : undefined;
    const due = params.due ? parseIsoDay(params.due) : undefined;

    return [
      scene('create', context.t('demo.agentCommandCreateTask'), [
        ...openArea(context, 'tasks'),
        ...createTaskSteps(context, { title, assignee, due }),
        ...openCreatedTaskSteps(context),
        say(context.t('demo.agentSayTaskCreated', { title })),
      ]),
    ];
  },
};

/** The language switch of the demo controls, opened the way a visitor would. */
function languageScene(context: CommandContext, locale: string): AgentScene {
  const { t } = context;
  const language =
    locale === 'de' ? t('demo.languageGerman') : t('demo.languageEnglish');
  const controls = context.touch
    ? [
        click(byRole('button', t('mobile.moreViews'))),
        click(byRole('button', t('demo.shellMenuItem'))),
      ]
    : [click(byRole('button', t('demo.shellTriggerLabel')))];
  const option = byRole('radio', language, {
    within: byRole('radiogroup', t('demo.panelLanguage')),
  });

  return scene('language', t('demo.agentCommandSwitchLanguage'), [
    ...controls,
    waitFor({ target: option }),
    say(t('demo.agentSayLanguage', { language })),
    // The switch reloads the page into the other world: say so afterwards.
    call(() => rememberAfterReload({ kind: 'language', locale })),
    click(option),
    pause(6000),
  ]);
}

const SWITCH_LANGUAGE: AgentCommand = {
  id: 'switch-language',
  titleKey: 'demo.agentCommandSwitchLanguage',
  exampleKeys: ['demo.agentExampleLanguage'],
  keywords: [
    ['sprache', 'language', 'deutsch', 'german', 'englisch', 'english'],
  ],
  params: [
    {
      name: 'locale',
      labelKey: 'demo.agentParamLanguage',
      kind: 'choice',
      source: 'locales',
      required: true,
    },
  ],
  touch: true,
  reply: (params, context) => {
    const language = context.label('locales', params.locale);
    return params.locale === context.locale
      ? context.t('demo.agentReplyLanguageSame', { language })
      : context.t('demo.agentReplyLanguage', { language });
  },
  build: (params, context) =>
    !params.locale || params.locale === context.locale
      ? []
      : [languageScene(context, params.locale)],
};

const SWITCH_BRAND: AgentCommand = {
  id: 'switch-brand',
  titleKey: 'demo.agentCommandSwitchBrand',
  exampleKeys: ['demo.agentExampleBrand'],
  keywords: [
    ['marke', 'marken', 'brand', 'brands', 'design', 'look', 'farbschema'],
  ],
  params: [
    {
      name: 'brand',
      labelKey: 'demo.agentParamBrand',
      kind: 'choice',
      source: 'brands',
      required: true,
    },
  ],
  touch: true,
  reply: (params, context) => {
    const brand = context.label('brands', params.brand);
    return params.brand === context.brands.activeId
      ? context.t('demo.agentReplyBrandSame', { brand })
      : context.t('demo.agentReplyBrand', { brand });
  },
  build: (params, context) => {
    if (!params.brand || params.brand === context.brands.activeId) return [];
    const brand = context.label('brands', params.brand);
    return [
      scene('brand', context.t('demo.agentCommandSwitchBrand'), [
        ...openArea(context, 'branding-studio'),
        ...applyBrandSteps(context, brand),
        say(context.t('demo.agentSayBrand', { brand })),
      ]),
    ];
  },
};

const START_CHAPTER: AgentCommand = {
  id: 'start-chapter',
  titleKey: 'demo.agentCommandStartChapter',
  exampleKeys: ['demo.agentExampleChapter', 'demo.agentExampleTour'],
  keywords: [
    ['tour', 'kapitel', 'chapter', 'rundgang', 'fuehrung', 'autopilot'],
  ],
  hints: ['start*', 'zeig*', 'show', 'run', 'play'],
  params: [
    {
      name: 'chapter',
      labelKey: 'demo.agentParamChapter',
      kind: 'choice',
      source: 'chapters',
    },
  ],
  touch: true,
  reply: (params, context) =>
    params.chapter
      ? context.t('demo.agentReplyChapter', {
          chapter: context.label('chapters', params.chapter),
        })
      : context.t('demo.agentReplyTour'),
  build: (params, context) => tourScenes(context, params.chapter),
};

export const AGENT_COMMANDS: readonly AgentCommand[] = [
  SHOW_AREA,
  CREATE_TASK,
  SWITCH_LANGUAGE,
  SWITCH_BRAND,
  START_CHAPTER,
];
