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
import { useUserConsentQuery } from '@queries/auth/user-consent';
import { queryReadyGate } from '@queries/gate';
import type { ConsentState } from '@service-auth/generated/schemas/consentState';
import type { PurposeState } from '@service-auth/generated/schemas/purposeState';
import { createEffect, createMemo, on } from 'solid-js';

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
    return current ? consentPrompt(current, new Date()) : 'none';
  });

  /** The pseudonymous id, only while statistics are granted and still valid. */
  const analyticsId = createMemo(() =>
    effective().statistik && queryReadyGate(query)
      ? (query.data.analyticsId ?? undefined)
      : undefined
  );

  /** The Settings switch (or an emailed objection): server counts without an id. */
  const serverObjection = () =>
    queryReadyGate(query) ? query.data.serverObjection : false;

  return {
    serverObjection,
    ready: () => stored() !== undefined,
    stored,
    effective,
    prompt,
    analyticsId,
  };
}

/**
 * Keeps the analytics layer in step with the person's consent. Mount once, for every page.
 */
export function useAnalyticsConsentSync(signedIn: () => boolean) {
  const consent = useAnalyticsConsent(signedIn);
  createEffect(
    on(
      () => [signedIn(), consent.effective()] as const,
      ([isSignedIn, effective]) => {
        analytics.setConsent(isSignedIn ? effective : NO_CONSENT);
      }
    )
  );

  return consent;
}
