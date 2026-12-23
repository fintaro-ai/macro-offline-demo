/** What the recorder is asked for on the command line. */
import { parseArgs } from 'node:util';

export type RecordOptions = {
  url: string;
  show: string;
  locale: 'de' | 'en';
  out: string;
  fps: number;
  size: { width: number; height: number };
  scale: number;
  /** Unix milliseconds. */
  startDate: number;
  startSelector: string;
  /** A JSON file with the recorded voice's times. */
  voice: string | undefined;
  /** Undefined for the whole show. */
  acts: string[] | undefined;
  /** A test range in seconds of the show; undefined to film whole acts. */
  range: { from: number; to: number } | undefined;
  params: [string, string][];
  resume: boolean;
  mode: 'film' | 'join' | 'script';
  /** Everything a tutorial needs: `out` is a folder, but for a script. */
  tutorial: boolean;
};

/** The morning the example day begins. */
export const START_DATE = '2026-12-17T09:05:00+01:00';

/** Where `demo/README.md`, "Run it", serves the static build. */
export const SERVED_URL = 'http://localhost:4173/macro-offline-demo/';

const DEFAULTS = {
  url: SERVED_URL,
  locale: 'de',
  fps: '30',
  size: '1280x720',
  scale: '1.5',
  'start-date': START_DATE,
  'start-on': '[data-demo-show-layer]',
};

/** Below this the show itself holds its movements back (`LONGEST_FRAME_MS`). */
const FEWEST_FPS = 12;
const MOST_FPS = 120;

function numberIn(
  name: string,
  value: string,
  least: number,
  most: number
): number {
  const number = Number(value);
  if (!(number >= least && number <= most)) {
    throw new Error(`--${name} must be from ${least} to ${most}, not ${value}`);
  }
  return number;
}

function sizeOf(value: string, scale: number): RecordOptions['size'] {
  const [, width, height] = /^(\d+)x(\d+)$/.exec(value) ?? [];
  const size = { width: Number(width), height: Number(height) };
  // The film's format has no odd sizes.
  const fits = [size.width, size.height].every(
    (side) => side > 0 && (side * scale) % 2 === 0
  );
  if (!fits) {
    throw new Error(`--size=${value} at --scale=${scale} is no even size`);
  }
  return size;
}

function paramOf(text: string): [string, string] {
  const [name = '', ...value] = text.split('=');
  return [name, value.join('=')];
}

export function readOptions(args: string[]): RecordOptions {
  const { values } = parseArgs({
    args,
    options: {
      url: { type: 'string', default: DEFAULTS.url },
      show: { type: 'string' },
      locale: { type: 'string', default: DEFAULTS.locale },
      out: { type: 'string' },
      fps: { type: 'string', default: DEFAULTS.fps },
      size: { type: 'string', default: DEFAULTS.size },
      scale: { type: 'string', default: DEFAULTS.scale },
      'start-date': { type: 'string', default: DEFAULTS['start-date'] },
      'start-on': { type: 'string', default: DEFAULTS['start-on'] },
      voice: { type: 'string' },
      acts: { type: 'string', default: 'all' },
      from: { type: 'string' },
      to: { type: 'string' },
      param: { type: 'string', multiple: true, default: [] },
      resume: { type: 'boolean', default: false },
      join: { type: 'boolean', default: false },
      'script-only': { type: 'boolean', default: false },
      tutorial: { type: 'boolean', default: false },
    },
  });

  const { show, out, locale, tutorial } = values;
  if (!show) throw new Error('--show=<chapter id> is missing');
  if (!out) throw new Error('--out=<file> is missing');
  if (locale !== 'de' && locale !== 'en') {
    throw new Error(`--locale must be de or en, not ${locale}`);
  }
  const startDate = Date.parse(values['start-date']);
  if (Number.isNaN(startDate)) {
    throw new Error(`--start-date=${values['start-date']} is no date`);
  }
  const scale = numberIn('scale', values.scale, 0.5, 4);
  const { from, to } = values;
  const ranged = from !== undefined || to !== undefined;
  if (ranged && (values.acts !== 'all' || values.resume)) {
    throw new Error('--from and --to do not go with --acts or --resume');
  }
  if (tutorial && ranged) {
    throw new Error('--from and --to do not go with --tutorial');
  }

  const modeOf = (): RecordOptions['mode'] => {
    if (values.join) return 'join';
    return values['script-only'] ? 'script' : 'film';
  };
  const mode = modeOf();
  const isFilm = out.endsWith('.mp4');
  if (tutorial && isFilm) {
    throw new Error(`--tutorial fills a folder, and --out=${out} is a film`);
  }
  if (!tutorial && mode !== 'script' && !isFilm) {
    throw new Error(`--out=${out} must end in .mp4: it is a film`);
  }

  return {
    url: values.url,
    show,
    locale,
    out,
    fps: numberIn('fps', values.fps, FEWEST_FPS, MOST_FPS),
    size: sizeOf(values.size, scale),
    scale,
    startDate,
    startSelector: values['start-on'],
    voice: values.voice,
    acts: values.acts === 'all' ? undefined : values.acts.split(','),
    range: ranged
      ? { from: Number(from ?? 0), to: Number(to ?? Number.POSITIVE_INFINITY) }
      : undefined,
    params: values.param.map(paramOf),
    resume: values.resume,
    mode,
    tutorial,
  };
}

type ShowPage = Pick<RecordOptions, 'url' | 'show' | 'locale' | 'params'>;

/** The page that plays the show by itself, as a film. */
export function showUrl(options: ShowPage): string {
  return showPageUrl({
    ...options,
    params: [['demo-film', ''], ...options.params],
  });
}

/** … and the page that plays the clips of its tutorial, one after the other. */
export function clipsUrl(options: ShowPage): string {
  return showUrl({
    ...options,
    params: [['demo-tour-mode', 'lernen'], ...options.params],
  });
}

/** The page that plays the show by itself, in the Kira world. */
export function showPageUrl(options: ShowPage): string {
  const url = new URL(options.url);
  const params: [string, string][] = [
    ['demo-tools', ''],
    ['demo-shell', ''],
    ['demo-brand', 'kira'],
    ['demo-start', 'signed-in'],
    ['demo-locale', options.locale],
    ['demo-theme', 'light'],
    ['workspace-shell', 'off'],
    ['demo-reset', ''],
    ['demo-tour', options.show],
    ...options.params,
  ];
  for (const [name, value] of params) url.searchParams.set(name, value);
  return url.href.replace(/=(?=&|#|$)/g, '');
}
