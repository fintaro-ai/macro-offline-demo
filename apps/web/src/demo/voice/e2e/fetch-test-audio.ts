#!/usr/bin/env bun
/**
 * Downloads a few seconds of real speech for the end-to-end test: read
 * German and English sentences from public-domain audiobooks, with their
 * transcripts. Nothing is committed; the clips go to a folder you name.
 *
 *   bun src/demo/voice/e2e/fetch-test-audio.ts <target-dir>
 *
 * Sources (both CC BY 4.0, recordings from LibriVox):
 * - German: Multilingual LibriSpeech, `facebook/multilingual_librispeech`,
 *   config `german`, split `test` (Pratap et al., 2020).
 * - English: LibriSpeech, `openslr/librispeech_asr`, config `clean`, split
 *   `validation` (Panayotov et al., 2015).
 *
 * The rows come from the Hugging Face dataset viewer; ffmpeg converts each
 * clip to 16 kHz mono 16-bit WAV. Writes `refs.json` (id, language, file,
 * seconds, speaker, reference text, source, licence) and `SOURCES.txt`.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

type Row = {
  row: {
    id: string;
    speaker_id: number | string;
    transcript?: string;
    text?: string;
    audio: { src: string }[] | { src: string };
  };
};

type Source = {
  language: 'de' | 'en';
  dataset: string;
  config: string;
  split: string;
  /** Row offsets to read from: different offsets are different speakers. */
  offsets: number[];
  licence: string;
};

const SOURCES: Source[] = [
  {
    language: 'de',
    dataset: 'facebook/multilingual_librispeech',
    config: 'german',
    split: 'test',
    offsets: [700, 2900, 0, 1700],
    licence: 'CC BY 4.0',
  },
  {
    language: 'en',
    dataset: 'openslr/librispeech_asr',
    config: 'clean',
    split: 'validation',
    offsets: [0, 200, 1800, 2200],
    licence: 'CC BY 4.0',
  },
];

/** Clips per offset; two speakers' worth is enough for the test. */
const PER_OFFSET = 2;

function curl(args: string[]): Buffer {
  const result = spawnSync('curl', ['-sS', '--fail', '-L', ...args], {
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`curl ${args.join(' ')} failed: ${result.stderr}`);
  }
  return result.stdout;
}

const target = process.argv[2];
if (!target) {
  console.error(
    'usage: bun src/demo/voice/e2e/fetch-test-audio.ts <target-dir>'
  );
  process.exit(2);
}
const out = resolve(target);
mkdirSync(out, { recursive: true });

const refs: Record<string, string | number>[] = [];
for (const source of SOURCES) {
  for (const offset of source.offsets) {
    const url = `https://datasets-server.huggingface.co/rows?dataset=${encodeURIComponent(source.dataset)}&config=${source.config}&split=${source.split}&offset=${offset}&length=${PER_OFFSET}`;
    const { rows } = JSON.parse(curl([url]).toString('utf8')) as {
      rows: Row[];
    };
    for (const { row } of rows) {
      const audio = Array.isArray(row.audio) ? row.audio[0] : row.audio;
      if (!audio) continue;
      const id = `${source.language}-${row.id}`;
      const raw = join(out, `${id}.source`);
      writeFileSync(raw, curl([audio.src]));
      const file = `${id}.wav`;
      const ffmpeg = spawnSync('ffmpeg', [
        '-v',
        'error',
        '-y',
        '-i',
        raw,
        '-ac',
        '1',
        '-ar',
        '16000',
        '-c:a',
        'pcm_s16le',
        join(out, file),
      ]);
      if (ffmpeg.status !== 0)
        throw new Error(`ffmpeg failed: ${ffmpeg.stderr}`);
      spawnSync('rm', ['-f', raw]);
      refs.push({
        id,
        lang: source.language,
        file,
        seconds:
          Math.round(((statSync(join(out, file)).size - 44) / 32_000) * 100) /
          100,
        speaker: String(row.speaker_id),
        text: (row.transcript ?? row.text ?? '').toLowerCase(),
        source: `${source.dataset} (${source.config}, ${source.split})`,
        licence: source.licence,
      });
      console.log(`${id} ${refs.at(-1)?.seconds} s`);
    }
  }
}

writeFileSync(join(out, 'refs.json'), `${JSON.stringify(refs, null, 1)}\n`);
writeFileSync(
  join(out, 'SOURCES.txt'),
  `Speech clips for the local speech input's end-to-end test.

German: Multilingual LibriSpeech (facebook/multilingual_librispeech, german, test),
V. Pratap et al., "MLS: A Large-Scale Multilingual Dataset for Speech Research", 2020. CC BY 4.0.
English: LibriSpeech (openslr/librispeech_asr, clean, validation),
V. Panayotov et al., "LibriSpeech: an ASR corpus based on public domain audio books", 2015. CC BY 4.0.
Both are read from LibriVox recordings of public-domain books. Converted to 16 kHz mono WAV.
https://creativecommons.org/licenses/by/4.0/
`
);
console.log(`wrote ${refs.length} clips to ${out}`);
