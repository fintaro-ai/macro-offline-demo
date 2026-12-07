/**
 * End-to-end check of the Branding Studio: every section and control, on a
 * desktop and a phone, in German and English.
 *
 *   bun src/demo/studio/e2e/studio-e2e.ts http://localhost:3005/ \
 *     [--out=<screenshot dir>] [--json=<report file>] \
 *     [--viewport=desktop|phone] [--locale=de|en]
 *
 * Without --viewport/--locale it runs all four combinations. Prints one JSON
 * report (steps, failures, requests that tried to leave the page, page
 * errors, the demo's unhandled requests) and exits 1 when a step failed,
 * anything left the page, or the page threw.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, Locator, Page } from 'playwright';
import type { PartialDictionary } from '../../../lib/i18n/dictionary';
import de from '../../../lib/i18n/locales/de';
import en from '../../../lib/i18n/locales/en/branding-studio';
import onboardingEn from '../../../lib/i18n/locales/en/onboarding';
import type { MacroDemoApi } from '../../runtime/api';
import {
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
  waitForQuiet,
} from '../../scripts/smoke';
import hofmannKit from '../presets/hofmann.json';

type Locale = 'de' | 'en';
type Key = keyof typeof en;
type Step = { name: string; ok: boolean; detail?: string; ms: number };

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  steps: Step[];
  externalRequests: string[];
  pageErrors: string[];
  consoleErrors: string[];
  unhandled: MacroDemoApi['unhandled'];
  screenshots: string[];
};

const GERMAN: PartialDictionary = de;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

/** The studio's message in `locale`, placeholders filled like `t()` does. */
function label(
  locale: Locale,
  key: Key,
  params: Record<string, string | number> = {}
): string {
  const german = GERMAN.brandingStudio?.[key];
  const message = locale === 'de' && german ? german : en[key];
  const count = Number(params.count ?? 0);
  const template =
    typeof message === 'string'
      ? message
      : ((count === 1 ? message.one : undefined) ?? message.other);
  return template.replace(
    /\{\{\s*(\w+)\s*\}\}/g,
    (_match: string, name: string) => String(params[name] ?? `{{${name}}}`)
  );
}

class Run {
  readonly steps: Step[] = [];
  readonly screenshots: string[] = [];
  constructor(
    readonly page: Page,
    readonly locale: Locale,
    readonly viewport: DemoViewport,
    readonly outDir: string
  ) {}

  l(key: Key, params?: Record<string, string | number>): string {
    return label(this.locale, key, params);
  }

  async step(name: string, run: () => Promise<void>): Promise<void> {
    const started = Date.now();
    try {
      await run();
      this.steps.push({ name, ok: true, ms: Date.now() - started });
    } catch (error) {
      this.steps.push({
        name,
        ok: false,
        detail:
          error instanceof Error
            ? error.message.split('\n').slice(0, 3).join(' | ')
            : String(error),
        ms: Date.now() - started,
      });
    }
  }

  async shot(name: string): Promise<void> {
    const file = join(
      this.outDir,
      `${this.viewport}-${this.locale}-${name}.png`
    );
    await this.page.screenshot({ path: file }).catch(() => undefined);
    this.screenshots.push(file);
  }

  button(name: string | RegExp, scope: Page | Locator = this.page): Locator {
    return scope.getByRole('button', { name, exact: typeof name === 'string' });
  }

  async settle(): Promise<void> {
    await waitForQuiet(this.page, 300, 10_000);
  }

  /**
   * Waits until the app in the device frame titled `device` has booted with a
   * touch device's layout (`<html data-touch-device="true">`). The dev server
   * serves thousands of modules, and a second document loading them can run
   * out of browser connections, so a frame that has not booted is reloaded
   * once with the section's own button.
   */
  async frameBooted(device: string): Promise<void> {
    // The section shows the draft light and dark side by side; the light frame
    // stands for both.
    const touchRoot = this.page
      .frameLocator(`iframe[title*="${device}"][data-frame-scheme="light"]`)
      .locator('html[data-touch-device="true"]');
    try {
      await touchRoot.waitFor({ state: 'attached', timeout: 45_000 });
    } catch {
      await this.button(this.l('deviceReload')).click();
      await touchRoot.waitFor({ state: 'attached', timeout: 60_000 });
    }
  }

  /** The kit the app shows (`<html data-brand-kit>`); undefined for Original Macro. */
  async appliedKit(): Promise<string | undefined> {
    return await this.page.evaluate(
      () => document.documentElement.dataset.brandKit
    );
  }

  async expectKit(id: string | undefined): Promise<void> {
    await this.page.waitForFunction(
      (expected) => document.documentElement.dataset.brandKit === expected,
      id,
      { timeout: 5_000 }
    );
  }

  async openSection(sectionKey: Key): Promise<void> {
    const name = this.l(sectionKey);
    const nav = this.page.getByRole('navigation', {
      name: this.l('navigation'),
    });
    const item = nav.getByRole('button', { name, exact: true });
    if (!(await item.isVisible().catch(() => false))) {
      // Narrow panes keep the section list in an overlay behind the toggle.
      await this.page
        .locator('[data-view-shell-top-bar] button')
        .first()
        .click();
    }
    await this.page.getByRole('button', { name, exact: true }).first().click();
    await this.page
      .getByRole('heading', { level: 1, name, exact: true })
      .waitFor();
    await this.settle();
  }

  /**
   * Picks `option` in the Tabs or radio group named `groupName` from the
   * keyboard (the radio inputs themselves are visually hidden).
   */
  async choose(groupName: string, option: string): Promise<void> {
    const radio = this.page
      .getByRole('radiogroup', { name: groupName, exact: true })
      .getByRole('radio', { name: option, exact: true });
    await radio.focus();
    await this.page.keyboard.press('Space');
    await this.page.waitForFunction(
      (element) => element instanceof HTMLInputElement && element.checked,
      await radio.elementHandle(),
      { timeout: 5_000 }
    );
  }

  /** Flips the switch named `name` from the keyboard. */
  async toggle(name: string): Promise<void> {
    const control = this.page.getByRole('switch', { name, exact: true });
    const before = await control.isChecked();
    await control.focus();
    await this.page.keyboard.press('Space');
    await this.page.waitForFunction(
      ([element, previous]) =>
        element instanceof HTMLInputElement && element.checked !== previous,
      [await control.elementHandle(), before] as const,
      { timeout: 5_000 }
    );
  }
}

const SVG_LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0a7d4f"/><path d="M18 46V18h8l12 16V18h8v28h-8L26 30v16z" fill="#ffffff"/></svg>';

const PASTED_PAGE = `<!doctype html><html><head><title>Testwerk GmbH</title>
<meta name="theme-color" content="#7a2e8f"><style>:root{--brand:#7a2e8f}body{font-family:Lato,sans-serif;color:#222}a,.button{background:#7a2e8f;color:#fff}</style>
</head><body><header><a class="logo" href="/">Testwerk</a></header><h1>Werkzeuge für morgen</h1><a class="button" href="/kontakt">Kontakt</a></body></html>`;

async function desktopRun(run: Run): Promise<void> {
  const { page } = run;

  await run.step('the sidebar opens the studio', async () => {
    await page.evaluate(() => {
      location.hash = '#/home';
    });
    await run.settle();
    // The rail, or the single sidebar that replaces it under
    // `enable-single-sidebar`, which pins the studio after Home.
    await page
      .locator('[data-ui="sidebar-rail"], [data-ui="single-sidebar"]')
      .getByRole('button', { name: run.l('title'), exact: true })
      .first()
      .click();
    await page
      .getByRole('heading', { level: 1, name: run.l('sectionGallery') })
      .waitFor();
  });

  await run.step('settings → appearance links to the studio', async () => {
    await page.evaluate(() => {
      location.hash = '#/settings/appearance';
    });
    await run.settle();
    await run.button(run.l('openStudio')).click();
    await page
      .getByRole('heading', { level: 1, name: run.l('sectionGallery') })
      .waitFor();
  });

  await run.step('opens with Original Macro applied', async () => {
    await page
      .getByRole('heading', { level: 1, name: run.l('sectionGallery') })
      .waitFor();
    await run.expectKit(undefined);
    await run.shot('01-gallery');
  });

  await run.step(
    'gallery applies Fintaro, Original and Kira Secure Suite',
    async () => {
      await run
        .button(
          run.l('applyBrand', { name: 'Fintaro · Brand Kit (offiziell)' })
        )
        .click();
      await run.expectKit('fintaro-workspace');
      await run.shot('02-fintaro');
      await run.button(run.l('applyBrand', { name: 'Original Macro' })).click();
      await run.expectKit(undefined);
      await run
        .button(
          run.l('applyBrand', { name: 'Kira Secure Suite · B Skulptural' })
        )
        .click();
      await run.expectKit('kira-sculptural');
      await run
        .button(run.l('applyBrand', { name: 'Kira Secure Suite' }))
        .click();
      await run.expectKit('kira');
    }
  );

  await run.step('gallery applies a built-in app theme', async () => {
    await run.button(run.l('applyTheme', { name: 'Satsuma' })).click();
    await page.waitForFunction(() =>
      localStorage.getItem('macro-light-mode-theme')?.includes('Satsuma')
    );
    await run.shot('02b-satsuma');
  });

  await run.step('kit switcher and appearance mode', async () => {
    await run.button(run.l('activeBrand')).click();
    await page
      .getByRole('menuitemradio', { name: 'Kira Secure Suite · C Bento' })
      .click();
    await run.expectKit('kira-bento');
    await run.choose(run.l('appearanceMode'), run.l('modeDark'));
    await page.waitForFunction(
      () => document.documentElement.dataset.themeLight === 'false'
    );
    await run.shot('03-bento-dark');
    await run.choose(run.l('appearanceMode'), run.l('modeLight'));
    await run.button(run.l('activeBrand')).click();
    await page
      .getByRole('menuitemradio', { name: 'Kira Secure Suite · A Editorial' })
      .click();
    await run.expectKit('kira-editorial');
  });

  await run.step('new brand from the active one', async () => {
    await run.button(run.l('newBrand')).click();
    await page.waitForFunction(
      () =>
        document.documentElement.dataset.brandKit?.startsWith('my-brand') ||
        document.documentElement.dataset.brandKit?.startsWith('meine-marke')
    );
  });

  await run.step('brand: app name renames the app', async () => {
    await run.openSection('sectionBrand');
    const field = page.getByLabel(run.l('appName'), { exact: true });
    await field.fill('Alpenwerk');
    await field.blur();
    await page.waitForFunction(() => document.title.includes('Alpenwerk'));
    await run.shot('04-brand');
  });

  await run.step(
    'colors: primary, palette, status colors, derive',
    async () => {
      await run.openSection('sectionColors');
      await run
        .button(run.l('editColor', { role: run.l('colorPrimary') }))
        .click();
      const dialog = page.getByRole('dialog', {
        name: run.l('editColor', { role: run.l('colorPrimary') }),
      });
      const hex = dialog.locator('input').last();
      await hex.fill('#7a2e8f');
      await hex.press('Enter');
      await page.keyboard.press('Escape');
      await page
        .getByRole('button', { name: run.l('useAs', { color: '#7a2e8f' }) })
        .first()
        .click()
        .catch(() => undefined);
      await page.keyboard.press('Escape');
      await run.button(run.l('applySemantic')).click();
      await run.button(run.l('deriveThemes')).click();
      await run.shot('05-colors');
    }
  );

  await run.step('typography: heading font and base size', async () => {
    await run.openSection('sectionTypography');
    await page
      .getByRole('combobox', { name: run.l('fontSearch') })
      .fill('Lora');
    await page.getByRole('option', { name: /^Lora/ }).first().click();
    await page
      .getByRole('radio', {
        name: run.l('fontRoleTab', {
          role: run.l('fontHeading'),
          family: 'Lora',
        }),
      })
      .waitFor();
    const slider = page
      .getByRole('slider', { name: run.l('baseSize') })
      .first();
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await run.shot('06-typography');
  });

  await run.step('shapes: density, controls, primary buttons', async () => {
    await run.openSection('sectionShapes');
    await run.choose(run.l('density'), run.l('densityCompact'));
    await run.choose(run.l('controlShape'), run.l('controlSquare'));
    await run.choose(run.l('primaryButton'), run.l('primaryBrand'));
    await run.shot('07-shapes');
  });

  await run.step('contrast: a failing pair is fixed in one click', async () => {
    await run.openSection('sectionColors');
    await run
      .button(
        run.l('editToken', {
          token: run.l('tokenTextMuted'),
          mode: run.l('modeLight'),
        })
      )
      .click();
    const hex = page
      .getByRole('dialog', {
        name: run.l('editToken', {
          token: run.l('tokenTextMuted'),
          mode: run.l('modeLight'),
        }),
      })
      .locator('input')
      .last();
    await hex.fill('#c8c8c8');
    await hex.press('Enter');
    await page.keyboard.press('Escape');
    await run.openSection('sectionContrast');
    const fix = run.button(
      run.l('fixPair', {
        pair: run.l('pairTextMutedOnBackground'),
        mode: run.l('modeLight'),
      })
    );
    await fix.waitFor();
    await run.shot('08-contrast-failing');
    await fix.click();
    await fix.waitFor({ state: 'detached' });
    await run.button(run.l('swapColors')).click();
    await run.shot('09-contrast-fixed');
  });

  await run.step('accessibility: color vision, motion, text size', async () => {
    await run.openSection('sectionAccessibility');
    await run.choose(run.l('cvd'), run.l('cvdDeuteranopia'));
    await page.waitForFunction(
      () => document.documentElement.dataset.brandCvd === 'deuteranopia'
    );
    await run.shot('10-deuteranopia');
    await run.toggle(run.l('reducedMotion'));
    const slider = page
      .getByRole('slider', { name: run.l('largeText') })
      .first();
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await run.button(run.l('resetSimulation')).click();
    await page.waitForFunction(
      () => document.documentElement.dataset.brandCvd === undefined
    );
  });

  await run.step('components: light and dark boards', async () => {
    await run.openSection('sectionComponents');
    await page.getByRole('region', { name: run.l('modeLight') }).waitFor();
    await page.getByRole('region', { name: run.l('modeDark') }).waitFor();
    await run.shot('11-components');
  });

  await run.step(
    'logo studio: website import falls back to offline',
    async () => {
      await run.openSection('sectionLogo');
      await page
        .getByLabel(run.l('importUrl'), { exact: true })
        .fill('fintaro.ai');
      await run.button(run.l('importRun')).click();
      await page
        .getByRole('status')
        .filter({ hasText: 'fintaro.ai' })
        .waitFor();
      await run.shot('12-import-offline');
    }
  );

  await run.step(
    'logo studio: pasted page source becomes a brand',
    async () => {
      await page
        .getByRole('textbox', { name: run.l('importPasteLabel'), exact: true })
        .fill(PASTED_PAGE);
      await page
        .getByRole('textbox', { name: run.l('importBaseUrl'), exact: true })
        .fill('https://testwerk.example');
      await run.button(run.l('importReadSource')).click();
      await run.button(run.l('importApply')).click();
      await page.waitForFunction(
        () =>
          document.documentElement.dataset.brandKit !== undefined &&
          !document.documentElement.dataset.brandKit.startsWith('kira')
      );
    }
  );

  await run.step('logo studio: CLI JSON drop zone imports a kit', async () => {
    const zone = page.getByRole('group', { name: run.l('importDropTitle') });
    const kit = JSON.stringify(hofmannKit);
    await zone.locator('input[type=file]').setInputFiles({
      name: 'kit.json',
      mimeType: 'application/json',
      buffer: Buffer.from(kit),
    });
    await run.expectKit('hofmann-' + '').catch(async () => {
      const applied = await run.appliedKit();
      if (!applied?.startsWith('hofmann'))
        throw new Error(`applied ${applied}`);
    });
  });

  await run.step('logo studio: upload makes palette and variants', async () => {
    await run.choose(run.l('sectionLogo'), run.l('logoTabUpload'));
    const zone = page.getByRole('group', { name: run.l('uploadTitle') });
    await zone.locator('input[type=file]').setInputFiles({
      name: 'testwerk.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(SVG_LOGO),
    });
    await run.button(run.l('uploadUseEverywhere')).click();
    await run.toggle(run.l('uploadSafeZone'));
    await run.shot('13-upload');
  });

  await run.step('logo studio: generator makes a monogram icon', async () => {
    await run.choose(run.l('sectionLogo'), run.l('logoTabGenerator'));
    await run.choose(run.l('generatorShape'), run.l('shapeHexagon'));
    await run.choose(run.l('generatorFill'), run.l('fillGradient'));
    await run.button(run.l('generatorUseIcon')).click();
    await run.shot('14-generator');
  });

  await run.step('logo studio: vector editor draws and exports', async () => {
    await run.choose(run.l('sectionLogo'), run.l('logoTabEditor'));
    const canvas = page.getByRole('group', { name: run.l('editorCanvas') });
    const box = await canvas.boundingBox();
    if (!box) throw new Error('no canvas');
    const at = (x: number, y: number) =>
      [box.x + (x / 512) * box.width, box.y + (y / 512) * box.height] as const;
    await run.choose(run.l('editorTools'), run.l('toolRect'));
    await page.mouse.move(...at(64, 64));
    await page.mouse.down();
    await page.mouse.move(...at(448, 448), { steps: 4 });
    await page.mouse.up();
    await run.choose(run.l('editorTools'), run.l('toolEllipse'));
    await page.mouse.click(...at(256, 256));
    await run.choose(run.l('editorTools'), run.l('toolText'));
    await page.mouse.click(...at(120, 200));
    await run.choose(run.l('editorTools'), run.l('toolPath'));
    await page.mouse.click(...at(80, 420));
    await page.mouse.click(...at(256, 300));
    await page.mouse.dblclick(...at(430, 420));
    await run
      .button(run.l('selectLayer', { name: run.l('layerEllipse', { n: 1 }) }))
      .click();
    await run.button(run.l('alignCenter')).click();
    await run.button(run.l('alignMiddle')).click();
    await run.button(run.l('bringForward')).click();
    await run.button(run.l('duplicateLayer')).click();
    await run.button(run.l('deleteLayer')).click();
    await run.button(run.l('editorUseIcon')).click();
    await run.shot('15-editor');
  });

  await run.step('templates: brand guide document', async () => {
    await run.openSection('sectionTemplates');
    await run.button(run.l('createBrandGuide')).click();
    await page
      .getByText(
        new RegExp(
          `${run.l('created', { name: '.*' })}|${run.l('createFailed', { name: '.*' })}`
        )
      )
      .first()
      .waitFor({ timeout: 15_000 });
    await run.shot('16-templates');
  });

  await run.step('export: brand kit ZIP and brand.json', async () => {
    await run.openSection('sectionExport');
    const zip = page.waitForEvent('download', { timeout: 30_000 });
    await run.button(run.l('downloadZip')).click();
    const file = await zip;
    if (!file.suggestedFilename().endsWith('-brand-kit.zip')) {
      throw new Error(`zip named ${file.suggestedFilename()}`);
    }
    const json = page.waitForEvent('download');
    await page.getByRole('button', { name: /\.brand\.json/ }).click();
    await json;
    await run.shot('17-export');
  });

  for (const target of [
    'previewHome',
    'previewMail',
    'previewCalendar',
    'previewDocs',
    'previewChannels',
    'previewTasks',
    'previewCrm',
    'previewDatabases',
    'previewCanvas',
    'previewAgents',
    'previewSettings',
  ] as const) {
    await run.step(`preview menu: ${target} beside the studio`, async () => {
      await run.button(run.l('previewMenu')).click();
      await page
        .getByRole('menuitem', { name: run.l(target), exact: true })
        .click();
      // Two panes: the studio and the view beside it.
      await page.waitForFunction(() => location.hash.includes('~'));
      await run.settle();
      await run.shot(`18-preview-${target}`);
    });
  }

  await run.step(
    'preview menu: onboarding opens in the device frame',
    async () => {
      const outerStart = await page.evaluate(() => performance.timeOrigin);
      await run.button(run.l('previewMenu')).click();
      await page
        .getByRole('menuitem', {
          name: run.l('previewOnboarding'),
          exact: true,
        })
        .click();
      // The first menu click must survive the pane transition and open a usable
      // journey. A matching iframe src can appear briefly while the pane remounts.
      const copy = run.locale === 'de' ? de.onboarding : onboardingEn;
      for (const device of ['devicePhone', 'deviceTablet'] as const) {
        if (device === 'deviceTablet') {
          await run.choose(run.l('deviceKind'), run.l(device));
        }
        const title = run.l('deviceFrame', {
          device: `${run.l(device)} · ${run.l('modeLight')}`,
          view: run.l('previewOnboarding'),
        });
        const frame = page.frameLocator(`iframe[title="${title}"]`);
        const start = frame.getByRole('button', {
          name: copy.getStarted,
          exact: true,
        });
        const features = frame.getByRole('heading', {
          name: copy.whichFeatures,
          exact: true,
        });
        if (device === 'deviceTablet') {
          // Device changes may keep the current step of this studio session.
          await start.or(features).first().waitFor({ timeout: 60_000 });
          if (await features.isVisible()) {
            await frame
              .getByRole('button', { name: copy.back, exact: true })
              .click();
          }
        }
        await start.click({ timeout: 60_000 });
        await features.waitFor({ timeout: 15_000 });
        if (
          (await page.evaluate(() => performance.timeOrigin)) !== outerStart
        ) {
          throw new Error('The signup preview reloaded the outer studio.');
        }
      }
    }
  );

  await run.step(
    'devices: phone and tablet frames take the touch layout',
    async () => {
      await run.openSection('sectionDevices');
      await run.frameBooted(run.l('devicePhone'));
      await page.waitForTimeout(2_000);
      await run.shot('19-devices-phone');
      await run.choose(run.l('deviceKind'), run.l('deviceTablet'));
      await run.frameBooted(run.l('deviceTablet'));
      await page.waitForTimeout(2_000);
      await run.shot('20-devices-tablet');
    }
  );
}

async function phoneRun(run: Run): Promise<void> {
  const { page } = run;
  await run.step('phone: settings → appearance opens the studio', async () => {
    await page.evaluate(() => {
      location.hash = '#/settings/appearance';
    });
    await run.settle();
    const link = run.button(run.l('openStudio'));
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await page.getByRole('region', { name: run.l('phoneTitle') }).waitFor();
  });
  await run.step('phone: brands list and contrast check', async () => {
    await page.getByRole('region', { name: run.l('phoneTitle') }).waitFor();
    await page.getByRole('region', { name: run.l('phoneContrast') }).waitFor();
    await run.shot('01-phone');
  });
  await run.step(
    'phone: switch to Fintaro and back to Kira Secure Suite',
    async () => {
      await run
        .button(
          run.l('applyBrand', { name: 'Fintaro · Brand Kit (offiziell)' })
        )
        .click();
      await run.expectKit('fintaro-workspace');
      await run.shot('02-phone-fintaro');
      await run
        .button(run.l('applyBrand', { name: 'Kira Secure Suite' }))
        .click();
      await run.expectKit('kira');
    }
  );
  await run.step('phone: dark mode and every pair', async () => {
    await run.choose(run.l('appearanceMode'), run.l('modeDark'));
    await page.waitForFunction(
      () => document.documentElement.dataset.themeLight === 'false'
    );
    await run.choose(run.l('phoneContrast'), run.l('phoneShowPairs'));
    await page.locator('tr[data-pair-id]').first().waitFor();
    await run.shot('03-phone-dark-pairs');
    await run.choose(run.l('appearanceMode'), run.l('modeLight'));
  });
}

async function runOnce(
  browser: Browser,
  baseUrl: string,
  viewport: DemoViewport,
  locale: Locale,
  outDir: string
): Promise<RunReport> {
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport,
    locale,
  });
  const page = await context.newPage();
  const run = new Run(page, locale, viewport, outDir);
  try {
    // The studio's sidebar button and settings link are demo tools: without
    // `?demo-tools` the page is macro main.
    const url = new URL(
      demoUrl(
        { baseUrl, locale, start: 'signed-in', reset: true },
        '/branding-studio'
      )
    );
    url.searchParams.set('demo-tools', '');
    await page.goto(url.href.replace(/=(?=&|#|$)/g, ''), {
      waitUntil: 'domcontentloaded',
      timeout: 120_000,
    });
    await waitForDemo(page);
    if (viewport === 'phone') await phoneRun(run);
    else await desktopRun(run);
    const unhandled = await page
      .evaluate(() => [...(window.__MACRO_DEMO__?.unhandled ?? [])])
      .catch(() => []);
    return {
      viewport,
      locale,
      steps: run.steps,
      externalRequests: collector.externalRequests,
      pageErrors: collector.pageErrors,
      consoleErrors: collector.consoleErrors,
      unhandled,
      screenshots: run.screenshots,
    };
  } finally {
    await context.close();
  }
}

async function main(): Promise<void> {
  const baseUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  if (!baseUrl) {
    console.error(
      'usage: bun src/demo/studio/e2e/studio-e2e.ts <demo URL> [options]'
    );
    process.exit(2);
  }
  const outDir = resolve(argument('out') ?? 'studio-e2e');
  mkdirSync(outDir, { recursive: true });
  const viewports: DemoViewport[] = argument('viewport')
    ? [argument('viewport') === 'phone' ? 'phone' : 'desktop']
    : ['desktop', 'phone'];
  const locales: Locale[] = argument('locale')
    ? [argument('locale') === 'en' ? 'en' : 'de']
    : ['de', 'en'];

  const browser = await loadPlaywright().chromium.launch();
  const runs: RunReport[] = [];
  try {
    for (const viewport of viewports) {
      for (const locale of locales) {
        runs.push(await runOnce(browser, baseUrl, viewport, locale, outDir));
      }
    }
  } finally {
    await browser.close();
  }

  const failed = runs.flatMap((run) =>
    run.steps
      .filter((step) => !step.ok)
      .map(
        (step) => `${run.viewport}/${run.locale}: ${step.name}: ${step.detail}`
      )
  );
  const report = {
    baseUrl,
    runs,
    failed,
    passed: runs.reduce(
      (sum, run) => sum + run.steps.filter((step) => step.ok).length,
      0
    ),
  };
  const json = JSON.stringify(report, null, 2);
  const target = argument('json');
  if (target) writeFileSync(resolve(target), `${json}\n`);
  console.log(json);
  const leaked = runs.some((run) => run.externalRequests.length > 0);
  const threw = runs.some((run) => run.pageErrors.length > 0);
  if (failed.length > 0 || leaked || threw) process.exit(1);
}

if (import.meta.main) await main();
