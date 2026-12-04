/**
 * Messages between the page and the speech workers. One worker script runs
 * in two roles, so that listening never waits for decoding:
 *
 * - `ears`: receives the microphone's samples straight from the audio
 *   thread, converts them to 16 kHz, finds the utterances (voice activity
 *   detection) and keeps the audio of the one being spoken;
 * - `decoder`: turns a stretch of audio into text with the speech model. A
 *   pass takes from a few hundred milliseconds (WebGPU) to a few seconds
 *   (WebAssembly on one core) and cannot be interrupted.
 */

import type { SpokenLanguage, VoiceLanguage } from '../core/types';
import type { SegmenterOptions } from '../core/vad';

/** Files handed to a worker: the worker cannot fetch, it only maps these. */
export type WorkerFiles = Record<string, Blob>;

export type WorkerRuntime = {
  /** ONNX Runtime's loader module and binary. */
  loader: Blob;
  wasm: Blob;
};

export type DevicePreference = 'auto' | 'wasm' | 'webgpu';

export type EarsInit = {
  type: 'init';
  role: 'ears';
  /** Without a runtime or the detector's file, the energy detector listens. */
  runtime?: WorkerRuntime;
  files: WorkerFiles;
  vadModel?: { id: string };
  segmenter?: Partial<SegmenterOptions>;
};

export type DecoderInit = {
  type: 'init';
  role: 'decoder';
  runtime: WorkerRuntime;
  files: WorkerFiles;
  model: { id: string; encoder: string; decoder: string };
  device: DevicePreference;
  threads: number;
};

export type ToEars =
  | EarsInit
  /** Start listening: samples arrive on `port` at `sampleRate`. */
  | { type: 'listen'; port: MessagePort; sampleRate: number }
  /** A copy of the current utterance's audio, answered with `snapshot`. */
  | { type: 'snapshot'; request: number }
  /** Stop listening; an utterance in progress ends (`flush`) or is dropped. */
  | { type: 'stop'; flush: boolean };

/** The worker's script ran and listens; sent once, before anything else. */
export type WorkerBooted = { type: 'booted' };

export type FromEars =
  | WorkerBooted
  | { type: 'ready'; vad: 'silero' | 'energy'; loadMs: number }
  | { type: 'speech-start'; utterance: number }
  | {
      type: 'snapshot';
      request: number;
      /** 0 when nobody is speaking. */
      utterance: number;
      audio: Float32Array;
      /** Samples up to the last frame heard as speech. */
      speechSamples: number;
    }
  | {
      type: 'speech-end';
      utterance: number;
      audio: Float32Array;
      speechSamples: number;
      /** The pause that ended the utterance. */
      silenceMs: number;
    }
  /** Whether someone is speaking right now, for the microphone button. */
  | { type: 'speaking'; speaking: boolean }
  | { type: 'stopped' }
  | { type: 'error'; detail: string };

export type ToDecoder =
  | DecoderInit
  | {
      type: 'transcribe';
      job: number;
      /** 16 kHz mono. */
      audio: Float32Array;
      language: VoiceLanguage;
    };

export type FromDecoder =
  | WorkerBooted
  | {
      type: 'ready';
      device: 'webgpu' | 'wasm';
      threads: number;
      loadMs: number;
    }
  | {
      type: 'result';
      job: number;
      text: string;
      language: SpokenLanguage;
      decodeMs: number;
    }
  /** The engine left the GPU after `ready`; later passes run on this device. */
  | { type: 'device'; device: 'webgpu' | 'wasm' }
  | { type: 'job-error'; job: number; detail: string }
  | { type: 'error'; detail: string };
