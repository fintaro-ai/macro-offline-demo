/**
 * What the agent does on request for communication: answer a customer's
 * mail, post in a channel, create an event with a guest, and ask the AI
 * assistant about a document. The commands of the chapters "e-mail",
 * "kanaele", "kalender" and "ki-assistent".
 */
import {
  type ChannelRow,
  commsTables,
} from '../../handlers/channels-calls-notifications/model';
import {
  type DemoDocumentRow,
  DOCUMENTS_TABLE,
} from '../../handlers/documents-editors/model';
import type { DemoCompanyRow } from '../../seed/world';
import type { AgentCommand, Choice, CommandGroup } from '../core/catalogue';
import { parseIsoDay } from '../core/dates';
import { moveTo, type ScriptContext, say, scene } from '../core/script';
import { byText } from '../core/target';
import { highlight, recap } from '../fx/steps';
import { openArea } from '../scripts/areas';
import {
  createEventSteps,
  type EventDraft,
  eventInGrid,
  nextWeekDay,
  showEventSteps,
} from '../scripts/calendar-steps';
import {
  type ChannelRef,
  channelNames,
  channelRow,
  openChannelSteps,
  postMessageSteps,
} from '../scripts/channel-steps';
import { replyParagraphs } from '../scripts/e-mail';
import { companyContact, dayLabel } from '../scripts/kalender';
import { findSalesChannel } from '../scripts/kanaele';
import {
  askAboutDocumentSteps,
  awaitAnswerSteps,
  minutesName,
  openDocumentSteps,
} from '../scripts/ki-assistent';
import {
  findCompanyThread,
  mailCompanyChoices,
  openThreadSteps,
  replySteps,
  showSentSteps,
} from '../scripts/mail-steps';

const TUESDAY = 2;

/** What a reply says when the request does not say it. */
function defaultAnswer(context: ScriptContext): string {
  return context.text({
    de: 'vielen Dank für Ihre Nachricht. Wir haben sie erhalten und melden uns bis Ende der Woche mit einer ausführlichen Antwort.',
    en: 'thank you for your message. We have received it and will come back to you with a full answer by the end of the week.',
  });
}

/** The first letter capitalised: a reply sentence starts the paragraph. */
function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const REPLY_TO_MAIL: AgentCommand = {
  id: 'reply-to-mail',
  titleKey: 'demo.agentCommandReplyMail',
  exampleKeys: ['demo.agentExampleReplyMail'],
  keywords: [
    [
      'antwort*',
      'antworte*',
      'antworten',
      'beantworte*',
      'beantworten',
      'reply',
      'respond',
      'answer',
    ],
    ['mail*', 'email*', 'e mail*'],
  ],
  hints: ['von', 'from', 'kunde*', 'customer*'],
  params: [
    {
      name: 'company',
      labelKey: 'demo.agentParamReplyCompany',
      kind: 'choice',
      source: 'mailCompanies',
      required: true,
    },
    {
      name: 'text',
      labelKey: 'demo.agentParamReplyText',
      kind: 'text',
      cues: ['text', 'saying'],
    },
  ],
  touch: true,
  reply: (params, context) =>
    context.t('demo.agentReplyReplyMail', {
      company: context.label('mailCompanies', params.company),
    }),
  build: (params, context) => {
    const thread = params.company
      ? findCompanyThread(context, params.company)
      : undefined;
    if (!thread) return [];
    const company = context.label('mailCompanies', params.company);
    const answer = params.text ? sentence(params.text) : defaultAnswer(context);

    return [
      scene('reply', context.t('demo.agentCommandReplyMail'), [
        ...openArea(context, 'mail'),
        ...openThreadSteps(context, thread),
        say(context.t('demo.agentSayReplyMailRead', { company })),
        ...replySteps(
          context,
          replyParagraphs(context, thread.sender, answer),
          { send: say(context.t('demo.agentMailSend')) }
        ),
        ...showSentSteps(context, thread),
        highlight(byText(thread.subject, { contains: true })),
        recap(
          context.t('demo.agentMailRecapSent', {
            name: thread.sender,
            subject: thread.subject,
          })
        ),
        say(context.t('demo.agentSayReplyMailDone', { name: thread.sender })),
      ]),
    ];
  },
};

function channels(context: ScriptContext): ChannelRow[] {
  return commsTables(context.store)
    .channels.list()
    .filter((row) => !row.deletedAt && row.channelType !== 'direct_message');
}

function channelRef(
  context: ScriptContext,
  id: string | undefined
): ChannelRef | undefined {
  const named = channels(context).find((row) => row.id === id);
  if (named) return { id: named.id, name: named.name ?? '' };
  return findSalesChannel(context);
}

const POST_IN_CHANNEL: AgentCommand = {
  id: 'post-in-channel',
  titleKey: 'demo.agentCommandPostChannel',
  exampleKeys: ['demo.agentExamplePostChannel'],
  keywords: [
    [
      'schreib*',
      'poste*',
      'post',
      'sende*',
      'schick*',
      'send',
      'write',
      'nachricht*',
      'message*',
    ],
    ['kanal*', 'channel*'],
  ],
  hints: ['in', 'im', 'to'],
  params: [
    {
      name: 'channel',
      labelKey: 'demo.agentParamPostChannel',
      kind: 'choice',
      source: 'chatChannels',
    },
    {
      name: 'text',
      labelKey: 'demo.agentParamPostText',
      kind: 'text',
      required: true,
      cues: ['text', 'saying'],
    },
  ],
  touch: false,
  reply: (params, context) =>
    context.t('demo.agentReplyPostChannel', {
      channel: channelRef(context, params.channel)?.name ?? '',
      text: params.text ?? '',
    }),
  build: (params, context) => {
    const channel = channelRef(context, params.channel);
    const text = params.text ?? '';
    if (!channel || !text) return [];

    return [
      scene('post', context.t('demo.agentCommandPostChannel'), [
        ...openChannelSteps(context, channel),
        say(context.t('demo.agentChannelsPost')),
        ...postMessageSteps(text, {
          send: say(context.t('demo.agentChannelsSend')),
        }),
        moveTo(channelRow(channel, channelNames(context)), {
          label: 'point at the channel',
        }),
        highlight(byText(text, { contains: true })),
        recap(
          context.t('demo.agentChannelsRecapPosted', { channel: channel.name })
        ),
        say(context.t('demo.agentSayPostChannel', { channel: channel.name })),
      ]),
    ];
  },
};

/** The day the request named, else Tuesday of next week. */
function eventDay(context: ScriptContext, date: string | undefined): Date {
  return (
    (date ? parseIsoDay(date) : undefined) ??
    nextWeekDay(context.now(), TUESDAY)
  );
}

/** The default title of an event: a meeting with the company. */
function eventTitle(
  context: ScriptContext,
  company: DemoCompanyRow | undefined,
  named: string | undefined
): string {
  if (named) return sentence(named);
  const name = company?.name.split(' ')[0] ?? '';
  return name
    ? context.text({ de: `Besprechung ${name}`, en: `Meeting ${name}` })
    : context.text({ de: 'Besprechung', en: 'Meeting' });
}

const CREATE_EVENT: AgentCommand = {
  id: 'create-event',
  titleKey: 'demo.agentCommandCreateEvent',
  exampleKeys: ['demo.agentExampleCreateEvent'],
  keywords: [
    [
      'leg*',
      'anleg*',
      'erstell*',
      'plane*',
      'vereinbare*',
      'buch*',
      'neue*',
      'neuen',
      'create',
      'add',
      'new',
      'schedule',
      'book',
      'set up',
    ],
    ['termin*', 'event*', 'meeting*', 'besprechung*', 'appointment*'],
  ],
  hints: ['kalender', 'calendar', 'einlad*', 'invite*', 'gast', 'guest'],
  params: [
    {
      name: 'guest',
      labelKey: 'demo.agentParamEventGuest',
      kind: 'choice',
      source: 'mailCompanies',
    },
    { name: 'date', labelKey: 'demo.agentParamEventDate', kind: 'date' },
    {
      name: 'title',
      labelKey: 'demo.agentParamEventTitle',
      kind: 'text',
      cues: ['namens', 'titel', 'called', 'titled', 'named'],
    },
  ],
  touch: false,
  reply: (params, context) => {
    return context.t('demo.agentReplyCreateEvent', {
      day: dayLabel(context, eventDay(context, params.date)),
    });
  },
  build: (params, context) => {
    const company = params.guest
      ? context.store
          .table<DemoCompanyRow>('companies')
          .list()
          .find((row) => row.id === params.guest)
      : undefined;
    const contact = company && companyContact(context, company);
    const draft: EventDraft = {
      title: eventTitle(context, company, params.title),
      day: eventDay(context, params.date),
      start: '10:00',
      end: '11:00',
      guest: contact?.email,
    };
    const day = dayLabel(context, draft.day);

    return [
      scene('create', context.t('demo.agentCommandCreateEvent'), [
        ...openArea(context, 'calendar'),
        ...createEventSteps(context, draft, {
          guest: contact
            ? say(context.t('demo.agentCalendarGuest', { name: contact.name }))
            : undefined,
          create: say(context.t('demo.agentCalendarCreate')),
        }),
        ...showEventSteps(context, draft),
        highlight(eventInGrid(draft.title)),
        recap(
          context.t('demo.agentCalendarRecap', { title: draft.title, day })
        ),
        say(context.t('demo.agentSayCreateEvent', { day })),
      ]),
    ];
  },
};

/** The written documents of Drive, by what they are called. */
function documents(context: ScriptContext): DemoDocumentRow[] {
  return context.store
    .table<DemoDocumentRow>(DOCUMENTS_TABLE)
    .list((row) => row.fileType === 'md' && !row.subType && !row.deletedAt);
}

function documentChoices(context: ScriptContext): Choice[] {
  const minutes = minutesName(context);
  return documents(context).map((row) => {
    const [short = row.name] = row.name.split(/ – | - | \(/);
    const names = [row.name, short];
    if (row.name === minutes) names.push('protokoll*', 'minutes', 'jour fixe');
    return { id: row.id, label: row.name, names };
  });
}

const ASK_AI: AgentCommand = {
  id: 'ask-ai',
  titleKey: 'demo.agentCommandAskAi',
  exampleKeys: ['demo.agentExampleAskAi'],
  keywords: [
    [
      'frag*',
      'frage*',
      'ask',
      'fass*',
      'zusammenfass*',
      'summar*',
      'lass*',
      'let',
    ],
    ['ki', 'assistent*', 'assistant*', 'ai', 'kira', 'protokoll*', 'minutes'],
  ],
  hints: ['dokument*', 'document*', 'zusammen*', 'summar*'],
  params: [
    {
      name: 'document',
      labelKey: 'demo.agentParamAiDocument',
      kind: 'choice',
      source: 'aiDocuments',
    },
    {
      name: 'question',
      labelKey: 'demo.agentParamAiQuestion',
      kind: 'text',
      cues: ['frage', 'question'],
    },
  ],
  touch: false,
  reply: (params, context) =>
    context.t('demo.agentReplyAskAi', {
      name: documentName(context, params.document),
    }),
  build: (params, context) => {
    const name = documentName(context, params.document);
    const question =
      params.question ??
      context.text({
        de: 'Fasse das Dokument in drei Sätzen zusammen.',
        en: 'Summarise the document in three sentences.',
      });

    return [
      scene('ask', context.t('demo.agentCommandAskAi'), [
        ...openDocumentSteps(context, name),
        ...askAboutDocumentSteps(context, question, {
          ask: say(context.t('demo.agentAiAsk')),
          send: say(context.t('demo.agentAiSend')),
        }),
        say(context.t('demo.agentAiStreaming')),
        ...awaitAnswerSteps(),
        highlight(byText(/^(Quelle|Source):/, { contains: true })),
        say(context.t('demo.agentSayAskAi')),
      ]),
    ];
  },
};

/** The document the request named, else the Jour-fixe minutes. */
function documentName(context: ScriptContext, id: string | undefined): string {
  return (
    documents(context).find((row) => row.id === id)?.name ??
    minutesName(context)
  );
}

export const KOMMUNIKATION_COMMANDS: CommandGroup = {
  commands: [REPLY_TO_MAIL, POST_IN_CHANNEL, CREATE_EVENT, ASK_AI],
  sources: {
    // The customers that wrote, named by their whole name or one word of it.
    mailCompanies: mailCompanyChoices,
    chatChannels: (context) =>
      channels(context).map((row) => ({
        id: row.id,
        label: `#${row.name ?? ''}`,
        names: [row.name ?? ''],
      })),
    aiDocuments: documentChoices,
  },
};
