/**
 * Streaming sample-rate conversion to the 16 kHz the speech model expects.
 * Microphones deliver 44.1 or 48 kHz; asking the AudioContext for 16 kHz is
 * not portable (Firefox refuses a microphone whose rate differs from the
 * context's), so the worker converts.
 *
 * A windowed-sinc low-pass below the output's Nyquist frequency, evaluated at
 * each output sample's position: no aliasing of the speech band, 1 ms delay.
 */
export const TARGET_SAMPLE_RATE = 16_000;

/** Zero crossings of the sinc on each side of an output sample. */
const ZERO_CROSSINGS = 12;
/** The pass band ends a little below Nyquist so the window's skirt stays inside it. */
const ROLL_OFF = 0.9;

export type Resampler = {
  /** Converts the next block; output lengths vary by one sample between calls. */
  process(input: Float32Array): Float32Array;
  reset(): void;
};

function kernel(cutoff: number, halfWidth: number, x: number): number {
  const distance = Math.abs(x);
  if (distance >= halfWidth) return 0;
  const phase = 2 * Math.PI * cutoff * x;
  const sinc = distance < 1e-9 ? 1 : Math.sin(phase) / phase;
  // Blackman window over the kernel's support.
  const position = Math.PI * (x / halfWidth);
  const window =
    0.42 + 0.5 * Math.cos(position) + 0.08 * Math.cos(2 * position);
  return 2 * cutoff * sinc * window;
}

export function createResampler(
  inputRate: number,
  outputRate = TARGET_SAMPLE_RATE
): Resampler {
  if (!(inputRate > 0) || !(outputRate > 0)) {
    throw new Error(`invalid sample rates ${inputRate} → ${outputRate}`);
  }
  if (inputRate === outputRate) {
    return { process: (input) => input.slice(), reset: () => undefined };
  }

  const step = inputRate / outputRate;
  // Cycles per input sample; the lower of both Nyquist limits.
  const cutoff = 0.5 * ROLL_OFF * Math.min(1, outputRate / inputRate);
  const halfWidth = Math.ceil(ZERO_CROSSINGS / (2 * cutoff));

  // `history` holds input not fully consumed yet; `position` is the next
  // output sample's place in it. Starting at `halfWidth` zeros gives the
  // first samples a full kernel.
  let history = new Float32Array(halfWidth);
  let position = halfWidth;

  return {
    process(input) {
      const buffer = new Float32Array(history.length + input.length);
      buffer.set(history);
      buffer.set(input, history.length);

      const available = Math.floor(
        (buffer.length - halfWidth - position) / step
      );
      const count = Math.max(0, available + 1);
      const output = new Float32Array(count);
      let written = 0;
      while (position + halfWidth < buffer.length && written < count) {
        const first = Math.ceil(position - halfWidth);
        const last = Math.floor(position + halfWidth);
        let sum = 0;
        for (let index = Math.max(0, first); index <= last; index++) {
          sum +=
            (buffer[index] ?? 0) * kernel(cutoff, halfWidth, position - index);
        }
        output[written++] = sum;
        position += step;
      }

      // Keep what later output samples still need.
      const keepFrom = Math.max(0, Math.floor(position - halfWidth));
      history = buffer.slice(keepFrom);
      position -= keepFrom;
      return written === count ? output : output.subarray(0, written);
    },
    reset() {
      history = new Float32Array(halfWidth);
      position = halfWidth;
    },
  };
}

/**
 * Regroups a stream into frames of exactly `size` samples (the voice
 * detector reads 512 at a time).
 */
export function createFramer(
  size: number,
  onFrame: (frame: Float32Array) => void
): { push(samples: Float32Array): void; reset(): void } {
  let frame = new Float32Array(size);
  let filled = 0;
  return {
    push(samples) {
      let offset = 0;
      while (offset < samples.length) {
        const take = Math.min(size - filled, samples.length - offset);
        frame.set(samples.subarray(offset, offset + take), filled);
        filled += take;
        offset += take;
        if (filled === size) {
          onFrame(frame);
          frame = new Float32Array(size);
          filled = 0;
        }
      }
    },
    reset() {
      filled = 0;
    },
  };
}
