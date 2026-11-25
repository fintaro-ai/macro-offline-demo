import { describe, expect, it } from 'vitest';
import { dialogDecisions, settingsDecision, signupDecision } from './decisions';

const summary = (list: ReturnType<typeof dialogDecisions>) =>
  list.map((d) => [d.purpose, d.granted, d.source]);

describe('dialogDecisions', () => {
  it('records one refusal when declining', () => {
    expect(
      summary(
        dialogDecisions('all', false, { statistik: true, heatmaps: true }, true)
      )
    ).toEqual([['statistik', false, 'dialog']]);
  });

  it('records the statistics yes and the heatmaps answer when accepting', () => {
    expect(
      summary(
        dialogDecisions('all', true, { statistik: true, heatmaps: false }, true)
      )
    ).toEqual([
      ['statistik', true, 'dialog'],
      ['heatmaps', false, 'dialog'],
    ]);
  });

  it('skips heatmaps where they are not configured', () => {
    expect(
      summary(
        dialogDecisions(
          'confirm',
          true,
          { statistik: true, heatmaps: true },
          false
        )
      )
    ).toEqual([['statistik', true, 'dialog']]);
  });

  it('asks only about heatmaps after a registration yes', () => {
    expect(
      summary(
        dialogDecisions(
          'heatmaps',
          true,
          { statistik: true, heatmaps: true },
          true
        )
      )
    ).toEqual([['heatmaps', true, 'dialog']]);
    expect(
      summary(
        dialogDecisions(
          'heatmaps',
          false,
          { statistik: true, heatmaps: true },
          true
        )
      )
    ).toEqual([['heatmaps', false, 'dialog']]);
  });
});

describe('proof fields', () => {
  it('carry the text version, app version, client and source', () => {
    const d = settingsDecision('statistik', false);
    expect(d).toMatchObject({
      purpose: 'statistik',
      granted: false,
      source: 'einstellungen',
      client: 'web',
    });
    expect(d.textVersion).toBeTruthy();
    expect(d.appVersion).toBeTruthy();
  });

  it('marks the sign-up checkbox as registration', () => {
    expect(signupDecision()).toMatchObject({
      purpose: 'statistik',
      granted: true,
      source: 'registrierung',
    });
  });
});
