import { analytics } from '@app/lib/analytics';
import {
  CONSENT_REQUIRED,
  HEATMAPS_AVAILABLE,
} from '@app/lib/analytics/consent/config';
import {
  type AnalyticsConsent,
  consentPrompt,
  effectiveConsent,
  NO_CONSENT,
  type StoredConsent,
  type StoredDecision,
} from '@app/lib/analytics/consent/policy';
import {
  useRecordConsentMutation,
  useUserConsentQuery,
} from '@queries/auth/user-consent';
import { queryReadyGate } from '@queries/gate';
import type { ConsentState } from '@service-auth/generated/schemas/consentState';
import type { PurposeState } from '@service-auth/generated/schemas/purposeState';
import { createEffect, createMemo, on } from 'solid-js';
import { signupDecision } from './decisions';
import { clearSignupConsent, hasSignupConsent } from './signup-intent';

function storedDecision(state: PurposeState | null | undefined) {
  if (!state) return undefined;
  const decision: StoredDecision = {
    granted: state.granted,
    textVersion: state.textVersion,
    decidedAt: new Date(state.decidedAt),
  };
  return decision;
}

function storedFrom(state: ConsentState): StoredConsent {
  return {
    statistik: storedDecision(state.statistik),
    heatmaps: storedDecision(state.heatmaps),
  };
}

/**
 * The person's analytics consent. Reads nothing unless
 * `VITE_ANALYTICS_CONSENT=required`.
 */
export function useAnalyticsConsent(signedIn: () => boolean) {
  const query = useUserConsentQuery(() => CONSENT_REQUIRED && signedIn());

  const stored = createMemo(() =>
    queryReadyGate(query) ? storedFrom(query.data) : undefined
  );

  /** What providers may do now; nothing until the answer has loaded. */
  const effective = createMemo<AnalyticsConsent>(() => {
    const current = stored();
    return current
      ? effectiveConsent(current, new Date(), HEATMAPS_AVAILABLE)
      : NO_CONSENT;
  });

  const prompt = createMemo(() => {
    const current = stored();
    return current
      ? consentPrompt(current, new Date(), HEATMAPS_AVAILABLE)
      : 'none';
  });

  /** The pseudonymous id, only while statistics are granted and still valid. */
  const analyticsId = createMemo(() =>
    effective().statistik && queryReadyGate(query)
      ? (query.data.analyticsId ?? undefined)
      : undefined
  );

  return {
    ready: () => stored() !== undefined,
    stored,
    effective,
    prompt,
    analyticsId,
  };
}

/**
 * Keeps the analytics layer in step with the person's consent, and records the
 * sign-up checkbox after the first sign-in. Mount once, for every page.
 */
export function useAnalyticsConsentSync(signedIn: () => boolean) {
  const consent = useAnalyticsConsent(signedIn);
  const record = useRecordConsentMutation();

  createEffect(
    on(
      () => [signedIn(), consent.effective()] as const,
      ([isSignedIn, effective]) => {
        analytics.setConsent(isSignedIn ? effective : NO_CONSENT);
      }
    )
  );

  // The sign-up checkbox yes counts once, for an account that has not decided.
  createEffect(
    on(
      () => [consent.ready(), consent.stored()?.statistik] as const,
      ([ready, statistik]) => {
        if (!CONSENT_REQUIRED || !ready || !hasSignupConsent()) return;
        clearSignupConsent();
        if (statistik) return;
        record.mutate([signupDecision()]);
      }
    )
  );

  return consent;
}
