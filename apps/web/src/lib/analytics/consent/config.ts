import { parseConsentMode } from './policy';

/** `VITE_ANALYTICS_CONSENT=required` gates every analytics provider on a yes. */
export const CONSENT_REQUIRED =
  parseConsentMode(import.meta.env.VITE_ANALYTICS_CONSENT) === 'required';

/** Heatmaps are configured; without this their switch and prompt stay hidden. */
export const HEATMAPS_AVAILABLE =
  import.meta.env.VITE_ANALYTICS_HEATMAPS === 'true';
