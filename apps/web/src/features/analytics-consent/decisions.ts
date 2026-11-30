import { CONSENT_TEXT_VERSION } from '@app/lib/analytics/consent/policy';
import { getPlatform } from '@core/util/platform';
import type { ConsentDecision } from '@service-auth/generated/schemas/consentDecision';
import type { ConsentSource } from '@service-auth/generated/schemas/consentSource';

function decision(
  purpose: ConsentDecision['purpose'],
  granted: boolean,
  source: ConsentSource
): ConsentDecision {
  return {
    purpose,
    granted,
    textVersion: CONSENT_TEXT_VERSION,
    appVersion: import.meta.env.__APP_VERSION__ ?? 'dev',
    client: getPlatform(),
    source,
  };
}

/**
 * The proof entries for an answer to the bar. One answer covers both purposes:
 * Allow records a yes for each, Decline a refusal for each.
 */
export function barDecisions(
  accepted: boolean,
  purposes: ('statistik' | 'heatmaps')[] = ['statistik', 'heatmaps']
): ConsentDecision[] {
  return purposes.map((purpose) => decision(purpose, accepted, 'leiste'));
}

/** The proof entry for one switch in Settings. */
export function settingsDecision(
  purpose: ConsentDecision['purpose'],
  granted: boolean
): ConsentDecision {
  return decision(purpose, granted, 'einstellungen');
}
