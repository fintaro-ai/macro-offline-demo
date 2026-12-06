/// <reference lib="webworker" />
/**
 * The speech worker, in one of two roles chosen by its first message (see
 * `protocol.ts`): `ears` listens, `decoder` turns audio into text.
 *
 * The worker never touches the network. A worker does not see the page's
 * demo network layer, so instead of fetching it is handed every file as a
 * Blob, and its `fetch` is replaced by a lookup in those Blobs that refuses
 * anything else.
 */
import { DEMO_ORIGIN } from '../../mode';
import { VOICE_PREFIX } from '../core/catalog';
import {
  createFramer,
  createResampler,
  type Resampler,
} from '../core/resample';
import { createSerialQueue } from '../core/serial';
import type {
  DetectedLanguage,
  SpokenLanguage,
  VoiceLanguage,
} from '../core/types';
import { createUtteranceBuffer } from '../core/utterance';
import {
  createEnergyScorer,
  createSegmenter,
  DEFAULT_SEGMENTER_OPTIONS,
  VAD_FRAME_MS,
  VAD_FRAME_SAMPLES,
} from '../core/vad';
import {
  AutoModel,
  AutoProcessor,
  env,
  type PreTrainedModel,
  type Processor,
  Tensor,
  WhisperForConditionalGeneration,
} from '../vendor/transformers/transformers.mjs';
import type {
  DecoderInit,
  DevicePreference,
  EarsInit,
  FromDecoder,
  FromEars,
  ToDecoder,
  ToEars,
  WorkerFiles,
  WorkerRuntime,
} from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const FILES_BASE = `${DEMO_ORIGIN}/${VOICE_PREFIX}/`;
const SAMPLE_RATE = 16_000;

/** `run` reports its own failures and never rejects. */
function runDetached(_work: Promise<void>): void {}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Replaces `fetch`: files handed to the worker, nothing else. */
function serveOnly(files: WorkerFiles): void {
  const local = async (input: string | URL | Request): Promise<Response> => {
    const url =
      typeof input === 'string'
        ? input
        : 'url' in input
          ? input.url
          : input.href;
    if (!url.startsWith(FILES_BASE)) {
      throw new TypeError(`speech worker: request refused (${url})`);
    }
    const path = decodeURIComponent(
      url.slice(FILES_BASE.length).split(/[?#]/)[0] ?? ''
    );
    const blob = files[path];
    if (!blob)
      return new Response(null, { status: 404, statusText: 'Not Found' });
    return new Response(blob, {
      status: 200,
      headers: {
        'content-length': String(blob.size),
        'content-type': path.endsWith('.json')
          ? 'application/json'
          : 'application/octet-stream',
      },
    });
  };
  env.fetch = local;
  scope.fetch = local as typeof fetch;
  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  env.remoteHost = FILES_BASE;
  env.remotePathTemplate = '{model}/';
  env.useBrowserCache = false;
  env.useFSCache = false;
  env.useWasmCache = false;
  env.useCustomCache = false;
}

async function useRuntime(
  runtime: WorkerRuntime,
  threads: number
): Promise<void> {
  const wasm = env.backends.onnx.wasm;
  wasm.wasmBinary = await runtime.wasm.arrayBuffer();
  wasm.numThreads = threads;
  wasm.proxy = false;
  if (threads > 1) {
    // Threads start from the loader module's own URL, so it has to be one.
    wasm.wasmPaths = {
      mjs: URL.createObjectURL(
        new Blob([runtime.loader], { type: 'text/javascript' })
      ),
    };
  } else {
    // With the binary in hand and one thread, the runtime uses the loader
    // built into the vendored bundle: nothing is imported at runtime.
    wasm.wasmPaths = undefined;
  }
}

// ---------------------------------------------------------------- ears

type Scorer = { score(frame: Float32Array): Promise<number> | number };

/** Silero VAD: 512 samples and its recurrent state in, a probability out. */
async function createSileroScorer(id: string): Promise<Scorer> {
  const model = await AutoModel.from_pretrained(id, {
    config: { model_type: 'custom' },
    dtype: 'fp32',
    device: 'wasm',
  });
  const rate = new Tensor(
    'int64',
    BigInt64Array.from([BigInt(SAMPLE_RATE)]),
    []
  );
  let state = new Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
  return {
    async score(frame) {
      const input = new Tensor('float32', frame, [1, frame.length]);
      const result = await model({ input, sr: rate, state });
      if (result.stateN) state = result.stateN;
      const output = result.output?.data;
      return Number(output?.[0] ?? 0);
    },
  };
}

async function runEars(init: EarsInit): Promise<void> {
  const post = (message: FromEars, transfer: Transferable[] = []) =>
    scope.postMessage(message, transfer);
  const started = performance.now();
  const options = { ...DEFAULT_SEGMENTER_OPTIONS, ...init.segmenter };

  let scorer: Scorer = createEnergyScorer();
  let vad: 'silero' | 'energy' = 'energy';
  if (init.runtime && init.vadModel) {
    try {
      serveOnly(init.files);
      await useRuntime(init.runtime, 1);
      scorer = await createSileroScorer(init.vadModel.id);
      vad = 'silero';
    } catch (error) {
      // The energy detector needs nothing; say why Silero is not listening.
      console.warn('[demo voice] voice detector unavailable:', describe(error));
    }
  }

  const segmenter = createSegmenter(options);
  const buffer = createUtteranceBuffer();
  let utterance = 0;
  let speechSamples = 0;
  let speaking = false;
  let resampler: Resampler | undefined;
  let port: MessagePort | undefined;
  /** Frames and requests are handled strictly in order. */
  const enqueue = createSerialQueue((error) => {
    post({ type: 'error', detail: describe(error) });
  });

  const setSpeaking = (next: boolean) => {
    if (speaking === next) return;
    speaking = next;
    post({ type: 'speaking', speaking });
  };

  const endUtterance = (trailingSilenceFrames: number) => {
    const audio = buffer.finish(trailingSilenceFrames);
    post(
      {
        type: 'speech-end',
        utterance,
        audio,
        speechSamples: Math.min(speechSamples, audio.length),
        silenceMs: Math.round(trailingSilenceFrames * VAD_FRAME_MS),
      },
      [audio.buffer]
    );
  };

  const onFrame = async (frame: Float32Array) => {
    buffer.push(frame);
    const probability = await scorer.score(frame);
    // Only frames the segmenter counts as speech: a breath between the
    // thresholds does not extend what a pass has to have read.
    if (buffer.active() && probability >= options.speechThreshold) {
      speechSamples = buffer.length();
    }
    for (const event of segmenter.push(probability)) {
      if (event.type === 'start') {
        utterance += 1;
        buffer.begin(event.framesBack);
        speechSamples = buffer.length();
        post({ type: 'speech-start', utterance });
        setSpeaking(true);
      } else if (event.type === 'end') {
        endUtterance(event.trailingSilenceFrames);
        if (!event.cut) setSpeaking(false);
      }
    }
  };

  const framer = createFramer(VAD_FRAME_SAMPLES, (frame) => {
    enqueue(() => onFrame(frame));
  });

  const stopListening = (flush: boolean) => {
    if (port) port.onmessage = null;
    port?.close();
    port = undefined;
    for (const event of segmenter.flush()) {
      if (event.type === 'end' && flush)
        endUtterance(event.trailingSilenceFrames);
    }
    buffer.reset();
    framer.reset();
    setSpeaking(false);
    post({ type: 'stopped' });
  };

  scope.onmessage = (event: MessageEvent<ToEars>) => {
    const message = event.data;
    if (message.type === 'listen') {
      enqueue(() => {
        resampler = createResampler(message.sampleRate, SAMPLE_RATE);
        segmenter.reset();
        buffer.reset();
        framer.reset();
        port = message.port;
        port.onmessage = (samples: MessageEvent<Float32Array>) => {
          if (resampler) framer.push(resampler.process(samples.data));
        };
      });
    } else if (message.type === 'snapshot') {
      enqueue(() => {
        const audio = buffer.snapshot();
        post(
          {
            type: 'snapshot',
            request: message.request,
            utterance: buffer.active() ? utterance : 0,
            audio,
            speechSamples: Math.min(speechSamples, audio.length),
          },
          [audio.buffer]
        );
      });
    } else if (message.type === 'stop') {
      enqueue(() => stopListening(message.flush));
    }
  };

  post({ type: 'ready', vad, loadMs: Math.round(performance.now() - started) });
}

// ------------------------------------------------------------- decoder

/**
 * The part of WebGPU read here, spelled out: the type libraries differ in
 * whether the worker's navigator has `gpu` and where an adapter says that it
 * is a software one.
 */
type GpuNavigator = {
  gpu?: {
    requestAdapter(options?: { powerPreference?: string }): Promise<{
      isFallbackAdapter?: boolean;
      info?: { isFallbackAdapter?: boolean };
    } | null>;
  };
};

/**
 * WebGPU for the encoder when the browser has a real GPU adapter. A software
 * adapter is slower than WebAssembly and only used when asked for (tests).
 */
async function chooseDevice(
  preference: DevicePreference
): Promise<'webgpu' | 'wasm'> {
  if (preference === 'wasm') return 'wasm';
  try {
    const adapter = await (
      navigator as unknown as GpuNavigator
    ).gpu?.requestAdapter({
      powerPreference: 'high-performance',
    });
    if (!adapter) return 'wasm';
    const software =
      adapter.isFallbackAdapter ?? adapter.info?.isFallbackAdapter;
    return software && preference === 'auto' ? 'wasm' : 'webgpu';
  } catch {
    return 'wasm';
  }
}

type Whisper = {
  model: PreTrainedModel;
  processor: Processor;
  device: 'webgpu' | 'wasm';
  start: number;
  languages: Record<DetectedLanguage, number | undefined>;
  /** Whether a pass may reuse the encoder's output of the language check. */
  reuseEncoder: boolean;
};

async function loadWhisper(
  init: DecoderInit,
  device: 'webgpu' | 'wasm'
): Promise<Whisper> {
  const [processor, model] = await Promise.all([
    AutoProcessor.from_pretrained(init.model.id),
    WhisperForConditionalGeneration.from_pretrained(init.model.id, {
      // The encoder is the expensive half and the one WebGPU speeds up most;
      // the small 8-bit decoder is fastest on the CPU.
      device: { encoder_model: device, decoder_model_merged: 'wasm' },
      dtype: {
        encoder_model: init.model.encoder,
        decoder_model_merged: init.model.decoder,
      },
    }),
  ]);
  const config = model.generation_config;
  if (!config) throw new Error('the speech model has no generation config');
  // A pass encodes the audio once and uses the result twice (the language
  // check and the text). That needs two things the library keeps internal:
  // its encoder step, and `generate` forwarding `encoder_outputs`, which it
  // only does for inputs named in `forward_params`.
  let reuseEncoder = false;
  if (
    Array.isArray(model.forward_params) &&
    typeof model._prepare_encoder_decoder_kwargs_for_generation === 'function'
  ) {
    model.forward_params = [...model.forward_params, 'encoder_outputs'];
    reuseEncoder = true;
  }
  return {
    model,
    processor,
    device,
    start: config.decoder_start_token_id,
    languages: {
      de: config.lang_to_id?.['<|de|>'],
      en: config.lang_to_id?.['<|en|>'],
    },
    reuseEncoder,
  };
}

/** The encoder's output for these features, or undefined without the shortcut. */
async function encode(
  whisper: Whisper,
  features: Tensor
): Promise<Tensor | undefined> {
  if (!whisper.reuseEncoder) return undefined;
  const prepared =
    await whisper.model._prepare_encoder_decoder_kwargs_for_generation?.({
      inputs_tensor: features,
      model_inputs: { input_features: features },
      model_input_name: 'input_features',
      generation_config: { guidance_scale: null },
    });
  return prepared?.encoder_outputs;
}

/**
 * German or English: the model's own language scores right after its start
 * token, compared for the two languages only. One decoder step.
 */
async function detectLanguage(
  whisper: Whisper,
  features: Tensor,
  encoded: Tensor | undefined
): Promise<DetectedLanguage> {
  const { de, en } = whisper.languages;
  if (de === undefined || en === undefined) return 'en';
  const output = await whisper.model({
    ...(encoded ? { encoder_outputs: encoded } : { input_features: features }),
    decoder_input_ids: new Tensor(
      'int64',
      BigInt64Array.from([BigInt(whisper.start)]),
      [1, 1]
    ),
  });
  const logits = output.logits?.data;
  return logits && Number(logits[de] ?? 0) > Number(logits[en] ?? 0)
    ? 'de'
    : 'en';
}

async function transcribe(
  whisper: Whisper,
  audio: Float32Array,
  requested: VoiceLanguage
): Promise<{ text: string; language: SpokenLanguage }> {
  const { input_features: features } = await whisper.processor(audio);
  const encoded = await encode(whisper, features);
  const language =
    requested === 'auto'
      ? await detectLanguage(whisper, features, encoded)
      : requested;
  // Speech runs at three to five tokens a second; twice that plus a margin
  // stops a pass that started repeating itself.
  const seconds = audio.length / SAMPLE_RATE;
  const ids = await whisper.model.generate({
    input_features: features,
    ...(encoded ? { encoder_outputs: encoded } : {}),
    language,
    task: 'transcribe',
    max_new_tokens: Math.min(224, Math.round(seconds * 9) + 16),
  });
  const [text = ''] = whisper.processor.tokenizer.batch_decode(ids, {
    skip_special_tokens: true,
  });
  return { text: text.trim(), language };
}

/**
 * The encode-once shortcut leans on this library version's internals;
 * without it a pass encodes twice in `auto`, slower but always possible.
 */
async function transcribeWithFallback(
  whisper: Whisper,
  audio: Float32Array,
  language: VoiceLanguage
): Promise<{ text: string; language: SpokenLanguage }> {
  try {
    return await transcribe(whisper, audio, language);
  } catch (error) {
    if (!whisper.reuseEncoder) throw error;
    whisper.reuseEncoder = false;
    console.warn('[demo voice] encoder reuse turned off:', describe(error));
    return transcribe(whisper, audio, language);
  }
}

/**
 * A warmed-up WebGPU pass over one second of audio that takes longer than
 * this gains nothing over WebAssembly (a weak or software-backed adapter).
 */
const WEBGPU_KEEP_MS = 2500;

async function runDecoder(init: DecoderInit): Promise<void> {
  const post = (message: FromDecoder) => scope.postMessage(message);
  const started = performance.now();
  serveOnly(init.files);
  await useRuntime(init.runtime, init.threads);

  // 8-bit graphs use integer operators the GPU does not run; only a float
  // encoder goes to WebGPU.
  let device =
    init.model.encoder === 'fp32' ? await chooseDevice(init.device) : 'wasm';
  let whisper: Whisper;
  try {
    whisper = await loadWhisper(init, device);
  } catch (error) {
    if (device === 'wasm') throw error;
    console.warn(
      '[demo voice] WebGPU failed, using WebAssembly:',
      describe(error)
    );
    device = 'wasm';
    whisper = await loadWhisper(init, device);
  }
  /** Gives up on the GPU: the same model again, on WebAssembly. */
  const useWasm = async (reason: string) => {
    console.warn('[demo voice] WebGPU dropped, using WebAssembly:', reason);
    const previous = whisper.model;
    device = 'wasm';
    whisper = await loadWhisper(init, 'wasm');
    try {
      await previous.dispose();
    } catch {
      // Its memory goes with the worker at the latest.
    }
  };
  if (device === 'webgpu') {
    // The first pass compiles the GPU's shaders; do it before anyone speaks.
    // The second shows what a pass costs from then on: a GPU that fails
    // here, or is no faster than the processor, is not used.
    const silence = new Float32Array(SAMPLE_RATE);
    try {
      await transcribeWithFallback(whisper, silence, 'en');
      const began = performance.now();
      await transcribeWithFallback(whisper, silence, 'en');
      const passMs = Math.round(performance.now() - began);
      if (init.device === 'auto' && passMs > WEBGPU_KEEP_MS) {
        await useWasm(`a pass took ${passMs} ms`);
      }
    } catch (error) {
      await useWasm(describe(error));
    }
  }

  const enqueue = createSerialQueue((error) => {
    post({ type: 'error', detail: describe(error) });
  });
  const runJob = async (
    message: Extract<ToDecoder, { type: 'transcribe' }>
  ) => {
    const began = performance.now();
    const read = () =>
      transcribeWithFallback(whisper, message.audio, message.language);
    try {
      let result: Awaited<ReturnType<typeof read>>;
      try {
        result = await read();
      } catch (error) {
        if (device !== 'webgpu') throw error;
        // A GPU that fails in mid-use (lost device, driver): once more on
        // WebAssembly, where every later pass runs too.
        await useWasm(describe(error));
        post({ type: 'device', device: 'wasm' });
        result = await read();
      }
      post({
        type: 'result',
        job: message.job,
        text: result.text,
        language: result.language,
        decodeMs: Math.round(performance.now() - began),
      });
    } catch (error) {
      post({ type: 'job-error', job: message.job, detail: describe(error) });
    }
  };
  scope.onmessage = (event: MessageEvent<ToDecoder>) => {
    const message = event.data;
    if (message.type === 'transcribe') enqueue(() => runJob(message));
  };

  post({
    type: 'ready',
    device,
    threads: init.threads,
    loadMs: Math.round(performance.now() - started),
  });
}

async function run(init: EarsInit | DecoderInit): Promise<void> {
  try {
    await (init.role === 'ears' ? runEars(init) : runDecoder(init));
  } catch (error) {
    scope.postMessage({ type: 'error', detail: describe(error) });
  }
}

scope.onmessage = (event: MessageEvent<EarsInit | DecoderInit>) => {
  if (event.data.type === 'init') runDetached(run(event.data));
};
// The page waits for this before it sends `init`: when the worker was started
// through the classic bootstrap (file:// pages), this module runs late and an
// earlier message would find no handler.
scope.postMessage({ type: 'booted' });
