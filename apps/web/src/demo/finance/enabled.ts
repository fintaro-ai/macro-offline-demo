import { DEMO_FINANCE } from '@core/constant/featureFlags';
import { DEMO_MODE } from '../mode';

// Finance is an offline product view, independent of the presenter's tools.
// Even a VITE_DEMO_FINANCE override must never enable it in the live app.
export const financeEnabled = DEMO_MODE && DEMO_FINANCE;
