import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { completeKit } from './derive';
import {
  brandJson,
  buildBrandKitZip,
  cssVariables,
  designTokens,
  forkBranding,
  pngsToIco,
  tailwindPreset,
  tailwindTheme,
} from './export';
import { parseKitJson } from './schema';

const KIT = completeKit({
  schema: 'macro-demo-brandkit/1',
  id: 'alpenblick',
  name: 'Alpenblick',
  appName: 'Alpenblick Cloud',
  status: 'custom',
  logos: {
    icon: {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="currentColor"/></svg>',
    },
    favicon: {
      // A 1×1 transparent PNG.
      dataUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    },
  },
  colors: { primary: '#0b5d3b', accent: '#e8b100' },
  typography: {
    heading: { family: 'Lora', source: 'bundled', fileIds: ['lora'] },
    body: {
      family: 'Source Sans 3',
      source: 'bundled',
      fileIds: ['source-sans-3'],
    },
    mono: {
      family: 'IBM Plex Mono',
      source: 'bundled',
      fileIds: ['ibm-plex-mono'],
    },
    baseSize: 15,
    scaleRatio: 1.25,
  },
  shape: { radius: 10, density: 'comfortable', borderWidth: 1 },
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
});

describe('brand.json', () => {
  it('round-trips through the importer', () => {
    const parsed = parseKitJson(brandJson(KIT));
    expect(parsed.isOk()).toBe(true);
    expect(parsed._unsafeUnwrap()[0]).toEqual(KIT);
  });

  it('rejects what is not a kit', () => {
    expect(parseKitJson('{').isErr()).toBe(true);
    const wrong = parseKitJson(
      JSON.stringify({ ...KIT, colors: { primary: 'blue' } })
    );
    expect(wrong._unsafeUnwrapErr()).toMatchObject({ kind: 'invalid-kit' });
  });
});

describe('CSS and Tailwind', () => {
  it('writes every scale step and both appearances', () => {
    const css = cssVariables(KIT);
    expect(css).toContain('--brand-primary-500:');
    expect(css).toContain('--brand-accent-950:');
    expect(css).toContain(
      `--brand-background: ${KIT.themes.light.background};`
    );
    expect(css).toContain('@media (prefers-color-scheme: dark)');
    expect(css).toContain(`--brand-background: ${KIT.themes.dark.background};`);
    expect(css).toContain('--brand-font-heading: "Lora"');
    expect(css).toContain('--brand-font-size-base: 15px;');
  });

  it('exports a preset object Tailwind can load', () => {
    const source = tailwindPreset(KIT);
    const body = source
      .slice(source.indexOf('export default ') + 'export default '.length)
      .trim();
    const preset = JSON.parse(body.replace(/;$/, ''));
    expect(preset.theme.extend.colors.primary['500']).toBe(
      KIT.colors.scales?.primary?.['500']
    );
    expect(preset.theme.extend.colors.background).toBe(
      'var(--brand-background)'
    );
    expect(preset.theme.extend.fontFamily.heading[0]).toBe('Lora');
    expect(tailwindTheme(KIT)).toContain('--color-primary-50:');
  });
});

describe('design tokens', () => {
  it('follows the DTCG format', () => {
    const tokens = designTokens(KIT);
    expect(tokens).toMatchObject({
      color: {
        primary: {
          '500': { $type: 'color', $value: { colorSpace: 'srgb', alpha: 1 } },
        },
      },
      theme: {
        dark: {
          background: {
            $type: 'color',
            $value: { hex: KIT.themes.dark.background },
          },
        },
      },
      font: { body: { $type: 'fontFamily' } },
      radius: {
        base: { $type: 'dimension', $value: { value: 10, unit: 'px' } },
      },
    });
  });
});

describe('fork branding', () => {
  it('names the replacement files and the build variables', () => {
    const fork = forkBranding(KIT, {
      16: new Uint8Array([1]),
      32: new Uint8Array([2]),
      192: new Uint8Array([3]),
    });
    expect(Object.keys(fork.files).sort()).toEqual([
      'favicon.ico',
      'logo192.png',
      'macro-favicon.svg',
      'macro-logo-badge.svg',
      'macro-logo.svg',
      'macro.svg',
    ]);
    expect(fork.env).toContain('VITE_APP_NAME="Alpenblick Cloud"');
    expect(fork.env).toContain('BRANDING_ASSET_DIR=branding-alpenblick');
  });

  it('packs PNG images into an ICO directory', () => {
    const ico = pngsToIco([
      { size: 16, png: new Uint8Array([9, 9, 9]) },
      { size: 256, png: new Uint8Array([7, 7]) },
    ]);
    const view = new DataView(ico.buffer);
    expect([
      view.getUint16(0, true),
      view.getUint16(2, true),
      view.getUint16(4, true),
    ]).toEqual([0, 1, 2]);
    expect(ico[6]).toBe(16);
    expect(ico[22]).toBe(0);
    expect(view.getUint32(6 + 12, true)).toBe(38);
    expect(view.getUint32(22 + 12, true)).toBe(41);
    expect(ico.length).toBe(43);
  });
});

describe('buildBrandKitZip', () => {
  it('writes an archive unzip accepts', async () => {
    const zip = await buildBrandKitZip(KIT, {
      extraFiles: { 'fonts/OFL.txt': 'SIL Open Font License 1.1' },
    });
    const entries = Object.keys(unzipSync(zip));
    expect(entries).toEqual(
      expect.arrayContaining([
        'alpenblick-brand-kit/brand.json',
        'alpenblick-brand-kit/tokens/variables.css',
        'alpenblick-brand-kit/tokens/tokens.json',
        'alpenblick-brand-kit/tokens/tailwind.preset.js',
        'alpenblick-brand-kit/logos/icon.svg',
        'alpenblick-brand-kit/logos/favicon.png',
        'alpenblick-brand-kit/branding/macro-logo.svg',
        'alpenblick-brand-kit/branding.env',
        'alpenblick-brand-kit/fonts/OFL.txt',
      ])
    );

    const directory = mkdtempSync(join(tmpdir(), 'brand-kit-zip-'));
    try {
      const file = join(directory, 'kit.zip');
      writeFileSync(file, zip);
      const report = execFileSync('unzip', ['-t', file], { encoding: 'utf8' });
      expect(report).toContain('No errors detected');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
