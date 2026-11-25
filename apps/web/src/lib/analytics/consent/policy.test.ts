import { describe, expect, it } from 'vitest';
import {
  CONSENT_TEXT_VERSION,
  consentPrompt,
  effectiveConsent,
  parseConsentMode,
  type StoredDecision,
} from './policy';

const NOW = new Date('2026-12-01T12:00:00Z');

function decision(
  granted: boolean,
  monthsAgo: number,
  textVersion = CONSENT_TEXT_VERSION
): StoredDecision {
  const decidedAt = new Date(NOW);
  decidedAt.setMonth(decidedAt.getMonth() - monthsAgo);
  return { granted, textVersion, decidedAt };
}

describe('parseConsentMode', () => {
  it('is none unless it says required', () => {
    expect(parseConsentMode(undefined)).toBe('none');
    expect(parseConsentMode('none')).toBe('none');
    expect(parseConsentMode('nonsense')).toBe('none');
    expect(parseConsentMode('required')).toBe('required');
  });
});

describe('consentPrompt', () => {
  it('asks when nothing was decided', () => {
    expect(
      consentPrompt({ statistik: undefined, heatmaps: undefined }, NOW, true)
    ).toBe('all');
  });

  it('does not ask again within six months of a refusal', () => {
    expect(
      consentPrompt(
        { statistik: decision(false, 5), heatmaps: undefined },
        NOW,
        true
      )
    ).toBe('none');
  });

  it('asks again after six months of a refusal', () => {
    expect(
      consentPrompt(
        { statistik: decision(false, 6), heatmaps: undefined },
        NOW,
        true
      )
    ).toBe('all');
  });

  it('confirms a yes after thirteen months', () => {
    expect(
      consentPrompt(
        { statistik: decision(true, 12), heatmaps: decision(true, 12) },
        NOW,
        true
      )
    ).toBe('none');
    expect(
      consentPrompt(
        { statistik: decision(true, 13), heatmaps: decision(true, 13) },
        NOW,
        true
      )
    ).toBe('confirm');
  });

  it('asks again for a new text version', () => {
    expect(
      consentPrompt(
        { statistik: decision(true, 1, 'old'), heatmaps: undefined },
        NOW,
        true
      )
    ).toBe('all');
  });

  it('asks only for heatmaps after a statistics yes, when they are configured', () => {
    const stored = { statistik: decision(true, 0), heatmaps: undefined };
    expect(consentPrompt(stored, NOW, true)).toBe('heatmaps');
    expect(consentPrompt(stored, NOW, false)).toBe('none');
  });

  it('keeps a recent heatmaps refusal', () => {
    expect(
      consentPrompt(
        { statistik: decision(true, 1), heatmaps: decision(false, 1) },
        NOW,
        true
      )
    ).toBe('none');
  });
});

describe('effectiveConsent', () => {
  it('grants nothing without a yes', () => {
    expect(
      effectiveConsent({ statistik: undefined, heatmaps: undefined }, NOW, true)
    ).toEqual({ statistik: false, heatmaps: false });
    expect(
      effectiveConsent(
        { statistik: decision(false, 0), heatmaps: decision(true, 0) },
        NOW,
        true
      )
    ).toEqual({ statistik: false, heatmaps: false });
  });

  it('lets a yes lapse after thirteen months and on a new text version', () => {
    expect(
      effectiveConsent(
        { statistik: decision(true, 13), heatmaps: undefined },
        NOW,
        true
      ).statistik
    ).toBe(false);
    expect(
      effectiveConsent(
        { statistik: decision(true, 0, 'old'), heatmaps: undefined },
        NOW,
        true
      ).statistik
    ).toBe(false);
  });

  it('grants heatmaps only with statistics and when configured', () => {
    const stored = {
      statistik: decision(true, 0),
      heatmaps: decision(true, 0),
    };
    expect(effectiveConsent(stored, NOW, true)).toEqual({
      statistik: true,
      heatmaps: true,
    });
    expect(effectiveConsent(stored, NOW, false).heatmaps).toBe(false);
  });
});
