/**
 * The speech models the demo knows and how the visitor's models folder holds
 * them. Shared by the browser (`engine/files.ts`) and the packaging script
 * (`scripts/fetch-model.ts`), so it imports nothing.
 *
 * Folder layout (what `fetch-model.ts` writes, what the visitor picks; it may
 * be the `voice/` folder itself, the `models/` folder around it, or that
 * folder's parent):
 *
 *   models/voice/
 *     manifest.json                       VoiceManifest
 *     README.txt, NOTICE.txt
 *     runtime/ort-wasm-simd-threaded.asyncify.{mjs,wasm}   ONNX Runtime Web
 *     silero-vad/onnx/model.onnx          voice activity detection
 *     whisper-base/…                      one folder per speech model
 */
import type { VoiceModelChoice } from './types';

/** The file-source prefix: files are served at `https://demo.invalid/models/voice/…`. */
export const VOICE_PREFIX = 'models/voice';
export const VOICE_MANIFEST = 'manifest.json';

/**
 * ONNX Runtime Web, the exact build the vendored transformers.js was made
 * for (`vendor/transformers/VENDOR.json`). The asyncify build runs on the
 * CPU (WebAssembly) and drives WebGPU; its JavaScript half is inside the
 * vendored bundle, these two files are loaded at runtime.
 */
export const VOICE_RUNTIME = {
  package: 'onnxruntime-web',
  version: '1.31.0-dev.20260914-8d85527a0',
  license: 'MIT',
  dir: 'runtime',
  loader: 'ort-wasm-simd-threaded.asyncify.mjs',
  wasm: 'ort-wasm-simd-threaded.asyncify.wasm',
} as const;

/** Silero VAD v5 (MIT), 2.2 MB: scores 32 ms frames as speech or not. */
export const VOICE_VAD = {
  id: 'silero-vad',
  repo: 'onnx-community/silero-vad',
  revision: 'e71cae966052b992a7eca6b17738916ce0eca4ec',
  file: 'onnx/model.onnx',
  license: 'MIT',
} as const;

export type VoiceModelSpec = {
  /** The model's folder name. */
  id: string;
  choice: VoiceModelChoice;
  /** Hugging Face repository and the commit the demo was tested with. */
  repo: string;
  revision: string;
  name: string;
  license: string;
  /** transformers.js dtype names of the two ONNX graphs. */
  encoder: { dtype: 'fp32' | 'q8'; file: string };
  decoder: { dtype: 'fp32' | 'q8'; file: string };
  /** Tokenizer and configuration files beside the graphs. */
  config: readonly string[];
  /** Download size in bytes of everything above. */
  bytes: number;
};

const WHISPER_CONFIG = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
] as const;

/**
 * Multilingual Whisper (OpenAI, Apache-2.0 weights; ONNX conversions by the
 * ONNX community). The encoder stays in 32-bit floats: its 8-bit version
 * doubles the word errors. The decoder is 8-bit, which costs nothing
 * measurable. See `README.md` for the measurements behind the two choices.
 */
export const VOICE_MODELS: readonly VoiceModelSpec[] = [
  {
    id: 'whisper-base',
    choice: 'fast',
    repo: 'onnx-community/whisper-base',
    revision: '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',
    name: 'Whisper base',
    license: 'Apache-2.0',
    encoder: { dtype: 'fp32', file: 'onnx/encoder_model.onnx' },
    decoder: { dtype: 'q8', file: 'onnx/decoder_model_merged_quantized.onnx' },
    config: WHISPER_CONFIG,
    bytes: 138_930_955,
  },
  {
    id: 'whisper-small',
    choice: 'accurate',
    repo: 'onnx-community/whisper-small',
    revision: '36050c46d777d46dc4b5f43f6d90574fc38f8732',
    name: 'Whisper small',
    license: 'Apache-2.0',
    encoder: { dtype: 'q8', file: 'onnx/encoder_model_quantized.onnx' },
    decoder: { dtype: 'q8', file: 'onnx/decoder_model_merged_quantized.onnx' },
    config: WHISPER_CONFIG,
    bytes: 251_846_613,
  },
];

export const DEFAULT_VOICE_CHOICE: VoiceModelChoice = 'fast';

export function voiceModelFor(choice: VoiceModelChoice): VoiceModelSpec {
  const model = VOICE_MODELS.find((entry) => entry.choice === choice);
  if (!model) throw new Error(`no speech model for "${choice}"`);
  return model;
}

export function findVoiceModel(id: string): VoiceModelSpec | undefined {
  return VOICE_MODELS.find((entry) => entry.id === id);
}

/** Paths of a model's files inside the folder. */
export function voiceModelPaths(model: VoiceModelSpec): string[] {
  return [...model.config, model.encoder.file, model.decoder.file].map(
    (file) => `${model.id}/${file}`
  );
}

export function voiceRuntimePaths(): string[] {
  return [VOICE_RUNTIME.loader, VOICE_RUNTIME.wasm].map(
    (file) => `${VOICE_RUNTIME.dir}/${file}`
  );
}

export const VOICE_VAD_PATH = `${VOICE_VAD.id}/${VOICE_VAD.file}`;

export type VoiceManifestFile = {
  path: string;
  size: number;
  sha256: string;
};

export type VoiceManifestModel = {
  id: string;
  repo: string;
  revision: string;
  files: VoiceManifestFile[];
};

/** `manifest.json` in the folder. */
export type VoiceManifest = {
  format: 1;
  transformers: string;
  runtime: { package: string; version: string; files: VoiceManifestFile[] };
  vad?: VoiceManifestModel;
  models: VoiceManifestModel[];
  createdAt: string;
};

function isFile(value: unknown): value is VoiceManifestFile {
  if (!value || typeof value !== 'object') return false;
  const file = value as Partial<VoiceManifestFile>;
  return typeof file.path === 'string' && typeof file.size === 'number';
}

function isModel(value: unknown): value is VoiceManifestModel {
  if (!value || typeof value !== 'object') return false;
  const model = value as Partial<VoiceManifestModel>;
  return (
    typeof model.id === 'string' &&
    Array.isArray(model.files) &&
    model.files.every(isFile)
  );
}

export function isVoiceManifest(value: unknown): value is VoiceManifest {
  if (!value || typeof value !== 'object') return false;
  const manifest = value as Partial<VoiceManifest>;
  return (
    manifest.format === 1 &&
    Array.isArray(manifest.models) &&
    manifest.models.every(isModel) &&
    Boolean(manifest.runtime) &&
    Array.isArray(manifest.runtime?.files) &&
    (manifest.runtime?.files ?? []).every(isFile) &&
    (manifest.vad === undefined || isModel(manifest.vad))
  );
}

/**
 * The files one model needs from a manifest: the runtime, the model's own
 * files and the voice detector when the folder has it. Undefined when the
 * manifest does not list the model or the runtime.
 */
export function manifestFilesFor(
  manifest: VoiceManifest,
  model: VoiceModelSpec
): VoiceManifestFile[] | undefined {
  const entry = manifest.models.find((candidate) => candidate.id === model.id);
  if (!entry) return undefined;
  const listed = new Map(
    [
      ...manifest.runtime.files,
      ...entry.files,
      ...(manifest.vad?.files ?? []),
    ].map((file) => [file.path, file])
  );
  const needed = [...voiceRuntimePaths(), ...voiceModelPaths(model)];
  const files: VoiceManifestFile[] = [];
  for (const path of needed) {
    const file = listed.get(path);
    if (!file) return undefined;
    files.push(file);
  }
  const vad = listed.get(VOICE_VAD_PATH);
  if (vad) files.push(vad);
  return files;
}
