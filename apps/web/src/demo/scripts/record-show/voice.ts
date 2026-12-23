/** The recorded voice's times, as the page takes them. Pure. */
import type { VoiceTrack } from '../../agent/show/core/speech';
import type { VoiceSheet } from '../../agent/show/recorded-voice';

export type VoiceTracks = Record<string, VoiceTrack>;

function isSheet(file: VoiceSheet | VoiceTracks): file is VoiceSheet {
  return typeof file.stepMs === 'number';
}

/** From the sheet `pack-show-voice.ts` writes, or from tracks by line id. */
export function tracksOf(file: VoiceSheet | VoiceTracks): VoiceTracks {
  if (!isSheet(file)) return file;
  const { stepMs, lines } = file;
  return Object.fromEntries(
    Object.entries(lines).map(([id, { ms, levels }]) => [
      id,
      { ms, levels, stepMs },
    ])
  );
}
