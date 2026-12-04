#!/usr/bin/env bun
/**
 * Vendors transformers.js (`@huggingface/transformers`) for the demo's local
 * speech input, without `bun install`: downloads the npm registry tarball
 * with curl, checks it against the registry's integrity hash, and writes
 * `src/demo/voice/vendor/transformers/` (the self-contained browser bundle as
 * `.mjs`, which Biome and TypeScript leave alone, its LICENSE and
 * `VENDOR.json`). The bundle carries onnxruntime-web's JavaScript; the
 * runtime's `.wasm` and loader come from the models folder
 * (`scripts/fetch-model.ts`), pinned to the version recorded here.
 *
 * Two patches:
 * - the bundle's fallback address for the ONNX runtime files (a public CDN)
 *   becomes `https://demo.invalid/`, so a mistake in the worker's setup
 *   cannot reach the network;
 * - the ONNX runtime's special case for scripts loaded from file: URLs is
 *   turned off. In the single-file build every module's `import.meta.url` is
 *   rewritten to a `file:` address while the page's origin is opaque, and
 *   that case then builds a URL on the origin "null" and throws while the
 *   module loads.
 *
 *   bun src/demo/voice/scripts/vendor-transformers.ts [--version=4.3.2]
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_VERSION = '4.3.2';
const PACKAGE = '@huggingface/transformers';
const CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web';
const CDN_REPLACEMENT = 'https://demo.invalid/blocked/onnxruntime-web';
/** `isEsmImportMetaUrlHardcodedAsFileUri` in onnxruntime-web, twice in the bundle. */
const FILE_URL_CASE = 'import.meta.url>"file:"&&import.meta.url<"file;"';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../vendor/transformers');

function curl(args: string[]): Buffer {
  const result = spawnSync('curl', ['-sS', '--fail', '-L', ...args], {
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`curl ${args.join(' ')} failed: ${result.stderr}`);
  }
  return result.stdout;
}

function main(): void {
  const version =
    process.argv.find((arg) => arg.startsWith('--version='))?.split('=')[1] ??
    DEFAULT_VERSION;

  const meta = JSON.parse(
    curl([`https://registry.npmjs.org/${PACKAGE}/${version}`]).toString('utf8')
  ) as {
    dist: { tarball: string; integrity: string };
    license: string;
    dependencies: Record<string, string>;
  };

  const work = mkdtempSync(join(tmpdir(), 'transformers-'));
  try {
    const tarball = join(work, 'package.tgz');
    writeFileSync(tarball, curl([meta.dist.tarball]));
    const integrity = `sha512-${createHash('sha512').update(readFileSync(tarball)).digest('base64')}`;
    if (integrity !== meta.dist.integrity) {
      throw new Error(
        `integrity mismatch: ${integrity} != ${meta.dist.integrity}`
      );
    }

    const extracted = join(work, 'extracted');
    mkdirSync(extracted);
    const tar = spawnSync('tar', ['-xzf', tarball, '-C', extracted]);
    if (tar.status !== 0) throw new Error(`tar failed: ${tar.stderr}`);

    let source = readFileSync(
      join(extracted, 'package/dist/transformers.min.js'),
      'utf8'
    );
    const count = source.split(CDN).length - 1;
    if (count !== 1)
      throw new Error(`expected one CDN address, found ${count}`);
    source = source.replace(CDN, CDN_REPLACEMENT);
    const fileCases = source.split(FILE_URL_CASE).length - 1;
    if (fileCases !== 2) {
      throw new Error(`expected two file: URL cases, found ${fileCases}`);
    }
    source = source.replaceAll(FILE_URL_CASE, '!1');
    source = source.replace(/\n\/\/# sourceMappingURL=\S+\s*$/, '\n');

    const header = `/* ${PACKAGE} ${version} (${meta.license}), vendored by src/demo/voice/scripts/vendor-transformers.ts from ${meta.dist.tarball}. Includes onnxruntime-web ${meta.dependencies['onnxruntime-web']} (MIT). Patched: the ONNX runtime CDN fallback points at demo.invalid; its file: URL special case is off. See LICENSE. */\n/* eslint-disable -- third-party bundle, linted upstream (oxlint reads this) */\n`;
    const output = header + source;

    // Replaces the vendored files; the hand-written `transformers.d.mts` stays.
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'transformers.mjs'), output);
    copyFileSync(join(extracted, 'package/LICENSE'), join(outDir, 'LICENSE'));
    writeFileSync(
      join(outDir, 'VENDOR.json'),
      `${JSON.stringify(
        {
          package: PACKAGE,
          version,
          license: meta.license,
          tarball: meta.dist.tarball,
          integrity: meta.dist.integrity,
          file: 'transformers.mjs',
          sha256: createHash('sha256').update(output).digest('hex'),
          bytes: Buffer.byteLength(output),
          onnxruntimeWeb: meta.dependencies['onnxruntime-web'],
          patches: [
            `ONNX runtime CDN fallback ${CDN} replaced by ${CDN_REPLACEMENT}`,
            `ONNX runtime file: URL special case (${FILE_URL_CASE}) replaced by !1`,
            'source map comment removed',
          ],
        },
        null,
        2
      )}\n`
    );
    console.log(
      `vendored ${PACKAGE}@${version} → ${outDir} (${Buffer.byteLength(output)} bytes)`
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main();
