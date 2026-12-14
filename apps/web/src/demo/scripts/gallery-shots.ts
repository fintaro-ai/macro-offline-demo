/**
 * Screenshots for the demo gallery (`?demo-gallery`, `gallery/`) and the
 * demo overview the Demo button opens (`ui/overview.tsx`): one desktop and
 * one phone shot per card, written with the manifest both read. Run it against a served static build (`smoke.ts` explains the
 * base URL), from `apps/web`:
 *
 *   bun src/demo/scripts/gallery-shots.ts http://localhost:3006/app/ \
 *     [--out=public/demo-gallery] [--locale=de|en] \
 *     [--devices=desktop,phone] \
 *     [--sections=kits,logo,start,features,dashboards,files,options,modules] \
 *     [--cards=<id>,<id>] [--format=webp|png] [--quality=0.8] \
 *     [--desktop-width=720] [--phone-width=390] [--settle=800] \
 *     [--timeout=120000] [--json=<report file>]
 *
 * A look card's shot opens the card's own link (`galleryLink`, plus
 * `demo-fast`). An overview card that opens something in the app (a
 * feature, a file, an option: `shotOf` in `gallery/overview-cards.ts`)
 * opens the plain demo with its tools (`demo-tools`, `demo-shell`), presses
 * Alt+Shift+D for the overview (on a phone the dock's More menu) and clicks
 * the card's own button, so the shot
 * shows what that click opens. A card that opens a page in a new tab (a
 * `page` action: the dashboard builder, a live scene, the workspace
 * dashboard; not the hosted-only original Warmthunder) opens that page
 * itself, with the language and `demo-fast`; a live scene's shot waits until
 * its run has finished (`[data-demo-live-dock][data-status="finished"]`).
 * A Modules route no card covers (`MODULE_SHOTS` in
 * `gallery/module-cards.ts`, section `modules`) opens on the plain demo with
 * `demo-clean` and the route's hash. Either way in a
 * fresh context with its colour scheme: desktop 1440x900, phone 390x844 with
 * touch, both at device scale factor 1. It waits for the demo (`waitForDemo`)
 * and, for a UI kit variant, for its root and its live frame's ready
 * (`iframe[data-kit-live-frame][data-ready]`), then for a quiet page and
 * `--settle` ms. The viewport is scaled down in the browser to the thumbnail
 * width and encoded as WebP (or PNG), so no image library is needed. Every
 * request that leaves the page is aborted.
 *
 * Files are `<card>.<device>.<locale>.<ext>` in `--out`; `manifest.json`
 * there is merged, so runs per language or per section add up, and shots of
 * cards that no longer exist are dropped. Exits 1 when a shot failed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright';
import {
  GALLERY_CARDS,
  GALLERY_DEVICES,
  type GalleryCard,
  type GalleryDevice,
  galleryBase,
  galleryLink,
  opensKit,
} from '../gallery/cards';
import {
  type GalleryShot,
  mergeGalleryManifests,
  parseGalleryManifest,
  shotFileName,
} from '../gallery/manifest';
import { MODULE_SHOTS } from '../gallery/module-cards';
import {
  OVERVIEW_CARDS,
  type OverviewCard,
  pageHref,
  shotOf,
} from '../gallery/overview-cards';
import { LIVE_PARAM } from '../live-edit/request';
import { ORIGINAL_CHOICE } from '../settings/choice';
import { demoLink } from '../settings/link';
import {
  loadPlaywright,
  trackTraffic,
  waitForDemo,
  waitForQuiet,
} from './smoke';

type Format = 'webp' | 'png';

/**
 * What one shot photographs: a gallery look (opened by its link) or an
 * overview card that opens something in the app (opened by its button).
 */
export type ShotCard =
  | { id: string; theme: 'light' | 'dark'; look: GalleryCard }
  | { id: string; theme: 'light' | 'dark'; app: OverviewCard }
  | { id: string; theme: 'light' | 'dark'; page: OverviewCard; path: string }
  | { id: string; theme: 'light' | 'dark'; route: string };

/** A card that opens a page of this build in a new tab, shot on that page. */
function pageShot(card: OverviewCard): ShotCard[] {
  if (card.action.kind !== 'page') return [];
  if (card.needs?.includes('hosted')) return [];
  return [{ id: card.id, theme: 'light', page: card, path: card.action.path }];
}

/**
 * Every card a run can shoot: the looks, then the overview's app cards and
 * its page cards.
 */
export const SHOT_CARDS: readonly ShotCard[] = [
  ...GALLERY_CARDS.map(
    (card): ShotCard => ({ id: card.id, theme: card.theme, look: card })
  ),
  ...OVERVIEW_CARDS.filter((card) => shotOf(card) === 'app').map(
    (card): ShotCard => ({ id: card.id, theme: 'light', app: card })
  ),
  ...OVERVIEW_CARDS.flatMap(pageShot),
  // The Modules section's routes no card covers (`gallery/module-cards.ts`).
  ...MODULE_SHOTS.map(
    (shot): ShotCard => ({ id: shot.id, theme: 'light', route: shot.route })
  ),
];

/** The sections `--sections` names: the gallery's and the overview's. */
function sectionOf(card: ShotCard): string {
  if ('look' in card) return card.look.section;
  if ('route' in card) return 'modules';
  return 'app' in card ? card.app.section : card.page.section;
}

export type GalleryShotsOptions = {
  baseUrl: string;
  outDir: string;
  locale: 'de' | 'en';
  devices: readonly GalleryDevice[];
  cards: readonly ShotCard[];
  format: Format;
  quality: number;
  desktopWidth: number;
  phoneWidth: number;
  settleMs: number;
  timeoutMs: number;
};

export type ShotResult = {
  card: string;
  device: GalleryDevice;
  file?: string;
  ready: boolean;
  durationMs: number;
  error?: string;
};

const VIEWPORTS: Record<GalleryDevice, Parameters<Browser['newContext']>[0]> = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  },
};

/** The phone dock's More button (`mobile.views`). */
const MORE_VIEWS = { de: 'Weitere Ansichten', en: 'More views' } as const;

function isLocal(url: string, origin: string): boolean {
  if (/^(data|blob|about):/.test(url)) return true;
  try {
    return new URL(url).origin === origin;
  } catch {
    return true;
  }
}

/** The card's link from the build at `baseUrl`, with no simulated delays. */
export function shotUrl(
  baseUrl: string,
  card: GalleryCard,
  locale: string
): string {
  const url = new URL(galleryLink(baseUrl, card, locale));
  url.searchParams.set('demo-fast', '');
  return url.href.replace(/=(?=&|#|$)/g, '');
}

/**
 * The page an overview card's shot starts on: the plain demo (Macro's
 * interface and brand, light, signed in) with its tools, so the Demo button
 * and Alt+Shift+D are there, and no simulated delays.
 */
export function overviewShotUrl(baseUrl: string, locale: string): string {
  const url = new URL(
    demoLink(galleryBase(baseUrl), ORIGINAL_CHOICE, {
      ui: 'macro',
      brand: 'macro',
      theme: 'light',
      language: locale,
      start: 'signed-in',
      focus: 'classic',
    })
  );
  for (const flag of ['demo-tools', 'demo-shell', 'demo-fast']) {
    url.searchParams.set(flag, '');
  }
  // `demo-clean` would hide the shell, and with it the phone's way in.
  url.searchParams.delete('demo-clean');
  return url.href.replace(/=(?=&|#|$)/g, '');
}

/**
 * A module's route on the plain demo (Macro's interface and brand, light,
 * signed in, the original parts), without the demo's tools or chrome.
 */
export function routeShotUrl(
  baseUrl: string,
  route: string,
  locale: string
): string {
  const url = new URL(
    demoLink(galleryBase(baseUrl), ORIGINAL_CHOICE, {
      ui: 'macro',
      brand: 'macro',
      theme: 'light',
      language: locale,
      start: 'signed-in',
      focus: 'classic',
    })
  );
  url.searchParams.set('demo-fast', '');
  url.searchParams.set('demo-clean', '');
  url.hash = `#${route}`;
  return url.href.replace(/=(?=&|#|$)/g, '');
}

/**
 * The page a `page` card opens, from the build at `baseUrl`: in the shot's
 * language and without simulated delays, signed in.
 */
export function pageShotUrl(
  baseUrl: string,
  path: string,
  locale: string
): string {
  const url = new URL(pageHref(galleryBase(baseUrl), path));
  url.searchParams.set('demo-locale', locale);
  url.searchParams.set('demo-start', 'signed-in');
  url.searchParams.set('demo-fast', '');
  return url.href.replace(/=(?=&|#|$)/g, '');
}

async function openContext(
  browser: Browser,
  device: GalleryDevice,
  options: GalleryShotsOptions,
  card: ShotCard
): Promise<BrowserContext> {
  const origin = new URL(options.baseUrl).origin;
  const context = await browser.newContext({
    ...VIEWPORTS[device],
    colorScheme: card.theme,
    locale: options.locale === 'en' ? 'en-US' : 'de-AT',
    timezoneId: 'Europe/Vienna',
  });
  await context.route(
    (url) => !isLocal(url.href, origin),
    (route) => route.abort('blockedbyclient')
  );
  return context;
}

/** Whether `work` settles without throwing (a timed-out wait reads false). */
async function succeeds(work: () => Promise<unknown>): Promise<boolean> {
  try {
    return (await work()) !== false;
  } catch {
    return false;
  }
}

/** Waits until what the card opens has drawn; false when it timed out. */
async function waitForCard(
  page: Page,
  card: GalleryCard,
  options: GalleryShotsOptions
): Promise<boolean> {
  const ready = await succeeds(() => waitForDemo(page, 600, options.timeoutMs));
  if (!opensKit(card)) return ready;
  const kitReady = await succeeds(() =>
    page.waitForSelector(
      `[data-demo-variant="${card.ui}"] iframe[data-kit-live-frame][data-ready]`,
      { timeout: Math.min(options.timeoutMs, 60_000) }
    )
  );
  const quiet = await waitForQuiet(page, 600, 20_000);
  return ready && kitReady && quiet;
}

/**
 * Whether the card's click ends in a page reload: the Desktop tabs switch on a
 * desktop (a phone only gets a toast) and the workspace theme switch on both.
 */
function isReloadingCommand(card: OverviewCard, touch: boolean): boolean {
  if (card.action.kind !== 'command') return false;
  if (card.action.command === 'workspace-theme') return true;
  return card.action.command === 'desktop-tabs' && !touch;
}

/**
 * Opens the overview with Alt+Shift+D (on a phone the More menu's demo row)
 * and clicks the card's own button, then
 * waits for what it opened; false when a step timed out.
 */
async function openFromOverview(
  page: Page,
  card: OverviewCard,
  options: GalleryShotsOptions
): Promise<boolean> {
  const ready = await succeeds(() => waitForDemo(page, 600, options.timeoutMs));
  const timeout = Math.min(options.timeoutMs, 30_000);
  // The shortcut is live only once the demo shell has mounted, which can be
  // after the demo reports ready: press it again until the overview shows.
  const until = Date.now() + timeout;
  // A phone has no shortcut: the dock's More menu offers the demo controls,
  // which open on the overview (the Original look hides the Demo button).
  const more = page.getByRole('button', {
    name: MORE_VIEWS[options.locale === 'en' ? 'en' : 'de'],
  });
  const touch = (await more.count()) > 0;
  for (;;) {
    if (touch) {
      await succeeds(async () => {
        await more.first().tap({ timeout: 5_000 });
        await page.locator('[data-demo-more-item]').tap({ timeout: 5_000 });
      });
    } else {
      await page.keyboard.press('Alt+Shift+KeyD');
    }
    const shown = await succeeds(() =>
      page.waitForSelector('[data-demo-overview]', { timeout: 5_000 })
    );
    if (shown) break;
    if (Date.now() > until) throw new Error('the overview did not open');
  }
  const button = page.locator(
    `[data-overview-card="${card.id}"] [data-overview-action]`
  );
  await button.scrollIntoViewIfNeeded({ timeout });
  // A switch applies by a reload a moment after the click: wait for that
  // page, or the shot catches the old one mid-reload.
  const reloaded = isReloadingCommand(card, touch)
    ? page.waitForEvent('domcontentloaded', { timeout: options.timeoutMs })
    : undefined;
  if (touch) await button.tap({ timeout });
  else await button.click({ timeout });
  if (reloaded) {
    await reloaded;
    await succeeds(() => waitForDemo(page, 600, options.timeoutMs));
  }
  const quiet = await waitForQuiet(page, 600, 20_000);
  return ready && quiet;
}

/**
 * Waits for a page card's page: the demo, and a live scene's whole run
 * (`live-edit/layer.tsx` marks the dock with the run's status); false when a
 * step timed out.
 */
async function openPage(
  page: Page,
  path: string,
  options: GalleryShotsOptions
): Promise<boolean> {
  const ready = await succeeds(() => waitForDemo(page, 600, options.timeoutMs));
  const live = new URL(path, 'http://x/').searchParams.has(LIVE_PARAM);
  const finished =
    !live ||
    (await succeeds(() =>
      page.waitForSelector('[data-demo-live-dock][data-status="finished"]', {
        timeout: options.timeoutMs,
      })
    ));
  const quiet = await waitForQuiet(page, 600, 20_000);
  return ready && finished && quiet;
}

/**
 * Waits for the page's fonts and every image in the viewport (an off-screen
 * lazy image never loads, so it is left out).
 */
async function drawn(page: Page, timeoutMs: number): Promise<boolean> {
  await page.waitForFunction(
    async () => {
      await document.fonts.ready;
      return [...document.images].every((image) => {
        const box = image.getBoundingClientRect();
        const inView =
          box.bottom > 0 &&
          box.right > 0 &&
          box.top < innerHeight &&
          box.left < innerWidth;
        return image.complete || !inView;
      });
    },
    undefined,
    { timeout: Math.min(timeoutMs, 20_000) }
  );
  return true;
}

/** The viewport scaled to `width` and encoded in the browser itself. */
async function thumbnail(
  encoder: Page,
  png: Buffer,
  width: number,
  options: GalleryShotsOptions
): Promise<{ data: Buffer; width: number; height: number }> {
  const result = await encoder.evaluate(
    async ({ source, width, type, quality }) => {
      const bytes = Uint8Array.from(atob(source), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: 'image/png' })
      );
      const scale = Math.min(1, width / bitmap.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no 2d context');
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL(type, quality);
      return {
        data: url.slice(url.indexOf(',') + 1),
        width: canvas.width,
        height: canvas.height,
        type: url.slice(5, url.indexOf(';')),
      };
    },
    {
      source: png.toString('base64'),
      width,
      type: `image/${options.format}`,
      quality: options.quality,
    }
  );
  if (result.type !== `image/${options.format}`) {
    throw new Error(`the browser cannot encode ${options.format}`);
  }
  return {
    data: Buffer.from(result.data, 'base64'),
    width: result.width,
    height: result.height,
  };
}

async function shoot(
  browser: Browser,
  encoder: Page,
  card: ShotCard,
  device: GalleryDevice,
  options: GalleryShotsOptions
): Promise<{ result: ShotResult; shot?: GalleryShot }> {
  const started = Date.now();
  const context = await openContext(browser, device, options, card);
  try {
    const page = await context.newPage();
    // Before the first request, so the quiet waits see lazy chunks, images
    // and fonts in flight.
    trackTraffic(page);
    const url =
      'look' in card
        ? shotUrl(options.baseUrl, card.look, options.locale)
        : 'route' in card
          ? routeShotUrl(options.baseUrl, card.route, options.locale)
          : 'page' in card
            ? pageShotUrl(options.baseUrl, card.path, options.locale)
            : overviewShotUrl(options.baseUrl, options.locale);
    await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: options.timeoutMs,
    });
    const opened =
      'look' in card
        ? await waitForCard(page, card.look, options)
        : 'route' in card || 'page' in card
          ? await openPage(page, 'route' in card ? '' : card.path, options)
          : await openFromOverview(page, card.app, options);
    const ready =
      opened && (await succeeds(() => drawn(page, options.timeoutMs)));
    await page.waitForTimeout(options.settleMs);
    const png = await page.screenshot({ type: 'png' });
    const width =
      device === 'desktop' ? options.desktopWidth : options.phoneWidth;
    const image = await thumbnail(encoder, png, width, options);
    const file = shotFileName(card.id, device, options.locale, options.format);
    writeFileSync(join(options.outDir, file), image.data);
    return {
      result: {
        card: card.id,
        device,
        file,
        ready,
        durationMs: Date.now() - started,
      },
      shot: {
        card: card.id,
        device,
        locale: options.locale,
        file,
        width: image.width,
        height: image.height,
      },
    };
  } catch (error) {
    return {
      result: {
        card: card.id,
        device,
        ready: false,
        durationMs: Date.now() - started,
        error: error instanceof Error ? error.message : String(error),
      },
    };
  } finally {
    await context.close();
  }
}

function readManifest(path: string) {
  if (!existsSync(path)) return parseGalleryManifest(undefined);
  try {
    return parseGalleryManifest(JSON.parse(readFileSync(path, 'utf8')));
  } catch {
    return parseGalleryManifest(undefined);
  }
}

export async function runGalleryShots(
  options: GalleryShotsOptions,
  browser?: Browser
): Promise<ShotResult[]> {
  mkdirSync(options.outDir, { recursive: true });
  const playwright = browser ? undefined : loadPlaywright();
  const active = browser ?? (await playwright?.chromium.launch());
  if (!active) throw new Error('No browser');
  const encoderContext = await active.newContext();
  const encoder = await encoderContext.newPage();
  const results: ShotResult[] = [];
  const shots: GalleryShot[] = [];
  try {
    for (const card of options.cards) {
      for (const device of options.devices) {
        const { result, shot } = await shoot(
          active,
          encoder,
          card,
          device,
          options
        );
        results.push(result);
        if (shot) shots.push(shot);
        console.error(
          `${result.error ? 'FAIL' : result.ready ? 'ok  ' : 'slow'} ${card.id} ${device} ${result.durationMs}ms${result.error ? ` ${result.error}` : ''}`
        );
      }
    }
  } finally {
    await encoderContext.close();
    if (!browser) await active.close();
  }
  const manifestPath = join(options.outDir, 'manifest.json');
  const manifest = mergeGalleryManifests(
    readManifest(manifestPath),
    shots,
    new Set([
      ...GALLERY_CARDS.map((card) => card.id),
      ...OVERVIEW_CARDS.map((card) => card.id),
      ...MODULE_SHOTS.map((shot) => shot.id),
    ]),
    new Date().toISOString()
  );
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return results;
}

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .slice(2)
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

function list(name: string): string[] | undefined {
  return argument(name)
    ?.split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function number(name: string, fallback: number): number {
  const value = Number(argument(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** The cards a run takes: `--cards` by id, else `--sections`, else all. */
export function pickCards(
  ids: readonly string[] | undefined,
  sections: readonly string[] | undefined
): ShotCard[] {
  if (ids) {
    const unknown = ids.filter(
      (id) => !SHOT_CARDS.some((card) => card.id === id)
    );
    if (unknown.length > 0) throw new Error(`Unknown cards: ${unknown}`);
    return SHOT_CARDS.filter((card) => ids.includes(card.id));
  }
  if (sections) {
    return SHOT_CARDS.filter((card) => sections.includes(sectionOf(card)));
  }
  return [...SHOT_CARDS];
}

async function main(): Promise<void> {
  const baseUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  if (!baseUrl) {
    console.error(
      'usage: bun src/demo/scripts/gallery-shots.ts <base URL> [--out=public/demo-gallery] [--locale=de|en] [--devices=desktop,phone] [--sections=kits,logo,start,features,dashboards,files,options,modules] [--cards=<id>,…] [--format=webp|png]'
    );
    process.exit(2);
  }
  const devices = (list('devices') ?? [...GALLERY_DEVICES]).filter(
    (device): device is GalleryDevice =>
      (GALLERY_DEVICES as readonly string[]).includes(device)
  );
  const options: GalleryShotsOptions = {
    baseUrl,
    outDir: resolve(argument('out') ?? 'public/demo-gallery'),
    locale: argument('locale') === 'en' ? 'en' : 'de',
    devices,
    cards: pickCards(list('cards'), list('sections')),
    format: argument('format') === 'png' ? 'png' : 'webp',
    quality: Math.min(1, number('quality', 0.8)),
    desktopWidth: number('desktop-width', 720),
    phoneWidth: number('phone-width', 390),
    settleMs: number('settle', 800),
    timeoutMs: number('timeout', 120_000),
  };
  const results = await runGalleryShots(options);
  const report = {
    outDir: options.outDir,
    locale: options.locale,
    shots: results.length,
    failed: results.filter((result) => result.error).length,
    notReady: results.filter((result) => !result.error && !result.ready).length,
    results,
  };
  const json = argument('json');
  if (json)
    writeFileSync(resolve(json), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ ...report, results: undefined }, null, 2));
  if (report.failed > 0) process.exit(1);
}

if (import.meta.main) await main();
