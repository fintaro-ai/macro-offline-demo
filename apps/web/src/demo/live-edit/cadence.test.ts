/**
 * The typing pace: whatever the slips, the ticks type exactly the text; the
 * same seed gives the same run; pauses fall where a person pauses.
 */
import { describe, expect, it } from 'vitest';
import {
  atSpeed,
  createRng,
  DEFAULT_LIVE_SPEED,
  LIVE_SPEEDS,
  nearestLiveSpeed,
  planTyping,
  scriptMsOf,
  textOfTicks,
} from './cadence';

const SAMPLE =
  'Die Besprechung beginnt um neun Uhr. Wir klären zuerst die Prioritäten, danach die offenen Aufgaben.\nZum Schluss folgen die nächsten Schritte.';

describe('planTyping', () => {
  it('types exactly the text, with and without slips', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      for (const slips of [true, false]) {
        const ticks = planTyping(SAMPLE, { rng: createRng(seed), slips });
        expect(textOfTicks(ticks)).toBe(SAMPLE);
      }
    }
  });

  it('types text with emoji and umlauts whole', () => {
    const text = 'Größe 😀 prüfen';
    const ticks = planTyping(text, { rng: createRng(7) });
    expect(textOfTicks(ticks)).toBe(text);
    // An emoji is one key, never split into surrogate halves.
    for (const tick of ticks) {
      if (tick.insert) {
        expect(tick.insert).toBe(Array.from(tick.insert).join(''));
      }
    }
  });

  it('streams a text a line at a time, with no slips and never half an emoji', () => {
    const text = `<ul>\n  <li>${'x'.repeat(130)}</li>\n\n  <li>😀 ok</li>\n</ul>`;
    const ticks = planTyping(text, { rng: createRng('s'), pace: 'stream' });
    expect(textOfTicks(ticks)).toBe(text);
    expect(ticks.every((tick) => tick.insert && !tick.remove)).toBe(true);
    // Whole lines or pieces of a long one, far fewer events than keys.
    expect(ticks.length).toBeLessThan(Array.from(text).length / 4);
    for (const tick of ticks) {
      expect(Array.from(tick.insert ?? '').length).toBeLessThanOrEqual(48);
    }
    expect(scriptMsOf(ticks)).toBeLessThan(
      scriptMsOf(planTyping(text, { rng: createRng('s'), pace: 'brisk' }))
    );
  });

  it('plans nothing for an empty text', () => {
    expect(planTyping('', { rng: createRng(1) })).toEqual([]);
  });

  it('is the same run for the same seed and another for another', () => {
    const first = planTyping(SAMPLE, { rng: createRng('mara') });
    const again = planTyping(SAMPLE, { rng: createRng('mara') });
    const other = planTyping(SAMPLE, { rng: createRng('jonas') });
    expect(again).toEqual(first);
    expect(other).not.toEqual(first);
  });

  it('gives every tick a positive, finite wait', () => {
    const ticks = planTyping(SAMPLE, { rng: createRng(3) });
    for (const tick of ticks) {
      expect(tick.delayMs).toBeGreaterThan(0);
      expect(Number.isFinite(tick.delayMs)).toBe(true);
    }
  });

  it('takes wrong keys back only with slips on, and lets some happen', () => {
    const long = Array.from({ length: 30 }, () => SAMPLE).join(' ');
    const quiet = planTyping(long, { rng: createRng(5), slips: false });
    const slipping = planTyping(long, { rng: createRng(5) });
    expect(quiet.some((tick) => tick.remove)).toBe(false);
    expect(slipping.some((tick) => tick.remove)).toBe(true);
  });

  it('never removes more than was typed', () => {
    const long = Array.from({ length: 20 }, () => SAMPLE).join(' ');
    let length = 0;
    for (const tick of planTyping(long, { rng: createRng(11) })) {
      length -= tick.remove ?? 0;
      expect(length).toBeGreaterThanOrEqual(0);
      length += tick.insert?.length ?? 0;
    }
  });

  it('pauses longer after a sentence than inside a word', () => {
    const ticks = planTyping('Eins zwei drei. Vier fuenf sechs', {
      rng: createRng(2),
      slips: false,
    });
    const afterDot = ticks.findIndex((tick) => tick.insert === '.');
    const next = ticks[afterDot + 1];
    const inside = ticks.slice(1, afterDot - 1);
    const insideAverage =
      inside.reduce((total, tick) => total + tick.delayMs, 0) / inside.length;
    expect(next?.delayMs).toBeGreaterThan(insideAverage * 2);
  });

  it('comes in bursts: some keys are much faster than the calm gap', () => {
    const ticks = planTyping(SAMPLE, { rng: createRng(4), slips: false });
    const delays = ticks.map((tick) => tick.delayMs);
    expect(Math.min(...delays)).toBeLessThan(50);
    expect(Math.max(...delays)).toBeGreaterThan(250);
  });

  it('is quicker brisk than calm', () => {
    const calm = scriptMsOf(
      planTyping(SAMPLE, { rng: createRng(9), pace: 'calm', slips: false })
    );
    const brisk = scriptMsOf(
      planTyping(SAMPLE, { rng: createRng(9), pace: 'brisk', slips: false })
    );
    expect(brisk).toBeLessThan(calm);
  });
});

describe('createRng', () => {
  it('stays in [0, 1) and repeats for one seed', () => {
    const rng = createRng('x');
    const again = createRng('x');
    for (let index = 0; index < 200; index += 1) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      expect(again()).toBe(value);
    }
  });
});

describe('speed', () => {
  it('divides waits by the speed and never by nothing', () => {
    expect(atSpeed(1000, 2)).toBe(500);
    expect(atSpeed(1000, 0.5)).toBe(2000);
    expect(Number.isFinite(atSpeed(1000, 0))).toBe(true);
  });

  it('maps the live agent steps onto the three speeds', () => {
    expect(LIVE_SPEEDS).toEqual([0.5, 1, 2]);
    expect(nearestLiveSpeed(0.5)).toBe(0.5);
    expect(nearestLiveSpeed(1)).toBe(1);
    expect(nearestLiveSpeed(1.5)).toBe(2);
    expect(nearestLiveSpeed(2.5)).toBe(2);
    expect(nearestLiveSpeed(Number.NaN)).toBe(DEFAULT_LIVE_SPEED);
  });
});
