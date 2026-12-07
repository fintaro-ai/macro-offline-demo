// Builds a Branding Studio kit from a company website, server-side.
//
//   bun apps/web/src/demo/studio/scripts/brand-from-url.ts <url> [--out kit.json]
//       [--id slug] [--name "Display name"] [--html saved-page.html] [--draft]
//       [--check]
//
// Fetches the page, its stylesheets, web manifest, logo and icons, inlines
// the images (sanitized SVG markup or data: URLs) and prints the kit JSON (or
// writes it to --out) for the studio's import. `--html` reads saved page
// source instead of fetching the page itself (assets are still fetched).
// The engine derives the colour scales and light/dark themes (`completeKit`);
// `--draft` leaves them out, for the studio to derive on import.
// `--check` runs the studio's Create brand checks (`import/create.ts`): the
// logo in every slot with an inverted twin, the brand colour on primary
// buttons, the brand font, text at 4.5:1 and UI at 3:1 in light and dark,
// fixing what fails; it prints each check and every change it made.

import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { match, P } from 'ts-pattern';
import { completeKit } from '../engine/derive';
import {
  type BrandCheck,
  type BrandFix,
  createBrandKit,
} from '../import/create';
import type { BrandImport, FetchedResource } from '../import/site';
import {
  importBrandFromHtml,
  importBrandFromUrl,
  normalizeSiteUrl,
} from '../import/site';

// A browser-like agent: some sites answer unknown clients with a bot page.
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const REQUEST_TIMEOUT_MS = 20_000;

async function serverFetch(url: string): Promise<FetchedResource> {
  const response = await fetch(url, {
    headers: {
      'user-agent': USER_AGENT,
      accept:
        'text/html,application/xhtml+xml,text/css,image/*,application/json;q=0.9,*/*;q=0.8',
      'accept-language': 'de-DE,de;q=0.9,en;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return {
    url: response.url || url,
    ok: response.ok,
    status: response.status,
    contentType: response.headers.get('content-type') ?? '',
    text: () => response.text(),
    bytes: async () => new Uint8Array(await response.arrayBuffer()),
  };
}

function summarize(result: BrandImport): string {
  const { kit, palette } = result;
  const logo = (slot: keyof typeof kit.logos) => {
    const value = kit.logos[slot];
    if (!value) return '—';
    if (value.svg) return `svg ${value.svg.length} B`;
    if (value.dataUrl)
      return `${value.dataUrl.slice(5, value.dataUrl.indexOf(';'))} ${value.dataUrl.length} B`;
    return value.wordmark ? `text "${value.wordmark.text}"` : '—';
  };
  const lines = [
    `name        ${kit.name} (${kit.id})`,
    `claim       ${kit.claim?.de ?? kit.claim?.en ?? '—'}`,
    `primary     ${kit.colors.primary} (from ${palette.primarySource})`,
    `secondary   ${kit.colors.secondary ?? '—'}   accent ${kit.colors.accent ?? '—'}   neutral ${kit.colors.neutral ?? '—'}`,
    `surfaces    background ${palette.background}   text ${palette.text}`,
    `fonts       heading ${kit.typography.heading.family} · body ${kit.typography.body.family} · mono ${kit.typography.mono.family}`,
    `shape       radius ${kit.shape.radius}px · shadow ${kit.shape.shadow}`,
    `logos       wordmark ${logo('wordmark')} · icon ${logo('icon')} · inverted ${logo('inverted')} · favicon ${logo('favicon')} · app ${logo('appIcon192')}`,
    `swatches    ${palette.swatches
      .slice(0, 10)
      .map((swatch) => `${swatch.hex}${swatch.role ? `(${swatch.role})` : ''}`)
      .join(' ')}`,
    ...result.notes.map((note) => `note        ${JSON.stringify(note)}`),
  ];
  return lines.join('\n');
}

function checkLine(check: BrandCheck): string {
  const detail = match(check)
    .with(
      { id: 'primary' },
      (primary) => `${primary.color} from ${primary.source}`
    )
    .with({ id: 'font' }, (font) => `${font.family} from ${font.source}`)
    .with(
      { id: P.union('logo', 'contrastText', 'contrastUi') },
      (measured) => `ratio ${measured.ratio.toFixed(2)}`
    )
    .exhaustive();
  return `check       ${check.id.padEnd(13)} ${check.status.padEnd(6)} ${detail}`;
}

function fixLine(fix: BrandFix): string {
  if (fix.kind !== 'contrast') return `fixed       ${fix.kind}`;
  return `fixed       ${fix.mode} ${fix.token} ${fix.from} -> ${fix.to} (${fix.before.toFixed(2)} -> ${fix.after.toFixed(2)}, needs ${fix.target})`;
}

/** `--check`: the Create brand pipeline, which also writes the checked kit. */
async function runChecked(
  input: string,
  values: { out?: string; id?: string; name?: string; html?: string }
): Promise<number> {
  const created = await createBrandKit({
    url: input,
    html: values.html ? readFileSync(values.html, 'utf8') : undefined,
    fetcher: serverFetch,
    name: values.name,
    id: values.id,
  });
  if (created.report.websiteError) {
    console.error(
      `import failed: ${JSON.stringify(created.report.websiteError)}`
    );
    return 1;
  }
  const json = `${JSON.stringify(created.kit, null, 2)}\n`;
  if (values.out) {
    writeFileSync(values.out, json);
    console.error(`wrote ${values.out} (${json.length} B)`);
  } else {
    process.stdout.write(json);
  }
  console.error(
    [
      ...created.report.checks.map(checkLine),
      ...created.report.fixes.map(fixLine),
      ...created.notes.map((note) => `note        ${JSON.stringify(note)}`),
    ].join('\n')
  );
  return created.report.checks.some((check) => check.status === 'warn') ? 3 : 0;
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      id: { type: 'string' },
      name: { type: 'string' },
      html: { type: 'string' },
      draft: { type: 'boolean' },
      check: { type: 'boolean' },
    },
  });

  const input = positionals[0];
  if (!input) {
    console.error(
      'usage: bun brand-from-url.ts <url> [--out kit.json] [--id slug] [--name "Name"] [--html page.html] [--draft] [--check]'
    );
    return 2;
  }
  if (values.check) return await runChecked(input, values);

  let result: BrandImport;
  if (values.html) {
    const baseUrl = normalizeSiteUrl(input);
    result = await importBrandFromHtml(readFileSync(values.html, 'utf8'), {
      fetcher: serverFetch,
      baseUrl,
      id: values.id,
    });
  } else {
    const imported = await importBrandFromUrl(input, serverFetch, {
      id: values.id,
    });
    if (imported.isErr()) {
      console.error(`import failed: ${JSON.stringify(imported.error)}`);
      return 1;
    }
    result = imported.value;
  }

  const named = values.name ? { ...result.kit, name: values.name } : result.kit;
  const kit = values.draft ? named : completeKit(named);
  const json = `${JSON.stringify(kit, null, 2)}\n`;
  if (values.out) {
    writeFileSync(values.out, json);
    console.error(`wrote ${values.out} (${json.length} B)`);
  } else {
    process.stdout.write(json);
  }
  console.error(summarize({ ...result, kit }));
  return 0;
}

process.exitCode = await main();
