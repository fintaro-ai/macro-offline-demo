import { CONSENT_REQUIRED } from './consent/config';

// The Umami prompt does not grant consent to third-party tracking.
const thirdPartyEnabled = !import.meta.env.DEV && !CONSENT_REQUIRED;

export const GA_ID = thirdPartyEnabled
  ? import.meta.env.VITE_GA_ID?.trim()
  : undefined;
export const GTM_ID = thirdPartyEnabled
  ? import.meta.env.VITE_GTM_ID?.trim()
  : undefined;
export const META_PIXEL_ID = thirdPartyEnabled
  ? import.meta.env.VITE_META_PIXEL_ID?.trim()
  : undefined;
export const GOOGLE_ADS_ID = GA_ID
  ? import.meta.env.VITE_GOOGLE_ADS_ID?.trim()
  : undefined;
