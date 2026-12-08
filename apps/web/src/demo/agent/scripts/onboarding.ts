/**
 * Chapter "Onboarding": where a new colleague's start begins. When the
 * visitor is in the real onboarding (a link with `?demo-start=onboarding`),
 * the agent first walks through its steps (`onboarding-steps.ts`) into the
 * workspace. Then the setup card on Home, the invitation in the settings and
 * the demo controls, where the real onboarding as a new colleague can be
 * started again. Outside the onboarding the chapter only points at them, so
 * the visitor stays in this session. On a phone the settings are a sheet,
 * and colleagues are invited from its "Members" page.
 */
import {
  type AgentChapter,
  type AgentScene,
  click,
  moveTo,
  press,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byData, byRole } from '../core/target';
import { openArea } from './areas';
import {
  demoControlsSteps,
  demoOptionsSteps,
  openSettingsSheetSteps,
  panelLanguageTarget,
} from './einstellungen';
import { walkOnboardingSteps } from './onboarding-steps';

const ASIDE = byData('view-shell-aside');

/** How long the settings' invitation may take to show before it is passed over. */
const INVITE_MS = 6000;

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  // Set once the agent has walked the visitor through the onboarding: Home
  // is then theirs, and the words change with it.
  let walked = false;
  const setup = byRole('button', t('home.setupAction'));
  const invite = byRole('button', t('home.setupSecondaryAction'));
  const language = panelLanguageTarget(context);
  // A phone's settings are a sheet without the sidebar's "Invite team":
  // colleagues are invited from its "Members" page.
  const team = context.touch
    ? [
        ...openSettingsSheetSteps(context),
        moveTo(
          byRole('button', t('settingsNav.tabTeamMembers'), {
            within: byRole('dialog', t('nav.settings')),
          }),
          // A new colleague may have no "Members" page of their own.
          { timeoutMs: INVITE_MS, onFail: 'skip' }
        ),
        say(t('demo.agentOnboardInviteTouch')),
        say(t('demo.agentOnboardInvited')),
      ]
    : [
        click(byData('sidebar-next-item', 'settings'), {
          label: 'open the settings',
          when: (screen) => !screen.route().startsWith('/settings'),
        }),
        waitFor({ route: '/settings' }),
        moveTo(
          byRole('button', t('settingsNav.inviteTeam'), { within: ASIDE }),
          // A new colleague may have no "Invite team" of their own.
          { timeoutMs: INVITE_MS, onFail: 'skip' }
        ),
        say(t('demo.agentOnboardInvite')),
        say(t('demo.agentOnboardInvited')),
      ];
  const onboarding = byRole('button', t('demo.panelOnboarding'), {
    contains: true,
  });

  return [
    scene(
      'steps',
      t('demo.agentOnboardSceneSteps'),
      walkOnboardingSteps(context, () => {
        walked = true;
      })
    ),
    scene('home', t('demo.agentOnboardSceneHome'), [
      say(t('demo.agentOnboardIntro'), { when: () => !walked }),
      say(t('demo.agentOnboardWalked'), { when: () => walked }),
      ...openArea(context, 'home'),
      moveTo(setup, {
        label: 'point at the setup card',
        when: (screen) => Boolean(screen.find(setup)),
      }),
      moveTo(invite, {
        when: (screen) => Boolean(screen.find(invite)),
      }),
      say(t('demo.agentOnboardSetup')),
    ]),
    scene('team', t('demo.agentOnboardSceneTeam'), team),
    scene('clara', t('demo.agentOnboardSceneClara'), [
      say(t('demo.agentOnboardDemo')),
      ...demoControlsSteps(context),
      ...demoOptionsSteps(context),
      moveTo(onboarding),
      say(t('demo.agentOnboardClara')),
      press('Escape'),
      waitFor({ gone: language }),
      say(t('demo.agentOnboardChecklist')),
      say(t('demo.agentOnboardDone')),
    ]),
  ];
}

export const ONBOARDING_CHAPTER: AgentChapter = {
  id: 'onboarding',
  titleKey: 'demo.agentChapterOnboardTitle',
  summaryKey: 'demo.agentChapterOnboardSummary',
  touch: true,
  names: ['onboarding', 'einarbeitung', 'einrichtung', 'setup'],
  build,
};
