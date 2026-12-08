/**
 * The menu line's clock text and its tick.
 */
import { describe, expect, it } from 'vitest';
import { formatClock, untilNextMinute } from './clock';

describe('clock', () => {
  it('formats the day and the time in the given language and zone', () => {
    const noon = new Date('2026-12-08T13:05:00Z');
    const german = formatClock(noon, 'de-DE', 'Europe/Vienna');
    expect(german).toContain('14:05');
    expect(german).toContain('Di');
    const english = formatClock(noon, 'en-US', 'UTC');
    expect(english).toContain('Tue');
    expect(english).toContain('Dec');
  });

  it('waits for the next full minute, never less than a second', () => {
    expect(untilNextMinute(0)).toBe(60_000);
    expect(untilNextMinute(45_000)).toBe(15_000);
    expect(untilNextMinute(59_800)).toBe(1000);
  });
});
