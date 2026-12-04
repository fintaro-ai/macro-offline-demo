/**
 * What the agent does on request with agents, routines, sharing and
 * notifications: the commands of the chapters "agenten", "routinen",
 * "team-und-freigaben" and "benachrichtigungen".
 */

import { catalogEntries } from '../../handlers/ai-agents-routines-search/routines/catalog';
import type { ChannelRow } from '../../handlers/channels-calls-notifications/model';
import type { AgentCommand, Choice, CommandGroup } from '../core/catalogue';
import {
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byData, byRole } from '../core/target';
import { highlight } from '../fx/steps';
import {
  newConversationSteps,
  openAgentsSteps,
  sendRequestSteps,
} from '../scripts/agent-request-steps';
import { openArea } from '../scripts/areas';
import {
  addRecordSteps,
  databaseChoices,
  openDatabaseSteps,
  recordRow,
  showViewSteps,
} from '../scripts/database-steps';
import {
  createRoutineSteps,
  openRoutines,
  ROUTINE_TRIGGER,
} from '../scripts/routine-steps';
import {
  openDocumentSteps,
  shareableDocuments,
  shareWithChannelSteps,
} from '../scripts/share-steps';

/** The channel a document goes to when the request names none. */
const DEFAULT_CHANNEL = /^(vertrieb|sales)$/;

const START_AGENT_REQUEST: AgentCommand = {
  id: 'start-agent-request',
  titleKey: 'demo.agentCommandAgentRequest',
  exampleKeys: ['demo.agentExampleAgentRequest'],
  keywords: [
    ['agent*', 'vertriebsassistent*', 'sales assistant'],
    ['anfrage*', 'auftrag*', 'beauftrag*', 'request*'],
  ],
  hints: ['start*', 'stell*', 'send*'],
  params: [
    {
      name: 'text',
      labelKey: 'demo.agentParamAgentRequest',
      kind: 'text',
      required: true,
      cues: ['anfrage', 'request'],
    },
  ],
  touch: false,
  reply: (params, context) =>
    context.t('demo.agentReplyAgentRequest', { text: params.text ?? '' }),
  build: (params, context) => [
    scene('ask', context.t('demo.agentCommandAgentRequest'), [
      ...openAgentsSteps(context),
      ...newConversationSteps(context),
      ...sendRequestSteps(context, params.text ?? ''),
      say(context.t('demo.agentSayAgentRequest')),
    ]),
  ],
};

const CREATE_ROUTINE: AgentCommand = {
  id: 'create-routine',
  titleKey: 'demo.agentCommandCreateRoutine',
  exampleKeys: ['demo.agentExampleCreateRoutine'],
  keywords: [
    [
      'leg*',
      'anleg*',
      'erstell*',
      'richte*',
      'neue*',
      'create',
      'add',
      'new',
      'set up',
      'make',
    ],
    ['routine*', 'automatisierung*', 'automation*'],
  ],
  hints: ['vorlage', 'template'],
  params: [
    {
      name: 'template',
      labelKey: 'demo.agentParamRoutineTemplate',
      kind: 'choice',
      source: 'routineTemplates',
      required: true,
    },
  ],
  touch: false,
  reply: (params, context) =>
    context.t('demo.agentReplyCreateRoutine', {
      template: context.label('routineTemplates', params.template),
    }),
  build: (params, context) => {
    const template = context.label('routineTemplates', params.template);
    return [
      scene('create', context.t('demo.agentCommandCreateRoutine'), [
        ...openRoutines(context),
        ...createRoutineSteps(context, { template }),
        moveTo(ROUTINE_TRIGGER),
        say(context.t('demo.agentSayRoutineCreated', { template })),
      ]),
    ];
  },
};

const SHARE_DOCUMENT: AgentCommand = {
  id: 'share-document',
  titleKey: 'demo.agentCommandShareDocument',
  exampleKeys: ['demo.agentExampleShareDocument'],
  keywords: [['teile*', 'teil', 'freigeb*', 'freigabe*', 'share']],
  hints: ['dokument*', 'document*', 'kanal', 'channel'],
  params: [
    {
      name: 'document',
      labelKey: 'demo.agentParamShareDocument',
      kind: 'choice',
      source: 'shareDocuments',
      required: true,
    },
    {
      name: 'channel',
      labelKey: 'demo.agentParamShareChannel',
      kind: 'choice',
      source: 'shareChannels',
    },
  ],
  touch: false,
  reply: (params, context) =>
    context.t('demo.agentReplyShareDocument', {
      document: context.label('shareDocuments', params.document),
      channel: shareChannel(params.channel, context),
    }),
  build: (params, context) => {
    const document = shareableDocuments(context).find(
      (row) => row.id === params.document
    );
    const channel = shareChannel(params.channel, context);
    if (!document || !channel) return [];

    return [
      scene('share', context.t('demo.agentCommandShareDocument'), [
        ...openDocumentSteps(document),
        ...shareWithChannelSteps(channel),
        say(context.t('demo.agentSayShared', { channel })),
      ]),
    ];
  },
};

const ADD_DATABASE_ROW: AgentCommand = {
  id: 'add-database-row',
  titleKey: 'demo.agentCommandAddDatabaseRow',
  exampleKeys: ['demo.agentExampleAddDatabaseRow'],
  keywords: [
    [
      'fueg*',
      'leg*',
      'anleg*',
      'erstell*',
      'neue*',
      'trag*',
      'add',
      'create',
      'new',
      'insert',
    ],
    ['zeile*', 'datensatz*', 'datensaetze*', 'row*', 'record*'],
  ],
  hints: ['datenbank*', 'database*', 'tabelle*'],
  params: [
    {
      name: 'database',
      labelKey: 'demo.agentParamDatabase',
      kind: 'choice',
      source: 'databases',
    },
    {
      name: 'name',
      labelKey: 'demo.agentParamDatabaseRow',
      kind: 'text',
      required: true,
      cues: ['namens', 'named', 'name'],
    },
  ],
  touch: false,
  reply: (params, context) =>
    context.t('demo.agentReplyAddDatabaseRow', {
      name: params.name ?? '',
      database: context.label(
        'databases',
        params.database ?? firstDatabase(context)
      ),
    }),
  build: (params, context) => {
    const choices = databaseChoices(context);
    const database =
      choices.find((entry) => entry.id === params.database) ?? choices[0];
    const name = params.name ?? '';
    if (!database || !name) return [];
    const row = recordRow(name);

    return [
      scene('row', context.t('demo.agentCommandAddDatabaseRow'), [
        ...openDatabaseSteps(context, database),
        ...showViewSteps('All records'),
        ...addRecordSteps(name),
        moveTo(row),
        highlight(row),
        say(
          context.t('demo.agentSayAddDatabaseRow', {
            name,
            database: database.name,
          })
        ),
      ]),
    ];
  },
};

function firstDatabase(context: ScriptContext): string {
  return databaseChoices(context)[0]?.id ?? '';
}

/** The inbox's switch between everything and what is unread. */
const SHOW_NOTIFICATIONS: AgentCommand = {
  id: 'show-notifications',
  titleKey: 'demo.agentCommandShowNotifications',
  exampleKeys: ['demo.agentExampleShowNotifications'],
  keywords: [
    [
      'benachrichtigung*',
      'notification*',
      'neuigkeiten',
      'was ist neu',
      'what s new',
      'whats new',
    ],
  ],
  hints: ['zeig*', 'show', 'ungelesen*', 'unread', 'verpasst', 'missed'],
  params: [],
  touch: false,
  reply: (_params, context) => context.t('demo.agentReplyShowNotifications'),
  build: (_params, context) => {
    const unread = byRole(
      'radio',
      context.t('notificationsInbox.statusUnread'),
      {
        within: byRole('radiogroup', context.t('notificationsInbox.status')),
      }
    );
    return [
      scene('show', context.t('demo.agentCommandShowNotifications'), [
        ...openArea(context, 'notifications'),
        click(unread, { label: 'show what is unread' }),
        waitFor({ idle: true }),
        moveTo(byData('notification-row', undefined, { nth: 0 })),
        say(context.t('demo.agentSayNotifications')),
      ]),
    ];
  },
};

function channelNames(context: ScriptContext): string[] {
  return context.store
    .table<ChannelRow>('comms_channels')
    .list()
    .flatMap((channel) => (channel.name ? [channel.name] : []));
}

/** The channel the request named, or the sales channel of either world. */
function shareChannel(
  named: string | undefined,
  context: ScriptContext
): string {
  const names = channelNames(context);
  return (
    names.find((name) => name === named) ??
    names.find((name) => DEFAULT_CHANNEL.test(name)) ??
    ''
  );
}

/** A document by its whole name, or by what stands before a dash or bracket. */
function documentChoices(context: ScriptContext): Choice[] {
  return shareableDocuments(context).map((row) => {
    const [short = row.name] = row.name.split(/ – | - | \(/);
    return { id: row.id, label: row.name, names: [row.name, short] };
  });
}

export const PLATTFORM_COMMANDS: CommandGroup = {
  commands: [
    START_AGENT_REQUEST,
    CREATE_ROUTINE,
    SHARE_DOCUMENT,
    SHOW_NOTIFICATIONS,
    ADD_DATABASE_ROW,
  ],
  sources: {
    // The templates of "New routine", by the title the visitor's world shows.
    routineTemplates: (context) =>
      catalogEntries(context.locale).map((entry) => ({
        id: entry.key,
        label: entry.title,
        names: [entry.title],
      })),
    databases: (context) =>
      databaseChoices(context).map((entry) => ({
        id: entry.id,
        label: entry.name,
        names: [entry.name],
      })),
    shareDocuments: documentChoices,
    shareChannels: (context) =>
      channelNames(context).map((name) => ({
        id: name,
        label: `#${name}`,
        names: [name],
      })),
  },
};
