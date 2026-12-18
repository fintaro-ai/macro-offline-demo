/**
 * The one toast for a state code this page could not read (`boot.ts`):
 * shown once the app is on screen, since the boot shell has no toasts.
 * Loaded lazily by the installer, only when a code was dropped.
 */
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { waitFor } from '../live-edit/adapters/dom';

const APP_TIMEOUT_MS = 45_000;

function appShown(): true | undefined {
  return document.getElementById('boot-shell') ? undefined : true;
}

export async function noticeUnreadableCode(): Promise<void> {
  await waitFor(appShown, {
    signal: new AbortController().signal,
    timeoutMs: APP_TIMEOUT_MS,
    intervalMs: 150,
  });
  toast.failure(t('demoSettings.stateCodeUnreadable'));
}
