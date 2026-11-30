#!/usr/bin/env bun
/**
 * Downloads the demo's local model into a `models/` folder for packaging:
 * the MLC weights from Hugging Face at the pinned commit and the WebLLM model
 * library (wasm) that matches the vendored WebLLM, then writes
 * `manifest.json`, `README.txt` and `NOTICE.txt`. The visitor picks this
 * folder in the demo panel („Lokale KI (WebGPU)“).
 *
 *   bun src/demo/ai/scripts/fetch-model.ts <target-dir> [--model=<id|family>] [--variants=f16,f32]
 *
 * Defaults: the Qwen2.5-1.5B-Instruct family, f16 variant (about 0.89 GB).
 * Add `--variants=f16,f32` for GPUs without `shader-f16` (another 0.89 GB).
 * Files already present with the right size and hash are kept, so a rerun
 * resumes. Every file is checked: LFS files by SHA-256, small files by their
 * git blob hash, the model library by its size.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  DEFAULT_LOCAL_MODEL_FAMILY,
  LOCAL_MODEL_LIB_DIR,
  LOCAL_MODEL_MANIFEST,
  LOCAL_MODELS,
  type LocalModelManifest,
  type LocalModelManifestEntry,
  type LocalModelSpec,
  SKIPPED_MODEL_FILES,
  WEB_LLM_MODEL_LIB_URL,
  WEB_LLM_MODEL_LIB_VERSION,
  WEB_LLM_VERSION,
} from '../local/catalog';

type TreeEntry = {
  type: 'file' | 'directory';
  path: string;
  size: number;
  oid: string;
  lfs?: { oid: string; size: number };
};

function curl(args: string[]): Buffer {
  const result = spawnSync('curl', ['-sS', '--fail', '-L', ...args], {
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`curl ${args.join(' ')} failed: ${result.stderr}`);
  }
  return result.stdout;
}

function curlToFile(url: string, path: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const partial = `${path}.part`;
  const result = spawnSync(
    'curl',
    ['-sS', '--fail', '-L', '--retry', '3', '-o', partial, url],
    { stdio: ['ignore', 'inherit', 'inherit'] }
  );
  if (result.status !== 0) throw new Error(`download failed: ${url}`);
  renameSync(partial, path);
}

async function sha256Of(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

/** Git's blob id: sha1("blob <size>\0" + content). */
function gitBlobSha1(path: string): string {
  const content = readFileSync(path);
  return createHash('sha1')
    .update(`blob ${content.length}\0`)
    .update(content)
    .digest('hex');
}

async function verified(path: string, entry: TreeEntry): Promise<boolean> {
  if (!existsSync(path)) return false;
  const size = entry.lfs?.size ?? entry.size;
  if (statSync(path).size !== size) return false;
  if (entry.lfs) return (await sha256Of(path)) === entry.lfs.oid;
  return gitBlobSha1(path) === entry.oid;
}

function parseArgs(argv: string[]) {
  const target = argv.find((arg) => !arg.startsWith('--'));
  if (!target) {
    console.error(
      'usage: bun src/demo/ai/scripts/fetch-model.ts <target-dir> [--model=<id|family>] [--variants=f16,f32]'
    );
    process.exit(2);
  }
  const option = (name: string) =>
    argv.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1];
  const model = option('model') ?? DEFAULT_LOCAL_MODEL_FAMILY;
  const variants = (option('variants') ?? 'f16').split(',');
  return { target: resolve(target), model, variants };
}

function selectModels(model: string, variants: string[]): LocalModelSpec[] {
  const exact = LOCAL_MODELS.filter((spec) => spec.id === model);
  if (exact.length) return exact;
  const family = LOCAL_MODELS.filter(
    (spec) =>
      spec.family === model && variants.includes(spec.f16 ? 'f16' : 'f32')
  );
  if (!family.length) {
    throw new Error(
      `unknown model ${model}; known: ${LOCAL_MODELS.map((spec) => spec.id).join(', ')}`
    );
  }
  return family;
}

async function fetchModel(
  spec: LocalModelSpec,
  target: string
): Promise<LocalModelManifestEntry> {
  const tree = JSON.parse(
    curl([
      `https://huggingface.co/api/models/${spec.repo}/tree/${spec.revision}`,
    ]).toString('utf8')
  ) as TreeEntry[];
  const files = tree.filter(
    (entry) => entry.type === 'file' && !SKIPPED_MODEL_FILES.has(entry.path)
  );

  const entries: LocalModelManifestEntry['files'] = [];
  for (const [index, entry] of files.entries()) {
    const path = join(target, spec.id, entry.path);
    const size = entry.lfs?.size ?? entry.size;
    if (!(await verified(path, entry))) {
      console.log(
        `[${index + 1}/${files.length}] ${spec.id}/${entry.path} (${(size / 1e6).toFixed(1)} MB)`
      );
      curlToFile(
        `https://huggingface.co/${spec.repo}/resolve/${spec.revision}/${entry.path}`,
        path
      );
      if (!(await verified(path, entry))) {
        throw new Error(`${entry.path}: size or hash does not match`);
      }
    }
    entries.push({
      path: `${spec.id}/${entry.path}`,
      size,
      ...(entry.lfs ? { sha256: entry.lfs.oid } : {}),
    });
  }

  const libPath = join(target, LOCAL_MODEL_LIB_DIR, spec.lib);
  const libUrl = `${WEB_LLM_MODEL_LIB_URL}${spec.lib}`;
  const expected = Number(
    /content-length:\s*(\d+)/i
      .exec(
        curl(['-I', libUrl])
          .toString('utf8')
          .split(/\r?\n\r?\n/)
          .at(-2) ?? ''
      )
      ?.at(1) ?? Number.NaN
  );
  if (!existsSync(libPath) || statSync(libPath).size !== expected) {
    console.log(`library ${spec.lib}`);
    curlToFile(libUrl, libPath);
    if (Number.isFinite(expected) && statSync(libPath).size !== expected) {
      throw new Error(`${spec.lib}: size does not match`);
    }
  }
  entries.push({
    path: `${LOCAL_MODEL_LIB_DIR}/${spec.lib}`,
    size: statSync(libPath).size,
    sha256: await sha256Of(libPath),
  });

  return {
    id: spec.id,
    repo: spec.repo,
    revision: spec.revision,
    lib: `${LOCAL_MODEL_LIB_DIR}/${spec.lib}`,
    files: entries,
  };
}

function readManifest(path: string): LocalModelManifest | undefined {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as LocalModelManifest;
  } catch {
    return undefined;
  }
}

const README = `Lokale KI für die Macro-Demo / Local AI for the Macro demo
==========================================================

DE: Diesen Ordner („models“) wählen Sie im Demo-Panel unter „Lokale KI (WebGPU)“
→ „Modellordner wählen…“. Die Demo kopiert das Modell einmal in den Speicher des
Browsers (IndexedDB) und beantwortet danach freie Fragen lokal auf Ihrer GPU.
Nichts verlässt den Rechner. Benötigt einen Browser mit WebGPU (Chrome/Edge 113+).

EN: Pick this folder ("models") in the demo panel under "Local AI (WebGPU)"
→ "Choose model folder…". The demo copies the model into the browser's storage
(IndexedDB) once and then answers free-form questions locally on your GPU.
Nothing leaves the machine. Needs a browser with WebGPU (Chrome/Edge 113+).
`;

function notice(models: LocalModelManifestEntry[]): string {
  return `Third-party components in this folder
======================================

${models.map((model) => `- ${model.id}: https://huggingface.co/${model.repo} (revision ${model.revision}), converted for MLC/WebLLM by the MLC team. Base model Qwen2.5-Instruct by the Qwen team, Alibaba Cloud, licensed under the Apache License 2.0.`).join('\n')}
- Model libraries (libs/*.wasm): https://github.com/mlc-ai/binary-mlc-llm-libs (web-llm-models/${WEB_LLM_MODEL_LIB_VERSION}), Apache License 2.0.
- The demo runs them with WebLLM ${WEB_LLM_VERSION} (https://github.com/mlc-ai/web-llm), Apache License 2.0.

Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0
`;
}

async function main(): Promise<void> {
  const { target, model, variants } = parseArgs(process.argv.slice(2));
  mkdirSync(target, { recursive: true });
  const manifestPath = join(target, LOCAL_MODEL_MANIFEST);
  const previous = readManifest(manifestPath);

  const fetched: LocalModelManifestEntry[] = [];
  for (const spec of selectModels(model, variants)) {
    fetched.push(await fetchModel(spec, target));
  }

  const models = [
    ...(previous?.models ?? []).filter(
      (entry) => !fetched.some((next) => next.id === entry.id)
    ),
    ...fetched,
  ];
  const manifest: LocalModelManifest = {
    format: 1,
    webllm: WEB_LLM_VERSION,
    modelLibVersion: WEB_LLM_MODEL_LIB_VERSION,
    createdAt: new Date().toISOString(),
    models,
  };
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(target, 'README.txt'), README);
  writeFileSync(join(target, 'NOTICE.txt'), notice(models));

  const bytes = models
    .flatMap((entry) => entry.files)
    .reduce((sum, file) => sum + file.size, 0);
  console.log(
    `models in ${target}: ${models.map((entry) => entry.id).join(', ')} — ${bytes} bytes (${(bytes / 1e9).toFixed(2)} GB)`
  );
}

await main();
