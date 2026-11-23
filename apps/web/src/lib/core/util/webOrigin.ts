import { DEFAULT_APP_ORIGIN } from '@macro-inc/lexical-core/utils/appOrigin';
import { isTauri } from './platform';

export function getWebOrigin(): string {
  if (isTauri()) {
    // A self-hosted desktop build sets VITE_APP_ORIGIN to its own web origin.
    const configured = import.meta.env.VITE_APP_ORIGIN;
    if (configured) return configured;
    return import.meta.env.MODE === 'development'
      ? 'https://dev.macro.com'
      : DEFAULT_APP_ORIGIN;
  }
  return window.location.origin;
}
