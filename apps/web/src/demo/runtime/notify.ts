import { recordDemoIssue } from './diagnostics';
import { detach } from './timing';

const NOTICE_INTERVAL_MS = 4000;
let lastNoticeAt = 0;

async function showBlockedNotice(): Promise<void> {
  // The toast and messages are app modules: load them only once the app
  // runs, never while the installer evaluates.
  const [{ toast }, { t }] = await Promise.all([
    import('@core/component/Toast/Toast'),
    import('@app/lib/i18n'),
  ]);
  toast.alert(t('demo.externalLinkBlocked'), {
    subtext: t('demo.externalLinkBlockedDescription'),
  });
}

/**
 * Records a navigation, popup or form the demo stopped from leaving the
 * page, and tells the visitor (at most every few seconds).
 */
export function notifyBlockedNavigation(kind: string, url: string): void {
  let key = url;
  try {
    const parsed = new URL(url);
    key = `${parsed.host}${parsed.pathname}`;
  } catch {
    // Keep the raw value as the key.
  }
  recordDemoIssue('blocked-navigation', kind, key, url);
  window.dispatchEvent(
    new CustomEvent('macro-demo:blocked', { detail: { kind, url } })
  );

  const now = Date.now();
  if (now - lastNoticeAt < NOTICE_INTERVAL_MS) return;
  lastNoticeAt = now;
  detach(showBlockedNotice(), 'blocked-navigation notice');
}
