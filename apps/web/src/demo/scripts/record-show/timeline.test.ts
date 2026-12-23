import { describe, expect, it } from 'vitest';
import { differenceOf, followsOn, joinTimelines, timelineOf } from './timeline';

const FORMAT = {
  show: 'a-day',
  locale: 'de',
  fps: 25,
  width: 1920,
  height: 1080,
};

const FIRST = timelineOf({
  format: FORMAT,
  showFrame: 0,
  acts: ['one', 'one', 'one'],
  moments: [
    { at: 0, kind: 'line', id: 'one.1', text: 'One.' },
    { at: 41, kind: 'closer', id: 'one' },
    { at: 80, kind: 'said', id: 'one.1' },
    { at: 200, kind: 'line', id: 'two.1', text: 'Two.' },
  ],
  outcome: { status: 'done' },
  pageErrors: [],
});

describe('timelineOf', () => {
  it('counts frames and seconds from the part’s first frame', () => {
    const part = timelineOf({
      format: FORMAT,
      showFrame: 100,
      acts: ['two', 'two', 'two', 'three'],
      moments: [
        { at: 3000, kind: 'line', id: 'one.1', text: 'One.' },
        { at: 3990, kind: 'leave', id: 'two' },
        { at: 4041, kind: 'line', id: 'two.1', text: 'Two.' },
        { at: 9000, kind: 'line', id: 'three.1', text: 'Three.' },
      ],
      outcome: { status: 'done' },
      pageErrors: [],
    });
    expect(part.frames).toBe(4);
    expect(part.seconds).toBe(0.16);
    expect(part.acts).toEqual([
      { id: 'two', firstFrame: 0, lastFrame: 2, seconds: 0 },
      { id: 'three', firstFrame: 3, lastFrame: 3, seconds: 0.12 },
    ]);
    // What happened just before the first frame is seen on it.
    expect(part.moments).toEqual([
      { kind: 'leave', id: 'two', frame: 0, seconds: 0 },
      { kind: 'line', id: 'two.1', frame: 2, seconds: 0.041 },
    ]);
    // Nothing ends the line before the film does.
    expect(part.lines).toEqual({
      'two.1': { text: 'Two.', frame: 2, seconds: 0.041, endSeconds: 0.16 },
    });
  });

  it('ends a line with its last word, or where the next one begins', () => {
    const { lines } = timelineOf({
      format: FORMAT,
      showFrame: 0,
      acts: Array<string>(50).fill('one'),
      moments: [
        { at: 400, kind: 'line', id: 'one.1', text: 'One.' },
        { at: 600, kind: 'press', id: '' },
        { at: 1000, kind: 'said', id: 'one.1' },
        { at: 1200, kind: 'line', id: 'one.2', text: 'Two.' },
        { at: 1500, kind: 'line', id: 'one.3', text: 'Three.' },
        { at: 1800, kind: 'said', id: 'one.3' },
      ],
      outcome: { status: 'done' },
      pageErrors: [],
    });
    const times = Object.values(lines).map(({ seconds, endSeconds }) => [
      seconds,
      endSeconds,
    ]);
    expect(times).toEqual([
      [0.4, 1],
      [1.2, 1.5],
      [1.5, 1.8],
    ]);
  });

  it('puts a moment that falls on a frame on that frame', () => {
    const part = timelineOf({
      format: { ...FORMAT, fps: 30 },
      showFrame: 0,
      acts: Array<string>(40).fill('one'),
      moments: [{ at: (1000 / 30) * 31, kind: 'cut', id: 'one' }],
      outcome: { status: 'done' },
      pageErrors: [],
    });
    expect(part.moments[0]?.frame).toBe(31);
  });
});

describe('followsOn', () => {
  it('tells when an act is missing between two parts', () => {
    expect(followsOn(FIRST, { ...FIRST, showFrame: 3 })).toBe(true);
    expect(followsOn(FIRST, { ...FIRST, showFrame: 40 })).toBe(false);
  });
});

describe('joinTimelines', () => {
  it('moves every part behind the ones before it', () => {
    const second = timelineOf({
      format: FORMAT,
      showFrame: 3,
      acts: ['two', 'two'],
      moments: [
        { at: 160, kind: 'line', id: 'two.1', text: 'Two.' },
        { at: 190, kind: 'said', id: 'two.1' },
      ],
      outcome: { status: 'done' },
      pageErrors: ['Error: late'],
    });
    const film = joinTimelines([FIRST, second]);
    expect(film.frames).toBe(5);
    expect(film.seconds).toBe(0.2);
    expect(film.acts).toEqual([
      { id: 'one', firstFrame: 0, lastFrame: 2, seconds: 0 },
      { id: 'two', firstFrame: 3, lastFrame: 4, seconds: 0.12 },
    ]);
    expect(film.lines).toEqual({
      'one.1': { text: 'One.', frame: 0, seconds: 0, endSeconds: 0.08 },
      'two.1': { text: 'Two.', frame: 4, seconds: 0.16, endSeconds: 0.2 },
    });
    expect(film.pageErrors).toEqual(['Error: late']);
  });

  it('names what keeps two parts out of one film', () => {
    expect(differenceOf(FIRST, { ...FORMAT, fps: 30 })).toBe('fps 25 and 30');
    expect(differenceOf(FIRST, FORMAT)).toBeUndefined();
  });
});
