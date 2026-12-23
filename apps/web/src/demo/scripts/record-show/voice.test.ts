import { describe, expect, it } from 'vitest';
import { tracksOf } from './voice';

describe('tracksOf', () => {
  it('reads the sheet of the packed voice', () => {
    const line = { text: 'Eins', at: 160, ms: 900, levels: [0, 0.5] };
    expect(tracksOf({ stepMs: 40, lines: { 'one.1': line } })).toEqual({
      'one.1': { ms: 900, levels: [0, 0.5], stepMs: 40 },
    });
  });

  it('takes tracks as they are', () => {
    const tracks = { 'one.1': { ms: 900 } };
    expect(tracksOf(tracks)).toEqual(tracks);
  });
});
