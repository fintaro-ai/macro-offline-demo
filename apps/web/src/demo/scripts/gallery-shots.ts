/**
 * Screenshots for the demo gallery (`?demo-gallery`, `gallery/`): one
 * desktop and one phone shot per gallery card, written with the manifest the
 * page reads. Run it against a served static build (`smoke.ts` explains the
 * base URL), from `apps/web`:
 *
 *   bun src/demo/scripts/gallery-shots.ts http://localhost:3006/app/ \
 *     [--out=public/demo-gallery] [--locale=de|en] \
 *     [--devices=desktop,phone] [--sections=kits,logo,start] \
 *     [--cards=<id>,<id>] [--format=webp|png] [--quality=0.8] \
 *     [--desktop-width=720] [--phone-width=390] [--settle=800] \
 *     [--timeout=120000] [--json=<report file>]
 *
 * Each shot opens the card's own link (`galleryLink`, plus `demo-fast`) in a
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
  GALLERY_SECTIONS,
  type GalleryCard,
  type GalleryDevice,
  type GallerySection,
  galleryLink,
  opensKit,
} from '../gallery/cards';
import {
  type GalleryShot,
  mergeGalleryManifests,
  parseGalleryManifest,
  shotFileName,
} from '../gallery/manifest';
import {
  loadPlaywright,
  trackTraffic,
  waitForDemo,
  waitForQuiet,
} from './smoke';

type Format = 'webp' | 'png';

export type GalleryShotsOptions = {
  baseUrl: string;
  outDir: string;
  locale: 'de' | 'en';
  devices: readonly GalleryDevice[];
  cards: readonly GalleryCard[];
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

async function openContext(
  browser: Browser,
  device: GalleryDevice,
  options: GalleryShotsOptions,
  card: GalleryCard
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
  card: GalleryCard,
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
    await page.goto(shotUrl(options.baseUrl, card, options.locale), {
      waitUntil: 'domcontentloaded',
      timeout: options.timeoutMs,
    });
    const ready =
      (await waitForCard(page, card, options)) &&
      (await succeeds(() => drawn(page, options.timeoutMs)));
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
    new Set(GALLERY_CARDS.map((card) => card.id)),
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
): GalleryCard[] {
  if (ids) {
    const unknown = ids.filter(
      (id) => !GALLERY_CARDS.some((card) => card.id === id)
    );
    if (unknown.length > 0) throw new Error(`Unknown cards: ${unknown}`);
    return GALLERY_CARDS.filter((card) => ids.includes(card.id));
  }
  if (sections) {
    const known = sections.filter((section): section is GallerySection =>
      (GALLERY_SECTIONS as readonly string[]).includes(section)
    );
    return GALLERY_CARDS.filter((card) => known.includes(card.section));
  }
  return [...GALLERY_CARDS];
}

async function main(): Promise<void> {
  const baseUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  if (!baseUrl) {
    console.error(
      'usage: bun src/demo/scripts/gallery-shots.ts <base URL> [--out=public/demo-gallery] [--locale=de|en] [--devices=desktop,phone] [--sections=kits,logo,start] [--cards=<id>,…] [--format=webp|png]'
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
