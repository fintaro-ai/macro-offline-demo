/**
 * The part of WebLLM's API the demo uses (`ai/local/engine.ts`). The full
 * declarations ship in the npm package's `lib/*.d.ts`; this keeps the vendored
 * folder to the bundle, its license and these types. Hand-written: the
 * vendoring script leaves this file alone.
 */
export type InitProgressReport = {
  progress: number;
  timeElapsed: number;
  text: string;
};

export type ModelRecord = {
  model: string;
  model_id: string;
  model_lib: string;
  overrides?: Record<string, unknown>;
  vram_required_MB?: number;
  low_resource_required?: boolean;
  required_features?: string[];
};

export type AppConfig = {
  model_list: ModelRecord[];
  cacheBackend?: 'cache' | 'indexeddb' | 'cross-origin' | 'opfs';
};

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type ChatCompletionChunk = {
  choices: {
    delta: { content?: string | null };
    finish_reason?: string | null;
  }[];
  usage?: { prompt_tokens: number; completion_tokens: number } | null;
};

export type ChatCompletionRequestStreaming = {
  messages: ChatMessage[];
  stream: true;
  stream_options?: { include_usage: boolean };
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  repetition_penalty?: number;
};

export interface MLCEngineInterface {
  chat: {
    completions: {
      create(
        request: ChatCompletionRequestStreaming
      ): Promise<AsyncIterable<ChatCompletionChunk>>;
    };
  };
  interruptGenerate(): void;
  unload(): Promise<void>;
  resetChat(keepStats?: boolean): Promise<void>;
}

export declare function CreateMLCEngine(
  modelId: string | string[],
  engineConfig?: {
    appConfig?: AppConfig;
    initProgressCallback?: (report: InitProgressReport) => void;
    logLevel?: 'TRACE' | 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'SILENT';
  }
): Promise<MLCEngineInterface>;

export declare function hasModelInCache(
  modelId: string,
  appConfig?: AppConfig
): Promise<boolean>;

export declare function deleteModelAllInfoInCache(
  modelId: string,
  appConfig?: AppConfig
): Promise<void>;

export declare const modelVersion: string;
