/**
 * Chapter "Benachrichtigungen": the inbox, a notification opened beside the
 * list, one marked as done and a channel muted. The pattern for chapters
 * that act on whatever is on top of a list.
 */
import type { ChannelRow } from '../../handlers/channels-calls-notifications/model';
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  assert,
  call,
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byData, byRole } from '../core/target';
import { recap } from '../fx/steps';
import { openArea } from './areas';

/** The newest notification: the first row of the inbox. */
const FIRST_ROW = byData('notification-row', undefined, { nth: 0 });

/** The channel's own menu; its name is not translated in the app. */
const CHANNEL_ACTIONS = byRole('button', 'Channel actions');

/** The channel a team mutes first: small talk, nothing that needs an answer. */
const QUIET_CHANNEL = /^(kaffeeküche|coffee-corner)$/;

function quietChannel(context: ScriptContext): string | undefined {
  return context.store
    .table<ChannelRow>('comms_channels')
    .list()
    .map((channel) => channel.name ?? '')
    .find((name) => QUIET_CHANNEL.test(name));
}

/** A regular expression source that matches `text` literally. */
function literal(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Mutes the channel on screen from its menu. A channel an earlier run muted
 * offers "Unmute" there instead: it is left muted.
 */
function muteSteps(context: ScriptContext): AgentStep[] {
  const { t } = context;
  const mute = byRole('menuitem', t('channelSections.mute'));
  const unmute = byRole('menuitem', t('channelSections.unmute'), {
    contains: true,
  });
  const forever = byData('mute-option', 'mute');

  return [
    click(CHANNEL_ACTIONS, { label: 'open the channel menu' }),
    call(
      async (screen) => {
        await screen.perform(
          waitFor({ target: byRole('menu'), timeoutMs: 5000 })
        );
        if (!screen.find(mute) && screen.find(unmute)) {
          await screen.perform(moveTo(unmute));
          return;
        }
        await screen.perform(click(mute, { label: 'open Mute' }));
        await screen.perform(click(forever, { label: 'until I turn it off' }));
      },
      { label: 'mute the channel' }
    ),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const channel = quietChannel(context);
  const done = byRole('button', t('notificationsInbox.markDone'), {
    within: FIRST_ROW,
  });
  const undo = byRole('button', t('notificationsInbox.undo'), {
    within: byData('macro-toast'),
  });

  return [
    scene('open', t('demo.agentNotifySceneOpen'), [
      say(t('demo.agentNotifyIntro')),
      ...openArea(context, 'notifications'),
      moveTo(FIRST_ROW),
      say(t('demo.agentNotifyList')),
    ]),
    scene('read', t('demo.agentNotifySceneRead'), [
      ...openArea(context, 'notifications'),
      click(FIRST_ROW, { label: 'open the newest notification' }),
      waitFor({ idle: true }),
      say(t('demo.agentNotifyRead')),
    ]),
    scene('done', t('demo.agentNotifySceneDone'), [
      ...openArea(context, 'notifications'),
      say(t('demo.agentNotifyDone')),
      // The check mark shows on the row the cursor is on.
      moveTo(FIRST_ROW),
      click(done, { label: 'mark it as done' }),
      assert({ target: undo, message: 'the notice with Undo' }),
      recap(t('demo.agentNotifyRecapDone')),
      say(t('demo.agentNotifyCleared')),
    ]),
    ...(channel
      ? [
          scene('mute', t('demo.agentNotifySceneMute'), [
            ...openArea(context, 'channels'),
            say(t('demo.agentNotifyMute', { channel })),
            click(
              byRole('treeitem', new RegExp(`^${literal(channel)}`), {
                nth: 0,
              }),
              { label: `open #${channel}` }
            ),
            waitFor({ route: /^\/channels\/.+/, idle: true }),
            ...muteSteps(context),
            recap(t('demo.agentNotifyRecapMuted', { channel })),
            say(t('demo.agentNotifyMuted')),
          ]),
        ]
      : []),
  ];
}

export const NOTIFICATIONS_CHAPTER: AgentChapter = {
  id: 'benachrichtigungen',
  titleKey: 'demo.agentChapterNotifyTitle',
  summaryKey: 'demo.agentChapterNotifySummary',
  touch: false,
  names: ['benachrichtigungen', 'notifications', 'stummschalten', 'mute'],
  build,
};
