/**
 * Chapter "Onboarding": where a new colleague's start begins. The setup card
 * on Home, the invitation in the settings and the demo controls, where the
 * real onboarding as a new colleague can be started again. The chapter only
 * points at them, so the visitor stays in this session.
 */
import {
  type AgentChapter,
  type AgentScene,
  type CallContext,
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

const ASIDE = byData('view-shell-aside');

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const setup = byRole('button', t('home.setupAction'));
  const invite = byRole('button', t('home.setupSecondaryAction'));
  const language = byRole('radiogroup', t('demo.panelLanguage'));
  const closed = (screen: CallContext) => !screen.find(language);
  const controls = context.touch
    ? [
        click(byRole('button', t('mobile.moreViews')), { when: closed }),
        click(byRole('button', t('demo.shellMenuItem')), { when: closed }),
      ]
    : [
        click(byRole('button', t('demo.shellTriggerLabel')), {
          label: 'open the demo controls',
          when: closed,
        }),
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
    scene('team', t('demo.agentOnboardSceneTeam'), [
      click(byData('sidebar-next-item', 'settings'), {
        label: 'open the settings',
        when: (screen) => !screen.route().startsWith('/settings'),
      }),
      waitFor({ route: '/settings' }),
      moveTo(byRole('button', t('settingsNav.inviteTeam'), { within: ASIDE })),
      say(t('demo.agentOnboardInvite')),
    ]),
    scene('clara', t('demo.agentOnboardSceneClara'), [
      say(t('demo.agentOnboardDemo')),
      ...controls,
      waitFor({ target: language }),
      moveTo(onboarding),
      say(t('demo.agentOnboardClara')),
      press('Escape'),
      waitFor({ gone: language }),
      say(t('demo.agentOnboardDone')),
    ]),
  ];
}

export const ONBOARDING_CHAPTER: AgentChapter = {
  id: 'onboarding',
  titleKey: 'demo.agentChapterOnboardTitle',
  summaryKey: 'demo.agentChapterOnboardSummary',
  touch: false,
  names: ['onboarding', 'einarbeitung', 'einrichtung', 'setup'],
  build,
};
