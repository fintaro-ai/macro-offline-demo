/**
 * Films a show of the demo (`agent/show/`), frame by frame: the page's time
 * stands still while a frame is drawn, so the film is even however slow the
 * machine is. Run it against a served static build, from `apps/web`:
 *
 *   bun src/demo/scripts/record-show.ts --show=kira-tag --out=<film>.mp4 \
 *     [--url=http://localhost:4173/macro-offline-demo/] [--locale=de|en] \
 *     [--fps=30] [--size=1280x720] [--scale=1.5] [--voice=<sheet>.json] \
 *     [--start-date=2026-12-17T09:05:00+01:00] [--start-on=<selector>] \
 *     [--param=<name>=<value>]… [--acts=all|<id>,<id>] [--resume] \
 *     [--from=<seconds>] [--to=<seconds>]
 *   bun src/demo/scripts/record-show.ts --tutorial --show=… --out=<folder> …
 *   bun src/demo/scripts/record-show.ts --join --show=… --out=<film>.mp4
 *   bun src/demo/scripts/record-show.ts --script-only --show=… --out=<lines>.json
 *
 * Every act becomes a part of its own in `<film>.parts/`; a whole run joins
 * them into the film. With `--acts` only these are filmed, the others pass
 * quickly without pictures, so several processes can share one film: give
 * them the same `--out` and different acts, then `--join`. `--resume` keeps
 * the parts that are complete. `--from`/`--to` film a range for a test,
 * straight into `--out`.
 *
 * `--tutorial` fills a folder with all a tutorial is handed out as:
 * `ueberblick.mp4` (every case on its card, then the board), a clip per act
 * that stands on its own (`01-<act>.mp4`: its card, what it is about, the act
 * up to its result), `film.mp4` (the whole show, from `film.parts/`), and
 * `texte.json`: every film's lines with their start and end in seconds. With
 * `--acts` only these are filmed anew (`ueberblick` is one of them); the film
 * is joined once it has all its parts. `--resume` and `--join` go with it, and
 * `--script-only` then writes the lines of the clips, too.
 *
 * `--voice` is the sheet `pack-show-voice.ts` writes, or just
 * `{ "<act>.<n>": { ms, levels?, stepMs? } }`: the length and loudness of each
 * recorded line. `--script-only` writes the lines to record, as
 * `[{ id, text }]`. Beside every film lies `<film>.timeline.json`
 * (`record-show/timeline.ts`): acts, lines and moments with frames and
 * seconds, for the sound. Exits 1, with the step that failed, when the show
 * did not play to its end or the page had errors. The page opens in the Kira
 * world; a show of another world needs `--param=demo-brand=<kit>`.
 *
 * Needs ffmpeg and Playwright's headless shell on Linux: only that browser
 * draws frames on request.
 */
import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { joinFilms, startEncoder } from './record-show/encoder';
import { type FilmPage, openFilmPage } from './record-show/film-page';
import {
  clipsUrl,
  type RecordOptions,
  readOptions,
  showUrl,
} from './record-show/options';
import type { FilmFailure, FilmReport } from './record-show/page/install';
import {
  differenceOf,
  type FilmFormat,
  type FilmTimeline,
  followsOn,
  joinTimelines,
  timelineOf,
} from './record-show/timeline';
import {
  clipName,
  clipsOf,
  filmsAmong,
  partName,
  partsAmong,
  TEXTS_FILE,
  textsOf,
  WHOLE_FILM,
} from './record-show/tutorial';
import { tracksOf, type VoiceTracks } from './record-show/voice';

/** After the last act the page stays on screen for this long. */
const TAIL_SECONDS = 1;
const NEWS_EVERY_MS = 5000;
const TIMELINE = '.timeline.json';

type Outcome = { failure: FilmFailure | undefined; pageErrors: string[] };

/** What a page is cut into while it plays: the acts of a show, or its clips. */
type Cutting = {
  url: string;
  /** The parts among the page's scenes, in order. */
  partsOf: (scenes: string[]) => string[];
  /** The part a moment belongs to, if any. */
  partAt: (report: FilmReport) => string | undefined;
  fileOf: (parts: string[], part: string) => string;
};

/** A stretch of frames that becomes one file. */
type Take = {
  file: string;
  showFrame: number;
  acts: string[];
  add: (act: string, picture: Buffer) => Promise<void>;
  end: () => Promise<void>;
};

function timelineFile(film: string): string {
  return film.replace(/\.mp4$/, '') + TIMELINE;
}

function partsFolder(options: RecordOptions): string {
  return `${options.out.replace(/\.mp4$/, '')}.parts`;
}

function formatOf(options: RecordOptions): FilmFormat {
  const { show, locale, fps, size, scale } = options;
  return {
    show,
    locale,
    fps,
    width: size.width * scale,
    height: size.height * scale,
  };
}

/** What is not complete has another name, so nothing takes it for a part. */
function unfinished(file: string): string {
  return file.replace(/\.mp4$/, '.unfinished.mp4');
}

function beginTake(file: string, showFrame: number, fps: number): Take {
  const encoder = startEncoder(unfinished(file), fps);
  const acts: string[] = [];
  return {
    file,
    showFrame,
    acts,
    add: async (act, picture) => {
      acts.push(act);
      await encoder.add(picture);
    },
    end: encoder.finish,
  };
}

async function readTracks(file: string | undefined): Promise<VoiceTracks> {
  return file ? tracksOf(await Bun.file(resolve(file)).json()) : {};
}

async function openShow(
  options: RecordOptions,
  url: string
): Promise<FilmPage> {
  return openFilmPage({
    url,
    size: options.size,
    scale: options.scale,
    fps: options.fps,
    locale: options.locale,
    startDate: options.startDate,
    startSelector: options.startSelector,
    tracks: await readTracks(options.voice),
  });
}

function partFile(options: RecordOptions, acts: string[], act: string): string {
  return join(partsFolder(options), partName(acts.indexOf(act) + 1, act));
}

function intoActs(options: RecordOptions): Cutting {
  return {
    url: showUrl(options),
    partsOf: (scenes) => scenes,
    partAt: ({ act, closed }) => (closed ? undefined : act),
    fileOf: (acts, act) => partFile(options, acts, act),
  };
}

function intoClips(options: RecordOptions): Cutting {
  return {
    url: clipsUrl(options),
    partsOf: clipsOf,
    partAt: ({ clip }) => clip,
    fileOf: (clips, clip) => join(options.out, clipName(clips, clip)),
  };
}

function refuseUnknown({ acts }: RecordOptions, known: string[]): void {
  const unknown = acts?.filter((act) => !known.includes(act)) ?? [];
  if (unknown.length === 0) return;
  throw new Error(
    `no act ${unknown.join(', ')} in this show; it has ${known.join(', ')}`
  );
}

/** The parts still to be filmed, with their files. */
function partsToFilm(
  options: RecordOptions,
  cutting: Cutting,
  parts: string[]
): Map<string, string> {
  const { acts, resume } = options;
  const files = parts
    .filter((part) => !acts || acts.includes(part))
    .map((part) => [part, cutting.fileOf(parts, part)] as const);
  return new Map(
    files.filter(([, file]) => !resume || !existsSync(timelineFile(file)))
  );
}

/** Says now and then how far the film is. */
function createNews(fps: number) {
  const began = Date.now();
  let filmed = 0;
  let said = began;
  return {
    filmed: () => {
      filmed += 1;
    },
    say: (frame: number, act: string, filming: boolean) => {
      if (Date.now() - said < NEWS_EVERY_MS) return;
      said = Date.now();
      const passed = (said - began) / 1000;
      const doing = filming ? 'filming' : 'passing';
      console.error(
        `${passed.toFixed(0)} s: ${doing} ${act}, second ${(frame / fps).toFixed(1)} of the show; ${filmed} frames filmed`
      );
    },
  };
}

/** Where a frame goes: a file, or nowhere. `over` ends the run before it. */
type Plan = (
  frame: number,
  report: FilmReport
) => { file?: string; over?: boolean };

function planRange({ range, fps, out }: RecordOptions): Plan | undefined {
  if (!range) return undefined;
  return (frame) => {
    const seconds = frame / fps;
    if (seconds >= range.to) return { over: true };
    return seconds >= range.from ? { file: out } : {};
  };
}

function planParts(
  options: RecordOptions,
  cutting: Cutting,
  scenes: string[]
): Plan {
  const files = partsToFilm(options, cutting, cutting.partsOf(scenes));
  const last = Math.max(...[...files.keys()].map((id) => scenes.indexOf(id)));
  return (_, report) => ({
    file: files.get(cutting.partAt(report) ?? ''),
    over: scenes.indexOf(report.act ?? '') > last,
  });
}

/** Plays a page through and films what the plan asks for. */
async function film(
  options: RecordOptions,
  cutting: Cutting
): Promise<Outcome & { scenes: string[] }> {
  const page = await openShow(options, cutting.url);
  const { fps } = options;
  const { acts: scenes, pageErrors } = page;
  const news = createNews(fps);
  let take: Take | undefined;

  const endTake = async (failure?: FilmFailure) => {
    const ended = take;
    take = undefined;
    if (!ended) return;
    await ended.end();
    const timeline = timelineOf({
      format: formatOf(options),
      showFrame: ended.showFrame,
      acts: ended.acts,
      moments: await page.moments(),
      outcome: { status: failure ? 'failed' : 'done', failure },
      pageErrors,
    });
    // A failed act stays unfinished: the last thing it showed is worth a look.
    const file = failure ? unfinished(ended.file) : ended.file;
    if (!failure) await rename(unfinished(file), file);
    await Bun.write(timelineFile(file), JSON.stringify(timeline, null, 2));
    console.error(`${file}: ${timeline.frames} frames`);
  };

  try {
    // Two pages share a tutorial's acts: only both together know them all.
    if (!options.tutorial) refuseUnknown(options, scenes);
    const plan = planRange(options) ?? planParts(options, cutting, scenes);
    let left = Math.round(TAIL_SECONDS * fps);
    await page.drawFigure(false);

    for (let frame = 0; left > 0; frame += 1) {
      const report = await page.goTo(frame);
      const act = report.act ?? '';
      if (report.progress === 'failed') {
        const failure = await page.failure();
        await endTake(failure);
        return { scenes, failure, pageErrors };
      }
      if (report.progress === 'ended') left -= 1;

      const { file, over } = plan(frame, report);
      if (take && take.file !== file) {
        await endTake();
        await page.drawFigure(false);
      }
      if (over) break;
      if (file && !take) {
        await page.drawFigure(true);
        await mkdir(dirname(file), { recursive: true });
        await rm(timelineFile(file), { force: true });
        take = beginTake(file, frame, fps);
      }

      if (take) {
        await take.add(act, await page.picture());
        news.filmed();
      } else {
        await page.pass();
      }
      news.say(frame, act, take !== undefined);
    }
    await endTake();
    return { scenes, failure: undefined, pageErrors };
  } finally {
    await page.close();
  }
}

/** Joins the parts that lie in the film's folder, in the order of the acts. */
async function joinParts(options: RecordOptions): Promise<void> {
  const folder = partsFolder(options);
  const names = partsAmong(await readdir(folder)).filter((name) =>
    existsSync(timelineFile(join(folder, name)))
  );
  const files = names.map((name) => join(folder, name));
  const timelines: FilmTimeline[] = await Promise.all(
    files.map((file) => Bun.file(timelineFile(file)).json())
  );
  const [first, ...others] = timelines;
  if (!first) throw new Error(`no complete parts in ${folder}`);
  for (const [at, other] of others.entries()) {
    const difference = differenceOf(first, other);
    if (difference) {
      throw new Error(`${names[at + 1]} is of another film: ${difference}`);
    }
  }
  for (const [at, next] of timelines.slice(1).entries()) {
    const part = timelines[at];
    if (part && !followsOn(part, next)) {
      console.error(`${names[at + 1]} does not go on where ${names[at]} ends`);
    }
  }

  await joinFilms(files, options.out);
  const timeline = joinTimelines([first, ...others]);
  await Bun.write(timelineFile(options.out), JSON.stringify(timeline, null, 2));
  console.error(
    `${options.out}: ${timeline.acts.map((act) => act.id).join(', ')}; ${timeline.frames} frames, ${timeline.seconds} s`
  );
}

/** Every line in the tutorial's folder, by film: for subtitles and a voice. */
async function writeTexts(folder: string): Promise<void> {
  const files = filmsAmong(await readdir(folder)).filter((file) =>
    existsSync(timelineFile(join(folder, file)))
  );
  const [first, ...others] = await Promise.all(
    files.map(async (file) => ({
      file,
      timeline: await Bun.file(timelineFile(join(folder, file))).json(),
    }))
  );
  if (!first) throw new Error(`no complete films in ${folder}`);

  const texts = textsOf([first, ...others]);
  const out = join(folder, TEXTS_FILE);
  await Bun.write(out, JSON.stringify(texts, null, 2));
  console.error(`${out}: ${texts.films.map(({ file }) => file).join(', ')}`);
}

/** The whole show as a film beside the tutorial's clips. */
function wholeFilm(options: RecordOptions): RecordOptions {
  return { ...options, out: join(options.out, WHOLE_FILM) };
}

async function recordTutorial(options: RecordOptions): Promise<Outcome> {
  const clips = await film(options, intoClips(options));
  if (clips.failure) return clips;
  const whole = wholeFilm(options);
  const show = await film(whole, intoActs(whole));
  if (show.failure) return show;
  refuseUnknown(options, [...new Set([...clips.scenes, ...show.scenes])]);

  const missing = show.scenes.filter(
    (act) => !existsSync(timelineFile(partFile(whole, show.scenes, act)))
  );
  if (missing.length === 0) await joinParts(whole);
  else console.error(`${whole.out} still needs ${missing.join(', ')}`);
  await writeTexts(options.out);
  return {
    failure: undefined,
    pageErrors: [...clips.pageErrors, ...show.pageErrors],
  };
}

/** Everything that is said in the show and in its tutorial. */
async function writeLines(options: RecordOptions): Promise<Outcome> {
  const page = await openShow(options, showUrl(options));
  const { pageErrors } = page;
  try {
    const lines = await page.lines();
    await mkdir(dirname(resolve(options.out)), { recursive: true });
    await Bun.write(options.out, JSON.stringify(lines, null, 2));
    console.error(`${options.out}: ${lines.length} lines`);
  } finally {
    await page.close();
  }
  return { failure: undefined, pageErrors };
}

async function joinAgain(options: RecordOptions): Promise<void> {
  if (!options.tutorial) return joinParts(options);
  await joinParts(wholeFilm(options));
  await writeTexts(options.out);
}

async function run(options: RecordOptions): Promise<Outcome> {
  if (options.mode === 'join') {
    await joinAgain(options);
    return { failure: undefined, pageErrors: [] };
  }
  if (options.mode === 'script') return writeLines(options);
  if (options.tutorial) return recordTutorial(options);

  const outcome = await film(options, intoActs(options));
  const whole = !options.acts && !options.range;
  if (whole && !outcome.failure) await joinParts(options);
  return outcome;
}

async function main(): Promise<void> {
  const options = readOptions(process.argv.slice(2));
  const { failure, pageErrors } = await run(options);
  if (failure) {
    console.error(
      `the show failed at "${failure.step ?? 'no step'}": ${failure.error}`
    );
  }
  for (const error of pageErrors) console.error(`page error: ${error}`);
  if (failure || pageErrors.length > 0) process.exit(1);
}

if (import.meta.main) await main();
