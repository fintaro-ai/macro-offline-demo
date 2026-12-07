/**
 * Chapter "Agent mit Bildschirm": hires an agent teammate with its own
 * computer (Team → Members, Invite Agent, the price before Add), opens its
 * Screen from the DM, takes over and types on its desktop, and hands back
 * with a note the agent answers in the DM. Desktop only: the stage's
 * keyboard needs a hardware keyboard.
 */

import { desktopSnapshot } from '../../handlers/ai-agents-routines-search/agents/screen-registry';
import {
  harnessesTable,
  teamAgentsTable,
} from '../../handlers/auth/computers-model';
import { directMessageChannelId } from '../../handlers/channels-calls-notifications/channels';
import { viewerId } from '../../handlers/channels-calls-notifications/model';
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  assert,
  type CallContext,
  call,
  click,
  moveTo,
  navigate,
  type ScriptContext,
  say,
  scene,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, byText } from '../core/target';
import { recap } from '../fx/steps';
import { replayOf } from './replay';

/** The agent this chapter hires; the same fictional name in both worlds. */
const AGENT_NAME = 'Lotta';
const MEMBERS_ROUTE = '/settings/team-members';
/** Members' button; English in every interface language, as in the app. */
const INVITE_AGENT = byRole('button', 'Invite Agent');

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A translated message with a placeholder, as a pattern for any value. */
function pattern(
  context: ScriptContext,
  key: Parameters<ScriptContext['t']>[0],
  param: string
): RegExp {
  const marker = '\u0000';
  const [before = '', after = ''] = context
    .t(key, { [param]: marker })
    .split(marker);
  return new RegExp(`^${escapeRegExp(before)}.+${escapeRegExp(after)}$`);
}

/** The hired agent's user id, once an earlier run or this one hired it. */
function hiredAgent(screen: Pick<CallContext, 'store'>): string | undefined {
  return teamAgentsTable(screen.store)
    .list((row) => !row.removed && row.agent.name === AGENT_NAME)
    .at(0)?.agent.userId;
}

/**
 * The note field on the hired agent's own desktop. Read by harness, because
 * another agent's screen (the seeded teammate's) can be open too.
 */
export function typedNote(
  screen: Pick<CallContext, 'store'>
): string | undefined {
  const agent = hiredAgent(screen);
  const harness = agent
    ? harnessesTable(screen.store)
        .list((row) => row.team_agent_user_id === agent)
        .at(0)
    : undefined;
  return harness ? desktopSnapshot(harness.id)?.fields.note : undefined;
}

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

/** Opens the DM with the hired agent, unless it is already open. */
function openAgentDm(): AgentStep[] {
  return [
    call(
      async (screen) => {
        if (screen.route().startsWith('/channel/')) return;
        const agent = hiredAgent(screen);
        const channel = agent
          ? directMessageChannelId(screen.store, viewerId(screen.store), agent)
          : null;
        if (channel) await screen.perform(navigate(`/channel/${channel}`));
      },
      { label: 'open the conversation with the agent' }
    ),
    waitFor({ route: /^\/channel\//, idle: true }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const name = AGENT_NAME;
  const nameField = byRole('textbox', t('teamAgents.nameIt'));
  const charge = byText(pattern(context, 'teamAgents.chargeAdded', 'price'));
  const add = byRole(
    'button',
    pattern(context, 'teamAgents.addPriced', 'price')
  );
  const screenButton = byRole('button', t('agentScreen.screen'));
  const live = byText(t('agentScreen.statusLive'));
  const driving = byText(t('agentScreen.youAreDriving'));
  const takeOver = byRole('button', t('agentScreen.takeOver'));
  const handBack = byRole('button', t('agentScreen.handBack'), { nth: 0 });
  const dialog = byRole('dialog', t('agentScreen.handBackTitle', { name }));
  const confirm = byRole('button', t('agentScreen.handBack'), {
    within: dialog,
  });
  const noteField = byRole('textbox', t('agentScreen.handBackNotePlaceholder'));
  const stage = byRole('img', t('agentScreen.desktopTitle', { name }));
  const desktopText = context.text({
    de: 'Bitte bis Donnerstag liefern',
    en: 'Please deliver by Thursday',
  });
  const note = context.text({
    de: 'Lieferdatum steht in der Bemerkung.',
    en: 'The delivery date is in the note.',
  });
  const hired = replayOf((screen) => hiredAgent(screen) !== undefined);

  return [
    scene('hire', t('demo.agentScreenSceneHire'), [
      ...openMembers(context),
      say(t('demo.agentScreenIntro')),
      hired.look,
      ...hired.first([
        click(INVITE_AGENT, { label: 'open Invite Agent' }),
        type(name, { target: nameField, clear: true }),
        moveTo(charge, { label: 'point at the price' }),
        say(t('demo.agentScreenPrice')),
        click(add, { label: 'add the agent' }),
        waitFor({ route: /^\/channel\//, idle: true, timeoutMs: 30_000 }),
        say(t('demo.agentScreenHired', { name })),
      ]),
      ...hired.again([
        ...openAgentDm(),
        say(t('demo.agentScreenHiredBefore', { name })),
      ]),
    ]),
    scene('watch', t('demo.agentScreenSceneWatch'), [
      ...openAgentDm(),
      // The harness list refreshes every 15 s: a just-hired agent's Screen
      // shows with the next refresh.
      waitFor({ target: screenButton, timeoutMs: 20_000 }),
      click(screenButton, { label: 'open the agent’s screen' }),
      assert({
        target: live,
        message: 'the screen is live',
        timeoutMs: 20_000,
      }),
      moveTo(stage),
      say(t('demo.agentScreenWatch', { name })),
    ]),
    scene('takeover', t('demo.agentScreenSceneTakeOver'), [
      click(takeOver, {
        label: 'take over',
        when: (screen) => !screen.find(driving),
      }),
      assert({ target: driving, message: 'you drive', timeoutMs: 10_000 }),
      say(t('demo.agentScreenTakeOver', { name })),
      // The middle of the desktop is the order's note field.
      click(stage, { label: 'click into the note field' }),
      type(desktopText),
      assert({
        check: (screen) =>
          typedNote(screen)?.includes(desktopText) ||
          'the typed text is not in the note field',
        message: 'the typed text reached the agent’s desktop',
        timeoutMs: 10_000,
      }),
      say(t('demo.agentScreenTyped')),
    ]),
    scene('handback', t('demo.agentScreenSceneHandBack'), [
      click(handBack, { label: 'hand back' }),
      waitFor({ target: dialog }),
      type(note, { target: noteField, clear: true }),
      click(confirm, { label: 'hand back with the note' }),
      waitFor({ gone: dialog }),
      say(t('demo.agentScreenHandBack', { name })),
      ...openAgentDm(),
      assert({
        target: byText(note, { contains: true }),
        message: 'the agent answers with the note',
        timeoutMs: 10_000,
      }),
      say(t('demo.agentScreenReply', { name })),
      recap(t('demo.agentScreenRecap', { name })),
    ]),
  ];
}

export const AGENT_SCREEN_CHAPTER: AgentChapter = {
  id: 'agent-bildschirm',
  titleKey: 'demo.agentChapterScreenTitle',
  summaryKey: 'demo.agentChapterScreenSummary',
  touch: false,
  names: [
    'agent bildschirm',
    'agent screen',
    'bildschirm*',
    'screen',
    'agent kaufen',
    'hire an agent',
  ],
  build,
};
