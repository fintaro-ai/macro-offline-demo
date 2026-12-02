/**
 * The Solid side of `createVoiceInput`: its state as signals, the transcript
 * so far, a short history of microphone levels for the waveform, and the
 * folder actions the microphone button offers when the model is missing.
 * The input belongs to the calling owner and is disposed with it.
 */
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  untrack,
} from 'solid-js';
import type {
  VoiceEngineInfo,
  VoiceError,
  VoiceFinal,
  VoiceInput,
  VoiceInputOptions,
  VoicePartial,
  VoicePass,
  VoiceProgress,
  VoiceState,
} from './core/types';
import {
  canPickDirectory,
  pickVoiceDirectory,
  voiceFolderFromFiles,
} from './engine/files';
import { createVoiceInput, type VoiceInputDependencies } from './voice-input';

/** Level readings kept for the waveform: about a second. */
export const WAVEFORM_BARS = 28;

export type VoiceInputState = {
  state: Accessor<VoiceState>;
  progress: Accessor<VoiceProgress | undefined>;
  error: Accessor<VoiceError | undefined>;
  engine: Accessor<VoiceEngineInfo | undefined>;
  /** The utterance being spoken; undefined between utterances. */
  partial: Accessor<VoicePartial | undefined>;
  /** Finished utterances since `start()`, oldest first. */
  finals: Accessor<readonly VoiceFinal[]>;
  /** The newest `WAVEFORM_BARS` level readings, 0..1, oldest first. */
  levels: Accessor<readonly number[]>;
  speaking: Accessor<boolean>;
  /** Whether the browser has a folder dialog; otherwise use `useFolderFiles`. */
  canPickFolder: boolean;
  start(): Promise<boolean>;
  stop(): Promise<void>;
  /** Starts when idle or ready, stops when listening. */
  toggle(): Promise<void>;
  cancel(): void;
  load(): Promise<boolean>;
  /** Shows the folder dialog (call from a click), then loads the model. */
  chooseFolder(): Promise<boolean>;
  /** Takes the files of an `<input webkitdirectory>`, then loads the model. */
  useFolderFiles(files: readonly File[]): Promise<boolean>;
  clearTranscript(): void;
};

export type VoiceInputStateOptions = {
  options: Accessor<VoiceInputOptions>;
  onPartial?: (partial: VoicePartial) => void;
  onFinal?: (final: VoiceFinal) => void;
  onPass?: (pass: VoicePass) => void;
  /** Tests replace the workers, the microphone and the files. */
  dependencies?: Partial<VoiceInputDependencies>;
};

const SILENT: readonly number[] = Array<number>(WAVEFORM_BARS).fill(0);

export function createVoiceInputState(
  config: VoiceInputStateOptions
): VoiceInputState {
  const [state, setState] = createSignal<VoiceState>('idle');
  const [progress, setProgress] = createSignal<VoiceProgress>();
  const [error, setError] = createSignal<VoiceError>();
  const [engine, setEngine] = createSignal<VoiceEngineInfo>();
  const [partial, setPartial] = createSignal<VoicePartial>();
  const [finals, setFinals] = createSignal<readonly VoiceFinal[]>([]);
  const [levels, setLevels] = createSignal<readonly number[]>(SILENT);
  const [speaking, setSpeaking] = createSignal(false);

  const modelChoice = createMemo(() => config.options().model);

  // A different model is a different engine: the memo makes a new input and
  // its cleanup disposes the previous one.
  const input = createMemo<VoiceInput>(() => {
    const created = createVoiceInput(
      {
        model: modelChoice(),
        language: untrack(() => config.options().language),
      },
      config.dependencies
    );
    const sync = () => {
      setState(created.state());
      setProgress(created.progress());
      setError(created.error());
      setEngine(created.engine());
      if (created.state() !== 'listening') {
        setLevels(SILENT);
        setSpeaking(false);
      }
    };
    created.onState(sync);
    created.onPartial((next) => {
      setPartial(next.text ? next : undefined);
      config.onPartial?.(next);
    });
    created.onFinal((final) => {
      setPartial(undefined);
      setFinals((list) => [...list, final]);
      config.onFinal?.(final);
    });
    if (config.onPass) created.onPass(config.onPass);
    created.onLevel((reading) => {
      setLevels((list) => [...list.slice(1 - WAVEFORM_BARS), reading.level]);
      setSpeaking(reading.speaking);
    });
    sync();
    onCleanup(() => created.dispose());
    return created;
  });

  // The language changes inside a running engine; no reload.
  createEffect(
    on(
      () => config.options().language ?? 'auto',
      (language) => input().setLanguage(language),
      { defer: true }
    )
  );

  const start = () => {
    setPartial(undefined);
    return input().start();
  };

  return {
    state,
    progress,
    error,
    engine,
    partial,
    finals,
    levels,
    speaking,
    canPickFolder: typeof window !== 'undefined' && canPickDirectory(),
    start,
    stop: () => input().stop(),
    async toggle() {
      if (state() === 'listening') await input().stop();
      else if (state() !== 'loading') await start();
    },
    cancel() {
      input().cancel();
      setPartial(undefined);
    },
    load: () => input().load(),
    async chooseFolder() {
      return (await pickVoiceDirectory()) ? input().load() : false;
    },
    async useFolderFiles(files) {
      return (await voiceFolderFromFiles(files)) ? input().load() : false;
    },
    clearTranscript() {
      setFinals([]);
      setPartial(undefined);
    },
  };
}
