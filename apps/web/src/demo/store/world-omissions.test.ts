/**
 * What the Kira brand's world leaves out (`omits` in `seed/world/kira.ts`):
 * Fintaro's finance page, training chapters, commands and kits, at every
 * entry point. Every other brand keeps them.
 *
 *   bunx vitest run --project demo src/demo/store/world-omissions.test.ts
 */

import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import {
  createMemoryPaneStore,
  createSolidRouterHistory,
  createSplitRouter,
  type SplitRoutes,
} from '@app/lib/split-router';
import { createFakeSolidRouter } from '@app/lib/split-router/tests/fake-solid-router';
import { createTestPolicy } from '@app/lib/split-router/tests/fixtures';
import { appRoute, baseRoute, homeSplitRoute } from '@app/routes/routes';
import { useMobileDockViews } from '@components/app/mobile/mobile-dock-views';
import {
  isNavItemAvailable,
  SIDEBAR_NEXT_NAV_ITEMS,
} from '@components/app/sidebar-next/nav-items';
import { createAppSplitRouterMiddleware } from '@components/app/split-layout/split-router/app-middleware';
import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AGENT_COMMANDS } from '../agent/commands';
import {
  FINTARO_KIT_IDS,
  FINTARO_PERSONA,
  KIRA_KIT_IDS,
  KIRA_PERSONA,
} from '../agent/persona/persona';
import { AGENT_CHAPTERS, chaptersFor } from '../agent/scripts';
import { financeRoute } from '../finance/route';
import { meetingAiName } from '../meeting-live/ai-name';
import { ALPENBLICK_PACK } from '../seed/world/alpenblick';
import { KIRA_PACK } from '../seed/world/kira';
import { createRewriter, setRuntimeWorldRewriter } from '../seed/world/rewrite';
import {
  demoCommandOffered,
  demoKitOffered,
  demoNavShown,
  demoRouteShown,
} from '../settings/access';
import { DEMO_LINK_PRESETS } from '../settings/link';
import { applyBrandBootParam } from '../studio/engine/brand-request';
import { brandText, setAppliedIdentity } from '../studio/engine/identity';
import { applyBootWorldPack } from './world-pack';

vi.hoisted(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'true');
});
vi.mock('@components/app/split-layout/componentRegistry', () => ({
  resolveComponent: vi.fn(() => ({ type: 'mock-component' })),
}));
vi.mock('@service-storage/crm-access-authority', () => ({
  crmAccessAllowed: () => true,
}));
// The tabs a person added need the signed-in user's context.
vi.mock('@app/demo/sidebar-tabs/use-dock-views', () => ({
  useSidebarTabDockViews: () => () => [],
}));
vi.mock('@app/lib/analytics/posthog', async (original) => ({
  ...(await original<object>()),
  useFeatureFlag: () => () => ({ enabled: true }),
}));
vi.mock('@queries/team/teams', async (original) => ({
  ...(await original<object>()),
  useCurrentTeamQuery: () => ({
    isSuccess: true,
    data: { team: { id: 'team' } },
  }),
}));

const EVERY_GATE = {
  showNotifications: true,
  showForYou: true,
  showCustomers: true,
  showCalls: true,
  showReviews: true,
  showActivity: true,
  showExternal: true,
  showPasswords: true,
  showContracts: true,
  prefs: { order: [], hidden: new Set<string>() },
};
const OMITTED_CHAPTERS = [
  'fintaro-angebot',
  'fintaro-postfach',
  'fintaro-termin',
];
const OMITTED_COMMANDS = ['fintaro-offer', 'fintaro-inbox', 'fintaro-booking'];
/** Original Macro, both Fintaro kits and a customer's kit. */
const OTHER_BRANDS = [
  'macro',
  'fintaro-workspace',
  'fintaro-finance',
  'donautal',
];

/** What the installer does with a link that names a brand. */
function bootAs(brand: string): void {
  localStorage.clear();
  history.replaceState(null, '', `/?demo-tools&demo-brand=${brand}`);
  applyBrandBootParam();
  applyBootWorldPack();
}

function desktopIds(): string[] {
  return SIDEBAR_NEXT_NAV_ITEMS.filter((item) =>
    isNavItemAvailable(item, EVERY_GATE)
  ).map((item) => item.id);
}

function phoneIds(): string[] {
  return createRoot((dispose) => {
    const ids = useMobileDockViews()().map((view) => String(view.id));
    dispose();
    return ids;
  });
}

const ROUTES = {
  definitions: [
    baseRoute,
    { ...appRoute, children: [homeSplitRoute, financeRoute] },
  ],
  defaultRoute: () => ({ matches: [{ id: baseRoute.id, params: {} }] }),
} satisfies SplitRoutes;

/** The routes the panes show after opening `path` in the app. */
async function openedRoutes(path: string): Promise<(string | undefined)[]> {
  const solid = createFakeSolidRouter(`/app${path}`);
  return createRoot(async (dispose) => {
    const router = createSplitRouter({
      routes: ROUTES,
      history: () =>
        createSolidRouterHistory({
          location: solid.location,
          navigate: solid.navigate,
          base: '/app',
        }),
      paneStore: createMemoryPaneStore(),
      policy: createTestPolicy().policy,
      middleware: createAppSplitRouterMiddleware({
        isTouchDevice: () => false,
      }),
    });
    await router.settled();
    const shown = router
      .panes()
      .map((pane) => router.entry(pane)?.location.route.matches.at(-1)?.id);
    router.dispose();
    dispose();
    return shown;
  });
}

function presetIds(): string[] {
  return DEMO_LINK_PRESETS.filter(
    ({ options }) => !options.brand || demoKitOffered(options.brand)
  ).map((preset) => preset.id);
}

afterEach(() => {
  bootAs('macro');
  localStorage.clear();
  history.replaceState(null, '', '/');
});

describe.each(KIRA_KIT_IDS)('the world of the Kira kit %s', (kit) => {
  it('has no finance page: not on the desktop, not on the phone, not by address', async () => {
    bootAs(kit);
    expect(demoNavShown('finance')).toBe(false);
    expect(desktopIds()).not.toContain('finance');
    expect(desktopIds()).toContain('mail');
    expect(phoneIds()).not.toContain('finance');
    expect(phoneIds()).toContain('mail');
    expect(demoRouteShown('/finance')).toBe(false);
    expect(await openedRoutes('/finance')).toEqual([homeSplitRoute.id]);
    expect(await openedRoutes('/finance?s0.finance.booking=AB-4-119')).toEqual([
      homeSplitRoute.id,
    ]);
  });

  it('offers none of the Fintaro chapters or the commands that play them', () => {
    bootAs(kit);
    for (const touch of [false, true]) {
      expect(
        chaptersFor(touch).filter(({ id }) => id.startsWith('fintaro-'))
      ).toEqual([]);
    }
    expect(chaptersFor(false).map(({ id }) => id)).toContain('gesamter-ablauf');
    for (const id of OMITTED_COMMANDS) {
      expect(demoCommandOffered(id), id).toBe(false);
    }
    // These say the persona's name and stay, as Kira's.
    expect(demoCommandOffered('fintaro-introduce')).toBe(true);
    expect(demoCommandOffered('fintaro-train')).toBe(true);
  });

  it('offers no Fintaro kit and no link that opens one', () => {
    bootAs(kit);
    for (const id of FINTARO_KIT_IDS) expect(demoKitOffered(id)).toBe(false);
    for (const id of KIRA_KIT_IDS) expect(demoKitOffered(id)).toBe(true);
    expect(presetIds().filter((id) => id.startsWith('fintaro-'))).toEqual([]);
    expect(presetIds()).toContain('kira-gesamter-ablauf');
  });

  it('invites Kira to the simulated meeting', () => {
    bootAs(kit);
    expect(meetingAiName()).toBe(KIRA_PERSONA.name);
  });
});

describe.each(OTHER_BRANDS)('the world of the brand %s', (brand) => {
  it('keeps the finance page, the chapters, the commands and the kits', async () => {
    // A Kira boot before it leaves nothing behind.
    bootAs('kira');
    bootAs(brand);
    expect(desktopIds()).toContain('finance');
    expect(phoneIds()).toContain('finance');
    expect(await openedRoutes('/finance')).toEqual([financeRoute.id]);
    const chapters = chaptersFor(false).map(({ id }) => id);
    expect(chapters).toEqual(expect.arrayContaining(OMITTED_CHAPTERS));
    for (const id of OMITTED_COMMANDS) {
      expect(demoCommandOffered(id), id).toBe(true);
    }
    for (const id of FINTARO_KIT_IDS) expect(demoKitOffered(id)).toBe(true);
    expect(presetIds()).toHaveLength(DEMO_LINK_PRESETS.length);
    expect(meetingAiName()).toBe(FINTARO_PERSONA.name);
  });
});

describe('the interface texts in the Kira brand’s world', () => {
  /** Of what the world leaves out, a matching pattern, and the way out. */
  const NEVER_SHOWN =
    /^(demoSettings\.linkPreset(Fintaro|Invoice)|demoGallery\.brandFintaro$|demoAgentCommands\.fintaroAddressee$|brandingStudio\.originalNotice$)/;

  function textsOf(value: unknown, path: string[] = []): [string, string][] {
    if (typeof value === 'string') return [[path.join('.'), value]];
    if (typeof value !== 'object' || value === null) return [];
    return Object.entries(value).flatMap(([key, child]) =>
      textsOf(child, [...path, key])
    );
  }

  it.each([
    ['de', de],
    ['en', en],
  ] as const)(
    'name no other brand and not the default cast (%s)',
    (locale, texts) => {
      setRuntimeWorldRewriter(createRewriter(KIRA_PACK, locale));
      setAppliedIdentity({
        kitId: 'kira',
        appName: 'Kira Secure Suite',
        aiName: KIRA_PERSONA.name,
        headingFamily: 'sans-serif',
      });
      const named = textsOf(texts).filter(
        ([path, text]) =>
          !NEVER_SHOWN.test(path) &&
          /fintaro|alpenblick|\bmacro\b|\bLena Hofer\b/i.test(brandText(text))
      );
      setAppliedIdentity(undefined);
      expect(named).toEqual([]);
    }
  );
});

describe('the omissions', () => {
  it('are the Kira pack’s alone and name things that exist', () => {
    expect(ALPENBLICK_PACK.omits).toBeUndefined();
    const { omits } = KIRA_PACK;
    const navIds = SIDEBAR_NEXT_NAV_ITEMS.map((item) => item.id as string);
    const chapterIds = AGENT_CHAPTERS.map((chapter) => chapter.id);
    const commandIds = AGENT_COMMANDS.map((command) => command.id);
    expect(navIds).toEqual(expect.arrayContaining([...(omits?.nav ?? [])]));
    expect(omits?.chapters).toEqual(OMITTED_CHAPTERS);
    expect(chapterIds).toEqual(expect.arrayContaining(OMITTED_CHAPTERS));
    expect(commandIds).toEqual(
      expect.arrayContaining([...(omits?.commands ?? [])])
    );
  });
});
