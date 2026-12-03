/**
 * The microphone: `getUserMedia`, an AudioContext and an AudioWorklet that
 * forwards the raw samples. The samples go from the audio thread straight to
 * the listening worker through a MessagePort, so a busy page never drops
 * audio; the page itself only receives a level reading about 30 times a
 * second for the waveform.
 *
 * The worklet is a few lines of plain JavaScript loaded from a data: URL,
 * which works from a file:// page and inside the single-file build, where
 * there is no script file to point at.
 */
import { fireAndForget } from '@core/util/fireAndForget';
import type { VoiceErrorKind } from '../core/types';

const PROCESSOR = 'macro-demo-voice-capture';

/** Samples per message to the worker (21 ms at 48 kHz). */
const BLOCK = 1024;

const WORKLET = `
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.audio = null;
    this.block = new Float32Array(${BLOCK});
    this.filled = 0;
    this.sum = 0;
    this.count = 0;
    this.every = Math.round(sampleRate / 30);
    this.port.onmessage = (event) => {
      if (event.data && event.data.audio) this.audio = event.data.audio;
      if (event.data && event.data.close) {
        if (this.audio) this.audio.close();
        this.audio = null;
      }
    };
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    let offset = 0;
    while (offset < channel.length) {
      const take = Math.min(this.block.length - this.filled, channel.length - offset);
      this.block.set(channel.subarray(offset, offset + take), this.filled);
      this.filled += take;
      offset += take;
      if (this.filled === this.block.length) {
        if (this.audio) this.audio.postMessage(this.block, [this.block.buffer]);
        this.block = new Float32Array(${BLOCK});
        this.filled = 0;
      }
    }
    for (let index = 0; index < channel.length; index++) {
      this.sum += channel[index] * channel[index];
    }
    this.count += channel.length;
    if (this.count >= this.every) {
      this.port.postMessage(Math.sqrt(this.sum / this.count));
      this.sum = 0;
      this.count = 0;
    }
    return true;
  }
}
registerProcessor('${PROCESSOR}', Capture);
`;

export type Capture = {
  /** The context's rate; the worker converts from it to 16 kHz. */
  sampleRate: number;
  /** The receiving end of the samples; transfer it to the worker. */
  audioPort: MessagePort;
  close(): void;
};

export class CaptureError extends Error {
  constructor(
    readonly kind: VoiceErrorKind,
    detail: string
  ) {
    super(detail);
  }
}

export function captureSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof WebAssembly !== 'undefined' &&
    typeof AudioWorkletNode !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

function captureErrorKind(error: unknown): VoiceErrorKind {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'microphone-denied';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'no-microphone';
  }
  return 'engine-failed';
}

/**
 * Loads the worklet from a data: URL: a page opened from a file may not load
 * a worklet module from a blob: URL (its origin is opaque), and the
 * single-file build has no script file to point at. Browsers that refuse
 * data: URLs here get the blob: URL.
 */
async function addCaptureModule(context: AudioContext): Promise<void> {
  try {
    await context.audioWorklet.addModule(
      `data:text/javascript;charset=utf-8,${encodeURIComponent(WORKLET)}`
    );
  } catch {
    const url = URL.createObjectURL(
      new Blob([WORKLET], { type: 'text/javascript' })
    );
    try {
      await context.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * Opens the microphone; call it from a click so the browser may ask.
 * `onLevel` receives the root mean square of about 33 ms of samples.
 */
export async function openCapture(
  onLevel: (rms: number) => void
): Promise<Capture> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch (error) {
    throw new CaptureError(
      captureErrorKind(error),
      error instanceof Error ? error.message : String(error)
    );
  }

  const context = new AudioContext({ latencyHint: 'interactive' });
  try {
    await addCaptureModule(context);
    if (context.state === 'suspended') await context.resume();
  } catch (error) {
    for (const track of stream.getTracks()) track.stop();
    await context.close();
    throw new CaptureError(
      'engine-failed',
      error instanceof Error ? error.message : String(error)
    );
  }

  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, PROCESSOR, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    channelCount: 1,
    channelCountMode: 'explicit',
  });
  // A node only runs while it leads to the destination; the worklet writes
  // nothing to its output and the gain is zero, so nothing is played back.
  const mute = context.createGain();
  mute.gain.value = 0;
  source.connect(node);
  node.connect(mute);
  mute.connect(context.destination);

  const channel = new MessageChannel();
  node.port.onmessage = (event: MessageEvent<number>) => onLevel(event.data);
  node.port.postMessage({ audio: channel.port1 }, [channel.port1]);

  let closed = false;
  return {
    sampleRate: context.sampleRate,
    audioPort: channel.port2,
    close() {
      if (closed) return;
      closed = true;
      node.port.postMessage({ close: true });
      node.port.onmessage = null;
      source.disconnect();
      node.disconnect();
      mute.disconnect();
      for (const track of stream.getTracks()) track.stop();
      // Closing an already closing context rejects; nothing depends on it.
      fireAndForget(context.close(), 'demo-voice');
    },
  };
}
