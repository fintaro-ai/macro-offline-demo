/** Turns pictures into H.264 with the installed ffmpeg, and joins films. */
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';

export type Encoder = {
  /** Resolves once the picture was taken, so pictures never pile up. */
  add: (png: Buffer) => Promise<void>;
  /** Resolves once the film is complete on disk. */
  finish: () => Promise<void>;
};

const CRF = 17;
const PRESET = 'medium';
/** The browser's pictures are sRGB; video players expect BT.709. */
const COLOURS = [
  ...['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p'],
  ...['-colorspace', 'bt709'],
  ...['-color_primaries', 'bt709'],
  ...['-color_trc', 'bt709'],
];
const QUIET = ['-hide_banner', '-loglevel', 'error', '-y'];

async function untilDone(
  process: { exited: Promise<number>; stderr: ReadableStream<Uint8Array> },
  what: string
): Promise<void> {
  const [code, words] = await Promise.all([
    process.exited,
    new Response(process.stderr).text(),
  ]);
  if (code !== 0) throw new Error(`ffmpeg could not ${what}: ${words.trim()}`);
}

export function startEncoder(file: string, fps: number): Encoder {
  const process = Bun.spawn(
    [
      ...['ffmpeg', ...QUIET],
      ...['-f', 'image2pipe', '-framerate', `${fps}`, '-c:v', 'png', '-i', '-'],
      ...['-c:v', 'libx264', '-preset', PRESET, '-crf', `${CRF}`],
      ...COLOURS,
      ...['-movflags', '+faststart', file],
    ],
    { stdin: 'pipe', stdout: 'ignore', stderr: 'pipe' }
  );
  const done = untilDone(process, `write ${file}`);
  // Reported where the next picture or the end waits for it.
  done.catch(() => undefined);

  return {
    add: async (png) => {
      process.stdin.write(png);
      await Promise.race([process.stdin.flush(), done]);
    },
    finish: async () => {
      await process.stdin.end();
      await done;
    },
  };
}

/** Plays `files` one after the other in `out`, without encoding them again. */
export async function joinFilms(files: string[], out: string): Promise<void> {
  const list = `${out}.list.txt`;
  // ffmpeg looks for them beside the list, not where this script runs.
  const quoted = files.map(
    (file) => `file '${resolve(file).replaceAll("'", "'\\''")}'`
  );
  await Bun.write(list, `${quoted.join('\n')}\n`);
  const process = Bun.spawn(
    [
      ...['ffmpeg', ...QUIET],
      ...['-f', 'concat', '-safe', '0', '-i', list],
      ...['-c', 'copy', '-movflags', '+faststart', out],
    ],
    { stdin: 'ignore', stdout: 'ignore', stderr: 'pipe' }
  );
  await untilDone(process, `join the parts of ${out}`);
  await rm(list);
}
