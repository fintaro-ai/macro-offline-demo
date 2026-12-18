/**
 * Installs the in-page demo backend. `src/index.tsx` imports this module
 * first as `@app/demo-install` (vite.base.ts points that alias here only in
 * demo builds, at `noop.ts` otherwise), so it runs before any app module.
 *
 * Its static imports are demo modules and side-effect-free app constants
 * only, plus the theme signals (`studio/engine/theme-resync.ts`) and the
 * interface language (`variants/page-language.ts`), which a production build
 * evaluates before this module anyway, and the address sync
 * (`url-state/sync.ts`), which reads those and the demo's own signals. Everything here is
 * synchronous until the network is patched; the domain handlers and seeds,
 * which may import app modules, load afterwards and the router waits for
 * them (`store.ready`).
 */

import { bootKitId } from './agent/persona/current';
import { applyTourBootParam } from './agent/runtime/tour-link';
import { applySimulatorFrameEnvironment } from './booking/frame-env';
import { applyDesktopTabsBootParam } from './desktop-tabs/request';
import { invoiceWorkspace } from './finance/invoice-workspace';
import { bootDemoFocus } from './focus/state';
import { applyGalleryBootParam } from './gallery/request';
import {
  applyBootParams,
  applyPendingWipe,
  bootSignedIn,
  rememberAppDatabases,
  setInterfaceLanguageHint,
  syncLoginHint,
} from './lifecycle';
import { applyLiveEditBootParam, liveEditLinked } from './live-edit/request';
import { installFailedLoadSeat } from './live-together/failed-load';
import { DEMO_MODE, isStudioOnboardingPreview } from './mode';
import { releaseBuilderParam } from './my-dashboards/launch';
import { applyNetzplanBootParam } from './netzplan/request';
import { exposeDemoApi } from './runtime/api';
import { recordDemoIssue } from './runtime/diagnostics';
import { installDemoMedia } from './runtime/media';
import { installDemoNetwork } from './runtime/network';
import { detach } from './runtime/timing';
import { invoice } from './seed/email/invoice';
import {
  applySettingsBootParams,
  bootChoice,
  bootShows,
} from './settings/choice';
import { setDemoStore } from './store/current';
import { loadHooks } from './store/hooks';
import { ids } from './store/ids';
import {
  beginOnboardingPreview,
  bootInterfaceLanguage,
  readDemoMeta,
} from './store/meta';
import { memoryPersistence, openDemoPersistence } from './store/persistence';
import { DemoStore } from './store/store';
import { activeWorldPackId, applyBootWorldPack } from './store/world-pack';
import { bootBrand } from './studio/engine/boot';
import {
  applyBrandedLanguageDefault,
  applyBrandedThemeDefault,
  bootOpensBranded,
} from './studio/engine/brand-defaults';
import { applyBrandBootParam } from './studio/engine/brand-request';
import { applyLogoBootParam } from './studio/engine/logo-request';
import { applyThemeBootParam } from './studio/engine/theme-request';
import { resyncThemeSignals } from './studio/engine/theme-resync';
import { applyStudioFrameEnvironment } from './studio/frame';
import { DEMO_TOOLS } from './tools';
import {
  applyCarriedState,
  expandStateCode,
  stateCodeWasUnreadable,
} from './url-state/boot';
import { applyCarriedTabs } from './url-state/carry';
import { startUrlStateSync } from './url-state/sync';
import { applyVariantFrameEnvironment } from './variants/frame-env';
import { adoptStoredInterfaceLanguage } from './variants/page-language';
import { applyUiBootParam } from './variants/ui-request';
// Socket servers register now: the app opens its sockets before any domain loads.
import './runtime/ws/gateway';
import './runtime/ws/graphql';

/** When to list the app's IndexedDB databases for the next reset. */
const DATABASE_INVENTORY_DELAYS_MS = [2_000, 15_000];

type AnalyticsGlobals = {
  gtag?: (...args: unknown[]) => void;
  fbq?: (...args: unknown[]) => void;
};

/** Callers check `typeof gtag` (Stripe checkout reads the GA client id). */
function installAnalyticsStubs(): void {
  const globals = window as unknown as AnalyticsGlobals;
  globals.gtag ??= () => undefined;
  globals.fbq ??= () => undefined;
}

/** The workspace as WebMCP tools for AI agents in the browser (webmcp/). */
async function offerWebMcpTools(): Promise<void> {
  const webmcp = await import('./webmcp');
  webmcp.installWebMcp();
}

/** Agents at work in the background, when the demo's choice turns it on (simulation/). */
async function startSimulation(store: DemoStore): Promise<void> {
  const simulation = await import('./simulation');
  simulation.installSimulation(store);
}

/**
 * Loads every domain's handlers and seeds, then the world. A domain module
 * that fails to load is reported and skipped; the others still run.
 */
async function loadDemo(store: DemoStore): Promise<void> {
  const [handlers, seeds] = await Promise.all([
    import('./handlers'),
    import('./seed'),
  ]);
  const failed = [
    ...(await handlers.loadDemoDomains()),
    ...(await seeds.loadDemoSeeds()),
  ];
  for (const { module, error } of failed) {
    console.error(`[demo] ${module} failed to load`, error);
    recordDemoIssue('handler-error', 'LOAD', module, module, String(error));
  }

  const meta = readDemoMeta();
  const version = seeds.demoSeedVersion();
  let persistence = isStudioOnboardingPreview()
    ? memoryPersistence()
    : undefined;
  if (!persistence && bootKitId() === 'fintaro-workspace') {
    persistence = invoiceWorkspace(
      await openDemoPersistence(),
      version,
      ids.uuid(`email-message:${invoice.key}:0`)
    );
  }
  await store.load({
    locale: meta.locale,
    version,
    seed: seeds.seedWorld,
    worldPack: activeWorldPackId(),
    session: meta.session,
    hooks: loadHooks(),
    persistence,
  });
  // Desktop tabs a link's code carried, for the person now signed in.
  if (window.parent === window) applyCarriedTabs(store.session.userId);

  // One of the demo's tools: the plain page offers agents nothing macro main
  // does not. Not in a Branding Studio device frame: agents see the top page's.
  if (DEMO_TOOLS && window.parent === window) {
    detach(offerWebMcpTools(), 'webmcp tools');
  }

  // Opt-in (`?demo-show=demo-simulation`): the plain page loads none of it.
  // Not in a Branding Studio or simulator frame, which share the world.
  if (bootShows('demo-simulation') && window.parent === window) {
    detach(startSimulation(store), 'simulation');
  }

  // A link's live edit plays once the app is on screen; the plain page loads none of it.
  if (liveEditLinked() && window.parent === window) {
    detach(playLinkedLiveScene(), 'live edit link');
  }

  // "Zusammen live" in the demo controls (shown where the transport is on the page).
  detach(import('./live-together/panel'), 'live together panel');

  // The SyncLogin screens' index in the demo controls (demo tools only).
  if (DEMO_TOOLS) {
    detach(import('./synclogin/panel'), 'synclogin panel');
  }

  for (const delayMs of DATABASE_INVENTORY_DELAYS_MS) {
    setTimeout(
      () => detach(rememberAppDatabases(), 'database inventory'),
      delayMs
    );
  }
}

async function playLinkedLiveScene(): Promise<void> {
  const { startRequestedLiveScene } = await import('./live-edit/boot');
  await startRequestedLiveScene();
}

async function noticeUnreadableCode(): Promise<void> {
  const { noticeUnreadableCode: notice } = await import('./url-state/notice');
  await notice();
}

function install(): void {
  // A link's state code (`?s=`) becomes readable parameters first, so every
  // step below applies it as it applies a hand-written link (url-state/boot.ts).
  expandStateCode();
  // A Branding Studio device frame gets its device's layout, its own scheme
  // and no entries in the page's history (studio/frame.ts).
  applyStudioFrameEnvironment();
  // A booking simulator frame keeps its own scheme and guest zone (booking/frame-env.ts).
  applySimulatorFrameEnvironment();
  if (isStudioOnboardingPreview()) {
    beginOnboardingPreview();
  } else {
    // What this page shows (settings/): read while `?demo-reset` is still in
    // the URL, stored after the wipe, so a reset link can carry a preset.
    bootChoice();
    // A branded demo opens in German unless the visitor chose a language
    // (studio/engine/brand-defaults.ts); read before the brand parameter goes.
    const branded = bootOpensBranded();
    applyBrandedLanguageDefault(branded);
    applyBootParams();
    applyPendingWipe();
    applySettingsBootParams();
    // What only the code carries (a custom kit, own themes, the sidebar,
    // desktop tabs), after the wipe and before the brand boots.
    applyCarriedState();
    // A link's kit and agent chapter (`?demo-brand=`, `?demo-tour=`), kept
    // after the wipe so a reset link can carry them too.
    applyBrandBootParam();
    applyTourBootParam();
    // A link's UI kit (`?demo-ui=warmthunder`) opens its route, without tools.
    applyUiBootParam();
    // A gallery link (`?demo-gallery`) opens the gallery's route, without tools.
    applyGalleryBootParam();
    // The builder's one-shot (`?demo-dashboard-builder=1`) leaves the address now;
    // the request was read when its module loaded.
    releaseBuilderParam();
    // A Netzplan link (`?demo-map=1`) opens the Netzplan's route, without tools.
    applyNetzplanBootParam();
    // A link's logo variant (`?demo-logo=workspace|classic`) for a kit's sidebar.
    applyLogoBootParam();
    // A link's colour mode (`?demo-theme=`) counts as the visitor's choice ...
    applyThemeBootParam();
    // ... else a branded demo opens in light unless the visitor chose a mode.
    applyBrandedThemeDefault(branded);
    // A link's focus mode (`?demo-focus=`), after the wipe; `classic` loads nothing.
    bootDemoFocus();
    // A link's desktop tabs (`?demo-desktop-tabs[=off]`), stored after the wipe.
    applyDesktopTabsBootParam();
    // A link's live edit (`?demo-live=<scene>`), played once the app is shown.
    applyLiveEditBootParam();
  }

  const meta = readDemoMeta();
  if (!isStudioOnboardingPreview()) syncLoginHint(bootSignedIn(meta));
  setInterfaceLanguageHint(bootInterfaceLanguage(meta), false);
  // A production build has evaluated `lib/i18n/i18n.ts` before this installer
  // (shared startup chunks), so it read the language stored before the wipe;
  // the app's first render waits on the language, so switching it here paints
  // the first screen in the boot language. A new onboarding user has no
  // account language sync to correct it later.
  adoptStoredInterfaceLanguage();
  // The kit picked in the Branding Studio, if any, before the theme feature
  // reads its storage; otherwise the app stays Original Macro.
  bootBrand();
  // The cast the world is made of follows the brand (store/world-pack.ts).
  applyBootWorldPack();
  // ... and the theme signals follow: a production build has evaluated the
  // theme module before this installer (shared startup chunks run first).
  resyncThemeSignals();
  // From here on the address follows what the page shows: the parameters
  // the steps above applied stay, and every change rewrites them
  // (url-state/). Not in a frame or the onboarding preview.
  startUrlStateSync();
  if (stateCodeWasUnreadable()) {
    detach(noticeUnreadableCode(), 'state code notice');
  }

  const store = new DemoStore(meta.locale);
  setDemoStore(store);
  // A UI kit variant's live frame shares the page's world (variants/frame-env.ts).
  applyVariantFrameEnvironment(store);
  installDemoNetwork();
  installDemoMedia();
  installAnalyticsStubs();
  // Before the app's own listener: a live host session may take failed chunks.
  installFailedLoadSeat();
  exposeDemoApi(store);

  // A store that cannot load fails every demo request instead of hanging it.
  detach(
    (async () => {
      try {
        await loadDemo(store);
      } catch (error) {
        store.fail(error);
        throw error;
      }
    })(),
    'demo load'
  );
}

if (DEMO_MODE) install();
