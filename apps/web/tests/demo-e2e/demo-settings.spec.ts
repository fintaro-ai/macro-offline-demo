/**
 * Offline demo, end to end: "Tailor the demo" (src/demo/settings).
 *
 *   bun tests/demo-e2e/demo-settings.spec.ts http://localhost:3005/ \
 *     [--layout=desktop-de|phone-en] [--part=<id>,…] [--skip=switches,presets,link,shots] \
 *     [--out=<dir>] [--json=<file>]
 *
 * Without --layout it runs desktop German (1440×900) and phone English
 * (390×844, touch), each from a fresh world with `?demo-tools`:
 *
 * 1. Every switch the layout offers is turned off and on again in the demo
 *    controls. While it is off, its entry points (rail, More menu, dock, More
 *    sheet, create menu, Settings tabs and the part's own controls) are gone,
 *    its route shows the start page, its WebMCP tools and live agent chapters
 *    and commands are not offered; once it is on, all of them are back.
 * 2. Every preset is applied from the picker; the start page is captured.
 * 3. A copied link opens in a fresh context without `?demo-tools`: no demo
 *    controls, the original app minus the hidden parts, the parameters gone.
 *
 * It fails on page errors and on requests that tried to leave the page.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright';
import {
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  visitRoute,
  waitForDemo,
} from '../../src/demo/scripts/smoke';
import {
  DEMO_PARTS,
  type DemoPart,
  DRIVE_TYPE_NAV_IDS,
  partNeedsReload,
} from '../../src/demo/settings/parts';
import { DEMO_PRESETS } from '../../src/demo/settings/presets';

type Locale = 'de' | 'en';
type Layout = { name: string; viewport: DemoViewport; locale: Locale };
type Step = { name: string; ok: boolean; detail?: string; ms: number };
type Snapshot = Record<string, string[]>;

const LAYOUTS: Layout[] = [
  { name: 'desktop-de', viewport: 'desktop', locale: 'de' },
  { name: 'phone-en', viewport: 'phone', locale: 'en' },
];

/** Texts of the part-specific controls each check looks for. */
const TEXT = {
  de: {
    connectTools: 'Tools verbinden',
    inviteTeam: 'Team einladen',
    tutorial: 'Tutorial ansehen',
    tour: 'Rundgang durch diese Ansicht',
    agentItem: 'Live-Agent',
    favorites: 'Favoriten',
    recents: 'Zuletzt verwendet',
    composer: 'Woran sollen wir arbeiten?',
    newLabel: 'Neu',
    moreLabel: 'Mehr',
  },
  en: {
    connectTools: 'Connect tools',
    inviteTeam: 'Invite team',
    tutorial: 'Watch tutorial',
    tour: 'Tour this view',
    agentItem: 'Live agent',
    favorites: 'Favorites',
    recents: 'Recents',
    composer: 'What should we work on?',
    newLabel: 'New',
    moreLabel: 'More',
  },
} as const;

/** Routes whose first segment alone is no page: a path that is one. */
const ROUTE_SAMPLES: Record<string, string> = {
  pipeline: '/pipeline/demo-pipeline',
};

/**
 * Kinds of entry point a part lists although this layout shows none, so
 * nothing can disappear. Routines have no rail or dock entry, and their
 * Settings tab exists on touch only; recents have no nav entry (only the
 * desktop sidebar section, checked directly). The phone's navigation
 * (`MOBILE_NAV_VIEW_IDS`) has no notifications, For you, contracts,
 * activity or Branding Studio view, and its For you route is no page.
 */
const NO_ENTRY: Record<DemoViewport, Record<string, readonly string[]>> = {
  desktop: { routines: ['nav', 'settings'], recents: ['nav'] },
  phone: {
    routines: ['nav'],
    recents: ['nav'],
    notifications: ['nav'],
    'for-you': ['nav', 'route'],
    contracts: ['nav'],
    activity: ['nav'],
    'demo-studio': ['nav'],
  },
};

/** Routes that need an id; their first segment alone is no page. */
const ENTITY_ROUTES = new Set(['database']);

/** `#/connections` takes the whole app down in the demo, hidden or not. */
const SKIPPED_ROUTES = new Set(['connections']);

const args = process.argv.slice(2);
const flag = (name: string) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1];
const baseUrl = args.find((arg) => !arg.startsWith('--')) ?? '';
if (!baseUrl) {
  console.error('usage: bun tests/demo-e2e/demo-settings.spec.ts <demo url>');
  process.exit(2);
}
const outDir = resolve(flag('out') ?? 'tmp/demo-settings');
const skip = new Set((flag('skip') ?? '').split(',').filter(Boolean));
const onlyParts = flag('part')?.split(',').filter(Boolean);
const layouts = LAYOUTS.filter(
  (layout) => !flag('layout') || layout.name === flag('layout')
);

/** Longest a step may take: a switch visits every route of its part twice. */
const STEP_LIMIT_MS = 480_000;

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

function appUrl(layout: Layout, route = '/home', extra: string[] = []): string {
  const url = new URL(
    demoUrl(
      {
        baseUrl,
        locale: layout.locale,
        start: 'signed-in',
        reset: !extra.includes('keep'),
      },
      route
    )
  );
  url.searchParams.set('demo-tools', '');
  url.searchParams.set('demo-shell', '');
  return url.href.replace(/=(?=&|#|$)/g, '');
}

/** Waits (up to five minutes) until the dev server answers again. */
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    const up = await fetch(baseUrl, { signal: AbortSignal.timeout(5_000) })
      .then((response) => response.ok)
      .catch(() => false);
    if (up) return;
    await sleep(5_000);
  }
}

class Run {
  readonly steps: Step[] = [];
  readonly facts: Record<string, unknown> = {};
  readonly shots: string[] = [];

  readonly crashes: number[] = [];

  constructor(
    readonly layout: Layout,
    public page: Page,
    readonly context: BrowserContext
  ) {}

  get text() {
    return TEXT[this.layout.locale];
  }

  get phone() {
    return this.layout.viewport === 'phone';
  }

  async step(name: string, body: () => Promise<string | undefined | void>) {
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // A page that stops answering (the shared dev server restarting) ends
      // the step instead of the run.
      const limit = new Promise<never>((_, fail) => {
        timer = setTimeout(
          () => fail(new Error(`step took over ${STEP_LIMIT_MS / 1000}s`)),
          STEP_LIMIT_MS
        );
      });
      const detail = (await Promise.race([body(), limit])) ?? undefined;
      this.steps.push({ name, ok: true, detail, ms: Date.now() - started });
      console.log(`  ok   ${this.layout.name} ${name}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const panel = await this.panelState();
      const detail = panel ? `${message.split('\n')[0]} [${panel}]` : message;
      this.steps.push({ name, ok: false, detail, ms: Date.now() - started });
      console.log(
        `  FAIL ${this.layout.name} ${name} (${Date.now() - started} ms): ${detail.split('\n')[0]}`
      );
      await this.shot(`fail-${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}`);
      await this.closeOverlays();
      await this.recover();
    } finally {
      clearTimeout(timer);
    }
  }

  /** Where the demo controls are, when a step fails with them mounted. */
  async panelState(): Promise<string | undefined> {
    return this.page
      .evaluate(() => {
        const panel = document.querySelector('[data-demo-panel]');
        if (!panel) return undefined;
        const box = panel.getBoundingClientRect();
        const attrs = [...panel.attributes]
          .filter((attr) => attr.name.startsWith('data-'))
          .map((attr) => attr.name)
          .join(' ');
        return `panel top ${Math.round(box.top)} of ${innerHeight}; ${getComputedStyle(panel).transform}; ${attrs}`;
      })
      .catch(() => undefined);
  }

  /** After a failed step: back to a working page with the same choice. */
  async recover() {
    const alive = await this.page
      .locator('[data-sidebar-next-item], [data-mobile-dock-island]')
      .count()
      .catch(() => 0);
    if (alive > 0) return;
    // A crashed renderer (seen while other files hot-reload the shared dev
    // server) takes the page with it: carry on in a new one.
    const crashed = await this.page.evaluate(() => false).catch(() => true);
    if (crashed) {
      this.crashes.push(this.steps.length);
      await this.page.close().catch(() => undefined);
      this.page = await this.context.newPage();
    }
    await waitForServer();
    await this.page.goto(appUrl(this.layout, '/home', ['keep']), {
      waitUntil: 'domcontentloaded',
      timeout: 120_000,
    });
    await waitForDemo(this.page, 600);
    await this.page.waitForTimeout(1000);
    await this.closeOverlays();
  }

  async shot(name: string): Promise<string> {
    const file = join(outDir, `${this.layout.name}-${name}.png`);
    await this.page.screenshot({ path: file }).catch(() => undefined);
    this.shots.push(file);
    return file;
  }

  async closeOverlays() {
    for (let i = 0; i < 3; i++) {
      await this.page.keyboard.press('Escape').catch(() => undefined);
      await sleep(150);
    }
  }

  async go(route: string) {
    await visitRoute(this.page, route, 400, 15_000);
  }

  /**
   * The split router drops the first hash change after a redirect that lands
   * on the entry before it (the app's own redirects do the same): spend it
   * on a throwaway change, then go home.
   */
  async settleAfterRedirect() {
    await this.go('/home?after-redirect');
    await this.go('/home');
  }

  /** Opens the demo controls with the switches expanded. */
  async openControls() {
    const page = this.page;
    if ((await page.locator('[data-demo-settings]').count()) === 0) {
      if (this.phone) {
        await this.openMoreSheet();
        await page.locator('[data-demo-more-item]').click();
      } else {
        await page.locator('[data-demo-shell-trigger] button').click();
      }
      await page.locator('[data-demo-panel]').waitFor({ timeout: 10_000 });
      // The controls open on the overview; the switches are on Options.
      if ((await page.locator('[data-demo-options]').count()) === 0) {
        await page
          .locator('[data-demo-panel]')
          .locator('label', { hasText: /^(Optionen|Options)$/ })
          .click();
      }
      await page.locator('[data-demo-settings]').waitFor({ timeout: 10_000 });
    }
    await this.panelSettled();
    if ((await page.locator('[data-demo-settings-part]').count()) === 0) {
      await page.locator('[data-demo-settings-toggle]').click();
    }
  }

  /**
   * Waits out the sheet's slide: an Escape that lands before it moved
   * leaves the drawer closing without a transition to end, parked off-screen.
   */
  async panelSettled() {
    await this.page
      .waitForFunction(
        () =>
          !document
            .querySelector('[data-demo-panel]')
            ?.hasAttribute('data-transitioning'),
        undefined,
        { timeout: 5_000 }
      )
      .catch(() => undefined);
  }

  async closeControls() {
    if ((await this.page.locator('[data-demo-settings]').count()) === 0) return;
    await this.panelSettled();
    await this.page.keyboard.press('Escape');
    await this.page
      .locator('[data-demo-settings]')
      .waitFor({ state: 'detached', timeout: 5_000 })
      .catch(() => undefined);
  }

  async openMoreSheet() {
    await this.page
      .locator('[data-mobile-dock-island]')
      .getByRole('button', { name: /More views|Weitere Ansichten/ })
      .click();
    await this.page.waitForTimeout(400);
  }

  /** Turns a part on or off in the controls; waits out a reload it asks for. */
  async setPart(part: DemoPart, shown: boolean) {
    const page = this.page;
    await this.openControls();
    const toggle = page.locator(`[data-demo-settings-part="${part.id}"]`);
    await toggle.scrollIntoViewIfNeeded();
    const checked = (await toggle.getAttribute('data-checked')) !== null;
    if (checked === shown) return this.closeControls();
    if (partNeedsReload(part)) {
      await Promise.all([
        page.waitForEvent('load', { timeout: 60_000 }),
        toggle.click(),
      ]);
      await waitForDemo(page, 400);
      // The controls reopen after a reload they asked for.
      await page.locator('[data-demo-settings]').waitFor({ timeout: 10_000 });
    } else {
      await toggle.click();
    }
    const now = (await toggle.getAttribute('data-checked')) !== null;
    if (now !== shown) throw new Error(`switch ${part.id} did not turn`);
    await this.closeControls();
  }

  /** What the page offers right now, per kind of entry point. */
  async snapshot(part: DemoPart): Promise<Snapshot> {
    const page = this.page;
    const snap: Snapshot = {};
    const apply = part.apply;
    await this.go('/home');

    if (apply.nav?.length) snap.nav = await this.navEntries();
    if (apply.creatables?.length) snap.create = await this.createEntries();
    // Phones open Settings as a sheet on one tab; its tab list (the same
    // availability check) is compared on desktop only.
    if (apply.settingsTabs?.length && !this.phone) {
      snap.settings = await this.settingsTabs();
    }
    if (apply.webmcpTools?.length || part.id === 'demo-webmcp') {
      snap.tools = await page.evaluate(
        () =>
          window.__MACRO_DEMO__?.webmcp?.state().tools.map((t) => t.name) ?? []
      );
    }
    if (
      apply.chapters?.length ||
      apply.commands?.length ||
      part.id === 'demo-agent'
    ) {
      // Chapters from the agent; the commands it offers are its WebMCP tools.
      snap.agent = await page.evaluate(() => {
        const demo = window.__MACRO_DEMO__;
        const chapters =
          demo?.agent?.chapters().map((c) => `chapter:${c.id}`) ?? [];
        const commands =
          demo?.webmcp
            ?.state()
            .tools.filter((tool) => tool.kind !== 'read')
            .map((tool) => `command:${tool.name.replaceAll('_', '-')}`) ?? [];
        return [...chapters, ...commands];
      });
    }
    if (apply.routes?.length) {
      snap.route = [];
      for (const route of apply.routes) {
        if (SKIPPED_ROUTES.has(route)) continue;
        const visit = async () => {
          await this.go(ROUTE_SAMPLES[route] ?? `/${route}`);
          await page.waitForTimeout(300);
          return page.evaluate(() => location.hash.split('?')[0]);
        };
        let landed = await visit();
        if (landed === '#/home') {
          // The router may have dropped this hash change (see
          // settleAfterRedirect): a real fallback lands on the start page twice.
          await this.settleAfterRedirect();
          landed = await visit();
          if (landed === '#/home') await this.settleAfterRedirect();
        }
        snap.route.push(`${route}:${landed}`);
      }
    }
    const direct = await this.direct(part);
    if (direct) snap.direct = direct;
    return snap;
  }

  /** The rail and its More menu, or the dock and its More sheet. */
  async navEntries(): Promise<string[]> {
    const page = this.page;
    if (this.phone) {
      const dock = await page
        .locator('[data-mobile-dock-island] [aria-label]')
        .evaluateAll((els) =>
          els.map((el) => el.getAttribute('aria-label') ?? '')
        );
      await this.openMoreSheet();
      const more = await page
        .locator('[role=dialog] [aria-label]')
        .evaluateAll((els) =>
          els.map((el) => el.getAttribute('aria-label') ?? '')
        );
      await this.closeOverlays();
      // A view moves between the dock and the More sheet as others leave:
      // compare the views, not where they sit.
      return [...new Set([...dock, ...more])].map((label) => `view:${label}`);
    }
    const rail = await page
      .locator('[data-sidebar-next-item]')
      .evaluateAll((els) =>
        els.map((el) => el.getAttribute('data-sidebar-next-item') ?? '')
      );
    await page.locator('[data-sidebar-next-item="more"]').first().click();
    await page.waitForTimeout(400);
    const more = await page
      .getByRole('menuitem')
      .evaluateAll((els) => els.map((el) => el.textContent?.trim() ?? ''));
    await this.closeOverlays();
    return [...rail.map((id) => `rail:${id}`), ...more.map((t) => `more:${t}`)];
  }

  /**
   * The create menu ("New"), whose entries are also commands and hotkeys.
   * On the phone's start page "New" opens quick actions; their "More" opens
   * the full list.
   */
  async createEntries(): Promise<string[]> {
    const page = this.page;
    const scope = this.phone
      ? page.locator('[data-mobile-dock-island]')
      : page.locator('[data-ui="sidebar-rail"], nav, aside').first();
    await scope
      .getByRole('button', { name: new RegExp(`^${this.text.newLabel}`) })
      .first()
      .click();
    await page.waitForTimeout(500);
    if (this.phone) {
      await page
        .getByRole('button', { name: new RegExp(`^${this.text.moreLabel}$`) })
        .first()
        .click();
      await page.waitForTimeout(600);
    }
    const entries = await page
      .locator('[role=menuitem], [role=option], [role=dialog] button')
      .evaluateAll((els) =>
        els.map((el) => el.textContent?.trim().slice(0, 40) ?? '')
      );
    await this.closeOverlays();
    return entries.filter(Boolean);
  }

  async settingsTabs(): Promise<string[]> {
    const page = this.page;
    await this.go('/settings');
    const rows = page.locator(
      '[data-view-sidebar] nav a, [data-view-sidebar] nav button'
    );
    await rows
      .first()
      .waitFor({ timeout: 15_000 })
      .catch(async () => {
        this.facts.settingsMiss = await page.evaluate(() => location.hash);
        await this.shot('settings-missing');
      });
    await page.waitForTimeout(500);
    const tabs = await rows.evaluateAll((els) =>
      els.map((el) => el.textContent?.trim().slice(0, 40) ?? '')
    );
    await this.go('/home');
    return tabs.filter(Boolean);
  }

  /** Each part's own controls, where this layout has them. */
  async direct(part: DemoPart): Promise<string[] | undefined> {
    const page = this.page;
    const text = this.text;
    const has = async (needle: string) =>
      page.evaluate((value) => document.body.innerText.includes(value), needle);
    const desktopOnly = async (needles: string[]) => {
      if (this.phone) return undefined;
      const found: string[] = [];
      for (const needle of needles) if (await has(needle)) found.push(needle);
      return found;
    };
    switch (part.id) {
      case 'connect-tools':
      case 'integrations-settings':
        return desktopOnly([text.connectTools]);
      case 'invite-team':
        return desktopOnly([text.inviteTeam]);
      case 'tutorial-videos':
        return desktopOnly([text.tutorial]);
      case 'favorites':
        return desktopOnly([text.favorites]);
      case 'recents': {
        if (this.phone) return undefined;
        // With `?demo-tools` Recents hides until its rows load
        // (`demoCompactRecents`): wait for its nav before sampling.
        await page
          .locator(`[aria-label="${text.recents}"]`)
          .first()
          .waitFor({ state: 'attached', timeout: 5000 })
          .catch(() => undefined);
        return desktopOnly([text.recents]);
      }
      case 'home-composer':
        return desktopOnly([text.composer]);
      case 'voice-input': {
        if (this.phone) return undefined;
        const mics = await page
          .locator(
            'button[aria-label="Diktat starten"], button[aria-label="Start dictation"]'
          )
          .count();
        return mics > 0 ? ['microphone'] : [];
      }
      case 'view-tours':
      case 'demo-agent': {
        if (this.phone) {
          if (part.id === 'view-tours') return undefined;
          await this.openMoreSheet();
          const found = await page.locator('[data-demo-more-agent]').count();
          await this.closeOverlays();
          return found > 0 ? ['more-agent'] : [];
        }
        await page.locator('[data-sidebar-next-item="help"]').click();
        await page.waitForTimeout(300);
        const items = await page
          .getByRole('menuitem')
          .evaluateAll((els) => els.map((el) => el.textContent?.trim() ?? ''));
        await this.closeOverlays();
        const needle = part.id === 'view-tours' ? text.tour : text.agentItem;
        return items.filter((item) => item === needle);
      }
      case 'ai-entries': {
        const channel = await page.evaluate(
          () =>
            window.__MACRO_DEMO__?.store
              .table<{ id: string }>('channels')
              .list()[0]?.id
        );
        if (!channel || this.phone) return undefined;
        await this.go(`/channel/${channel}`);
        await page.waitForTimeout(800);
        const found = await page.getByRole('button', { name: /^Chat/ }).count();
        await this.go('/home');
        return found > 0 ? ['chat-with-agent'] : [];
      }
      case 'demo-studio': {
        await this.openControls();
        const found = await page
          .locator('[data-demo-panel] button', {
            hasText: /Branding Studio|Studio/,
          })
          .count();
        await this.closeControls();
        return found > 0 ? ['panel-studio'] : [];
      }
      case 'demo-webmcp': {
        await this.openControls();
        const found = await page.locator('[data-demo-webmcp-section]').count();
        await this.closeControls();
        return found > 0 ? ['panel-webmcp'] : [];
      }
      default:
        return undefined;
    }
  }
}

/** What must be gone while the part is hidden. */
function expectHidden(
  layout: Layout,
  part: DemoPart,
  shown: Snapshot,
  hidden: Snapshot
): string[] {
  const problems: string[] = [];
  const missing = (kind: string) =>
    (shown[kind] ?? []).filter(
      (entry) => !(hidden[kind] ?? []).includes(entry)
    );
  const added = (kind: string) =>
    (hidden[kind] ?? []).filter(
      (entry) => !(shown[kind] ?? []).includes(entry)
    );

  for (const kind of ['nav', 'create', 'settings']) {
    if (!shown[kind] || NO_ENTRY[layout.viewport][part.id]?.includes(kind))
      continue;
    if (missing(kind).length === 0)
      problems.push(`${kind}: nothing disappeared`);
    if (added(kind).length > 0)
      problems.push(`${kind}: new ${added(kind).join(', ')}`);
  }
  for (const tool of part.apply.webmcpTools ?? []) {
    if (hidden.tools?.includes(tool))
      problems.push(`tool ${tool} still offered`);
  }
  if (part.id === 'demo-webmcp' && (hidden.tools?.length ?? 0) > 0) {
    problems.push(`${hidden.tools?.length} WebMCP tools still offered`);
  }
  for (const chapter of part.apply.chapters ?? []) {
    if (hidden.agent?.includes(`chapter:${chapter}`))
      problems.push(`chapter ${chapter} still offered`);
  }
  for (const command of part.apply.commands ?? []) {
    if (hidden.agent?.includes(`command:${command}`))
      problems.push(`command ${command} still offered`);
  }
  if (part.id === 'demo-agent' && (hidden.agent?.length ?? 0) > 0) {
    problems.push('the live agent is still there');
  }
  // Only a route that is a page while shown can fall back while hidden.
  const pages = (shown.route ?? []).filter(
    (entry) => !entry.endsWith(':#/home')
  );
  for (const page of pages) {
    const route = page.slice(0, page.indexOf(':'));
    const entry = hidden.route?.find((item) => item.startsWith(`${route}:`));
    if (!entry?.endsWith(':#/home'))
      problems.push(`route ${entry ?? route} did not fall back`);
  }
  if (shown.direct && shown.direct.length === 0) {
    problems.push('own control not found while shown');
  }
  if (hidden.direct && hidden.direct.length > 0) {
    problems.push(`own control still there: ${hidden.direct.join(', ')}`);
  }
  return problems;
}

function sameSnapshot(a: Snapshot, b: Snapshot): string[] {
  const problems: string[] = [];
  for (const kind of Object.keys(a)) {
    const lost = (a[kind] ?? []).filter(
      (entry) => !(b[kind] ?? []).includes(entry)
    );
    const gained = (b[kind] ?? []).filter(
      (entry) => !(a[kind] ?? []).includes(entry)
    );
    if (lost.length || gained.length) {
      problems.push(
        `${kind} differs after turning it on again (lost ${lost.join(', ') || '-'}; new ${gained.join(', ') || '-'})`
      );
    }
  }
  return problems;
}

async function runSwitches(run: Run) {
  const parts = DEMO_PARTS.filter(
    (part) => !onlyParts || onlyParts.includes(part.id)
  );
  const results: Record<string, unknown> = {};
  for (const part of parts) {
    await run.step(`switch ${part.id}`, async () => {
      // An opt-in part (`drive-types`) starts off: switch it on first.
      const optIn = !part.shownByDefault;
      if (optIn) await run.setPart(part, true);
      // A part whose only nav entries are Drive type entries (Databases)
      // has them only while the opt-in `drive-types` part shows.
      const typeEntries =
        !optIn &&
        (part.apply.nav?.length ?? 0) > 0 &&
        (part.apply.nav ?? []).every((id) =>
          (DRIVE_TYPE_NAV_IDS as readonly string[]).includes(id)
        );
      const driveTypes = DEMO_PARTS.find((each) => each.id === 'drive-types');
      if (typeEntries && driveTypes) await run.setPart(driveTypes, true);
      const shown = await run.snapshot(part);
      await run.setPart(part, false);
      const hidden = await run.snapshot(part);
      const problems = expectHidden(run.layout, part, shown, hidden);
      await run.setPart(part, true);
      const again = await run.snapshot(part);
      problems.push(...sameSnapshot(shown, again));
      // Back to the original app for the next part.
      if (optIn) await run.setPart(part, false);
      if (typeEntries && driveTypes) await run.setPart(driveTypes, false);
      // The part's main route is a page while it is shown.
      const main = shown.route?.find(
        (entry) => !ENTITY_ROUTES.has(entry.slice(0, entry.indexOf(':')))
      );
      const noPage = NO_ENTRY[run.layout.viewport][part.id]?.includes('route');
      if (main?.endsWith(':#/home') && !noPage)
        problems.push(`main route is no page while shown: ${main}`);
      results[part.id] = {
        checked: Object.keys(shown),
        gone: Object.fromEntries(
          Object.keys(shown).map((kind) => [
            kind,
            (shown[kind] ?? []).filter(
              (entry) => !(hidden[kind] ?? []).includes(entry)
            ).length,
          ])
        ),
      };
      if (problems.length > 0) throw new Error(problems.join('; '));
      return Object.keys(shown).join(',') || 'nothing on this layout';
    });
  }
  run.facts.switches = results;
}

/** The hidden parts the page stores (`macro-demo:settings`). */
async function storedHidden(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    try {
      const raw = localStorage.getItem('macro-demo:settings');
      return raw
        ? ((JSON.parse(raw) as { hidden?: string[] }).hidden ?? [])
        : [];
    } catch {
      return [];
    }
  });
}

/** Picks a preset from the picker; waits out the reload it may ask for. */
async function pickPreset(run: Run, index: number) {
  const target = DEMO_PRESETS[index];
  if (!target) throw new Error(`no preset ${index}`);
  const before = await storedHidden(run.page);
  const reloads = DEMO_PARTS.some(
    (part) =>
      partNeedsReload(part) &&
      before.includes(part.id) !== target.hidden.includes(part.id)
  );
  await run.openControls();
  await run.page.locator('[data-demo-settings-preset]').click();
  const pick = run.page.locator('[role=option]').nth(index);
  await pick.waitFor({ timeout: 5_000 });
  if (reloads) {
    await Promise.all([
      run.page.waitForEvent('load', { timeout: 60_000 }),
      pick.click(),
    ]);
    await waitForDemo(run.page, 400);
  } else {
    await pick.click();
  }
  await run.page.waitForTimeout(400);
}

async function runPresets(run: Run) {
  for (const [index, preset] of DEMO_PRESETS.entries()) {
    await run.step(`preset ${preset.id}`, async () => {
      await pickPreset(run, index);
      await run.openControls();
      const selected = await run.page
        .locator('[data-demo-settings-preset]')
        .getAttribute('data-demo-settings-preset');
      const count = Number(
        await run.page
          .locator('[data-demo-settings]')
          .getAttribute('data-hidden-count')
      );
      await run.closeControls();
      if (selected !== preset.id) throw new Error(`picker shows ${selected}`);
      if (count !== preset.hidden.length) {
        throw new Error(
          `hidden count ${count}, preset hides ${preset.hidden.length}`
        );
      }
      await run.go('/home');
      await run.page.waitForTimeout(800);
      await run.shot(`preset-${preset.id}`);
      return `${count} hidden`;
    });
  }
}

async function runLink(run: Run, browser: Browser) {
  let link = '';
  await run.step('copy a link', async () => {
    await pickPreset(
      run,
      DEMO_PRESETS.findIndex((preset) => preset.id === 'sales')
    );
    await run.openControls();
    const copy = async () => {
      await run.page.locator('[data-demo-settings-copy]').click();
      await run.page.waitForTimeout(300);
      return run.page.evaluate(() => navigator.clipboard.readText());
    };
    // A preset as it is travels by name; a change by hand turns it into
    // the list of hidden parts.
    const preset = await copy();
    if (!preset.includes('demo-preset=sales'))
      throw new Error(`preset link ${preset}`);
    await run.page.locator('[data-demo-settings-part="calendar"]').click();
    link = await copy();
    await run.closeControls();
    const hide = new URL(link).searchParams.get('demo-hide') ?? '';
    if (!hide.split(',').includes('calendar')) throw new Error(`link ${link}`);
    if (link.includes('demo-tools')) throw new Error('link carries demo-tools');
    return `${preset.replace(baseUrl, '')} then ${link.replace(baseUrl, '')}`;
  });
  if (!link) return;

  await run.step(
    'open the link in a fresh context without demo tools',
    async () => {
      const { context, collector } = await openDemoContext(browser, {
        baseUrl,
        viewport: run.layout.viewport,
        locale: run.layout.locale,
      });
      try {
        const fresh = await context.newPage();
        const url = new URL(link);
        url.searchParams.set('demo-fast', '');
        url.searchParams.set('demo-start', 'signed-in');
        url.searchParams.set('demo-locale', run.layout.locale);
        await fresh.goto(url.href.replace(/=(?=&|#|$)/g, ''), {
          waitUntil: 'domcontentloaded',
          timeout: 120_000,
        });
        await waitForDemo(fresh, 600);
        await fresh.waitForTimeout(1500);
        const state = await fresh.evaluate(() => ({
          search: location.search,
          trigger: document.querySelectorAll(
            '[data-demo-shell-trigger], [data-demo-panel]'
          ).length,
          agent: Boolean(window.__MACRO_DEMO__?.agent),
          rail: [...document.querySelectorAll('[data-sidebar-next-item]')].map(
            (el) => el.getAttribute('data-sidebar-next-item')
          ),
          dock: [
            ...document.querySelectorAll(
              '[data-mobile-dock-island] [aria-label]'
            ),
          ].map((el) => el.getAttribute('aria-label')),
        }));
        const file = join(outDir, `${run.layout.name}-link-fresh.png`);
        await fresh.screenshot({ path: file });
        run.shots.push(file);
        run.facts.link = {
          ...state,
          pageErrors: collector.pageErrors,
          external: collector.externalRequests,
        };
        const problems: string[] = [];
        if (/demo-(preset|hide|show)/.test(state.search))
          problems.push(`parameters left: ${state.search}`);
        if (state.trigger > 0) problems.push('demo controls shown');
        if (state.agent) problems.push('live agent present');
        if (state.rail.includes('branding-studio'))
          problems.push('Branding Studio entry');
        if (state.rail.includes('calendar'))
          problems.push('calendar still in the rail');
        if (state.dock.some((label) => /Calendar|Kalender/.test(label ?? '')))
          problems.push('calendar still in the dock');
        if (collector.pageErrors.length)
          problems.push(`page errors: ${collector.pageErrors.join(' | ')}`);
        if (collector.externalRequests.length)
          problems.push(`external: ${collector.externalRequests.join(' ')}`);
        if (problems.length) throw new Error(problems.join('; '));
        return state.search || '(clean URL)';
      } finally {
        await context.close();
      }
    }
  );
}

async function runShots(run: Run, browser: Browser) {
  await run.step('screenshots of the section', async () => {
    await run.openControls();
    await run.page.locator('[data-demo-settings]').scrollIntoViewIfNeeded();
    await run.shot('section-light');
    if (!run.phone) {
      await run.page.emulateMedia({ colorScheme: 'dark' });
      await run.page.evaluate(() =>
        document.documentElement.setAttribute('data-theme-light', 'false')
      );
      await run.page.waitForTimeout(400);
      await run.shot('section-dark');
      await run.page.emulateMedia({ colorScheme: 'light' });
      await run.page.evaluate(() =>
        document.documentElement.setAttribute('data-theme-light', 'true')
      );
    }
    await run.closeControls();
  });
  void browser;
}

async function runLayout(browser: Browser, layout: Layout) {
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport: layout.viewport,
    locale: layout.locale,
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: new URL(baseUrl).origin,
  });
  const page = await context.newPage();
  const run = new Run(layout, page, context);
  await waitForServer();
  await page.goto(appUrl(layout), {
    waitUntil: 'domcontentloaded',
    timeout: 180_000,
  });
  await waitForDemo(page, 600, 180_000);
  await page.waitForTimeout(1500);
  await run.closeOverlays();

  if (!skip.has('shots')) await runShots(run, browser);
  if (!skip.has('switches')) await runSwitches(run);
  if (!skip.has('presets')) await runPresets(run);
  if (!skip.has('link')) await runLink(run, browser);

  run.facts.crashes = run.crashes;
  run.facts.pageErrors = collector.pageErrors;
  run.facts.externalRequests = collector.externalRequests;
  if (collector.pageErrors.length) {
    run.steps.push({
      name: 'no page errors',
      ok: false,
      detail: collector.pageErrors.join(' | '),
      ms: 0,
    });
  }
  if (collector.externalRequests.length) {
    run.steps.push({
      name: 'no external requests',
      ok: false,
      detail: collector.externalRequests.join(' '),
      ms: 0,
    });
  }
  await context.close();
  return {
    layout: layout.name,
    steps: run.steps,
    facts: run.facts,
    screenshots: run.shots,
  };
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const browser = await loadPlaywright().chromium.launch();
  const reports = [];
  try {
    for (const layout of layouts)
      reports.push(await runLayout(browser, layout));
  } finally {
    await browser.close();
  }
  let failed = 0;
  for (const report of reports) {
    const bad = report.steps.filter((step) => !step.ok);
    failed += bad.length;
    console.log(
      `${report.layout}: ${report.steps.length - bad.length}/${report.steps.length} steps passed, ` +
        `${(report.facts.pageErrors as string[]).length} page errors, ` +
        `${(report.facts.externalRequests as string[]).length} external requests`
    );
    for (const step of bad) console.log(`  FAIL ${step.name}: ${step.detail}`);
  }
  const json = flag('json');
  if (json) writeFileSync(json, JSON.stringify(reports, null, 2));
  process.exit(failed > 0 ? 1 : 0);
}

await main();
