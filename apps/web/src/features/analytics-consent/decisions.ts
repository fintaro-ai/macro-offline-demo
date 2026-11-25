import {
  CONSENT_TEXT_VERSION,
  type ConsentPrompt,
} from '@app/lib/analytics/consent/policy';
import { getPlatform } from '@core/util/platform';
import type { ConsentDecision } from '@service-auth/generated/schemas/consentDecision';
import type { ConsentSource } from '@service-auth/generated/schemas/consentSource';

/** What the person chose in the dialog or in Settings. */
export interface ConsentChoice {
  statistik: boolean;
  heatmaps: boolean;
}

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
 * The proof entries for an answer to the dialog. Declining records one refusal
 * (the server ends heatmaps with statistics); accepting records the
 * statistics yes and, when heatmaps are offered, their answer too, so the
 * dialog does not return for heatmaps.
 */
export function dialogDecisions(
  prompt: Exclude<ConsentPrompt, 'none'>,
  accepted: boolean,
  choice: ConsentChoice,
  heatmapsAvailable: boolean
): ConsentDecision[] {
  if (prompt === 'heatmaps') {
    return [decision('heatmaps', accepted && choice.heatmaps, 'dialog')];
  }
  if (!accepted) return [decision('statistik', false, 'dialog')];
  return [
    decision('statistik', true, 'dialog'),
    ...(heatmapsAvailable
      ? [decision('heatmaps', choice.heatmaps, 'dialog')]
      : []),
  ];
}

/** The proof entry for one switch in Settings. */
export function settingsDecision(
  purpose: ConsentDecision['purpose'],
  granted: boolean
): ConsentDecision {
  return decision(purpose, granted, 'einstellungen');
}

/** The proof entry for the checkbox on the sign-up form, recorded after the first sign-in. */
export function signupDecision(): ConsentDecision {
  return decision('statistik', true, 'registrierung');
}
