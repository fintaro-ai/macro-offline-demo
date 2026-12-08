/**
 * Chapter "Demo-Welt wechseln": the demo controls, where the onboarding
 * starts again and how the demo data is reset. The reset is shown up to its
 * confirmation and cancelled: the visitor's own changes stay. The pattern
 * for chapters that explain a control without using it.
 */
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  type CallContext,
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byRole, type TargetSpec } from '../core/target';
import {
  demoOptionsSteps,
  desktopDemoControlsSteps,
  panelLanguageTarget,
  phoneLanguageTabSteps,
} from './einstellungen';

type Controls = {
  language: TargetSpec;
  onboarding: TargetSpec;
  reset: TargetSpec;
  confirmation: TargetSpec;
  open: AgentStep[];
};

/** The demo controls and the steps that open them (desktop island or phone sheet). */
export function demoControls(context: ScriptContext): Controls {
  const { t } = context;
  const language = panelLanguageTarget(context);
  const closed = (screen: CallContext) => !screen.find(language);
  // A phone has the demo controls in the More sheet, a desktop in its island.
  const open = context.touch
    ? [
        click(byRole('button', t('mobile.moreViews')), { when: closed }),
        click(byRole('button', t('demo.shellMenuItem')), { when: closed }),
        ...phoneLanguageTabSteps(context),
      ]
    : desktopDemoControlsSteps(context, closed);

  return {
    language,
    // Each row shows its label with a description beside it.
    onboarding: byRole('button', t('demo.panelOnboarding'), { contains: true }),
    reset: byRole('button', t('demo.panelReset'), { contains: true }),
    confirmation: byRole('dialog', t('demo.resetConfirmTitle'), {
      contains: true,
    }),
    // The rows are on the Options tab; the controls open on the overview.
    open: [
      ...open,
      waitFor({ target: language }),
      ...demoOptionsSteps(context),
    ],
  };
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const panel = demoControls(context);
  const cancel = byRole('button', t('demo.cancel'), {
    within: panel.confirmation,
  });

  return [
    scene('controls', t('demo.agentWorldSceneControls'), [
      say(t('demo.agentWorldIntro')),
      ...panel.open,
      moveTo(panel.language),
      say(t('demo.agentWorldLanguage')),
    ]),
    scene('onboarding', t('demo.agentWorldSceneOnboarding'), [
      ...panel.open,
      moveTo(panel.onboarding),
      say(t('demo.agentWorldOnboarding')),
    ]),
    scene('reset', t('demo.agentWorldSceneReset'), [
      ...panel.open,
      moveTo(panel.reset),
      say(t('demo.agentWorldReset')),
      click(panel.reset, { label: 'ask for the reset' }),
      waitFor({ target: cancel }),
      say(t('demo.agentWorldConfirm')),
      click(cancel, { label: 'cancel the reset' }),
      waitFor({ gone: panel.confirmation }),
      say(t('demo.agentWorldDone')),
    ]),
  ];
}

export const DEMO_WORLD_CHAPTER: AgentChapter = {
  id: 'demo-welt',
  titleKey: 'demo.agentChapterWorldTitle',
  summaryKey: 'demo.agentChapterWorldSummary',
  touch: true,
  names: [
    'demo welt',
    'demo world',
    'demo daten',
    'demo data',
    'zuruecksetzen',
    'reset',
  ],
  build,
};
