import { describe, expect, it } from 'vitest';
import {
  barPurposesToWrite,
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
  return { granted, textVersion, decidedAt: decidedAt.toISOString() };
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
      consentPrompt({ statistik: undefined, heatmaps: undefined }, NOW)
    ).toBe('all');
  });

  it('does not ask again within six months of a refusal', () => {
    expect(
      consentPrompt(
        { statistik: decision(false, 5), heatmaps: decision(false, 5) },
        NOW
      )
    ).toBe('none');
  });

  it('asks again when a refusal has no heatmaps answer for this text', () => {
    expect(
      consentPrompt({ statistik: decision(false, 1), heatmaps: undefined }, NOW)
    ).toBe('all');
  });

  it('asks again after six months of a refusal', () => {
    expect(
      consentPrompt({ statistik: decision(false, 6), heatmaps: undefined }, NOW)
    ).toBe('all');
  });

  it('confirms a yes after thirteen months', () => {
    expect(
      consentPrompt(
        { statistik: decision(true, 12), heatmaps: decision(true, 12) },
        NOW
      )
    ).toBe('none');
    expect(
      consentPrompt(
        { statistik: decision(true, 13), heatmaps: decision(true, 13) },
        NOW
      )
    ).toBe('confirm');
  });

  it('asks again for a new text version', () => {
    expect(
      consentPrompt(
        { statistik: decision(true, 1, 'old'), heatmaps: undefined },
        NOW
      )
    ).toBe('all');
  });

  it('asks again when a yes has no answer for heatmaps', () => {
    expect(
      consentPrompt({ statistik: decision(true, 1), heatmaps: undefined }, NOW)
    ).toBe('all');
  });

  it('asks again when the heatmaps proof is older than the statistics decision', () => {
    const stored = {
      statistik: decision(true, 1),
      heatmaps: decision(true, 2),
    };
    expect(consentPrompt(stored, NOW)).toBe('all');
    expect(barPurposesToWrite(stored, true, NOW)).toEqual(['heatmaps']);
  });

  it('does not ask again once both purposes are answered', () => {
    expect(
      consentPrompt(
        { statistik: decision(true, 1), heatmaps: decision(false, 1) },
        NOW
      )
    ).toBe('none');
  });

  it.each([
    ['.123100Z', '.123200Z', 'all'],
    ['.123Z', '.123000Z', 'none'],
    ['.123300Z', '.123200Z', 'none'],
  ])(
    'compares heatmaps %s to statistics %s and prompts %s',
    (heatmapsTime, statistikTime, prompt) => {
      const stored = {
        statistik: {
          ...decision(true, 0),
          decidedAt: `2026-11-25T19:00:00${statistikTime}`,
        },
        heatmaps: {
          ...decision(false, 0),
          decidedAt: `2026-11-25T19:00:00${heatmapsTime}`,
        },
      };
      expect(consentPrompt(stored, NOW)).toBe(prompt);
      expect(effectiveConsent(stored, NOW, true)).toEqual({
        statistik: true,
        heatmaps: false,
      });
    }
  );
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
