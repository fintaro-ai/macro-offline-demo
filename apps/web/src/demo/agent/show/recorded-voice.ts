/**
 * A show's own voice: every line recorded once per language, all of them in
 * one sound file (`voices/<show>.<language>.mp3`) beside a sheet that says
 * where each line is and how loud it gets. Played on this page, from this
 * page's files; a line whose words changed since is not in it any more.
 */
import { ResultAsync } from 'neverthrow';
import { detach } from '../../runtime/timing';
import type { VoiceTrack } from './core/speech';

export type VoiceSheet = {
  /** The loudness values of a line are this far apart. */
  stepMs: number;
  lines: Readonly<
    Record<
      string,
      { text: string; at: number; ms: number; levels: readonly number[] }
    >
  >;
};

export type RecordedVoice = {
  tracks: Readonly<Record<string, VoiceTrack>>;
  /** Whether the line is recorded, and as it is written now. */
  has: (id: string, text: string) => boolean;
  /** Plays a line from `fromMs` on; true once it was heard to its end. */
  play: (id: string, fromMs: number) => Promise<boolean>;
  stop: () => void;
  /** Stops and gives the sound output back. */
  close: () => void;
};

const SHEETS = import.meta.glob<VoiceSheet>('./voices/*.json', {
  import: 'default',
});
const SOUNDS = import.meta.glob<string>('./voices/*.mp3', {
  import: 'default',
  query: '?url',
  eager: true,
});

/** A sound that has not ended this long after it should have is stuck. */
const STUCK_MS = 1500;

export function voiceTracks({
  stepMs,
  lines,
}: VoiceSheet): Record<string, VoiceTrack> {
  return Object.fromEntries(
    Object.entries(lines).map(([id, { ms, levels }]) => [
      id,
      { ms, levels, stepMs },
    ])
  );
}

function createRecordedVoice(sheet: VoiceSheet, url: string): RecordedVoice {
  let output: AudioContext | undefined;
  let sound: ResultAsync<AudioBuffer, unknown> | undefined;
  let stopLine: (() => void) | undefined;

  const read = (context: AudioContext) =>
    ResultAsync.fromPromise(
      (async () => {
        const file = await fetch(url);
        return context.decodeAudioData(await file.arrayBuffer());
      })(),
      (error) => error
    );

  const stop = () => stopLine?.();

  return {
    tracks: voiceTracks(sheet),
    has: (id, text) => sheet.lines[id]?.text === text,
    stop,
    async play(id, fromMs) {
      stop();
      const line = sheet.lines[id];
      if (!line) return false;
      let stopped = false;
      stopLine = () => {
        stopped = true;
      };
      // Before anything is awaited: browsers let a page sound only from the
      // press that asked for it.
      output ??= new AudioContext();
      const context = output;
      detach(context.resume(), 'the show voice');
      sound ??= read(context);
      const buffer = await sound;
      if (stopped || buffer.isErr()) return false;
      const leftMs = Math.max(line.ms - fromMs, 0);
      const node = context.createBufferSource();
      node.buffer = buffer.value;
      node.connect(context.destination);
      return new Promise((resolve) => {
        const end = (heard: boolean) => {
          clearTimeout(timer);
          node.onended = null;
          stopLine = undefined;
          resolve(heard);
        };
        const timer = setTimeout(() => end(false), leftMs + STUCK_MS);
        stopLine = () => {
          node.stop();
          end(false);
        };
        node.onended = () => end(true);
        node.start(0, (line.at + fromMs) / 1000, leftMs / 1000);
      });
    },
    close() {
      stop();
      if (output) detach(output.close(), 'the show voice');
      output = undefined;
      sound = undefined;
    },
  };
}

/** The voice of `<show>.<language>`, if it was recorded. */
export async function loadRecordedVoice(
  name: string
): Promise<RecordedVoice | undefined> {
  const sheet = SHEETS[`./voices/${name}.json`];
  const url = SOUNDS[`./voices/${name}.mp3`];
  if (!sheet || !url) return undefined;
  return createRecordedVoice(await sheet(), url);
}
