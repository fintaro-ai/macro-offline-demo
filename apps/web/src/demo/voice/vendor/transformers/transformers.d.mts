/**
 * The part of transformers.js the demo's speech input uses
 * (`engine/worker.ts`). The full declarations ship in the npm package's
 * `types/`; this keeps the vendored folder to the bundle, its license and
 * these types. Hand-written: the vendoring script leaves this file alone.
 */
export type TensorData =
  | Float32Array
  | BigInt64Array
  | Int32Array
  | Uint8Array
  | number[]
  | bigint[];

export class Tensor {
  constructor(type: string, data: TensorData, dims: number[]);
  readonly type: string;
  readonly data: TensorData;
  readonly dims: number[];
  dispose(): void;
}

export type OnnxWasmFlags = {
  wasmPaths?: string | { mjs?: string; wasm?: string } | undefined;
  wasmBinary?: ArrayBuffer | Uint8Array;
  numThreads?: number;
  proxy?: boolean;
};

export const env: {
  version: string;
  allowLocalModels: boolean;
  allowRemoteModels: boolean;
  remoteHost: string;
  remotePathTemplate: string;
  useBrowserCache: boolean;
  useFSCache: boolean;
  useWasmCache: boolean;
  useCustomCache: boolean;
  fetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
  backends: { onnx: { wasm: OnnxWasmFlags; logLevel?: string } };
};

export type Device = 'webgpu' | 'wasm';

export type PretrainedOptions = {
  device?: Device | Record<string, Device>;
  dtype?: string | Record<string, string>;
  config?: Record<string, unknown>;
  session_options?: Record<string, unknown>;
};

/** A model called directly: named tensors in, named tensors out. */
export type ModelCall = (
  inputs: Record<string, unknown>
) => Promise<Record<string, Tensor>>;

export type PreTrainedModel = ModelCall & {
  forward_params: string[];
  generation_config: {
    decoder_start_token_id: number;
    lang_to_id?: Record<string, number>;
  } | null;
  generate(options: Record<string, unknown>): Promise<Tensor>;
  /**
   * Internal to the library: runs the encoder and returns the inputs with
   * `encoder_outputs` added. The worker uses it to encode once per pass.
   */
  _prepare_encoder_decoder_kwargs_for_generation?(options: {
    inputs_tensor: Tensor;
    model_inputs: Record<string, unknown>;
    model_input_name: string;
    generation_config: Record<string, unknown>;
  }): Promise<{ encoder_outputs?: Tensor }>;
  dispose(): Promise<unknown>;
};

export class AutoModel {
  static from_pretrained(
    id: string,
    options?: PretrainedOptions
  ): Promise<PreTrainedModel>;
}

export class WhisperForConditionalGeneration {
  static from_pretrained(
    id: string,
    options?: PretrainedOptions
  ): Promise<PreTrainedModel>;
}

export type Processor = ((
  audio: Float32Array
) => Promise<{ input_features: Tensor }>) & {
  tokenizer: {
    batch_decode(
      ids: Tensor,
      options?: { skip_special_tokens?: boolean }
    ): string[];
  };
};

export class AutoProcessor {
  static from_pretrained(
    id: string,
    options?: Record<string, unknown>
  ): Promise<Processor>;
}
