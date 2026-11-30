import { DEMO_MODE } from '@app/demo/mode';
import { brandAppName } from '@app/demo/studio/engine/identity';
import { DEV_MODE_ENV, LOCAL_ONLY } from '@core/constant/featureFlags';
import { createSignal } from 'solid-js';

export const tabTitleSignal = createSignal<string | undefined>();

function getEnvPrefix(): string {
  if (LOCAL_ONLY) {
    const port = window.location.port;
    if (port && port !== '3000') return `[L:${port.slice(-1)}] `;
    return '[L] ';
  }
  return DEV_MODE_ENV ? '[D] ' : '';
}

const ENV_PREFIX = getEnvPrefix();

export function formatTabTitle(title: string | undefined) {
  // Demo builds name the applied Branding Studio kit instead of "Macro".
  const appName = (DEMO_MODE && brandAppName()) || 'Macro';
  if (title) return `${ENV_PREFIX}${appName} - ${title}`;
  return `${ENV_PREFIX}${appName}`;
}
