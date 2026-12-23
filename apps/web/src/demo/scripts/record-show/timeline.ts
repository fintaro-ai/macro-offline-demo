/**
 * What happened when in a film, for mixing its sound: written beside every
 * part and beside the whole film. Pure.
 */
import type { ShowMoment } from '../../agent/show/state';
import type { FilmFailure } from './page/install';

export type FilmFormat = {
  show: string;
  locale: string;
  fps: number;
  /** In pixels of the film. */
  width: number;
  height: number;
};

export type FilmAct = {
  id: string;
  firstFrame: number;
  lastFrame: number;
  seconds: number;
};

/** Frames and seconds count from the first frame. */
export type FilmMoment = {
  kind: ShowMoment['kind'];
  id: string;
  /** The first frame that shows it. */
  frame: number;
  seconds: number;
};

export type SpokenLine = {
  text: string;
  /** The first frame it is said on. */
  frame: number;
  seconds: number;
  endSeconds: number;
};

export type FilmTimeline = FilmFormat & {
  frames: number;
  seconds: number;
  /** Where the first frame lies in the whole show, if all of it were filmed. */
  showFrame: number;
  acts: FilmAct[];
  /** By line id, in the order they are said. */
  lines: Record<string, SpokenLine>;
  moments: FilmMoment[];
  outcome: { status: 'done' | 'failed'; failure?: FilmFailure };
  pageErrors: string[];
};

/** The frames of one part, as they were filmed. */
export type FilmedFrames = {
  format: FilmFormat;
  /** The part's first frame, counted from the show's start. */
  showFrame: number;
  /** The act on stage in each of its frames. */
  acts: readonly string[];
  /** Everything that happened in the show, in ms after its start. */
  moments: readonly ShowMoment[];
  outcome: FilmTimeline['outcome'];
  pageErrors: readonly string[];
};

/** Seconds are for people and mixers: a tenth of a millisecond is enough. */
function rounded(seconds: number): number {
  return Math.round(seconds * 10_000) / 10_000;
}

/** Times that are a whole number of frames stay on their frame. */
const FRAME_TOLERANCE = 1e-6;

function frameOf(ms: number, fps: number): number {
  return Math.max(Math.ceil((ms * fps) / 1000 - FRAME_TOLERANCE), 0);
}

function actsOf(ids: readonly string[], fps: number): FilmAct[] {
  const acts: FilmAct[] = [];
  for (const [frame, id] of ids.entries()) {
    const last = acts.at(-1);
    if (last?.id === id) last.lastFrame = frame;
    else {
      acts.push({
        id,
        firstFrame: frame,
        lastFrame: frame,
        seconds: rounded(frame / fps),
      });
    }
  }
  return acts;
}

type PlacedMoment = ShowMoment & Pick<FilmMoment, 'frame' | 'seconds'>;

/** Every line from its first word to its last, or to where it is cut off. */
function linesOf(
  moments: readonly PlacedMoment[],
  filmSeconds: number
): FilmTimeline['lines'] {
  const edges = moments.filter(
    ({ kind }) => kind === 'line' || kind === 'said'
  );
  return Object.fromEntries(
    edges.flatMap((edge, at) => {
      if (edge.kind !== 'line') return [];
      const { id, text, frame, seconds } = edge;
      const endSeconds = edges[at + 1]?.seconds ?? filmSeconds;
      return [[id, { text, frame, seconds, endSeconds }]];
    })
  );
}

export function timelineOf(filmed: FilmedFrames): FilmTimeline {
  const { format, showFrame, acts } = filmed;
  const { fps } = format;
  const filmSeconds = rounded(acts.length / fps);
  const placed = filmed.moments.flatMap((moment): PlacedMoment[] => {
    const frame = frameOf(moment.at, fps) - showFrame;
    if (frame < 0 || frame >= acts.length) return [];
    const seconds = Math.max(rounded(moment.at / 1000 - showFrame / fps), 0);
    return [{ ...moment, frame, seconds }];
  });
  return {
    ...format,
    frames: acts.length,
    seconds: filmSeconds,
    showFrame,
    acts: actsOf(acts, fps),
    lines: linesOf(placed, filmSeconds),
    moments: placed.map(({ kind, id, frame, seconds }) => ({
      kind,
      id,
      frame,
      seconds,
    })),
    outcome: filmed.outcome,
    pageErrors: [...filmed.pageErrors],
  };
}

/** What keeps two parts out of one film; undefined when they belong together. */
export function differenceOf(
  one: FilmFormat,
  other: FilmFormat
): string | undefined {
  const keys = ['show', 'locale', 'fps', 'width', 'height'] as const;
  const key = keys.find((name) => one[name] !== other[name]);
  return key && `${key} ${one[key]} and ${other[key]}`;
}

/** Whether `next` begins on the frame after `part`: no act is missing between. */
export function followsOn(part: FilmTimeline, next: FilmTimeline): boolean {
  return next.showFrame === part.showFrame + part.frames;
}

/** The timeline of the film that plays `parts` one after the other. */
export function joinTimelines(
  parts: readonly [FilmTimeline, ...FilmTimeline[]]
): FilmTimeline {
  const [first] = parts;
  const { fps } = first;
  let start = 0;
  const moved = parts.map((part) => {
    const by = start;
    start += part.frames;
    const seconds = (value: number) => rounded(value + by / fps);
    return {
      acts: part.acts.map((act) => ({
        ...act,
        firstFrame: act.firstFrame + by,
        lastFrame: act.lastFrame + by,
        seconds: seconds(act.seconds),
      })),
      moments: part.moments.map((moment) => ({
        ...moment,
        frame: moment.frame + by,
        seconds: seconds(moment.seconds),
      })),
      lines: Object.entries(part.lines).map(([id, line]) => [
        id,
        {
          ...line,
          frame: line.frame + by,
          seconds: seconds(line.seconds),
          endSeconds: seconds(line.endSeconds),
        },
      ]),
    };
  });

  const failed = parts.find((part) => part.outcome.status === 'failed');
  return {
    ...first,
    frames: start,
    seconds: rounded(start / fps),
    acts: moved.flatMap((part) => part.acts),
    lines: Object.fromEntries(moved.flatMap((part) => part.lines)),
    moments: moved.flatMap((part) => part.moments),
    outcome: (failed ?? first).outcome,
    // Every part knows the errors before it, too.
    pageErrors: [...new Set(parts.flatMap((part) => part.pageErrors))],
  };
}
