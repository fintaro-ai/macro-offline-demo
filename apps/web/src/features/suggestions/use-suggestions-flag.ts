import { useFeatureFlag } from '@app/lib/analytics/posthog';
import {
  ENABLE_SCHEDULED_ACTIONS,
  enableSuggestions,
} from '@core/constant/featureFlags';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import type { Accessor } from 'solid-js';

/**
 * Whether the For you page, its sidebar entry and Home's priorities are
 * shown: `enable-suggestions` on, and not a touch device, where suggestions have no
 * design yet.
 */
export function useSuggestionsFlag(): Accessor<boolean> {
  if (!ENABLE_SCHEDULED_ACTIONS) return () => false;

  const flag = useFeatureFlag(enableSuggestions);

  return () => flag().enabled && !isTouchDevice();
}
