import { DEMO_FINANCE } from '@core/constant/featureFlags';
import { DEMO_MODE } from '../mode';
import { DEMO_TOOLS } from '../tools';

export const financeEnabled = DEMO_MODE && DEMO_TOOLS && DEMO_FINANCE;
