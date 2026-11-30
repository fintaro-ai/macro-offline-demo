import { useFeatureFlag } from '@app/lib/analytics/posthog';
import {
  ENABLE_SCHEDULED_ACTIONS,
  enableSuggestions,
} from '@core/constant/featureFlags';
import { useUserInfo } from '@core/context/user';
import { fireAndForget } from '@core/util/fireAndForget';
import { fetchScheduledAction } from '@service-scheduled-action/client';
import { getRecordSuggestionsSeenUrl } from '@service-scheduled-action/generated/client';
import { createEffect } from 'solid-js';

/**
 * Each app load with Suggestions on tells the backend the person is active,
 * in their time zone, so their nightly suggestions run comes in their night. Once per
 * signed-in person per load; the backend ignores it for free plans.
 */
export function useRecordSuggestionsActivity(): void {
  if (!ENABLE_SCHEDULED_ACTIONS) return;

  const userInfo = useUserInfo();
  const suggestions = useFeatureFlag(enableSuggestions);
  let recordedFor: string | undefined;
  createEffect(() => {
    const user = userInfo();
    if (
      !user?.authenticated ||
      !suggestions().enabled ||
      recordedFor === user.id
    ) {
      return;
    }
    recordedFor = user.id;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    fireAndForget(
      fetchScheduledAction(getRecordSuggestionsSeenUrl({ timezone }), {
        method: 'POST',
      }),
      'suggestions.record_activity'
    );
  });
}
