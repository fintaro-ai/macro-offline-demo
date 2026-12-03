/**
 * Chapter "Einstellungen und Darstellung": the settings, the colour scheme
 * (dark mode and back to what the visitor had) and where the language of the
 * demo world changes. The language switch itself reloads the page, so the
 * chapter shows its place and leaves the language as it is; the command
 * "switch language" performs it.
 */
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  call,
  click,
  moveTo,
  press,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byData, byRole, type TargetSpec } from '../core/target';
import { addRecap } from '../fx/cues';

export type SchemeMode = 'system' | 'light' | 'dark';

const ASIDE = byData('view-shell-aside');

/** The label of each mode of the colour scheme in the settings. */
function modeName(context: ScriptContext, mode: SchemeMode): string {
  const { t } = context;
  if (mode === 'dark') return t('settingsAppearance.modeDark');
  if (mode === 'light') return t('settingsAppearance.modeLight');
  return t('settingsAppearance.modeSystem');
}

export function modeRadio(context: ScriptContext, mode: SchemeMode): TargetSpec {
  return byRole('radio', modeName(context, mode));
}

/** Opens Settings, then the page "Appearance", the way a visitor would. */
export function openAppearanceSteps(context: ScriptContext): AgentStep[] {
  const tab = byRole('button', context.t('settingsNav.tabAppearance'), {
    within: ASIDE,
  });
  return [
    click(byData('sidebar-next-item', 'settings'), {
      label: 'open the settings',
      when: (screen) => !screen.route().startsWith('/settings'),
    }),
    waitFor({ route: '/settings' }),
    click(tab, {
      label: 'open the appearance',
      when: (screen) => screen.route() !== '/settings/appearance',
    }),
    waitFor({ route: '/settings/appearance', idle: true }),
    waitFor({ target: modeRadio(context, 'dark') }),
  ];
}

/** The mode that is selected on the appearance page right now. */
export function currentMode(
  context: ScriptContext,
  find: (target: TargetSpec) => Element | undefined
): SchemeMode {
  for (const mode of ['dark', 'light'] as const) {
    const radio = find(modeRadio(context, mode));
    const input =
      radio instanceof HTMLInputElement
        ? radio
        : radio?.querySelector('input[type="radio"]');
    if (input instanceof HTMLInputElement && input.checked) return mode;
  }
  return 'system';
}

/** Selects a colour scheme on the appearance page. */
export function pickModeSteps(
  context: ScriptContext,
  mode: () => SchemeMode
): AgentStep[] {
  return [
    click(() => modeRadio(context, mode()), { label: 'pick the colour scheme' }),
    waitFor({ idle: true }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  let before: SchemeMode = 'system';
  let now: SchemeMode = 'dark';

  const language = byRole('radiogroup', t('demo.panelLanguage'));
  const controls = context.touch
    ? [
        click(byRole('button', t('mobile.moreViews')), {
          when: (screen) => !screen.find(language),
        }),
        click(byRole('button', t('demo.shellMenuItem')), {
          when: (screen) => !screen.find(language),
        }),
      ]
    : [
        click(byRole('button', t('demo.shellTriggerLabel')), {
          label: 'open the demo controls',
          when: (screen) => !screen.find(language),
        }),
      ];

  return [
    scene('open', t('demo.agentSettingsSceneOpen'), [
      say(t('demo.agentSettingsIntro')),
      ...openAppearanceSteps(context),
      moveTo(modeRadio(context, 'dark')),
      say(t('demo.agentSettingsModes')),
    ]),
    scene('dark', t('demo.agentSettingsSceneDark'), [
      ...openAppearanceSteps(context),
      call(
        (screen) => {
          before = currentMode(context, screen.find);
          now = before === 'dark' ? 'light' : 'dark';
        },
        { label: 'read the colour scheme' }
      ),
      say(t('demo.agentSettingsDark')),
      ...pickModeSteps(context, () => now),
      call(
        () =>
          addRecap(
            t('demo.agentSettingsRecapMode', { mode: modeName(context, now) })
          ),
        { label: 'recap' }
      ),
      say(t('demo.agentSettingsDarkDone')),
    ]),
    scene('restore', t('demo.agentSettingsSceneRestore'), [
      ...openAppearanceSteps(context),
      say(t('demo.agentSettingsRestore')),
      ...pickModeSteps(context, () => before),
      say(t('demo.agentSettingsRestored')),
    ]),
    scene('language', t('demo.agentSettingsSceneLanguage'), [
      say(t('demo.agentSettingsLanguageIntro')),
      ...controls,
      waitFor({ target: language }),
      moveTo(language),
      say(t('demo.agentSettingsLanguage')),
      press('Escape'),
      waitFor({ gone: language }),
    ]),
  ];
}

export const SETTINGS_CHAPTER: AgentChapter = {
  id: 'einstellungen',
  titleKey: 'demo.agentChapterSettingsTitle',
  summaryKey: 'demo.agentChapterSettingsSummary',
  touch: false,
  names: ['einstellungen', 'settings', 'darstellung', 'appearance', 'sprache'],
  build,
};
