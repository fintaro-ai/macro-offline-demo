#!/usr/bin/env bun
/**
 * Vendors WebLLM (`@mlc-ai/web-llm`) for the demo's optional local model,
 * without `bun install`: downloads the npm registry tarball with curl,
 * checks it against the registry's integrity hash, and writes
 * `src/demo/ai/vendor/web-llm/` (the self-contained ESM bundle as `.mjs`,
 * which Biome and TypeScript leave alone, its LICENSE and `VENDOR.json`).
 *
 * One patch: WebLLM keeps downloaded models in IndexedDB databases named
 * `webllm/<kind>`. Demo resets and starts delete every database whose name
 * does not start with `macro-demo` (`lifecycle.ts`), so the scopes become
 * `macro-demo-webllm/<kind>` and a loaded model survives them.
 *
 *   bun src/demo/ai/scripts/vendor-web-llm.ts [--version=0.2.89]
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

const DEFAULT_VERSION = '0.2.89';
const PACKAGE = '@mlc-ai/web-llm';
const SCOPES = ['webllm/config', 'webllm/model', 'webllm/wasm'];
const SCOPE_PREFIX = 'macro-demo-';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../vendor/web-llm');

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
  ) as { dist: { tarball: string; integrity: string }; license: string };

  const work = mkdtempSync(join(tmpdir(), 'web-llm-'));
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

    let source = readFileSync(join(extracted, 'package/lib/index.js'), 'utf8');
    for (const scope of SCOPES) {
      const literal = `"${scope}"`;
      const count = source.split(literal).length - 1;
      if (count === 0) throw new Error(`cache scope ${literal} not found`);
      source = source.replaceAll(literal, `"${SCOPE_PREFIX}${scope}"`);
    }
    source = source.replace(
      /\n\/\/# sourceMappingURL=index\.js\.map\s*$/,
      '\n'
    );

    const header = `/* @mlc-ai/web-llm ${version} (${meta.license}), vendored by src/demo/ai/scripts/vendor-web-llm.ts from ${meta.dist.tarball}. Patched: IndexedDB cache scopes start with "${SCOPE_PREFIX}". See LICENSE. */\n/* eslint-disable -- third-party bundle, linted upstream (oxlint reads this) */\n`;
    const output = header + source;

    // Replaces the vendored files; the hand-written `web-llm.d.mts` stays.
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'web-llm.mjs'), output);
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
          file: 'web-llm.mjs',
          sha256: createHash('sha256').update(output).digest('hex'),
          bytes: Buffer.byteLength(output),
          patches: [
            `IndexedDB cache scopes ${SCOPES.join(', ')} renamed to ${SCOPE_PREFIX}<scope>`,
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
