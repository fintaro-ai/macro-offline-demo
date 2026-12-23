/** What `--tutorial` fills its folder with: names, order and texts. Pure. */
import {
  CHOICE_ID,
  OVERVIEW_ID,
  OWN_TRY,
} from '../../agent/show/practice/scene-ids';
import type { FilmTimeline } from './timeline';

/** The whole show, beside the clips of its acts. */
export const WHOLE_FILM = 'film.mp4';
export const TEXTS_FILE = 'texte.json';

type Film = { file: string; timeline: FilmTimeline };

export type TextLine = { id: string; text: string; start: number; end: number };

/** What is said in each film of the folder, and when, in seconds. */
export type TutorialTexts = Pick<FilmTimeline, 'show' | 'locale'> & {
  films: { file: string; seconds: number; lines: TextLine[] }[];
};

const PART = /^\d+-.*(?<!\.unfinished)\.mp4$/;

/** A film's name by its place, from 1, so a folder lists them in order. */
export function partName(at: number, id: string): string {
  return `${`${at}`.padStart(2, '0')}-${id}.mp4`;
}

/** The numbered films among a folder's files, in order. */
export function partsAmong(names: readonly string[]): string[] {
  return names.filter((name) => PART.test(name)).sort();
}

/** The overview is of all acts and has no number. */
export function clipName(clips: readonly string[], clip: string): string {
  if (clip === OVERVIEW_ID) return `${clip}.mp4`;
  return partName(clips.indexOf(clip), clip);
}

/** A tutorial's films among a folder's files: overview, acts, whole show. */
export function filmsAmong(names: readonly string[]): string[] {
  const films = [`${OVERVIEW_ID}.mp4`, ...partsAmong(names), WHOLE_FILM];
  return films.filter((film) => names.includes(film));
}

/**
 * The clips a page plays, by its scenes. A page that would wait for a viewer
 * instead is refused: nobody is there.
 */
export function clipsOf(scenes: readonly string[]): string[] {
  const waits = scenes.some((id) => id === CHOICE_ID || id.endsWith(OWN_TRY));
  if (scenes[0] !== OVERVIEW_ID || waits) {
    throw new Error(
      'no clips to film: the show has no tutorial, or the build is older than its clips'
    );
  }
  return [...scenes];
}

export function textsOf(films: readonly [Film, ...Film[]]): TutorialTexts {
  const [{ timeline }] = films;
  return {
    show: timeline.show,
    locale: timeline.locale,
    films: films.map(({ file, timeline: { seconds, lines } }) => ({
      file,
      seconds,
      lines: Object.entries(lines).map(([id, line]) => ({
        id,
        text: line.text,
        start: line.seconds,
        end: line.endSeconds,
      })),
    })),
  };
}
