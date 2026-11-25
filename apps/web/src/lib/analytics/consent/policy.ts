/**
 * When the app asks for analytics consent, and what the analytics layer may do
 * with the answer. Pure: no storage, no network.
 */

/** `required`: no analytics request before a yes. `none`: as before consent existed. */
export type AnalyticsConsentMode = 'required' | 'none';

/** What a person has agreed to; both off until they say yes. */
export interface AnalyticsConsent {
  statistik: boolean;
  heatmaps: boolean;
}

export const NO_CONSENT: AnalyticsConsent = {
  statistik: false,
  heatmaps: false,
};

/**
 * Version of the dialog and settings text. A new version asks everyone again.
 * Draft: the final wording comes from the privacy task.
 */
export const CONSENT_TEXT_VERSION = '2026-11-entwurf-1';

/** After a refusal, ask again no sooner than this. */
export const REASK_AFTER_REFUSAL_MONTHS = 6;
/** A yes is confirmed again after this long. */
export const CONFIRM_AFTER_MONTHS = 13;

export function parseConsentMode(value: unknown): AnalyticsConsentMode {
  return value === 'required' ? 'required' : 'none';
}

/** The latest stored decision for one purpose. */
export interface StoredDecision {
  granted: boolean;
  textVersion: string;
  decidedAt: Date;
}

export interface StoredConsent {
  statistik: StoredDecision | undefined;
  heatmaps: StoredDecision | undefined;
}

/**
 * - `none`: nothing to ask.
 * - `all`: ask for statistics (and heatmaps, when configured).
 * - `heatmaps`: statistics are already granted; ask only for heatmaps.
 * - `confirm`: a yes older than 13 months; ask for the same choices again.
 */
export type ConsentPrompt = 'none' | 'all' | 'heatmaps' | 'confirm';

function monthsBefore(now: Date, months: number): Date {
  const date = new Date(now);
  date.setMonth(date.getMonth() - months);
  return date;
}

export function consentPrompt(
  stored: StoredConsent,
  now: Date,
  heatmapsAvailable: boolean
): ConsentPrompt {
  const { statistik, heatmaps } = stored;
  if (!statistik || statistik.textVersion !== CONSENT_TEXT_VERSION) {
    return 'all';
  }
  if (!statistik.granted) {
    return statistik.decidedAt <= monthsBefore(now, REASK_AFTER_REFUSAL_MONTHS)
      ? 'all'
      : 'none';
  }
  if (statistik.decidedAt <= monthsBefore(now, CONFIRM_AFTER_MONTHS)) {
    return 'confirm';
  }
  if (!heatmapsAvailable) return 'none';
  if (!heatmaps || heatmaps.textVersion !== CONSENT_TEXT_VERSION) {
    return 'heatmaps';
  }
  if (
    !heatmaps.granted &&
    heatmaps.decidedAt <= monthsBefore(now, REASK_AFTER_REFUSAL_MONTHS)
  ) {
    return 'heatmaps';
  }
  return 'none';
}

/** The consent the analytics layer may act on: only what is currently granted and valid. */
export function effectiveConsent(
  stored: StoredConsent,
  now: Date,
  heatmapsAvailable: boolean
): AnalyticsConsent {
  const statistik =
    stored.statistik?.granted === true &&
    stored.statistik.textVersion === CONSENT_TEXT_VERSION &&
    stored.statistik.decidedAt > monthsBefore(now, CONFIRM_AFTER_MONTHS);
  return {
    statistik,
    heatmaps:
      statistik &&
      heatmapsAvailable &&
      stored.heatmaps?.granted === true &&
      stored.heatmaps.textVersion === CONSENT_TEXT_VERSION,
  };
}
