import { describe, expect, it } from 'vitest';
import {
  findVoiceModel,
  isVoiceManifest,
  manifestFilesFor,
  VOICE_MODELS,
  VOICE_VAD_PATH,
  type VoiceManifest,
  voiceModelFor,
  voiceModelPaths,
  voiceRuntimePaths,
} from './catalog';
import { createFramer, createResampler } from './resample';
import { createSerialQueue } from './serial';
import {
  agreement,
  cleanTranscript,
  createStabilizer,
  hasRunawayRepetition,
} from './stabilize';
import { createUtteranceBuffer } from './utterance';
import {
  createEnergyScorer,
  createSegmenter,
  levelFromRms,
  rms,
  type SegmenterEvent,
  VAD_FRAME_SAMPLES,
} from './vad';

function tone(
  frequency: number,
  sampleRate: number,
  seconds: number,
  gain = 0.5
) {
  const samples = new Float32Array(Math.round(sampleRate * seconds));
  for (let index = 0; index < samples.length; index++) {
    samples[index] =
      gain * Math.sin((2 * Math.PI * frequency * index) / sampleRate);
  }
  return samples;
}

function resampleInBlocks(input: Float32Array, from: number, block: number) {
  const resampler = createResampler(from);
  const parts: Float32Array[] = [];
  for (let offset = 0; offset < input.length; offset += block) {
    parts.push(resampler.process(input.subarray(offset, offset + block)));
  }
  const out = new Float32Array(
    parts.reduce((sum, part) => sum + part.length, 0)
  );
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** The share of a signal's energy at one frequency (a single DFT bin). */
function amplitudeAt(
  signal: Float32Array,
  frequency: number,
  sampleRate: number
) {
  let real = 0;
  let imaginary = 0;
  for (let index = 0; index < signal.length; index++) {
    const phase = (2 * Math.PI * frequency * index) / sampleRate;
    real += (signal[index] ?? 0) * Math.cos(phase);
    imaginary += (signal[index] ?? 0) * Math.sin(phase);
  }
  return (2 * Math.hypot(real, imaginary)) / signal.length;
}

describe('resampler', () => {
  it.each([48_000, 44_100, 32_000, 8_000])(
    'converts %i Hz to 16 kHz at the right length',
    (rate) => {
      const out = resampleInBlocks(tone(440, rate, 1), rate, 1024);
      // The last millisecond waits for the samples that follow it.
      expect(out.length).toBeLessThanOrEqual(16_000);
      expect(out.length).toBeGreaterThan(16_000 - 32);
    }
  );

  it('keeps a speech-band tone at its level and frequency', () => {
    for (const rate of [48_000, 44_100]) {
      const out = resampleInBlocks(tone(1000, rate, 1), rate, 1024);
      const steady = out.subarray(800, 15_200);
      expect(amplitudeAt(steady, 1000, 16_000)).toBeCloseTo(0.5, 1);
      expect(rms(steady)).toBeCloseTo(0.5 / Math.SQRT2, 1);
    }
  });

  it('removes what 16 kHz cannot carry instead of folding it into speech', () => {
    // 11 kHz at 48 kHz would alias to 5 kHz without the low-pass.
    const out = resampleInBlocks(tone(11_000, 48_000, 1), 48_000, 1024);
    expect(rms(out.subarray(800, 15_200))).toBeLessThan(0.005);
  });

  it('gives the same samples whatever the block size', () => {
    const input = tone(700, 48_000, 0.5);
    const whole = resampleInBlocks(input, 48_000, input.length);
    const pieces = resampleInBlocks(input, 48_000, 128);
    const length = Math.min(whole.length, pieces.length);
    expect(Math.abs(whole.length - pieces.length)).toBeLessThanOrEqual(1);
    let worst = 0;
    for (let index = 0; index < length; index++) {
      worst = Math.max(
        worst,
        Math.abs((whole[index] ?? 0) - (pieces[index] ?? 0))
      );
    }
    expect(worst).toBeLessThan(1e-5);
  });

  it('passes 16 kHz through untouched', () => {
    const input = tone(300, 16_000, 0.1);
    expect(Array.from(createResampler(16_000).process(input))).toEqual(
      Array.from(input)
    );
  });
});

describe('framer', () => {
  it('cuts a stream into frames of exactly 512 samples', () => {
    const frames: Float32Array[] = [];
    const framer = createFramer(VAD_FRAME_SAMPLES, (frame) =>
      frames.push(frame)
    );
    const stream = Float32Array.from({ length: 1300 }, (_, index) => index);
    framer.push(stream.subarray(0, 100));
    framer.push(stream.subarray(100, 700));
    framer.push(stream.subarray(700));
    expect(frames).toHaveLength(2);
    expect(frames[0]?.[0]).toBe(0);
    expect(frames[1]?.[0]).toBe(512);
    expect(frames[1]?.[511]).toBe(1023);
  });
});

/** Feeds probabilities frame by frame; returns the events with their frame index. */
function run(
  probabilities: number[],
  segmenter = createSegmenter()
): { frame: number; event: SegmenterEvent }[] {
  const out: { frame: number; event: SegmenterEvent }[] = [];
  probabilities.forEach((probability, frame) => {
    for (const event of segmenter.push(probability)) out.push({ frame, event });
  });
  return out;
}

const repeat = (value: number, count: number) =>
  Array<number>(count).fill(value);

describe('segmenter', () => {
  it('starts after 96 ms of speech and reaches back for the lead-in', () => {
    const events = run([...repeat(0.05, 20), ...repeat(0.9, 10)]);
    // Three speech frames confirm; ten frames of lead-in plus those three.
    expect(events).toEqual([
      { frame: 22, event: { type: 'start', framesBack: 13 } },
    ]);
  });

  it('ends after 576 ms of silence and reports the pause', () => {
    const events = run([...repeat(0.9, 10), ...repeat(0.05, 30)]);
    expect(events.at(-1)).toEqual({
      frame: 27,
      event: { type: 'end', trailingSilenceFrames: 18, cut: false },
    });
  });

  it('keeps an utterance through a short pause', () => {
    const events = run([
      ...repeat(0.9, 10),
      ...repeat(0.05, 10),
      ...repeat(0.9, 10),
      ...repeat(0.05, 20),
    ]);
    expect(events.map((entry) => entry.event.type)).toEqual(['start', 'end']);
  });

  it('holds its state between the two thresholds', () => {
    // 0.4 is neither speech nor silence: the utterance neither ends nor grows.
    const events = run([...repeat(0.9, 5), ...repeat(0.4, 60)]);
    expect(events.map((entry) => entry.event.type)).toEqual(['start']);
  });

  it('discards a click', () => {
    const events = run([...repeat(0.05, 5), 0.9, ...repeat(0.05, 10)]);
    expect(events.map((entry) => entry.event.type)).toEqual(['discard']);
  });

  it('cuts a long utterance at its next short pause and carries on', () => {
    const segmenter = createSegmenter({ softMaxMs: 3200, hardMaxMs: 9600 });
    const events = run(
      [
        ...repeat(0.9, 110),
        ...repeat(0.05, 6),
        ...repeat(0.9, 20),
        ...repeat(0.05, 20),
      ],
      segmenter
    );
    expect(events.map((entry) => entry.event)).toEqual([
      { type: 'start', framesBack: 13 },
      { type: 'end', trailingSilenceFrames: 5, cut: true },
      { type: 'start', framesBack: 0 },
      { type: 'end', trailingSilenceFrames: 18, cut: false },
    ]);
  });

  it('cuts speech that never pauses at the hard limit', () => {
    const segmenter = createSegmenter({ softMaxMs: 1600, hardMaxMs: 3200 });
    const events = run(repeat(0.9, 250), segmenter);
    const ends = events.filter((entry) => entry.event.type === 'end');
    expect(ends.length).toBe(2);
    expect(ends[0]?.frame).toBe(99);
    expect(
      ends.every((entry) => entry.event.type === 'end' && entry.event.cut)
    ).toBe(true);
  });

  it('ends the utterance when the microphone closes', () => {
    const segmenter = createSegmenter();
    run(repeat(0.9, 10), segmenter);
    expect(segmenter.speaking()).toBe(true);
    expect(segmenter.flush()).toEqual([
      { type: 'end', trailingSilenceFrames: 0, cut: false },
    ]);
    expect(segmenter.flush()).toEqual([]);
  });
});

describe('energy scorer', () => {
  it('scores speech-level sound over room noise and nothing for the room', () => {
    const scorer = createEnergyScorer();
    const noise = () =>
      Float32Array.from(
        { length: VAD_FRAME_SAMPLES },
        () => (Math.random() - 0.5) * 0.004
      );
    let quiet = 0;
    for (let frame = 0; frame < 40; frame++) quiet = scorer.score(noise());
    expect(quiet).toBeLessThan(0.2);
    const speech = tone(220, 16_000, VAD_FRAME_SAMPLES / 16_000, 0.2);
    expect(scorer.score(speech)).toBeGreaterThan(0.9);
    // The floor does not chase the speech: a second of it still scores high.
    let later = 0;
    for (let frame = 0; frame < 30; frame++) later = scorer.score(speech);
    expect(later).toBeGreaterThan(0.9);
    expect(scorer.score(noise())).toBeLessThan(0.2);
  });

  it('maps levels to the meter', () => {
    expect(levelFromRms(0)).toBe(0);
    expect(levelFromRms(0.001)).toBe(0);
    expect(levelFromRms(0.03)).toBeGreaterThan(0.5);
    expect(levelFromRms(1)).toBe(1);
  });
});

describe('utterance buffer', () => {
  const frame = (value: number) =>
    new Float32Array(VAD_FRAME_SAMPLES).fill(value);

  it('reaches back into the frames before the start', () => {
    const buffer = createUtteranceBuffer();
    for (let index = 1; index <= 6; index++) buffer.push(frame(index));
    buffer.begin(3);
    expect(buffer.active()).toBe(true);
    expect(buffer.length()).toBe(3 * VAD_FRAME_SAMPLES);
    buffer.push(frame(7));
    const audio = buffer.snapshot();
    expect(audio.length).toBe(4 * VAD_FRAME_SAMPLES);
    expect([audio[0], audio[VAD_FRAME_SAMPLES], audio.at(-1)]).toEqual([
      4, 5, 7,
    ]);
  });

  it('drops most of the closing pause and starts over', () => {
    const buffer = createUtteranceBuffer();
    buffer.push(frame(1));
    buffer.begin(1);
    for (let index = 0; index < 20; index++) buffer.push(frame(0));
    // 18 frames of pause were heard; six stay.
    const audio = buffer.finish(18);
    expect(audio.length).toBe((21 - 12) * VAD_FRAME_SAMPLES);
    expect(buffer.active()).toBe(false);
    expect(buffer.snapshot().length).toBe(0);
  });
});

describe('stabiliser', () => {
  it('commits what two passes agree on and never takes it back', () => {
    const stabilizer = createStabilizer();
    expect(stabilizer.update('Bitte fasse')).toEqual({
      stable: '',
      unstable: 'Bitte fasse',
      text: 'Bitte fasse',
    });
    expect(stabilizer.update('Bitte fasse die letzten')).toMatchObject({
      stable: 'Bitte fasse',
      unstable: 'die letzten',
    });
    expect(
      stabilizer.update('Bitte fasse die letzten Nachrichten')
    ).toMatchObject({
      stable: 'Bitte fasse die letzten',
      unstable: 'Nachrichten',
    });
    // A pass that rewrites committed words does not undo them.
    const contradicted = stabilizer.update(
      'Bitte lasse die letzten Nachrichten zusammen'
    );
    expect(contradicted.stable).toBe('Bitte fasse die letzten');
    expect(contradicted.unstable).toBe('Nachrichten zusammen');
  });

  it('ignores case and punctuation when comparing', () => {
    expect(agreement(['Hallo,', 'Welt'], ['hallo', 'welt!'])).toBe(2);
    const stabilizer = createStabilizer();
    stabilizer.update('hallo welt');
    expect(stabilizer.update('Hallo, Welt. Wie').stable).toBe('Hallo, Welt.');
  });

  it('never shrinks its stable part over a noisy run of passes', () => {
    const stabilizer = createStabilizer();
    const passes = [
      'the',
      'the telephone',
      'the telephone line',
      'a telephone line was',
      'the telephone line was soon',
      'the telephone line was soon repaired',
      'the telephone line',
      'the telephone line was soon repaired and',
    ];
    let words = 0;
    for (const pass of passes) {
      const count = stabilizer
        .update(pass)
        .stable.split(' ')
        .filter(Boolean).length;
      expect(count).toBeGreaterThanOrEqual(words);
      words = count;
    }
    expect(stabilizer.current().stable).toBe('the telephone line was soon');
  });

  it('removes what the model invents for silence', () => {
    expect(cleanTranscript(' Untertitel der Amara.org-Community ')).toBe('');
    expect(cleanTranscript('Thanks for watching!')).toBe('');
    expect(cleanTranscript('[Musik] ♪ (lacht)')).toBe('');
    expect(cleanTranscript(' Guten  Morgen [Musik] zusammen. ')).toBe(
      'Guten Morgen zusammen.'
    );
    expect(cleanTranscript('Vielen Dank für die Nachricht.')).toBe(
      'Vielen Dank für die Nachricht.'
    );
  });

  it('spots a pass that repeats itself', () => {
    expect(hasRunawayRepetition('ja ja ja ja ja ja')).toBe(true);
    expect(
      hasRunawayRepetition(
        'ich weiß es nicht ich weiß es nicht ich weiß es nicht ich weiß es nicht'
      )
    ).toBe(true);
    expect(
      hasRunawayRepetition('freut mich, freut mich, eine edle Seele')
    ).toBe(false);
    expect(hasRunawayRepetition('nein nein nein')).toBe(false);
  });
});

describe('serial queue', () => {
  it('runs asynchronous work in order and survives a failure', async () => {
    const seen: string[] = [];
    const errors: unknown[] = [];
    const enqueue = createSerialQueue((error) => errors.push(error));
    enqueue(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      seen.push('slow');
    });
    enqueue(() => {
      throw new Error('broken');
    });
    enqueue(() => {
      seen.push('fast');
    });
    await new Promise<void>((resolve) => enqueue(resolve));
    expect(seen).toEqual(['slow', 'fast']);
    expect(errors).toHaveLength(1);
  });
});

describe('catalog', () => {
  const manifest = (): VoiceManifest => ({
    format: 1,
    transformers: '4.3.2',
    runtime: {
      package: 'onnxruntime-web',
      version: 'x',
      files: voiceRuntimePaths().map((path) => ({
        path,
        size: 1,
        sha256: 'a',
      })),
    },
    vad: {
      id: 'silero-vad',
      repo: 'r',
      revision: 'c',
      files: [{ path: VOICE_VAD_PATH, size: 2, sha256: 'b' }],
    },
    models: [
      {
        id: 'whisper-base',
        repo: 'r',
        revision: 'c',
        files: voiceModelPaths(voiceModelFor('fast')).map((path) => ({
          path,
          size: 3,
          sha256: 'c',
        })),
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  });

  it('has one model per choice and knows their files', () => {
    expect(voiceModelFor('fast').id).toBe('whisper-base');
    expect(voiceModelFor('accurate').choice).toBe('accurate');
    expect(findVoiceModel('nope')).toBeUndefined();
    for (const model of VOICE_MODELS) {
      expect(voiceModelPaths(model)).toContain(`${model.id}/tokenizer.json`);
      expect(model.bytes).toBeGreaterThan(50e6);
    }
  });

  it('lists what a model needs from a folder, detector included', () => {
    const files = manifestFilesFor(manifest(), voiceModelFor('fast'));
    expect(files?.map((file) => file.path)).toEqual([
      ...voiceRuntimePaths(),
      ...voiceModelPaths(voiceModelFor('fast')),
      VOICE_VAD_PATH,
    ]);
  });

  it('works without the detector and refuses a folder that lacks the model', () => {
    const without = { ...manifest(), vad: undefined };
    expect(manifestFilesFor(without, voiceModelFor('fast'))).toHaveLength(
      voiceRuntimePaths().length + voiceModelPaths(voiceModelFor('fast')).length
    );
    expect(
      manifestFilesFor(manifest(), voiceModelFor('accurate'))
    ).toBeUndefined();
    const broken = manifest();
    broken.models[0]?.files.pop();
    expect(manifestFilesFor(broken, voiceModelFor('fast'))).toBeUndefined();
  });

  it('recognises a manifest', () => {
    expect(isVoiceManifest(manifest())).toBe(true);
    expect(isVoiceManifest({ format: 1, models: [] })).toBe(false);
    expect(isVoiceManifest({ ...manifest(), format: 2 })).toBe(false);
    expect(isVoiceManifest(null)).toBe(false);
  });
});
