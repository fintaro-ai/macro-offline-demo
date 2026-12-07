/**
 * Chapter "Team & Freigaben": the members and their roles in Settings, then
 * a document shared with the sales channel. The pattern for chapters that
 * read a settings page and act elsewhere.
 */
import {
  type ChannelRow,
  commsTables,
} from '../../handlers/channels-calls-notifications/model';
import { findDemoPerson } from '../../seed/world';
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  call,
  click,
  explainSteps,
  moveTo,
  navigate,
  press,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byData, byRole, byText } from '../core/target';
import { recap } from '../fx/steps';
import { type ChannelRef, openChannelSteps } from './channel-steps';
import { replayOf } from './replay';
import {
  openDocumentSteps,
  shareableDocuments,
  shareWithChannelSteps,
} from './share-steps';

const MEMBERS_ROUTE = '/settings/team-members';

/** A member whose role the chapter looks at; never changed. */
const MEMBER_EMAIL = 'anna.steiner@alpenblick.example';

/** The channel the offer is shared with, as either world names it. */
const SALES_CHANNEL = /^(vertrieb|sales)$/;

/** The offer the sales team works on, as either world names it. */
const OFFER = /^(Angebot|Proposal) Donautal Logistik – /;

function salesChannel(context: ScriptContext): ChannelRef | undefined {
  const channel = context.store
    .table<ChannelRow>('comms_channels')
    .list()
    .find((entry) => !entry.deletedAt && SALES_CHANNEL.test(entry.name ?? ''));
  return channel && { id: channel.id, name: channel.name ?? '' };
}

/** The channel's newest message that carries the document, if there is one. */
export function sharedMessageId(
  context: ScriptContext,
  channelId: string,
  documentId: string
): string | undefined {
  return commsTables(context.store)
    .messages.list()
    .filter(
      (message) =>
        message.parentId === channelId &&
        !message.deletedAt &&
        message.attachments.some((entry) => entry.entity_id === documentId)
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.id;
}

/** Opens Settings from the sidebar and its Members page. */
function openMembers(context: ScriptContext): AgentStep[] {
  const settings = byData('sidebar-next-item', 'settings');
  const members = byRole('button', context.t('settingsNav.tabTeamMembers'));

  return [
    call(
      async (screen) => {
        if (screen.route() === MEMBERS_ROUTE) return;
        if (!screen.route().startsWith('/settings')) {
          if (!screen.find(settings)) {
            return screen.perform(navigate(MEMBERS_ROUTE));
          }
          await screen.perform(click(settings, { label: 'open Settings' }));
          await screen.perform(waitFor({ route: '/settings', idle: true }));
        }
        await screen.perform(click(members, { label: 'open Members' }));
      },
      { label: 'open Settings, Members', timeoutMs: 45_000 }
    ),
    waitFor({ route: MEMBERS_ROUTE, idle: true }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const member = findDemoPerson(MEMBER_EMAIL);
  const channelRow = salesChannel(context);
  const channel =
    channelRow?.name ?? context.text({ de: 'vertrieb', en: 'sales' });
  const offer = shareableDocuments(context).find((row) => OFFER.test(row.name));
  const memberMenu = byRole(
    'button',
    t('teamMembers.settingsFor', { name: member?.name ?? '' })
  );
  const adminRole = byRole('menuitemradio', t('teamMembers.admin'));

  return [
    scene('members', t('demo.agentTeamSceneMembers'), [
      say(t('demo.agentTeamIntro')),
      ...openMembers(context),
      moveTo(byText(member?.email ?? MEMBER_EMAIL, { contains: true })),
      say(t('demo.agentTeamMembers')),
    ]),
    scene('roles', t('demo.agentTeamSceneRoles'), [
      ...openMembers(context),
      click(memberMenu, { label: 'open the member menu' }),
      moveTo(adminRole),
      say(t('demo.agentTeamRoles', { name: member?.firstName ?? '' })),
      // Looked at, not changed: the menu closes without a choice.
      press('Escape'),
      waitFor({ gone: adminRole }),
    ]),
    // A visitor may have deleted the offer: the chapter then ends on the roles.
    ...(offer ? [shareScene(context, offer, channel, channelRow)] : []),
  ];
}

/**
 * Shares the offer with the channel. A replay shares nothing twice: it
 * shows the message with the document that the earlier run left there.
 */
function shareScene(
  context: ScriptContext,
  offer: { id: string; name: string },
  channel: string,
  channelRow: ChannelRef | undefined
): AgentScene {
  const { t } = context;
  const earlier = (reader: ScriptContext) =>
    channelRow && sharedMessageId(reader, channelRow.id, offer.id);
  const replay = replayOf((screen) => earlier(screen) !== undefined);
  // The document's name also stands in the sidebar: the message is meant.
  const message = () =>
    byText(offer.name, {
      contains: true,
      within: byData('message-id', earlier(context) ?? ''),
    });

  return scene('share', t('demo.agentTeamSceneShare'), [
    say(t('demo.agentTeamShareIntro')),
    replay.look,
    ...replay.first([
      ...openDocumentSteps(offer),
      ...explainSteps(
        shareWithChannelSteps(channel, {
          recipient: say(t('demo.agentTeamShareRecipient', { channel })),
          share: say(t('demo.agentTeamShareSend')),
        }),
        {
          'open Share': t('demo.agentCalloutShareOpen'),
          share: t('demo.agentCalloutShareSend'),
        }
      ),
      recap(t('demo.agentTeamRecapShared', { channel })),
    ]),
    ...replay.again([
      ...(channelRow ? openChannelSteps(context, channelRow) : []),
      moveTo(message, {
        label: 'point at the shared document',
        onFail: 'skip',
      }),
      say(t('demo.agentTeamShareAgain', { channel })),
      recap(t('demo.agentReplayRecap', { item: `#${channel}` })),
    ]),
    say(t('demo.agentTeamDone')),
  ]);
}

export const TEAM_CHAPTER: AgentChapter = {
  id: 'team-und-freigaben',
  titleKey: 'demo.agentChapterTeamTitle',
  summaryKey: 'demo.agentChapterTeamSummary',
  touch: false,
  names: [
    'team und freigaben',
    'team and sharing',
    'freigabe*',
    'sharing',
    'mitglieder',
    'members',
    'rollen',
    'roles',
  ],
  build,
};
