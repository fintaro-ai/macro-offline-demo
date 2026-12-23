/**
 * What `scripts/record-show.ts` uses to film a show: the recorded voice's
 * times go in before the show starts, and what happened when comes out for
 * the sound. Only on a page a script drives (`navigator.webdriver`).
 */
import type { VoiceTrack } from './core/speech';
import type { ScriptedLine } from './define';
import {
  mark,
  type ShowMoment,
  setVoiceTracks,
  showMoments,
  showState,
} from './state';

export type ShowRecordingApi = {
  /** Line id to its recorded length and loudness. */
  voice: (tracks: Readonly<Record<string, VoiceTrack>>) => void;
  moments: () => readonly ShowMoment[];
  /** All the show on this page and its tutorial say, once it has begun. */
  lines: () => readonly ScriptedLine[];
  /** The next screen opens out of sight: there is nothing to film. */
  unseen: () => boolean;
  /** Has `move` called with how far the story's day goes on, in milliseconds. */
  onLater: (move: (ms: number) => void) => void;
};

declare global {
  interface Window {
    __MACRO_SHOW__?: ShowRecordingApi;
  }
}

/**
 * A film's page: the figure is drawn at full quality however long a frame
 * takes, and the controls stay away.
 */
export const RECORDING =
  typeof location !== 'undefined' &&
  navigator.webdriver &&
  new URLSearchParams(location.search).has('demo-film');

let tellLines = (): readonly ScriptedLine[] => [];

/** The show that begins on a film's page says which lines it has. */
export function offerLines(lines: () => readonly ScriptedLine[]): void {
  if (RECORDING) tellLines = lines;
}

let moveDate = (_ms: number): void => undefined;

/** The story goes on some time later; on a visitor's page nothing changes. */
export function passTime(ms: number): void {
  if (RECORDING && ms > 0) moveDate(ms);
}

/** Offers the recording API; returns the function that takes it away. */
export function exposeRecordingApi(): () => void {
  if (!RECORDING) return () => undefined;
  const api: ShowRecordingApi = {
    voice: setVoiceTracks,
    moments: () => [...showMoments()],
    lines: () => tellLines(),
    unseen: () => showState.unseen,
    onLater: (move) => {
      moveDate = move;
    },
  };
  window.__MACRO_SHOW__ = api;
  // What the cursor does has a sound of its own in the film.
  const pressed = () => mark('press', '');
  const written = () => mark('key', '');
  document.addEventListener('pointerdown', pressed, true);
  document.addEventListener('input', written, true);
  return () => {
    document.removeEventListener('pointerdown', pressed, true);
    document.removeEventListener('input', written, true);
    if (window.__MACRO_SHOW__ === api) window.__MACRO_SHOW__ = undefined;
  };
}
