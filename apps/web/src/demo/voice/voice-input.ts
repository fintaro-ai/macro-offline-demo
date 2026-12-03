/**
 * `createVoiceInput`: speech input that runs entirely in this browser. See
 * `README.md` for the API and how the pieces fit together.
 *
 * Nothing loads until `load()` or `start()` is called: no model file is
 * read, no worker starts, no microphone opens.
 */
import { fireAndForget } from '@core/util/fireAndForget';
import { DEFAULT_VOICE_CHOICE, VOICE_VAD, voiceModelFor } from './core/catalog';
import { createScheduler } from './core/scheduler';
import type {
  Unsubscribe,
  VoiceEngineInfo,
  VoiceError,
  VoiceFinal,
  VoiceInput,
  VoiceInputOptions,
  VoiceLanguage,
  VoiceLevel,
  VoicePartial,
  VoicePass,
  VoiceProgress,
  VoiceState,
} from './core/types';
import { levelFromRms } from './core/vad';
import {
  type Capture,
  CaptureError,
  captureSupported,
  openCapture,
} from './engine/capture';
import {
  resolveVoiceFiles,
  type VoiceFileSet,
  VoiceFilesError,
} from './engine/files';
import type {
  DecoderInit,
  DevicePreference,
  EarsInit,
  FromDecoder,
  FromEars,
  ToDecoder,
  ToEars,
} from './engine/protocol';

/** How often the scheduler looks for new speech to read. */
const TICK_MS = 120;
/** The share of the progress bar given to copying files; the rest is the engine starting. */
const FILES_SHARE = 0.85;

export type VoiceInputDependencies = {
  supported(): boolean;
  resolveFiles: typeof resolveVoiceFiles;
  openCapture: typeof openCapture;
  spawnWorker(name: string): Worker;
  /** Worker threads for the model: more than one needs cross-origin isolation. */
  threads(): number;
  device: DevicePreference;
};

/**
 * A page opened from a file has an opaque origin, and Chromium starts no
 * module worker from a blob: URL there (the single-file build has nothing
 * but blob: URLs), nor can a worker import a blob: URL the page made. A
 * classic worker does start and may `import()` a module it made a URL for
 * itself: so there the worker is this classic script, which is sent the
 * real worker's code and imports it.
 */
const CLASSIC_BOOTSTRAP = `self.onmessage = (event) => {
  if (!event.data || event.data.type !== 'module') return;
  self.onmessage = null;
  import(URL.createObjectURL(event.data.code)).catch((error) => {
    self.postMessage({ type: 'error', detail: String((error && error.message) || error) });
  });
};`;

async function sendModule(worker: Worker, moduleUrl: string): Promise<void> {
  try {
    const response = await fetch(moduleUrl);
    const code = new Blob([await response.blob()], { type: 'text/javascript' });
    worker.postMessage({ type: 'module', code });
  } catch (error) {
    worker.dispatchEvent(
      new ErrorEvent('error', {
        message: error instanceof Error ? error.message : String(error),
      })
    );
  }
}

function spawnVoiceWorker(name: string): Worker {
  const NativeWorker = globalThis.Worker;
  if (window.location.protocol === 'file:') {
    // The build tools only bundle a worker written as the literal below, so
    // the detour goes through the constructor it calls.
    globalThis.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        const bootstrap = URL.createObjectURL(
          new Blob([CLASSIC_BOOTSTRAP], { type: 'text/javascript' })
        );
        super(bootstrap, { name: options?.name });
        URL.revokeObjectURL(bootstrap);
        fireAndForget(sendModule(this, String(url)), 'demo-voice');
      }
    };
  }
  try {
    return new Worker(new URL('./engine/worker.ts', import.meta.url), {
      type: 'module',
      name,
    });
  } finally {
    globalThis.Worker = NativeWorker;
  }
}

function defaultThreads(): number {
  if (typeof crossOriginIsolated === 'undefined' || !crossOriginIsolated) {
    return 1;
  }
  return Math.max(1, Math.min(4, navigator.hardwareConcurrency || 1));
}

const DEFAULT_DEPENDENCIES: VoiceInputDependencies = {
  supported: captureSupported,
  resolveFiles: resolveVoiceFiles,
  openCapture,
  spawnWorker: spawnVoiceWorker,
  threads: defaultThreads,
  device: 'auto',
};

function emitter<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    on(listener: (value: T) => void): Unsubscribe {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit(value: T) {
      for (const listener of [...listeners]) listener(value);
    },
    clear: () => listeners.clear(),
  };
}

/**
 * Resolves with the worker's first message of `type`, rejects with its
 * `error` message or when the script fails to load.
 */
function whenWorkerSays<Message extends { type: string }, Type extends string>(
  worker: Worker,
  type: Type
): Promise<Extract<Message, { type: Type }>> {
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<Message>) => {
      if (event.data.type === type) {
        cleanup();
        resolve(event.data as Extract<Message, { type: Type }>);
      } else if (event.data.type === 'error') {
        cleanup();
        reject(new Error((event.data as { detail?: string }).detail));
      }
    };
    const onError = (event: ErrorEvent) => {
      cleanup();
      reject(new Error(event.message || 'the speech worker failed to start'));
    };
    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
    };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
  });
}

type Engine = {
  ears: Worker;
  decoder: Worker;
  info: VoiceEngineInfo;
};

/**
 * What a pass costs until passes were measured: WebGPU reads in a fraction
 * of a second, WebAssembly needs seconds, fewer with threads.
 */
function expectedPassMs(info: VoiceEngineInfo): number {
  if (info.device === 'webgpu') return 400;
  return info.threads > 1 ? 1500 : 3000;
}

export function createVoiceInput(
  options: VoiceInputOptions = {},
  overrides: Partial<VoiceInputDependencies> = {}
): VoiceInput {
  const deps = { ...DEFAULT_DEPENDENCIES, ...overrides };
  const model = voiceModelFor(options.model ?? DEFAULT_VOICE_CHOICE);
  let language: VoiceLanguage = options.language ?? 'auto';

  const partials = emitter<VoicePartial>();
  const finals = emitter<VoiceFinal>();
  const states = emitter<VoiceState>();
  const levels = emitter<VoiceLevel>();
  const passes = emitter<VoicePass>();
  /** Audio length of the passes in flight, by job. */
  const passAudioMs = new Map<number, number>();

  let state: VoiceState = deps.supported() ? 'idle' : 'unsupported';
  let error: VoiceError | undefined =
    state === 'unsupported' ? { kind: 'unsupported' } : undefined;
  let progress: VoiceProgress | undefined;
  let engine: Engine | undefined;
  let loading: Promise<boolean> | undefined;
  let capture: Capture | undefined;
  let speaking = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let disposed = false;
  /** Resolves `stop()` once the last utterance's text is out. */
  let drained: (() => void) | undefined;
  /** Counts `start()` calls, so a superseded one notices. */
  let session = 0;

  const setState = (next: VoiceState, problem?: VoiceError) => {
    error = problem;
    if (next !== 'loading') progress = undefined;
    if (state === next) return;
    state = next;
    states.emit(next);
  };

  const fail = (kind: VoiceError['kind'], detail?: string) => {
    setState('error', { kind, detail });
  };

  const scheduler = createScheduler(
    {
      requestSnapshot: (request) =>
        engine?.ears.postMessage({
          type: 'snapshot',
          request,
        } satisfies ToEars),
      decode: (job, audio, jobLanguage) => {
        passAudioMs.set(job, Math.round(audio.length / 16));
        engine?.decoder.postMessage(
          {
            type: 'transcribe',
            job,
            audio,
            language: jobLanguage,
          } satisfies ToDecoder,
          [audio.buffer]
        );
      },
      partial: (partial) => partials.emit(partial),
      final: (final) => finals.emit(final),
      now: () => performance.now(),
    },
    language
  );

  const settle = () => {
    if (drained && scheduler.idle()) {
      const done = drained;
      drained = undefined;
      done();
    }
  };

  const stopTimer = () => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  };

  const closeCapture = () => {
    capture?.close();
    capture = undefined;
    speaking = false;
    levels.emit({ level: 0, speaking: false });
  };

  const onEars = (event: MessageEvent<FromEars>) => {
    const message = event.data;
    if (message.type === 'speech-start') {
      scheduler.speechStart(message.utterance);
    } else if (message.type === 'snapshot') {
      scheduler.snapshot(message);
    } else if (message.type === 'speech-end') {
      scheduler.speechEnd(message);
    } else if (message.type === 'speaking') {
      speaking = message.speaking;
    } else if (message.type === 'stopped') {
      // Whatever the stop flushed is in the scheduler by now.
      settle();
    } else if (message.type === 'error') {
      closeCapture();
      stopTimer();
      fail('engine-failed', message.detail);
    }
  };

  const onDecoder = (event: MessageEvent<FromDecoder>) => {
    const message = event.data;
    if (message.type === 'result') {
      passes.emit({
        audioMs: passAudioMs.get(message.job) ?? 0,
        decodeMs: message.decodeMs,
        language: message.language,
      });
      passAudioMs.delete(message.job);
      scheduler.result(message);
      settle();
    } else if (message.type === 'device') {
      if (!engine) return;
      engine.info = { ...engine.info, device: message.device };
      scheduler.expectPassMs(expectedPassMs(engine.info));
      // Listeners read the engine again with a state notification.
      states.emit(state);
    } else if (message.type === 'job-error') {
      console.warn('[demo voice] a pass failed:', message.detail);
      scheduler.jobFailed(message.job);
      settle();
    } else if (message.type === 'error') {
      closeCapture();
      stopTimer();
      fail('engine-failed', message.detail);
    }
  };

  const terminate = () => {
    engine?.ears.terminate();
    engine?.decoder.terminate();
    engine = undefined;
  };

  const startEngine = async (files: VoiceFileSet): Promise<Engine> => {
    const began = performance.now();
    const ears = deps.spawnWorker('macro-demo-voice-ears');
    const decoder = deps.spawnWorker('macro-demo-voice-decoder');
    try {
      // Both scripts run before anything is sent to them.
      await Promise.all([
        whenWorkerSays<FromEars, 'booted'>(ears, 'booted'),
        whenWorkerSays<FromDecoder, 'booted'>(decoder, 'booted'),
      ]);
      const earsReady = whenWorkerSays<FromEars, 'ready'>(ears, 'ready');
      const decoderReady = whenWorkerSays<FromDecoder, 'ready'>(
        decoder,
        'ready'
      );
      const vadFiles = Object.fromEntries(
        Object.entries(files.files).filter(([path]) =>
          path.startsWith(`${VOICE_VAD.id}/`)
        )
      );
      ears.postMessage({
        type: 'init',
        role: 'ears',
        runtime: files.hasVad ? files.runtime : undefined,
        files: vadFiles,
        vadModel: files.hasVad ? { id: VOICE_VAD.id } : undefined,
      } satisfies EarsInit);
      decoder.postMessage({
        type: 'init',
        role: 'decoder',
        runtime: files.runtime,
        files: files.files,
        model: {
          id: model.id,
          encoder: model.encoder.dtype,
          decoder: model.decoder.dtype,
        },
        device: deps.device,
        threads: deps.threads(),
      } satisfies DecoderInit);
      const [earsInfo, decoderInfo] = await Promise.all([
        earsReady,
        decoderReady,
      ]);
      ears.addEventListener('message', onEars);
      decoder.addEventListener('message', onDecoder);
      return {
        ears,
        decoder,
        info: {
          model: model.id,
          device: decoderInfo.device,
          threads: decoderInfo.threads,
          vad: earsInfo.vad,
          loadMs: Math.round(performance.now() - began),
        },
      };
    } catch (problem) {
      ears.terminate();
      decoder.terminate();
      throw problem;
    }
  };

  const loadOnce = async (): Promise<boolean> => {
    setState('loading');
    progress = {
      phase: 'files',
      ratio: 0,
      loadedBytes: 0,
      totalBytes: model.bytes,
    };
    try {
      const files = await deps.resolveFiles(model, (update) => {
        progress = {
          phase: 'files',
          ratio: update.totalBytes
            ? (update.loadedBytes / update.totalBytes) * FILES_SHARE
            : 0,
          ...update,
        };
        states.emit(state);
      });
      progress = {
        phase: 'model',
        ratio: FILES_SHARE,
        loadedBytes: files.bytes,
        totalBytes: files.bytes,
      };
      states.emit(state);
      const started = await startEngine(files);
      if (disposed) {
        started.ears.terminate();
        started.decoder.terminate();
        return false;
      }
      engine = started;
      scheduler.expectPassMs(expectedPassMs(started.info));
      setState('ready');
      return true;
    } catch (problem) {
      if (disposed) return false;
      if (problem instanceof VoiceFilesError) {
        fail(problem.kind, problem.message);
      } else {
        fail(
          'load-failed',
          problem instanceof Error ? problem.message : String(problem)
        );
      }
      return false;
    }
  };

  const load = (): Promise<boolean> => {
    if (disposed || state === 'unsupported') return Promise.resolve(false);
    if (engine) return Promise.resolve(true);
    loading ??= (async () => {
      try {
        return await loadOnce();
      } finally {
        loading = undefined;
      }
    })();
    return loading;
  };

  const openMicrophone = async (): Promise<Capture | undefined> => {
    try {
      return await deps.openCapture((value) => {
        levels.emit({ level: levelFromRms(value), speaking });
      });
    } catch (problem) {
      if (problem instanceof CaptureError) {
        fail(problem.kind, problem.message);
      } else {
        fail(
          'engine-failed',
          problem instanceof Error ? problem.message : String(problem)
        );
      }
      return undefined;
    }
  };

  return {
    state: () => state,
    progress: () => progress,
    error: () => error,
    engine: () => engine?.info,
    load,

    async start() {
      if (disposed || state === 'unsupported') return false;
      if (state === 'listening') return true;
      session += 1;
      const mine = session;
      // The permission prompt appears at once, while the model loads.
      const [loaded, opened] = await Promise.all([load(), openMicrophone()]);
      if (!loaded || !opened || !engine || mine !== session || disposed) {
        opened?.close();
        return false;
      }
      capture = opened;
      scheduler.reset();
      engine.ears.postMessage(
        {
          type: 'listen',
          port: opened.audioPort,
          sampleRate: opened.sampleRate,
        } satisfies ToEars,
        [opened.audioPort]
      );
      stopTimer();
      timer = setInterval(scheduler.tick, TICK_MS);
      setState('listening');
      return true;
    },

    async stop() {
      if (state !== 'listening' || !engine) return;
      session += 1;
      closeCapture();
      const finished = new Promise<void>((resolve) => {
        drained = resolve;
      });
      engine.ears.postMessage({ type: 'stop', flush: true } satisfies ToEars);
      await finished;
      stopTimer();
      if (state === 'listening') setState('ready');
    },

    cancel() {
      if (state !== 'listening' || !engine) return;
      session += 1;
      closeCapture();
      stopTimer();
      engine.ears.postMessage({ type: 'stop', flush: false } satisfies ToEars);
      scheduler.reset();
      const done = drained;
      drained = undefined;
      done?.();
      setState('ready');
    },

    setLanguage(next) {
      language = next;
      scheduler.setLanguage(next);
    },

    onPartial: partials.on,
    onFinal: finals.on,
    onState: states.on,
    onLevel: levels.on,
    onPass: passes.on,

    dispose() {
      if (disposed) return;
      disposed = true;
      session += 1;
      closeCapture();
      stopTimer();
      scheduler.reset();
      terminate();
      const done = drained;
      drained = undefined;
      done?.();
      if (state !== 'unsupported') setState('idle');
      partials.clear();
      finals.clear();
      states.clear();
      levels.clear();
      passes.clear();
    },
  };
}
