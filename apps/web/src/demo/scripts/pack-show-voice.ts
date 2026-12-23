/**
 * Puts a show's recorded lines into the demo: one sound file and the sheet
 * that says where each line is (`agent/show/recorded-voice.ts`). From
 * `apps/web`:
 *
 *   bun src/demo/scripts/pack-show-voice.ts --show=kira-tag --locale=de \
 *     --lines=<lines>.json --sounds=<folder> [--out=<folder>]
 *
 * `--lines` is what `record-show.ts --script-only` writes, `[{ id, text }]`;
 * the folder holds one `<id>.wav` per line. The sheet also gives
 * `record-show.ts` its times (`--voice`). Needs ffmpeg.
 */
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { ScriptedLine } from '../agent/show/define';
import type { VoiceSheet } from '../agent/show/recorded-voice';

const RATE = 48_000;
const BYTES = 2;
const STEP_MS = 40;
/** Silence between two lines: a player's seek may land a little off. */
const GAP_MS = 160;
const LOUDEST = 32_768;
const MOST_BYTES = 64 * 1024 * 1024;

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`--${name} is missing`);
  return value;
}

function ffmpeg(args: string[], input?: Buffer): Buffer {
  const { status, stdout, stderr } = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', ...args],
    { input, maxBuffer: MOST_BYTES }
  );
  if (status !== 0) throw new Error(`ffmpeg: ${stderr}`);
  return stdout;
}

const RAW = ['-f', 's16le', '-ac', '1', '-ar', String(RATE)];

function bytesOf(ms: number): number {
  return Math.round((ms / 1000) * RATE) * BYTES;
}

/** How loud the line is every `STEP_MS`, from 0 to its own loudest, 1. */
function levelsOf(sound: Buffer): number[] {
  const step = bytesOf(STEP_MS);
  const loudness: number[] = [];
  for (let from = 0; from < sound.length; from += step) {
    const part = sound.subarray(from, from + step);
    let sum = 0;
    for (let at = 0; at + 1 < part.length; at += BYTES) {
      sum += (part.readInt16LE(at) / LOUDEST) ** 2;
    }
    loudness.push(Math.sqrt(sum / Math.max(part.length / BYTES, 1)));
  }
  const loudest = Math.max(...loudness, Number.EPSILON);
  return loudness.map((value) => Math.round((value / loudest) * 100) / 100);
}

const { values } = parseArgs({
  options: {
    show: { type: 'string' },
    locale: { type: 'string', default: 'de' },
    lines: { type: 'string' },
    sounds: { type: 'string' },
    out: { type: 'string' },
  },
});
const show = required('show', values.show);
const sounds = required('sounds', values.sounds);
const out = resolve(
  values.out ?? join(import.meta.dir, '../agent/show/voices')
);
const lines: ScriptedLine[] = JSON.parse(
  await readFile(required('lines', values.lines), 'utf8')
);

const gap = Buffer.alloc(bytesOf(GAP_MS));
const parts: Buffer[] = [gap];
const placed: Record<string, VoiceSheet['lines'][string]> = {};
let at = GAP_MS;
for (const { id, text } of lines) {
  const sound = ffmpeg(['-i', join(sounds, `${id}.wav`), ...RAW, 'pipe:1']);
  const ms = Math.round((sound.length / BYTES / RATE) * 1000);
  placed[id] = { text, at: Math.round(at), ms, levels: levelsOf(sound) };
  parts.push(sound, gap);
  at += (sound.length / BYTES / RATE) * 1000 + GAP_MS;
}

const sheet: VoiceSheet = { stepMs: STEP_MS, lines: placed };
await mkdir(out, { recursive: true });
const name = `${show}.${values.locale}`;
ffmpeg(
  [
    ...RAW,
    '-i',
    'pipe:0',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '64k',
    join(out, `${name}.mp3`),
  ],
  Buffer.concat(parts)
);
await writeFile(join(out, `${name}.json`), `${JSON.stringify(sheet)}\n`);
console.log(`${name}: ${lines.length} lines, ${(at / 1000).toFixed(1)} s`);
