import { describe, expect, it } from 'vitest';
import { barDecisions, settingsDecision } from './decisions';

const summary = (list: ReturnType<typeof barDecisions>) =>
  list.map((d) => [d.purpose, d.granted, d.source]);

describe('barDecisions', () => {
  it('records a yes for both purposes when allowing', () => {
    expect(summary(barDecisions(true))).toEqual([
      ['statistik', true, 'leiste'],
      ['heatmaps', true, 'leiste'],
    ]);
  });

  it('records a refusal for both purposes when declining', () => {
    expect(summary(barDecisions(false))).toEqual([
      ['statistik', false, 'leiste'],
      ['heatmaps', false, 'leiste'],
    ]);
  });
});

describe('settingsDecision', () => {
  it('records the switch with source einstellungen', () => {
    const d = settingsDecision('widerspruch', true);
    expect([d.purpose, d.granted, d.source]).toEqual([
      'widerspruch',
      true,
      'einstellungen',
    ]);
  });
});
