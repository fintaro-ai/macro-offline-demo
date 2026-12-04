#!/usr/bin/env bun
/**
 * Downloads the demo's local speech input into a folder for packaging: the
 * speech model (multilingual Whisper, ONNX) and the voice detector (Silero
 * VAD) from Hugging Face at pinned commits, and the ONNX Runtime Web files
 * from its npm tarball, in the version the vendored transformers.js was
 * built for. Writes `manifest.json`, `README.txt` and `NOTICE.txt`. The
 * visitor picks the folder (or the `models/` folder around it) from the
 * microphone button.
 *
 *   bun src/demo/voice/scripts/fetch-model.ts <target-dir> [--model=fast|accurate|all|<id>]
 *
 * `<target-dir>` is the `voice/` folder itself, e.g. `<demo package>/models/voice`.
 * Default: `fast` (Whisper base). Files already present with the right size
 * and hash are kept, so a rerun resumes and a second model is added to the
 * first. Every file is checked: Hugging Face LFS files by SHA-256, small
 * files by their git blob hash, the runtime tarball by the registry's
 * integrity hash.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isVoiceManifest,
  VOICE_MANIFEST,
  VOICE_MODELS,
  VOICE_RUNTIME,
  VOICE_VAD,
  type VoiceManifest,
  type VoiceManifestFile,
  type VoiceManifestModel,
  type VoiceModelSpec,
} from '../core/catalog';

type TreeEntry = {
  type: 'file' | 'directory';
  path: string;
  size: number;
  oid: string;
  lfs?: { oid: string; size: number };
};

const here = dirname(fileURLToPath(import.meta.url));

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
      'usage: bun src/demo/voice/scripts/fetch-model.ts <target-dir> [--model=fast|accurate|all|<id>]'
    );
    process.exit(2);
  }
  const model =
    argv.find((arg) => arg.startsWith('--model='))?.split('=')[1] ?? 'fast';
  return { target: resolve(target), model };
}

function selectModels(model: string): VoiceModelSpec[] {
  if (model === 'all') return [...VOICE_MODELS];
  const chosen = VOICE_MODELS.filter(
    (spec) => spec.id === model || spec.choice === model
  );
  if (!chosen.length) {
    throw new Error(
      `unknown model ${model}; known: fast, accurate, all, ${VOICE_MODELS.map((spec) => spec.id).join(', ')}`
    );
  }
  return chosen;
}

/** The repository's files at the pinned commit, by path. */
function treeOf(repo: string, revision: string): Map<string, TreeEntry> {
  const entries = new Map<string, TreeEntry>();
  for (const folder of ['', '/onnx']) {
    const listed = JSON.parse(
      curl([
        `https://huggingface.co/api/models/${repo}/tree/${revision}${folder}`,
      ]).toString('utf8')
    ) as TreeEntry[];
    for (const entry of listed) {
      if (entry.type === 'file') entries.set(entry.path, entry);
    }
  }
  return entries;
}

async function fetchRepoFiles(
  spec: { id: string; repo: string; revision: string },
  paths: readonly string[],
  target: string
): Promise<VoiceManifestModel> {
  const tree = treeOf(spec.repo, spec.revision);
  const files: VoiceManifestFile[] = [];
  for (const [index, path] of paths.entries()) {
    const entry = tree.get(path);
    if (!entry) throw new Error(`${spec.repo}@${spec.revision} has no ${path}`);
    const local = join(target, spec.id, path);
    const size = entry.lfs?.size ?? entry.size;
    if (!(await verified(local, entry))) {
      console.log(
        `[${index + 1}/${paths.length}] ${spec.id}/${path} (${(size / 1e6).toFixed(1)} MB)`
      );
      curlToFile(
        `https://huggingface.co/${spec.repo}/resolve/${spec.revision}/${path}`,
        local
      );
      if (!(await verified(local, entry))) {
        throw new Error(`${spec.id}/${path}: size or hash does not match`);
      }
    }
    files.push({
      path: `${spec.id}/${path}`,
      size,
      sha256: entry.lfs?.oid ?? (await sha256Of(local)),
    });
  }
  return { id: spec.id, repo: spec.repo, revision: spec.revision, files };
}

/** The version the vendored transformers.js names, so the two cannot drift apart. */
function vendoredRuntimeVersion(): string {
  const vendor = JSON.parse(
    readFileSync(resolve(here, '../vendor/transformers/VENDOR.json'), 'utf8')
  ) as { version: string; onnxruntimeWeb: string };
  if (vendor.onnxruntimeWeb !== VOICE_RUNTIME.version) {
    throw new Error(
      `the vendored transformers.js needs onnxruntime-web ${vendor.onnxruntimeWeb}, the catalog names ${VOICE_RUNTIME.version}`
    );
  }
  return vendor.version;
}

async function fetchRuntime(
  target: string,
  previous: VoiceManifest | undefined
): Promise<VoiceManifestFile[]> {
  const names = [VOICE_RUNTIME.loader, VOICE_RUNTIME.wasm];
  const paths = names.map((name) => `${VOICE_RUNTIME.dir}/${name}`);

  // Kept when the manifest of an earlier run lists the same version and hashes.
  if (previous?.runtime.version === VOICE_RUNTIME.version) {
    const kept: VoiceManifestFile[] = [];
    for (const path of paths) {
      const listed = previous.runtime.files.find((file) => file.path === path);
      const local = join(target, path);
      if (
        listed &&
        existsSync(local) &&
        statSync(local).size === listed.size &&
        (await sha256Of(local)) === listed.sha256
      ) {
        kept.push(listed);
      }
    }
    if (kept.length === paths.length) return kept;
  }

  const meta = JSON.parse(
    curl([
      `https://registry.npmjs.org/${VOICE_RUNTIME.package}/${VOICE_RUNTIME.version}`,
    ]).toString('utf8')
  ) as { dist: { tarball: string; integrity: string } };
  const work = mkdtempSync(join(tmpdir(), 'onnxruntime-web-'));
  try {
    const tarball = join(work, 'package.tgz');
    console.log(`runtime ${VOICE_RUNTIME.package}@${VOICE_RUNTIME.version}`);
    curlToFile(meta.dist.tarball, tarball);
    const integrity = `sha512-${createHash('sha512').update(readFileSync(tarball)).digest('base64')}`;
    if (integrity !== meta.dist.integrity) {
      throw new Error(
        `integrity mismatch: ${integrity} != ${meta.dist.integrity}`
      );
    }
    const tar = spawnSync('tar', [
      '-xzf',
      tarball,
      '-C',
      work,
      ...names.map((name) => `package/dist/${name}`),
    ]);
    if (tar.status !== 0) throw new Error(`tar failed: ${tar.stderr}`);
    const files: VoiceManifestFile[] = [];
    for (const [index, name] of names.entries()) {
      const local = join(target, paths[index] ?? name);
      mkdirSync(dirname(local), { recursive: true });
      copyFileSync(join(work, 'package/dist', name), local);
      files.push({
        path: paths[index] ?? name,
        size: statSync(local).size,
        sha256: await sha256Of(local),
      });
    }
    return files;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function readManifest(path: string): VoiceManifest | undefined {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return isVoiceManifest(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

const README = `Lokale Spracheingabe für die Macro-Demo / Local speech input for the Macro demo
=============================================================================

DE: Diesen Ordner („voice“, oder den Ordner „models“ darüber) wählen Sie in der
Demo über das Mikrofon → „Modellordner wählen …“. Die Demo kopiert das
Sprachmodell einmal in den Speicher des Browsers (IndexedDB) und erkennt danach
Deutsch und Englisch direkt im Browser. Kein Ton und kein Text verlässt den
Rechner. Mit WebGPU (Chrome/Edge) rechnet die Grafikkarte mit, sonst der
Prozessor (WebAssembly).

EN: Pick this folder ("voice", or the "models" folder around it) in the demo
from the microphone → "Choose models folder…". The demo copies the speech
model into the browser's storage (IndexedDB) once and then recognises German
and English right in the browser. No audio and no text leaves the machine.
With WebGPU (Chrome/Edge) the graphics card helps, otherwise the processor
does the work (WebAssembly).
`;

function notice(manifest: VoiceManifest): string {
  return `Third-party components in this folder
======================================

${manifest.models.map((model) => `- ${model.id}: https://huggingface.co/${model.repo} (revision ${model.revision}), ONNX conversion of OpenAI's Whisper. Whisper's code and weights are released by OpenAI under the MIT License; the conversion is published under the Apache License 2.0.`).join('\n')}
${manifest.vad ? `- ${manifest.vad.id}: https://huggingface.co/${manifest.vad.repo} (revision ${manifest.vad.revision}), ONNX build of Silero VAD by the Silero team, MIT License.\n` : ''}- ${VOICE_RUNTIME.dir}/: ${manifest.runtime.package} ${manifest.runtime.version} by Microsoft (https://github.com/microsoft/onnxruntime), MIT License.
- The demo runs them with transformers.js ${manifest.transformers} (https://github.com/huggingface/transformers.js), Apache License 2.0.

Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0
MIT License: https://opensource.org/license/mit
`;
}

async function main(): Promise<void> {
  const { target, model } = parseArgs(process.argv.slice(2));
  mkdirSync(target, { recursive: true });
  const manifestPath = join(target, VOICE_MANIFEST);
  const previous = readManifest(manifestPath);
  const transformers = vendoredRuntimeVersion();

  const runtimeFiles = await fetchRuntime(target, previous);
  const vad = await fetchRepoFiles(VOICE_VAD, [VOICE_VAD.file], target);
  const fetched: VoiceManifestModel[] = [];
  for (const spec of selectModels(model)) {
    fetched.push(
      await fetchRepoFiles(
        spec,
        [...spec.config, spec.encoder.file, spec.decoder.file],
        target
      )
    );
  }

  const models = [
    ...(previous?.models ?? []).filter(
      (entry) => !fetched.some((next) => next.id === entry.id)
    ),
    ...fetched,
  ];
  const manifest: VoiceManifest = {
    format: 1,
    transformers,
    runtime: {
      package: VOICE_RUNTIME.package,
      version: VOICE_RUNTIME.version,
      files: runtimeFiles,
    },
    vad,
    models,
    createdAt: new Date().toISOString(),
  };
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(target, 'README.txt'), README);
  writeFileSync(join(target, 'NOTICE.txt'), notice(manifest));

  const megabytes = (files: VoiceManifestFile[]) =>
    (files.reduce((sum, file) => sum + file.size, 0) / 1e6).toFixed(1);
  console.log(`runtime: ${megabytes(runtimeFiles)} MB`);
  console.log(`${vad.id}: ${megabytes(vad.files)} MB`);
  for (const entry of models) {
    const bytes = entry.files.reduce((sum, file) => sum + file.size, 0);
    console.log(`${entry.id}: ${megabytes(entry.files)} MB (${bytes} bytes)`);
  }
  console.log(`wrote ${manifestPath}`);
}

await main();
