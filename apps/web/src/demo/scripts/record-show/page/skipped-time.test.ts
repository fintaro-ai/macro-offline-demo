import { describe, expect, it } from 'vitest';
import { SkippedTime } from './skipped-time';

describe('time a film leaves out', () => {
  it('counts nothing before it, all of it afterwards', () => {
    const skipped = new SkippedTime();
    skipped.add(1000, 40);
    skipped.add(1040, 40);
    expect(skipped.before(1000)).toBe(0);
    expect(skipped.before(5000)).toBe(80);
    expect(skipped.ms).toBe(80);
  });

  it('puts what happens in it at the moment it begins', () => {
    const skipped = new SkippedTime();
    skipped.add(1000, 40);
    skipped.add(1040, 40);
    const inTheFilm = (at: number) => at - skipped.before(at);
    expect(inTheFilm(1010)).toBe(1000);
    expect(inTheFilm(1070)).toBe(1000);
    expect(inTheFilm(1090)).toBe(1010);
  });

  it('leaves out more than one stretch', () => {
    const skipped = new SkippedTime();
    skipped.add(1000, 100);
    skipped.add(3000, 500);
    expect(skipped.before(2000)).toBe(100);
    expect(skipped.before(3500)).toBe(600);
  });
});
