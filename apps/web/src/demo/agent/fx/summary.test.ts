import { describe, expect, it } from 'vitest';
import { summarizeRun, summaryHoldMs } from './summary';

const SCENES = ['Open routines', 'Pick a template', 'Create it', 'Run it'];

/** `count` steps of `scene`, each taking `ms`. */
function steps(scene: number, count: number, ms: number) {
  return Array.from({ length: count }, () => ({ scene, ms }));
}

describe('summarizeRun', () => {
  it('counts the whole run, not its last scene', () => {
    const summary = summarizeRun({
      scenes: SCENES,
      recaps: ['Routine created', 'Routine ran once'],
      outcomes: [
        ...steps(0, 6, 500),
        ...steps(1, 9, 400),
        ...steps(2, 12, 600),
        ...steps(3, 4, 650),
      ],
      clicks: 10,
    });

    expect(summary).toEqual({
      lines: ['Routine created', 'Routine ran once'],
      steps: 4,
      clicks: 10,
      seconds: 16,
    });
  });

  it('counts a scene once when it was played again', () => {
    const summary = summarizeRun({
      scenes: SCENES,
      recaps: [],
      outcomes: [
        ...steps(0, 3, 1000),
        ...steps(1, 2, 1000),
        ...steps(1, 4, 1000),
      ],
      clicks: 3,
    });

    expect(summary.steps).toBe(2);
    expect(summary.seconds).toBe(9);
  });

  it('leaves out scenes the visitor jumped over', () => {
    const summary = summarizeRun({
      scenes: SCENES,
      recaps: [],
      outcomes: [...steps(0, 2, 700), ...steps(3, 5, 700)],
      clicks: 2,
    });

    expect(summary.steps).toBe(2);
    expect(summary.lines).toEqual(['Open routines', 'Run it']);
  });

  it('lists what the chapters recapped, the newest four', () => {
    const summary = summarizeRun({
      scenes: SCENES,
      recaps: ['one', 'two', 'three', 'four', 'five'],
      outcomes: steps(0, 1, 100),
      clicks: 0,
    });

    expect(summary.lines).toEqual(['two', 'three', 'four', 'five']);
  });

  it('falls back to the scenes that played when nothing was recapped', () => {
    const summary = summarizeRun({
      scenes: SCENES,
      recaps: [],
      outcomes: SCENES.flatMap((_title, scene) => steps(scene, 2, 250)),
      clicks: 1,
    });

    expect(summary.lines).toEqual(SCENES);
    expect(summary.seconds).toBe(2);
  });

  it('sums an empty run up as nothing', () => {
    expect(
      summarizeRun({ scenes: SCENES, recaps: [], outcomes: [], clicks: -2 })
    ).toEqual({ lines: [], steps: 0, clicks: 0, seconds: 0 });
  });
});

describe('summaryHoldMs', () => {
  it('gives every line time to be read, up to ten seconds', () => {
    const held = (lines: number) =>
      summaryHoldMs({
        lines: Array.from({ length: lines }, () => 'line'),
        steps: 1,
        clicks: 1,
        seconds: 1,
      });

    expect(held(0)).toBe(4000);
    expect(held(2)).toBe(6400);
    expect(held(4)).toBe(8800);
    expect(held(9)).toBe(10_000);
  });
});
