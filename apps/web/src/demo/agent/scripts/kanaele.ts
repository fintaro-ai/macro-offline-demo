/**
 * Chapter "Kanäle": the sales channel, a message posted, a reaction, and an
 * answer in a thread. The reference for chapters that talk to colleagues.
 */
import { commsTables } from '../../handlers/channels-calls-notifications/model';
import {
  type AgentChapter,
  type AgentScene,
  moveTo,
  type ScriptContext,
  say,
  scene,
} from '../core/script';
import { byText } from '../core/target';
import { highlight, recap } from '../fx/steps';
import { openArea } from './areas';
import {
  type ChannelRef,
  channelNames,
  channelRow,
  openChannelSteps,
  postMessageSteps,
  reactSteps,
  threadReplySteps,
} from './channel-steps';

/** The channel's name in both worlds: "vertrieb", "sales". */
const SALES_CHANNEL = /^(vertrieb|sales)$/i;

/** The sales channel of the world, as the sidebar lists it. */
export function findSalesChannel(
  context: ScriptContext
): ChannelRef | undefined {
  const channel = commsTables(context.store)
    .channels.list()
    .find(
      (row) =>
        !row.deletedAt &&
        row.channelType !== 'direct_message' &&
        SALES_CHANNEL.test(row.name ?? '')
    );
  return channel && { id: channel.id, name: channel.name ?? '' };
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const channel = findSalesChannel(context);
  if (!channel) return [];

  // The message that asks Lena for a decision, and the one with a thread.
  const question = byText(
    context.locale === 'de'
      ? /dedizierten Ansprechpartner/
      : /dedicated contact for the first three months/,
    { contains: true }
  );
  const threadRoot = byText(
    context.locale === 'de'
      ? /Video-Demo des Flottenmoduls/
      : /video demo of the fleet module/,
    { contains: true }
  );
  const answer = context.text({
    de: 'Ja, gerne: Sag Donautal für die ersten drei Monate eine feste Ansprechperson zu.',
    en: 'Yes, please: promise Donautal a named contact for the first three months.',
  });
  const threadAnswer = context.text({
    de: 'Danke euch beiden, dann bleibt es bei Dienstag um 10:00 Uhr.',
    en: 'Thanks, you two, so it stays at Tuesday 10:00.',
  });

  return [
    scene('open', t('demo.agentChannelsSceneOpen'), [
      say(t('demo.agentChannelsIntro')),
      ...openArea(context, 'channels'),
      moveTo(channelRow(channel, channelNames(context))),
      say(t('demo.agentChannelsList', { channel: channel.name })),
    ]),
    scene('read', t('demo.agentChannelsSceneRead'), [
      ...openChannelSteps(context, channel),
      moveTo(question, { label: 'the open question' }),
      say(t('demo.agentChannelsQuestion')),
    ]),
    scene('post', t('demo.agentChannelsScenePost'), [
      ...openChannelSteps(context, channel),
      say(t('demo.agentChannelsPost')),
      ...postMessageSteps(answer, {
        send: say(t('demo.agentChannelsSend')),
      }),
      highlight(byText(answer, { contains: true })),
      recap(t('demo.agentChannelsRecapPosted', { channel: channel.name })),
      say(t('demo.agentChannelsPosted')),
    ]),
    scene('react', t('demo.agentChannelsSceneReact'), [
      ...openChannelSteps(context, channel),
      ...reactSteps(question, '👍', {
        react: say(t('demo.agentChannelsReact')),
      }),
      recap(t('demo.agentChannelsRecapReacted')),
      say(t('demo.agentChannelsReacted')),
    ]),
    scene('thread', t('demo.agentChannelsSceneThread'), [
      ...openChannelSteps(context, channel),
      say(t('demo.agentChannelsThread')),
      ...threadReplySteps(threadRoot, threadAnswer, {
        write: say(t('demo.agentChannelsThreadReply')),
      }),
      highlight(byText(threadAnswer, { contains: true })),
      recap(t('demo.agentChannelsRecapThread')),
      say(t('demo.agentChannelsThreadDone')),
    ]),
  ];
}

export const CHANNELS_CHAPTER: AgentChapter = {
  id: 'kanaele',
  titleKey: 'demo.agentChapterChannelsTitle',
  summaryKey: 'demo.agentChapterChannelsSummary',
  touch: false,
  names: ['kanaele*', 'kanal', 'channels', 'channel', 'chat*'],
  build,
};
