/**
 * The local models the demo knows: which Hugging Face repository and WebLLM
 * model library each one is, and how the visitor's `models/` folder holds
 * them. Shared by the browser (`local-model.ts`) and the packaging script
 * (`scripts/fetch-model.ts`), so it imports nothing.
 *
 * Folder layout (what `fetch-model.ts` writes, what the visitor picks):
 *
 *   models/
 *     manifest.json                 LocalModelManifest
 *     README.txt, NOTICE.txt
 *     libs/<model lib>.wasm
 *     <model id>/mlc-chat-config.json, tensor-cache.json, tokenizer.json, …, params_shard_*.bin
 */

/** The WebLLM build vendored in `ai/vendor/web-llm/` and its prebuilt libraries. */
export const WEB_LLM_VERSION = '0.2.89';
export const WEB_LLM_MODEL_LIB_VERSION = 'v0_2_87/base';
export const WEB_LLM_MODEL_LIB_URL = `https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/${WEB_LLM_MODEL_LIB_VERSION}/`;

/** The file-source prefix: models are served at `https://demo.invalid/models/…`. */
export const LOCAL_MODEL_PREFIX = 'models';
export const LOCAL_MODEL_MANIFEST = 'manifest.json';
export const LOCAL_MODEL_LIB_DIR = 'libs';

export type LocalModelSpec = {
  /** WebLLM's model id, also the model's folder name. */
  id: string;
  /** The family key that groups the f16 and f32 variants. */
  family: string;
  /** Hugging Face repository and the commit the demo was tested with. */
  repo: string;
  revision: string;
  /** The WebLLM model library (wasm) for this model. */
  lib: string;
  /** Whether the GPU needs `shader-f16`. */
  f16: boolean;
  vramMB: number;
  contextWindow: number;
  /** Download size in bytes: the files `fetch-model.ts` keeps plus the model library. */
  bytes: number;
  /** The id agent sessions carry and the name the model picker shows. */
  optionId: string;
  name: string;
  license: string;
};

/**
 * Qwen2.5-1.5B-Instruct (Apache-2.0) is the default: multilingual, German is
 * usable, 0.9 GB. The q4f32 variant runs on GPUs without `shader-f16`. The
 * 0.5B pair is for weak machines and quick tests (0.3 GB).
 */
export const LOCAL_MODELS: readonly LocalModelSpec[] = [
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    family: 'qwen2.5-1.5b',
    repo: 'mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    revision: '9bd564b064631febf14deadcac492efb761d60c3',
    lib: 'Qwen2-1.5B-Instruct-q4f16_1_cs1k-webgpu.wasm',
    f16: true,
    vramMB: 1629.75,
    contextWindow: 4096,
    bytes: 886_387_120,
    optionId: 'local/qwen2.5-1.5b-instruct',
    name: 'Qwen 2.5 1.5B',
    license: 'Apache-2.0',
  },
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
    family: 'qwen2.5-1.5b',
    repo: 'mlc-ai/Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
    revision: 'a822ee410075710c9673005eafa017b90136b85d',
    lib: 'Qwen2-1.5B-Instruct-q4f32_1_cs1k-webgpu.wasm',
    f16: false,
    vramMB: 1888.97,
    contextWindow: 4096,
    bytes: 886_388_635,
    optionId: 'local/qwen2.5-1.5b-instruct',
    name: 'Qwen 2.5 1.5B',
    license: 'Apache-2.0',
  },
  {
    id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    family: 'qwen2.5-0.5b',
    repo: 'mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    revision: '32ff081fe7e4dfe4ffb167b94c66fdf11e02b8ad',
    lib: 'Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm',
    f16: true,
    vramMB: 944.62,
    contextWindow: 4096,
    bytes: 295_331_228,
    optionId: 'local/qwen2.5-0.5b-instruct',
    name: 'Qwen 2.5 0.5B',
    license: 'Apache-2.0',
  },
  {
    id: 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC',
    family: 'qwen2.5-0.5b',
    repo: 'mlc-ai/Qwen2.5-0.5B-Instruct-q4f32_1-MLC',
    revision: '8e6ec5f417c7d0e1414703ef619b8a24686e3ab0',
    lib: 'Qwen2-0.5B-Instruct-q4f32_1_cs1k-webgpu.wasm',
    f16: false,
    vramMB: 1060.2,
    contextWindow: 4096,
    bytes: 295_402_809,
    optionId: 'local/qwen2.5-0.5b-instruct',
    name: 'Qwen 2.5 0.5B',
    license: 'Apache-2.0',
  },
];

export const DEFAULT_LOCAL_MODEL_FAMILY = 'qwen2.5-1.5b';

/** Files of an MLC model repository the browser never reads. */
export const SKIPPED_MODEL_FILES = new Set([
  '.gitattributes',
  'README.md',
  'ndarray-cache.json',
]);

/** A file of the folder, by its path from the folder root (`<model id>/<file>`, `libs/<lib>`). */
export type LocalModelManifestFile = {
  path: string;
  size: number;
  sha256?: string;
};

export type LocalModelManifestEntry = {
  id: string;
  repo: string;
  revision: string;
  lib: string;
  files: LocalModelManifestFile[];
};

/** `models/manifest.json`. */
export type LocalModelManifest = {
  format: 1;
  webllm: string;
  modelLibVersion: string;
  createdAt: string;
  models: LocalModelManifestEntry[];
};

export function findLocalModel(id: string): LocalModelSpec | undefined {
  return LOCAL_MODELS.find((model) => model.id === id);
}

export function isLocalModelManifest(
  value: unknown
): value is LocalModelManifest {
  if (!value || typeof value !== 'object') return false;
  const manifest = value as Partial<LocalModelManifest>;
  return (
    manifest.format === 1 &&
    Array.isArray(manifest.models) &&
    manifest.models.every(
      (entry) =>
        typeof entry?.id === 'string' &&
        typeof entry.lib === 'string' &&
        Array.isArray(entry.files)
    )
  );
}

/**
 * The model to load from what the folder or cache holds: the default family
 * first, the f16 variant when the GPU has `shader-f16`, else the f32 one.
 */
export function chooseLocalModel(
  available: readonly string[],
  hasF16: boolean
): LocalModelSpec | undefined {
  const usable = LOCAL_MODELS.filter(
    (model) => available.includes(model.id) && (hasF16 || !model.f16)
  );
  const rank = (model: LocalModelSpec) =>
    (model.family === DEFAULT_LOCAL_MODEL_FAMILY ? 0 : 2) +
    (model.f16 === hasF16 ? 0 : 1);
  return [...usable].sort((a, b) => rank(a) - rank(b))[0];
}
