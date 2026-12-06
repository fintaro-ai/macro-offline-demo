/**
 * Chapter "Onboarding": where a new colleague's start begins. The setup card
 * on Home, the invitation in the settings and the demo controls, where the
 * real onboarding as a new colleague can be started again. The chapter only
 * points at them, so the visitor stays in this session. On a phone the
 * settings are a sheet, and colleagues are invited from its "Members" page.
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
  openSettingsSheetSteps,
  panelLanguageTarget,
} from './einstellungen';

const ASIDE = byData('view-shell-aside');

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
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
          })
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
          byRole('button', t('settingsNav.inviteTeam'), { within: ASIDE })
        ),
        say(t('demo.agentOnboardInvite')),
        say(t('demo.agentOnboardInvited')),
      ];
  const onboarding = byRole('button', t('demo.panelOnboarding'), {
    contains: true,
  });

  return [
    scene('home', t('demo.agentOnboardSceneHome'), [
      say(t('demo.agentOnboardIntro')),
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
