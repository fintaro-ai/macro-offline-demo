import { describe, expect, it } from 'vitest';
import { AGENT_CHAPTERS } from '../scripts';
import { linesOf } from './built-show';
import { isShowChapter } from './chapter';
import { type VoiceSheet, voiceTracks } from './recorded-voice';

const SHEETS = Object.entries(
  import.meta.glob<VoiceSheet>('./voices/*.json', {
    import: 'default',
    eager: true,
  })
);
const SHOWS = AGENT_CHAPTERS.filter(isShowChapter).map(({ show }) => show);

describe('recorded voices', () => {
  // A changed line is silent until it is recorded again.
  it.each(SHEETS)('%s says what its show says now', (file, { lines }) => {
    const [, showId, language] = /([^/]+)\.(de|en)\.json$/.exec(file) ?? [];
    const show = SHOWS.find(({ id }) => id === showId);
    expect(show).toBeDefined();
    const said = linesOf(show!, language === 'en' ? 'en' : 'de');
    const recorded = Object.entries(lines).map(([id, { text }]) => ({
      id,
      text,
    }));
    expect(recorded).toEqual(said);
  });

  it.each(SHOWS)(
    '$id has every line to record once, in both languages',
    (show) => {
      const ids = linesOf(show, 'de').map(({ id }) => id);
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      expect(linesOf(show, 'en').map(({ id }) => id)).toEqual(ids);
    }
  );

  it.each(SHEETS)('%s keeps its lines apart', (_, { lines }) => {
    let end = 0;
    for (const { at, ms } of Object.values(lines)) {
      expect(at).toBeGreaterThan(end);
      end = at + ms;
    }
  });

  it('gives the figure each line’s length and loudness', () => {
    const sheet: VoiceSheet = {
      stepMs: 40,
      lines: { 'a.1': { text: 'Eins', at: 160, ms: 80, levels: [0.4, 1] } },
    };
    expect(voiceTracks(sheet)).toEqual({
      'a.1': { ms: 80, levels: [0.4, 1], stepMs: 40 },
    });
  });
});
