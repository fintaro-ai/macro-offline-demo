/**
 * Chapter "Einstellungen und Darstellung": the settings, the colour scheme
 * (dark mode and back to what the visitor had) and where the language of the
 * demo world changes. The language switch itself reloads the page, so the
 * chapter shows its place and leaves the language as it is; the command
 * "switch language" performs it. On a phone the settings are a sheet opened
 * from the dock's More sheet.
 */

import { requestDemoShell } from '../../ui/visibility';
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  type CallContext,
  call,
  click,
  moveTo,
  navigate,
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

/** The settings of a phone: a sheet over the screen it was opened from. */
function settingsSheet(context: ScriptContext): TargetSpec {
  return byRole('dialog', context.t('nav.settings'));
}

/**
 * The appearance page's choice of a colour scheme. On a phone it is looked
 * for in the settings sheet only: the screen under the sheet can hold a
 * choice of the same name (the Branding Studio's preview does).
 */
export function modeRadio(
  context: ScriptContext,
  mode: SchemeMode
): TargetSpec {
  const name = modeName(context, mode);
  return context.touch
    ? byRole('radio', name, { within: settingsSheet(context) })
    : byRole('radio', name);
}

/**
 * Brings back the dock of a phone when the screen has none (the search
 * covers it), unless `open` is already on screen.
 */
function showDockSteps(context: ScriptContext, open: TargetSpec): AgentStep[] {
  const more = byRole('button', context.t('mobile.moreViews'));
  return [
    call(
      async (screen) => {
        if (screen.find(open) || screen.find(more)) return;
        await screen.perform(navigate('/home'));
      },
      { label: 'show the dock' }
    ),
  ];
}

/**
 * Opens the settings of a phone from the dock's More sheet. The route does
 * not change there, so the steps wait for the sheet.
 */
export function openSettingsSheetSteps(context: ScriptContext): AgentStep[] {
  const { t } = context;
  const sheet = settingsSheet(context);
  const closed = (screen: CallContext) => !screen.find(sheet);
  return [
    ...showDockSteps(context, sheet),
    click(byRole('button', t('mobile.moreViews')), {
      label: 'open the other views',
      when: closed,
    }),
    click(
      byRole('button', t('nav.settings'), {
        within: byRole('dialog', t('mobile.moreViews')),
      }),
      { label: 'open the settings', when: closed }
    ),
    waitFor({ target: sheet }),
  ];
}

/** Closes the settings sheet of a phone, if it is open. */
export function closeSettingsSheetSteps(context: ScriptContext): AgentStep[] {
  const sheet = settingsSheet(context);
  return [
    click(byRole('button', context.t('settingsNav.closeSettings')), {
      label: 'close the settings',
      when: (screen) => Boolean(screen.find(sheet)),
    }),
    waitFor({ gone: sheet }),
  ];
}

/** Opens Settings, then the page "Appearance", the way a visitor would. */
export function openAppearanceSteps(context: ScriptContext): AgentStep[] {
  if (context.touch) {
    const page = byRole('button', context.t('settingsNav.tabAppearance'), {
      within: settingsSheet(context),
    });
    return [
      ...openSettingsSheetSteps(context),
      click(page, {
        label: 'open the appearance',
        when: (screen) => !screen.find(modeRadio(context, 'dark')),
      }),
      waitFor({ target: modeRadio(context, 'dark') }),
    ];
  }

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
    click(() => modeRadio(context, mode()), {
      label: 'pick the colour scheme',
    }),
    waitFor({ idle: true }),
  ];
}

/**
 * The language menu of the demo controls (`ui/panel.tsx`): a group named
 * "Language" around Macro's language select.
 */
export function panelLanguageTarget(context: ScriptContext): TargetSpec {
  return byRole('group', context.t('demo.panelLanguage'));
}

/**
 * Shows the Options tab of the open demo controls, where the earlier rows
 * (onboarding, reset, demo settings) are; the controls open on the overview.
 */
export function demoOptionsSteps(context: ScriptContext): AgentStep[] {
  const options = byData('demo-options');
  return [
    click(byRole('radio', context.t('demoOverview.tabOptions')), {
      label: 'show the demo options',
      when: (screen) => !screen.find(options),
    }),
    waitFor({ target: options }),
  ];
}

/**
 * On a phone the demo controls keep the language and brand on their Options
 * tab (the sheet's header stays short): shows that tab while the language
 * menu is not on screen. Nothing on desktop, whose header shows them.
 */
export function phoneLanguageTabSteps(context: ScriptContext): AgentStep[] {
  if (!context.touch) return [];
  const language = panelLanguageTarget(context);
  return [
    click(byRole('radio', context.t('demoOverview.tabOptions')), {
      label: 'show the language on the options tab',
      when: (screen) => !screen.find(language),
    }),
  ];
}

/**
 * Opens the demo controls on desktop: with a click on the launcher button
 * at the bottom right, or, while the `demo-launcher` part hides it, through
 * the shell itself, as Alt+Shift+D would (scripts never press global
 * hotkeys). Hiding the button so leaves every chapter working.
 */
export function desktopDemoControlsSteps(
  context: ScriptContext,
  closed: (screen: CallContext) => boolean
): AgentStep[] {
  const trigger = byRole('button', context.t('demo.shellTriggerLabel'));
  return [
    click(trigger, {
      label: 'open the demo controls',
      when: (screen) => closed(screen) && screen.find(trigger) !== undefined,
    }),
    call(() => requestDemoShell('panel'), {
      label: 'open the demo controls without the button',
      when: (screen) => closed(screen) && screen.find(trigger) === undefined,
    }),
  ];
}

/**
 * Opens the demo controls, where the language is chosen: the launcher
 * button (`desktopDemoControlsSteps`), or the More sheet of a phone (after
 * its settings sheet is closed).
 */
export function demoControlsSteps(context: ScriptContext): AgentStep[] {
  const { t } = context;
  const language = panelLanguageTarget(context);
  const closed = (screen: CallContext) => !screen.find(language);
  if (!context.touch) {
    return [
      ...desktopDemoControlsSteps(context, closed),
      waitFor({ target: language }),
    ];
  }
  return [
    ...closeSettingsSheetSteps(context),
    ...showDockSteps(context, language),
    click(byRole('button', t('mobile.moreViews')), {
      label: 'open the other views',
      when: closed,
    }),
    click(byRole('button', t('demo.shellMenuItem')), {
      label: 'open the demo controls',
      when: closed,
    }),
    ...phoneLanguageTabSteps(context),
    waitFor({ target: language }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  let before: SchemeMode = 'system';
  let now: SchemeMode = 'dark';

  const language = panelLanguageTarget(context);
  const controls = demoControlsSteps(context);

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
      say(t('demo.agentSettingsPersonal')),
    ]),
    scene('language', t('demo.agentSettingsSceneLanguage'), [
      say(t('demo.agentSettingsLanguageIntro')),
      ...controls,
      moveTo(language),
      say(t('demo.agentSettingsLanguage')),
      say(t('demo.agentSettingsLanguageWorld')),
      press('Escape'),
      waitFor({ gone: language }),
    ]),
  ];
}

export const SETTINGS_CHAPTER: AgentChapter = {
  id: 'einstellungen',
  titleKey: 'demo.agentChapterSettingsTitle',
  summaryKey: 'demo.agentChapterSettingsSummary',
  touch: true,
  names: ['einstellungen', 'settings', 'darstellung', 'appearance', 'sprache'],
  build,
};
