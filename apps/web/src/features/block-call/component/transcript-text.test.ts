import { describe, expect, it } from 'vitest';
import { transcriptText } from './transcript-text';

describe('transcriptText', () => {
  it('writes speaker, time and text on one line each', () => {
    expect(
      transcriptText([
        { speaker: 'Person A', seconds: 0, content: 'Good morning. ' },
        { speaker: 'Person B', seconds: 72.4, content: 'Hello!' },
      ])
    ).toBe('Person A (0:00): Good morning.\nPerson B (1:12): Hello!');
  });

  it('leaves the time out where a segment has none', () => {
    expect(
      transcriptText([{ speaker: 'Person A', seconds: null, content: 'Yes.' }])
    ).toBe('Person A: Yes.');
  });
});
