import { describe, expect, it } from 'vitest';
import { timelineOf } from './timeline';
import { clipName, clipsOf, filmsAmong, partsAmong, textsOf } from './tutorial';

const SCENES = ['ueberblick', 'one', 'two'];

describe('clipsOf', () => {
  it('takes the overview and every act', () => {
    expect(clipsOf(SCENES)).toEqual(SCENES);
  });

  it.each([
    ['a show without a tutorial', ['one', 'two']],
    ['a page that waits for the viewer’s try', ['ueberblick', 'one', 'one~du']],
    ['a page that waits for a choice', ['ueberblick', 'one', 'auswahl']],
  ])('refuses %s', (_, scenes) => {
    expect(() => clipsOf(scenes)).toThrow(/no clips/);
  });
});

describe('the folder', () => {
  it('numbers the acts and not the overview', () => {
    expect(SCENES.map((clip) => clipName(SCENES, clip))).toEqual([
      'ueberblick.mp4',
      '01-one.mp4',
      '02-two.mp4',
    ]);
  });

  it('lists its films in the order they are watched', () => {
    const names = [
      'film.mp4',
      'film.parts',
      'film.timeline.json',
      '02-two.mp4',
      '03-three.unfinished.mp4',
      'ueberblick.mp4',
      '01-one.mp4',
    ];
    expect(partsAmong(names)).toEqual(['01-one.mp4', '02-two.mp4']);
    expect(filmsAmong(names)).toEqual([
      'ueberblick.mp4',
      '01-one.mp4',
      '02-two.mp4',
      'film.mp4',
    ]);
  });
});

describe('textsOf', () => {
  it('gives every film’s lines with their start and end', () => {
    const timeline = timelineOf({
      format: { show: 'a-day', locale: 'de', fps: 25, width: 640, height: 360 },
      showFrame: 100,
      acts: Array<string>(50).fill('one'),
      moments: [
        { at: 4400, kind: 'line', id: 'one~kontext', text: 'Worum es geht.' },
        { at: 5200, kind: 'said', id: 'one~kontext' },
      ],
      outcome: { status: 'done' },
      pageErrors: [],
    });
    expect(textsOf([{ file: '01-one.mp4', timeline }])).toEqual({
      show: 'a-day',
      locale: 'de',
      films: [
        {
          file: '01-one.mp4',
          seconds: 2,
          lines: [
            {
              id: 'one~kontext',
              text: 'Worum es geht.',
              start: 0.4,
              end: 1.2,
            },
          ],
        },
      ],
    });
  });
});
