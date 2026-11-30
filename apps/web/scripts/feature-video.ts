#!/usr/bin/env bun
/**
 * One command from a demo spec to feature-videos/<name>/{video.mp4,steps/,
 * steps.json,trace.zip}. Usage: bun run feature-video <spec> [--title "Text"]
 * See tests/e2e/feature/README.md.
 */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TITLE_CARD_SECONDS = 2;

type Step = { index: number; title: string; startMs: number; endMs: number };
type StepsFile = { title: string; steps: Step[] };

function fail(message: string): never {
  process.stderr.write(`feature-video: ${message}\n`);
  process.exit(1);
}

function run(command: string, args: string[], env?: NodeJS.ProcessEnv) {
  const result = spawnSync(command, args, {
    cwd: webRoot,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) {
    fail(`${command} ${args[0] ?? ''} failed with exit code ${result.status}`);
  }
}

function findFiles(dir: string, suffix: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(suffix))
    .map((entry) => join(entry.parentPath, entry.name));
}

function srtTime(ms: number): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor(ms / 60_000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(Math.floor(ms % 1000), 3)}`;
}

function sansFont(): string {
  const found = spawnSync('fc-match', ['-f', '%{file}', 'sans:bold'], {
    encoding: 'utf8',
  });
  const file = found.status === 0 ? found.stdout.trim() : '';
  if (file && existsSync(file)) return file;
  return '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
}

/** Escapes a path for use inside an ffmpeg filter option value. */
function filterPath(path: string): string {
  return path.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

const argv = process.argv.slice(2);
const titleFlag = argv.indexOf('--title');
const titleOverride = titleFlag >= 0 ? argv[titleFlag + 1] : undefined;
const specArg = argv.find(
  (arg, i) => !arg.startsWith('--') && (titleFlag < 0 || i !== titleFlag + 1)
);
if (!specArg) fail('usage: bun run feature-video <spec> [--title "Text"]');

const spec = resolve(process.cwd(), specArg);
if (!existsSync(spec)) fail(`spec not found: ${spec}`);

const name = basename(spec).replace(/\.feature\.ts$|\.spec\.ts$|\.ts$/, '');
const outDir = resolve(
  webRoot,
  process.env.FEATURE_VIDEO_OUT_ROOT ?? 'feature-videos',
  name
);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

run(
  'bunx',
  [
    'playwright',
    'test',
    '-c',
    'playwright.feature.config.ts',
    spec.slice(webRoot.length + 1),
  ],
  { FEATURE_VIDEO_OUT: outDir }
);

const webm = findFiles(join(outDir, 'playwright'), '.webm')[0];
if (!webm) fail('Playwright produced no video');
const trace = findFiles(join(outDir, 'playwright'), 'trace.zip')[0];
if (trace) copyFileSync(trace, join(outDir, 'trace.zip'));
copyFileSync(webm, join(outDir, 'video.webm'));

const stepsPath = join(outDir, 'steps.json');
if (!existsSync(stepsPath)) {
  fail('steps.json missing: use `step()` from tests/e2e/feature/feature-video');
}
const stepsFile = JSON.parse(readFileSync(stepsPath, 'utf8')) as StepsFile;

const srt = stepsFile.steps
  .map(
    (step) =>
      `${step.index}\n${srtTime(step.startMs)} --> ${srtTime(step.endMs)}\n${step.title}\n`
  )
  .join('\n');
const srtPath = join(outDir, 'subtitles.srt');
writeFileSync(srtPath, srt);

const titlePath = join(outDir, 'title.txt');
writeFileSync(titlePath, titleOverride ?? stepsFile.title);

const style =
  'FontSize=11,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=3,Outline=1,Shadow=0,MarginV=14';
const filter = [
  `[0:v]format=yuv420p,setsar=1,drawtext=fontfile='${filterPath(sansFont())}':textfile='${filterPath(titlePath)}':fontcolor=white:fontsize=52:x=(w-text_w)/2:y=(h-text_h)/2[title]`,
  `[1:v]fps=25,scale=1280:720,format=yuv420p,setsar=1,subtitles='${filterPath(srtPath)}':force_style='${style}'[body]`,
  '[title][body]concat=n=2:v=1:a=0[v]',
].join(';');

run('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-f',
  'lavfi',
  '-i',
  `color=c=0x111827:s=1280x720:r=25:d=${TITLE_CARD_SECONDS}`,
  '-i',
  join(outDir, 'video.webm'),
  '-filter_complex',
  filter,
  '-map',
  '[v]',
  '-c:v',
  'libx264',
  '-pix_fmt',
  'yuv420p',
  '-movflags',
  '+faststart',
  join(outDir, 'video.mp4'),
]);

rmSync(join(outDir, 'playwright'), { recursive: true, force: true });
rmSync(titlePath, { force: true });
process.stdout.write(`feature-video: wrote ${outDir}\n`);
