/**
 * The live session's toasts (S6–S10): one per state change, and one updating
 * toast for a burst of incoming notes, so a fast sender cannot flood the
 * screen. Mobile shows one transient notice above the dock (the toast region).
 */
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import SignOutIcon from '@icon/system/regular/sign-out.svg';
import type { LiveReason } from './bridge';
import { reasonText } from './bridge';

/** Notes this close together merge into one toast with a count. */
const BURST_MS = 5000;

let burst: { id: number; count: number; until: number } | undefined;

function note(device: string, text: string, onReply: () => void) {
  const now = Date.now();
  const merging = burst && burst.until > now;
  const count = merging && burst ? burst.count + 1 : 1;
  const title =
    count > 1
      ? t('demoLiveTogether.noteToastMore', { device, text, count: count - 1 })
      : t('demoLiveTogether.noteToast', { device, text });
  const id = toast.custom(
    {
      title,
      actions: [{ label: t('demoLiveTogether.reply'), onClick: onReply }],
      actionLayout: 'inline',
    },
    {
      duration: 6000,
      replace: merging ? burst?.id : undefined,
      onDismiss: () => {
        if (burst?.id === id) burst = undefined;
      },
    }
  );
  burst = { id, count, until: now + BURST_MS };
}

export const notices = {
  connected(device: string) {
    toast.success(t('demoLiveTogether.connectedWith', { device }));
  },
  note,
  ended(
    reason: LiveReason,
    options: {
      device: string;
      route: 'host' | 'direct';
      onNewInvite: () => void;
    }
  ) {
    burst = undefined;
    const message = reasonText(reason, options.device);
    const hostNote = options.route === 'host';
    const actions = hostNote
      ? []
      : [
          {
            label: t('demoLiveTogether.newInvite'),
            onClick: options.onNewInvite,
          },
        ];
    // Ending on purpose is not a fault: a quiet notice, not a warning.
    if (reason === 'self' || reason === 'peer-left') {
      toast.custom({
        title: message,
        icon: SignOutIcon,
        color: 'var(--color-ink-muted)',
        actions,
        content: hostNote
          ? () => (
              <p class="text-sm text-ink-muted">
                {t('demoLiveTogether.hostNewLinks')}
              </p>
            )
          : undefined,
      });
      return;
    }
    if (hostNote) {
      toast.alert(message, { subtext: t('demoLiveTogether.hostNewLinks') });
      return;
    }
    toast.alert(message, { actions });
  },
  /** S10: a host link failed before any session existed (no Beenden). */
  linkError(reason: LiveReason, device: string) {
    toast.alert(reasonText(reason, device));
  },
};
