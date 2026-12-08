import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { enableArtifacts } from '@core/constant/featureFlags';
import { isTauri } from '@core/util/platform';
import type { Accessor } from 'solid-js';

/**
 * Whether Home widgets, and the actions that add them, show for the person:
 * the `enable-artifacts` flag is on for them (the flag that gates Home
 * widgets in this fork) and this is the web app. The native apps are left
 * out: their webviews are not known to load the widgets' frames.
 */
export function useHomeWidgetsAvailable(): Accessor<boolean> {
  const flag = useFeatureFlag(enableArtifacts);
  return () => flag().enabled && !isTauri();
}
