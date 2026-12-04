import { useOptionalFlagEnabled } from '@app/lib/analytics/posthog';
import {
  enableBookingQuickWins,
  isFeatureEnabled,
} from '@core/constant/featureFlags';
import type { Accessor } from 'solid-js';

/**
 * Whether guests get the booking page refinements (`enableBookingQuickWins`),
 * tracked where the app's PostHog provider is mounted and read once
 * elsewhere (test fixtures).
 */
export function useBookingQuickWins(): Accessor<boolean> {
  return (
    useOptionalFlagEnabled(enableBookingQuickWins) ??
    (() => isFeatureEnabled(enableBookingQuickWins))
  );
}
