/**
 * Types shared by the page, the worker and the tests. Nothing here imports
 * app or browser code.
 */

/**
 * The languages the speech model can be asked for, by Whisper's codes: one
 * for each of Macro's interface languages (`zh` for both Chinese scripts,
 * `pt` for European Portuguese, `no` for Norwegian bokmål).
 */
export const SPOKEN_LANGUAGES = [
  'de',
  'en',
  'fr',
  'es',
  'it',
  'nl',
  'pt',
  'sv',
  'da',
  'no',
  'fi',
  'pl',
  'ru',
  'ja',
  'ko',
  'zh',
  'hi',
  'id',
  'vi',
  'th',
] as const;

export type SpokenLanguage = (typeof SPOKEN_LANGUAGES)[number];

/** `auto` decides between German and English per utterance. */
export type VoiceLanguage = 'auto' | SpokenLanguage;

/** What `auto` tells apart. */
export type DetectedLanguage = 'de' | 'en';

const WHISPER_CODES: Readonly<Record<string, SpokenLanguage>> = {
  'zh-Hans': 'zh',
  'zh-Hant': 'zh',
  'pt-PT': 'pt',
  nb: 'no',
};

/**
 * What to listen for under an interface language: German and English as
 * `auto`, which hears either (requests match in both), any other language
 * as itself, so French speech is written in French.
 */
export function voiceLanguageFor(interfaceLanguage: string): VoiceLanguage {
  if (interfaceLanguage === 'de' || interfaceLanguage === 'en') return 'auto';
  const code = WHISPER_CODES[interfaceLanguage] ?? interfaceLanguage;
  return SPOKEN_LANGUAGES.find((language) => language === code) ?? 'auto';
}

/** `fast` answers sooner, `accurate` hears better; see `catalog.ts`. */
export type VoiceModelChoice = 'fast' | 'accurate';

export type VoiceState =
  | 'unsupported'
  | 'idle'
  | 'loading'
  | 'ready'
  | 'listening'
  | 'error';

/** Why the input is `unsupported` or in `error`. */
export type VoiceErrorKind =
  /** No AudioWorklet, WebAssembly, Worker or microphone API in this browser. */
  | 'unsupported'
  /** The model files are neither cached nor in a folder the visitor picked. */
  | 'no-model'
  /** A model file is missing or has the wrong size. */
  | 'incomplete-model'
  /** The visitor or the browser refused the microphone. */
  | 'microphone-denied'
  | 'no-microphone'
  /** The model or its runtime failed to start. */
  | 'load-failed'
  /** The engine failed while listening. */
  | 'engine-failed';

export type VoiceError = { kind: VoiceErrorKind; detail?: string };

export type VoiceProgress = {
  /** `files`: copying into the browser's storage; `model`: starting the engine. */
  phase: 'files' | 'model';
  /** 0..1 over both phases. */
  ratio: number;
  loadedBytes: number;
  totalBytes: number;
  /** The file being read, for a detail line. */
  file?: string;
};

export type VoicePartial = {
  /** Counts utterances since `start()`, from 1. */
  utterance: number;
  /** Words two consecutive passes agreed on; they no longer change. */
  stable: string;
  /** The newest words, which the next pass may still change. */
  unstable: string;
  /** `stable` and `unstable` joined. */
  text: string;
  language: SpokenLanguage;
};

export type VoiceFinal = {
  utterance: number;
  text: string;
  language: SpokenLanguage;
  /** Length of the utterance's audio. */
  audioMs: number;
  /** From the end of speech to this text. */
  latencyMs: number;
};

/** Microphone level for the waveform: 0..1, about 30 times a second. */
export type VoiceLevel = { level: number; speaking: boolean };

/** What the engine runs on, reported once the model is ready. */
export type VoiceEngineInfo = {
  model: string;
  device: 'webgpu' | 'wasm';
  threads: number;
  vad: 'silero' | 'energy';
  loadMs: number;
};

/** One reading of the speech model, for diagnostics and tests. */
export type VoicePass = {
  /** Length of the audio read. */
  audioMs: number;
  /** How long the reading took. */
  decodeMs: number;
  language: SpokenLanguage;
};

export type VoiceInputOptions = {
  language?: VoiceLanguage;
  model?: VoiceModelChoice;
};

export type Unsubscribe = () => void;

export type VoiceInput = {
  state(): VoiceState;
  /** Loading progress while `state()` is `loading`, else undefined. */
  progress(): VoiceProgress | undefined;
  /** Set while `state()` is `error` or `unsupported`. */
  error(): VoiceError | undefined;
  /** Set once the model is ready. */
  engine(): VoiceEngineInfo | undefined;
  /** Loads the model without opening the microphone. */
  load(): Promise<boolean>;
  /** Loads the model if needed, asks for the microphone and listens. */
  start(): Promise<boolean>;
  /** Closes the microphone; speech still being decoded arrives as a final. */
  stop(): Promise<void>;
  /** Closes the microphone and drops whatever was not final yet. */
  cancel(): void;
  setLanguage(language: VoiceLanguage): void;
  onPartial(listener: (partial: VoicePartial) => void): Unsubscribe;
  onFinal(listener: (final: VoiceFinal) => void): Unsubscribe;
  onState(listener: (state: VoiceState) => void): Unsubscribe;
  onLevel(listener: (level: VoiceLevel) => void): Unsubscribe;
  /** Every reading of the speech model, with its duration. */
  onPass(listener: (pass: VoicePass) => void): Unsubscribe;
  /** Closes the microphone and the worker; the model stays cached on disk. */
  dispose(): void;
};
