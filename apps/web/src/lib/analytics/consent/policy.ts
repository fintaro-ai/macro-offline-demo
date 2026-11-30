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
 * Version of the bar and settings text. A new version asks everyone again.
 * Draft: the final wording comes from the privacy task.
 */
export const CONSENT_TEXT_VERSION = '2026-11-leiste-1';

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
  decidedAt: string;
}

export interface StoredConsent {
  statistik: StoredDecision | undefined;
  heatmaps: StoredDecision | undefined;
}

/**
 * - `none`: nothing to ask.
 * - `all`: show the bar; one answer covers statistics and heatmaps.
 * - `confirm`: a yes older than 13 months; show the bar again.
 */
export type ConsentPrompt = 'none' | 'all' | 'confirm';

function monthsBefore(now: Date, months: number): Date {
  const date = new Date(now);
  date.setMonth(date.getMonth() - months);
  return date;
}

/** A stored answer for the current text, whatever it said. */
export function isCurrentDecision(decision: StoredDecision | undefined) {
  return decision?.textVersion === CONSENT_TEXT_VERSION;
}

/** The statistics answer still stands: current text, not yet due again. */
function statistikStands(stored: StoredConsent, now: Date): boolean {
  const { statistik } = stored;
  if (!statistik || !isCurrentDecision(statistik)) return false;
  return (
    Date.parse(statistik.decidedAt) >
    monthsBefore(
      now,
      statistik.granted ? CONFIRM_AFTER_MONTHS : REASK_AFTER_REFUSAL_MONTHS
    ).getTime()
  );
}

function subMillisecondMicros(timestamp: string): number {
  const fraction = timestamp.match(/\.\d{3}(\d{1,3})/)?.[1] ?? '';
  return Number(fraction.padEnd(3, '0'));
}

/**
 * Heatmaps are answered for the current choice: the proof has the current text
 * and belongs to the same or a later decision than the statistics one. An older
 * proof of the same text does not count (same rule as the server).
 */
function heatmapsAnswered(stored: StoredConsent): boolean {
  const { statistik, heatmaps } = stored;
  if (!heatmaps || !isCurrentDecision(heatmaps)) return false;
  if (!statistik) return true;

  const heatmapsMs = Date.parse(heatmaps.decidedAt);
  const statistikMs = Date.parse(statistik.decidedAt);
  if (heatmapsMs !== statistikMs) return heatmapsMs > statistikMs;

  // Date.parse keeps milliseconds, but the API orders proofs by microseconds.
  return (
    subMillisecondMicros(heatmaps.decidedAt) >=
    subMillisecondMicros(statistik.decidedAt)
  );
}

export function consentPrompt(stored: StoredConsent, now: Date): ConsentPrompt {
  const { statistik } = stored;
  if (!statistikStands(stored, now)) {
    return statistik?.granted &&
      isCurrentDecision(statistik) &&
      Date.parse(statistik.decidedAt) <=
        monthsBefore(now, CONFIRM_AFTER_MONTHS).getTime()
      ? 'confirm'
      : 'all';
  }
  // Statistics is answered, but its matching heatmaps proof is missing.
  if (!heatmapsAnswered(stored)) return 'all';
  return 'none';
}

/**
 * The purposes the bar still has to write for this answer. A statistics proof
 * that already stands and says the same is not written twice; a retry after a
 * partial save writes only what is missing.
 */
export function barPurposesToWrite(
  stored: StoredConsent | undefined,
  accepted: boolean,
  now: Date
): ('statistik' | 'heatmaps')[] {
  const skipStatistik =
    stored !== undefined &&
    statistikStands(stored, now) &&
    stored.statistik?.granted === accepted &&
    !heatmapsAnswered(stored);
  return skipStatistik ? ['heatmaps'] : ['statistik', 'heatmaps'];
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
    Date.parse(stored.statistik.decidedAt) >
      monthsBefore(now, CONFIRM_AFTER_MONTHS).getTime();
  return {
    statistik,
    heatmaps:
      statistik &&
      heatmapsAvailable &&
      stored.heatmaps?.granted === true &&
      stored.heatmaps.textVersion === CONSENT_TEXT_VERSION,
  };
}
