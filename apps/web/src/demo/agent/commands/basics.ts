/**
 * The commands every demo has: show an area, create a task, switch the
 * language or the brand, start a chapter of the tour. The reference for the
 * other groups of the catalogue (`commands/index.ts`).
 */
import { formatLocale } from '@app/lib/i18n';
import { findDemoPerson } from '../../seed/world';
import { demoLocaleFor } from '../../store/types';
import type {
  AgentCommand,
  CommandContext,
  CommandGroup,
} from '../core/catalogue';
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
import {
  desktopDemoControlsSteps,
  panelLanguageTarget,
  phoneLanguageTabSteps,
} from '../scripts/einstellungen';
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
  hints: 'demoAgentCommands.showAreaHints',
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
    'demoAgentCommands.createTaskVerbs',
    'demoAgentCommands.createTaskNouns',
  ],
  params: [
    {
      name: 'title',
      labelKey: 'demo.agentParamTitle',
      kind: 'text',
      required: true,
      cues: 'demoAgentCommands.titleCues',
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

/**
 * The language menu of the demo controls, opened the way a visitor would.
 * A language with the other world (German or English content) reloads the
 * page, and the agent says so after the reload; any other switches in place.
 */
function languageScene(context: CommandContext, language: string): AgentScene {
  const { t } = context;
  const name = context.label('locales', language);
  const reloads = demoLocaleFor(language) !== context.locale;
  const menu = byRole('button', undefined, {
    within: panelLanguageTarget(context),
  });
  const controls = context.touch
    ? [
        click(byRole('button', t('mobile.moreViews'))),
        click(byRole('button', t('demo.shellMenuItem'))),
        ...phoneLanguageTabSteps(context),
      ]
    : desktopDemoControlsSteps(context, (screen) => !screen.find(menu));
  const option = byRole('option', name);

  return scene('language', t('demo.agentCommandSwitchLanguage'), [
    ...controls,
    waitFor({ target: menu }),
    say(t('demo.agentSayLanguage', { language: name })),
    click(menu, { label: 'open the language menu' }),
    waitFor({ target: option }),
    ...(reloads
      ? [
          call(() =>
            rememberAfterReload({ kind: 'language', locale: language })
          ),
          click(option),
          pause(6000),
        ]
      : [
          click(option),
          pause(1500),
          // Read when it is said, so the words are in the new language.
          call(
            (screen) =>
              screen.perform(
                say(t('demo.agentSayLanguageDone', { language: name }))
              ),
            { label: 'say the language is switched' }
          ),
        ]),
  ]);
}

const SWITCH_LANGUAGE: AgentCommand = {
  id: 'switch-language',
  titleKey: 'demo.agentCommandSwitchLanguage',
  exampleKeys: ['demo.agentExampleLanguage'],
  keywords: [
    { phrases: 'demoAgentCommands.switchLanguageTopic', orChoices: 'locales' },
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
    return params.locale === context.language
      ? context.t('demo.agentReplyLanguageSame', { language })
      : context.t('demo.agentReplyLanguage', { language });
  },
  build: (params, context) =>
    !params.locale || params.locale === context.language
      ? []
      : [languageScene(context, params.locale)],
};

const SWITCH_BRAND: AgentCommand = {
  id: 'switch-brand',
  titleKey: 'demo.agentCommandSwitchBrand',
  exampleKeys: ['demo.agentExampleBrand'],
  keywords: ['demoAgentCommands.switchBrandTopic'],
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
  keywords: ['demoAgentCommands.startChapterTopic'],
  hints: 'demoAgentCommands.startChapterHints',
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

export const BASIC_COMMANDS: CommandGroup = {
  commands: [
    SHOW_AREA,
    CREATE_TASK,
    SWITCH_LANGUAGE,
    SWITCH_BRAND,
    START_CHAPTER,
  ],
};
