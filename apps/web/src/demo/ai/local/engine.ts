/**
 * WebLLM on the page's main thread. Workers would not see the demo's network
 * patches, and WebLLM fetches every artifact with the global `fetch`, which
 * the demo answers from the visitor's folder (`folder.ts`). The IndexedDB
 * cache (never the Cache API: `cache.add` fetches past `window.fetch`) keeps
 * the model for later visits; its databases are named `macro-demo-webllm/…`
 * so demo resets keep them (`vendor/web-llm/VENDOR.json`).
 *
 * The 6.8 MB library loads only when the visitor turns the local model on.
 */
import { DEMO_ORIGIN } from '../../mode';
import type {
  AppConfig,
  ChatMessage,
  InitProgressReport,
  MLCEngineInterface,
} from '../vendor/web-llm/web-llm.mjs';
import {
  LOCAL_MODEL_LIB_DIR,
  LOCAL_MODEL_PREFIX,
  LOCAL_MODELS,
  type LocalModelSpec,
} from './catalog';

type WebLlm = typeof import('../vendor/web-llm/web-llm.mjs');

let library: Promise<WebLlm> | undefined;

async function importWebLlm(): Promise<WebLlm> {
  try {
    return await import('../vendor/web-llm/web-llm.mjs');
  } catch (error) {
    // A failed chunk load may succeed later (a flaky dev server).
    library = undefined;
    throw error;
  }
}

export function loadWebLlm(): Promise<WebLlm> {
  library ??= importWebLlm();
  return library;
}

/** The model's base URL as WebLLM sees it (served by `folder.ts`). */
export function modelUrl(model: LocalModelSpec): string {
  return `${DEMO_ORIGIN}/${LOCAL_MODEL_PREFIX}/${model.id}/resolve/main/`;
}

export function modelLibUrl(model: LocalModelSpec): string {
  return `${DEMO_ORIGIN}/${LOCAL_MODEL_PREFIX}/${LOCAL_MODEL_LIB_DIR}/${model.lib}`;
}

/** Every known model, served from the demo origin, cached in IndexedDB. */
export function demoAppConfig(): AppConfig {
  return {
    cacheBackend: 'indexeddb',
    model_list: LOCAL_MODELS.map((model) => ({
      model: modelUrl(model),
      model_id: model.id,
      model_lib: modelLibUrl(model),
      vram_required_MB: model.vramMB,
      low_resource_required: true,
      required_features: model.f16 ? ['shader-f16'] : undefined,
      overrides: { context_window_size: model.contextWindow },
    })),
  };
}

/** The known models WebLLM holds in its cache. */
export async function cachedModels(): Promise<string[]> {
  const webllm = await loadWebLlm();
  const config = demoAppConfig();
  const cached: string[] = [];
  for (const model of LOCAL_MODELS) {
    try {
      if (await webllm.hasModelInCache(model.id, config)) cached.push(model.id);
    } catch {
      // An unreadable cache entry is as good as none.
    }
  }
  return cached;
}

export async function deleteCachedModel(id: string): Promise<void> {
  const webllm = await loadWebLlm();
  await webllm.deleteModelAllInfoInCache(id, demoAppConfig());
}

export type GenerationOptions = {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  repetitionPenalty?: number;
};

export type GenerationChunk =
  | { type: 'text'; text: string }
  | { type: 'usage'; inputTokens: number; outputTokens: number };

/** What the provider needs from an engine; tests pass a fake. */
export type LocalEngine = {
  modelId: string;
  generate(
    messages: ChatMessage[],
    signal: AbortSignal,
    options?: GenerationOptions
  ): AsyncIterable<GenerationChunk>;
  unload(): Promise<void>;
};

class WebLlmEngine implements LocalEngine {
  private busy: Promise<void> = Promise.resolve();

  constructor(
    readonly modelId: string,
    private readonly engine: MLCEngineInterface
  ) {}

  async *generate(
    messages: ChatMessage[],
    signal: AbortSignal,
    options: GenerationOptions = {}
  ): AsyncIterable<GenerationChunk> {
    // One generation at a time: the engine holds one KV cache.
    const previous = this.busy;
    let release = () => {};
    this.busy = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    const stop = () => this.engine.interruptGenerate();
    signal.addEventListener('abort', stop);
    try {
      if (signal.aborted) return;
      const chunks = await this.engine.chat.completions.create({
        messages,
        stream: true,
        stream_options: { include_usage: true },
        temperature: options.temperature ?? 0.3,
        top_p: options.topP ?? 0.9,
        max_tokens: options.maxTokens ?? 700,
        repetition_penalty: options.repetitionPenalty ?? 1.1,
      });
      for await (const chunk of chunks) {
        if (signal.aborted) break;
        const text = chunk.choices[0]?.delta.content;
        if (text) yield { type: 'text', text };
        if (chunk.usage) {
          yield {
            type: 'usage',
            inputTokens: chunk.usage.prompt_tokens,
            outputTokens: chunk.usage.completion_tokens,
          };
        }
      }
    } finally {
      signal.removeEventListener('abort', stop);
      release();
    }
  }

  unload(): Promise<void> {
    return this.engine.unload();
  }
}

/** Loads `model` onto the GPU: from WebLLM's cache, else from the folder. */
export async function createLocalEngine(
  model: LocalModelSpec,
  onProgress: (report: InitProgressReport) => void
): Promise<LocalEngine> {
  const webllm = await loadWebLlm();
  const engine = await webllm.CreateMLCEngine(model.id, {
    appConfig: demoAppConfig(),
    initProgressCallback: onProgress,
    logLevel: 'WARN',
  });
  return new WebLlmEngine(model.id, engine);
}
