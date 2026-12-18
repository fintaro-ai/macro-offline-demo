/**
 * The link a presenter copies from "Demo anpassen": the choice of parts
 * (`choiceLink`), plus what else the next visitor should land in. The state
 * parameters are the ones the address keeps in sync with the page
 * (`url-state/`, written by the same encoders); the actions (start, tour,
 * live scene, dashboard builder) are read once and removed:
 *
 * - `?demo-brand=<kit id>`: the Branding Studio kit (`studio/engine/brand-request.ts`)
 * - `?demo-start=onboarding|signed-in|signed-out`: how the demo starts (`lifecycle.ts`)
 * - `?demo-locale=<language>`: interface language and its world (`lifecycle.ts`)
 * - `?demo-theme=light|dark|system`: the colour mode, for the app and the
 *   kit (`studio/engine/theme-request.ts`)
 * - `?demo-light-theme=<theme>`, `?demo-dark-theme=<theme>`: a built-in theme
 *   per mode, and `?demo-mono=1` monochrome icons (`studio/engine/theme-request.ts`)
 * - `?demo-tour[=<chapter>]`: the live agent plays the tour or one chapter
 *   (`agent/runtime/tour-link.ts`); it turns the demo tools on
 * - `?demo-tools`: the demo tools on for the visitor, the link for the team
 *   (the public link leaves it out, so the page stays plain Macro)
 * - `?demo-tour-speed=slow|normal|fast|turbo`: the agent's speed, with a tour only
 * - `?demo-focus=classic|reveal|focus|stage|quiet`: how the demo presents
 *   itself, in the tour and while it is used (`focus/mode.ts`)
 * - `?demo-ui=warmthunder`: the demo opens in a UI kit variant instead of
 *   Macro's own interface, without the demo tools (`variants/ui-request.ts`)
 * - `?demo-logo=workspace|classic`: where a kit puts its logo in the
 *   sidebar (`studio/engine/logo-request.ts`)
 * - `?demo-desktop-tabs[=off]`: Macro with desktop tabs, the way the installed
 *   desktop program shows it, or without them again
 *   (`desktop-tabs/request.ts`); inert on touch devices
 * - `?workspace-shell[=<name>|off]`: the workspace theme (the workspace shell,
 *   `features/workspace-shell`) on, with a wordmark name, or off again
 * - `?demo-dashboard-builder=1`: the Agents composer opens with the dashboard
 *   builder on its Mein Tag template (`my-dashboards/launch.ts`); only with
 *   the route `/agents`
 * - `?demo-live=<scene>`: a live editing scene plays once the demo has loaded
 *   (`live-edit/request.ts`)
 * - `#/<route>`: the page the demo opens on
 *
 * All of them apply on load, with no click: the start dialog stays closed for
 * a link that carries any of them (`ui/state.ts`), and the agent starts its
 * tour once the demo has loaded.
 */

import { normalizeWorkspaceShellName } from '@app/features/workspace-shell/request';
import type { TranslationKey } from '@app/lib/i18n';
import type { AgentSpeedId } from '../agent/runtime/speed';
import type { DemoFocusMode } from '../focus/mode';
import { LIVE_PARAM } from '../live-edit/request';
import { DASHBOARD_BUILDER_PARAM } from '../my-dashboards/launch';
import { invoice } from '../seed/email/invoice';
import { ids } from '../store/ids';
import type { DemoStartFlow } from '../store/meta';
import {
  DEFAULT_LOGO_VARIANT,
  type DemoLogoVariant,
} from '../studio/engine/logo-request';
import type { DemoThemeRequest } from '../studio/engine/theme-request';
import { type CarriedExtras, packUrl, packUrlSync } from '../url-state/code';
import {
  formatPair,
  serialize,
  shareableUrl,
  type UrlPair,
  type UrlState,
} from '../url-state/params';
import { choiceLink, type DemoChoice, ORIGINAL_CHOICE } from './choice';
import { DASHBOARDS_PRESET_ID, demoPreset } from './presets';

export type DemoLinkOptions = {
  brand?: string;
  start?: DemoStartFlow;
  language?: string;
  /** The colour mode; left out keeps the visitor's (or the brand's default). */
  theme?: DemoThemeRequest;
  /** Built-in theme ids for light and dark mode; left out keeps the visitor's. */
  lightTheme?: string;
  darkTheme?: string;
  /** Monochrome icons on (or off); left out keeps the visitor's. */
  mono?: boolean;
  /** `tour` for the whole tour, else a chapter id. */
  tour?: string;
  /** How fast the agent plays `tour`; left out without a tour. */
  tourSpeed?: AgentSpeedId;
  /** The focus mode; left out keeps the visitor's. */
  focus?: DemoFocusMode;
  /**
   * A UI kit variant to open in (`warmthunder`); left out opens Macro's own
   * interface. It takes the place of `route`.
   */
  ui?: string;
  /** Where a kit puts its logo; left out keeps the visitor's. */
  logo?: DemoLogoVariant;
  /**
   * Desktop tabs on (`true`) or off again (`false`) for the visitor; left out
   * keeps the visitor's.
   */
  desktopTabs?: boolean;
  /**
   * The workspace theme on (`true`, with an optional wordmark name) or off
   * again (`false`) for the visitor; left out keeps the visitor's.
   */
  workspaceShell?: { on: boolean; name?: string };
  /**
   * Opens the Agents composer with the dashboard builder on its Mein Tag
   * template; the link then always opens on `/agents`.
   */
  dashboardBuilder?: boolean;
  /** A live editing scene to play once the demo has loaded (`html-dashboard`). */
  live?: string;
  /**
   * Keeps the visitor's Demo button: no `?demo-clean`. The GitHub Pages build
   * (`DEMO_PAGES`) shows the button on every page, links included.
   */
  corner?: boolean;
  /** A hash route such as `/mail`. */
  route?: string;
  /**
   * Turns the demo tools on for the visitor (`?demo-tools`) and keeps the
   * demo controls: the link for the team. Left out is the public link, which
   * stays the plain page. A tour turns the tools on by itself.
   */
  tools?: boolean;
};

/**
 * The presenter's logo variant for a link: carried with a kit unless it is
 * the default, as the link card carries the presenter's focus mode. A link
 * without a kit, or for Original Macro, has no logo to place.
 */
export function presenterLogo(
  variant: DemoLogoVariant,
  carriesKit: boolean
): DemoLogoVariant | undefined {
  return carriesKit && variant !== DEFAULT_LOGO_VARIANT ? variant : undefined;
}

/**
 * `?demo-clean` hides the demo controls; a link with the agent, with the
 * tools, or for the Pages build's Demo button (`corner`) leaves it out.
 */
const CLEAN = 'demo-clean';

export function demoLink(
  href: string,
  choice: DemoChoice,
  options: DemoLinkOptions = {}
): string {
  const [base, query = ''] = choiceLink(href, choice).split('?');
  const parts = query
    .split('&')
    .filter(
      (part) =>
        part &&
        !((options.tour || options.tools || options.corner) && part === CLEAN)
    );
  // The state the link carries is written by the address's own encoders
  // (`url-state/params.ts`); the one-shot actions sit between them.
  const push = (pairs: readonly UrlPair[]) => {
    parts.push(...pairs.map(formatPair));
  };
  const state = linkState(options);
  push(serialize(pick(state, 'brand'), {}, 'link'));
  if (options.start) parts.push(`demo-start=${options.start}`);
  push(
    serialize(
      pick(state, 'locale', 'theme', 'lightTheme', 'darkTheme', 'mono'),
      {},
      'link'
    )
  );
  if (options.tour) {
    parts.push(
      options.tour === 'tour'
        ? 'demo-tour'
        : `demo-tour=${encodeURIComponent(options.tour)}`
    );
    if (options.tourSpeed) parts.push(`demo-tour-speed=${options.tourSpeed}`);
  }
  push(
    serialize(
      pick(
        state,
        'tools',
        'focus',
        'ui',
        'logo',
        'desktopTabs',
        'workspaceShell'
      ),
      {},
      'link'
    )
  );
  if (options.dashboardBuilder) parts.push(`${DASHBOARD_BUILDER_PARAM}=1`);
  if (options.live) {
    parts.push(`${LIVE_PARAM}=${encodeURIComponent(options.live)}`);
  }
  // The variant puts the page on its own route (`variants/ui-request.ts`);
  // the builder opens only in the Agents composer.
  const route = options.ui
    ? undefined
    : options.dashboardBuilder
      ? 'agents'
      : options.route?.replace(/^#?\/?/, '');
  return `${base}?${parts.join('&')}${route ? `#/${route}` : ''}`;
}

/**
 * „Aktuelle Ansicht teilen“: the page's own address, which carries all of its
 * state and its view (`url-state/`), without `?demo-tools`, one-shot actions
 * and frame keys (`shareableUrl`), so the visitor shares what they see. The
 * state is one state code (`?s=`); readable state keys still in the address
 * go into it. `packedLink` compresses it for the clipboard.
 */
export function currentViewLink(href: string): string {
  return packUrlSync(shareableUrl(new URL(href))).toString();
}

/**
 * A link with its state packed into one compressed state code (`?s=`,
 * `url-state/code.ts`), plus what only a code carries (`extras`: a custom
 * kit's definition). Actions, `?demo-tools` and the route stay as they are.
 */
export async function packedLink(
  href: string,
  extras: CarriedExtras = {}
): Promise<string> {
  return (await packUrl(new URL(href), extras)).toString();
}

/** The state part of a link's options, as the address names it. */
export function linkState(options: DemoLinkOptions): UrlState {
  const shell = options.workspaceShell;
  return {
    brand: options.brand,
    locale: options.language,
    theme: options.theme,
    lightTheme: options.lightTheme,
    darkTheme: options.darkTheme,
    mono: options.mono,
    tools: options.tools && !options.tour ? true : undefined,
    focus: options.focus,
    ui: options.ui,
    logo: options.logo,
    desktopTabs: options.desktopTabs,
    workspaceShell: shell
      ? {
          on: shell.on,
          name: shell.on ? normalizeWorkspaceShellName(shell.name) : undefined,
        }
      : undefined,
  };
}

function pick<K extends keyof UrlState>(
  state: UrlState,
  ...keys: K[]
): Pick<UrlState, K> {
  const picked: Partial<UrlState> = {};
  for (const key of keys) picked[key] = state[key];
  return picked as Pick<UrlState, K>;
}

/**
 * A ready-made link: everything the next visitor lands in, chosen at once.
 * It carries its own parts choice, so the link stays the same whatever the
 * presenter has switched on or off (a preset that hides the setup card or
 * the live agent would break it).
 */
export type DemoLinkPreset = {
  id: string;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
  choice: DemoChoice;
  options: DemoLinkOptions;
};

/** The parts of the dashboard demos: the built-in preset `dashboards`. */
export const DASHBOARDS_CHOICE: DemoChoice = {
  hidden: demoPreset(DASHBOARDS_PRESET_ID)?.hidden ?? [],
  preset: DASHBOARDS_PRESET_ID,
  origin: 'manual',
};

/** The link a ready-made preset builds, independent of the presenter's choice. */
export function presetLink(
  href: string,
  preset: DemoLinkPreset,
  extra: Pick<DemoLinkOptions, 'corner'> = {}
): string {
  return demoLink(href, preset.choice, { ...preset.options, ...extra });
}

export const DEMO_LINK_PRESETS: readonly DemoLinkPreset[] = [
  {
    id: 'fintaro-rechnung',
    labelKey: 'demoSettings.linkPresetInvoice',
    descriptionKey: 'demoSettings.linkPresetInvoiceHint',
    choice: {
      origin: 'manual',
      preset: 'minimal',
      hidden: demoPreset('minimal')?.hidden ?? [],
    },
    options: {
      brand: 'fintaro-workspace',
      route: `/mail/${ids.uuid('email-thread:' + invoice.key)}`,
    },
  },
  {
    // Kira Secure Suite in its white light theme, in German, starting in the
    // real onboarding, which the agent walks through and then shows Home's
    // setup card (`agent/scripts/onboarding.ts`).
    id: 'kira-onboarding-light',
    labelKey: 'demoSettings.linkPresetKiraOnboarding',
    descriptionKey: 'demoSettings.linkPresetKiraOnboardingHint',
    // The original parts: Home's setup card, the team invite and the live
    // agent the chapter needs are all shown.
    choice: ORIGINAL_CHOICE,
    options: {
      brand: 'kira',
      start: 'onboarding',
      language: 'de',
      theme: 'light',
      tour: 'onboarding',
    },
  },
  {
    // The same onboarding, with what the agent is not working on softly
    // blurred (`focus/`).
    id: 'kira-onboarding-focus',
    labelKey: 'demoFocus.linkPresetKiraFocus',
    descriptionKey: 'demoFocus.linkPresetKiraFocusHint',
    choice: ORIGINAL_CHOICE,
    options: {
      brand: 'kira',
      start: 'onboarding',
      language: 'de',
      theme: 'light',
      tour: 'onboarding',
      focus: 'focus',
    },
  },
  {
    // The same onboarding, built step by step: the app's chrome appears as
    // the agent reaches it (`focus/`).
    id: 'kira-onboarding-reveal',
    labelKey: 'demoFocus.linkPresetKiraReveal',
    descriptionKey: 'demoFocus.linkPresetKiraRevealHint',
    choice: ORIGINAL_CHOICE,
    options: {
      brand: 'kira',
      start: 'onboarding',
      language: 'de',
      theme: 'light',
      tour: 'onboarding',
      focus: 'reveal',
    },
  },
  {
    // Kira signed in, in German: the house AI plays one customer's whole
    // process, from the booking to the won deal
    // (`agent/scripts/gesamter-ablauf.ts`).
    id: 'kira-gesamter-ablauf',
    labelKey: 'demoSettings.linkPresetKiraProcess',
    descriptionKey: 'demoSettings.linkPresetKiraProcessHint',
    choice: ORIGINAL_CHOICE,
    options: {
      brand: 'kira',
      start: 'signed-in',
      language: 'de',
      theme: 'light',
      tour: 'gesamter-ablauf',
    },
  },
  {
    id: 'fintaro-finance',
    labelKey: 'demoSettings.linkPresetFintaroFinance',
    descriptionKey: 'demoSettings.linkPresetFintaroFinanceHint',
    choice: ORIGINAL_CHOICE,
    options: {
      brand: 'fintaro-finance',
      start: 'signed-in',
      language: 'de',
      theme: 'light',
      workspaceShell: { on: false },
      route: '/finance',
    },
  },
  {
    // The dashboard builder in Macro's own interface, German and light: the
    // Agents composer opens on the Mein Tag template; nothing is sent until
    // the visitor sends the draft (`my-dashboards/launch.ts`).
    id: 'dashboard-builder-my-day',
    labelKey: 'demoSettings.linkPresetDashboardBuilder',
    descriptionKey: 'demoSettings.linkPresetDashboardBuilderHint',
    choice: DASHBOARDS_CHOICE,
    options: {
      start: 'signed-in',
      language: 'de',
      theme: 'light',
      workspaceShell: { on: false },
      dashboardBuilder: true,
    },
  },
  {
    // An agent writes an HTML dashboard into the Code block while its
    // preview fills in (`live-edit/scenes/html/html-dashboard.scene.ts`).
    id: 'dashboard-live',
    labelKey: 'demoSettings.linkPresetDashboardLive',
    descriptionKey: 'demoSettings.linkPresetDashboardLiveHint',
    choice: DASHBOARDS_CHOICE,
    options: {
      start: 'signed-in',
      language: 'de',
      theme: 'light',
      workspaceShell: { on: false },
      live: 'html-dashboard',
    },
  },
  {
    // The same process under the Fintaro brand, played by Fintaro.
    id: 'fintaro-gesamter-ablauf',
    labelKey: 'demoSettings.linkPresetFintaroProcess',
    descriptionKey: 'demoSettings.linkPresetFintaroProcessHint',
    choice: ORIGINAL_CHOICE,
    options: {
      brand: 'fintaro-workspace',
      start: 'signed-in',
      language: 'de',
      theme: 'light',
      tour: 'gesamter-ablauf',
    },
  },
  {
    // Warmthunder, the demo's own tab rail over Macro: a clean link
    // without the demo tools. The brand the presenter applied, if any,
    // goes with it through the link card's brand switch; this preset keeps
    // the visitor's brand.
    id: 'warmthunder',
    labelKey: 'demoSettings.linkPresetWarmthunder',
    descriptionKey: 'demoSettings.linkPresetWarmthunderHint',
    choice: ORIGINAL_CHOICE,
    options: {
      language: 'de',
      theme: 'light',
      ui: 'warmthunder',
    },
  },
];
