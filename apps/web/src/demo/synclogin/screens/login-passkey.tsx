import { DEMO_MODE } from '@app/demo/mode';
import { scheduleDemoEvent } from '@app/demo/runtime/timing';
import { DEMO_TOOLS } from '@app/demo/tools';
import { t } from '@app/lib/i18n';
import { Badge, Button, cn, Spinner } from '@ui';
import { onCleanup, onMount } from 'solid-js';
import { PasskeyGlyph, SyncLoginMark } from '../mark';

/** How long the simulated device takes to confirm the passkey. */
const CONFIRM_DELAY_MS = 1400;

export type LoginPasskeyScreenProps = {
  /** Back to the SyncLogin account step. */
  onCancel: () => void;
  /** The simulated device has confirmed; the sign-in moves on. */
  onDone?: () => void;
  class?: string;
};

/**
 * SyncLogin's passkey step inside Macro's sign-in card: the device prompt
 * while the person confirms on this device. It waits, then a simulated
 * confirmation calls `onDone`; Abbrechen cancels the wait and goes back.
 * Built from Macro's Badge and Button and the theme tokens. Demo tools only:
 * renders nothing otherwise.
 */
export function LoginPasskeyScreen(props: LoginPasskeyScreenProps) {
  const active = DEMO_MODE && DEMO_TOOLS;
  let cancelConfirm: (() => void) | undefined;

  onMount(() => {
    if (!active) return;
    cancelConfirm = scheduleDemoEvent(CONFIRM_DELAY_MS, () => props.onDone?.());
  });
  onCleanup(() => cancelConfirm?.());

  const cancel = () => {
    cancelConfirm?.();
    cancelConfirm = undefined;
    props.onCancel();
  };

  if (!active) return null;

  return (
    <div class={cn('flex flex-col', props.class)}>
      <div class="flex justify-center">
        <Badge variant="outline" size="sm">
          <SyncLoginMark class="size-3" />
          {t('demoSynclogin.demoBadge')}
        </Badge>
      </div>
      <div class="flex flex-col items-center py-10 text-center">
        <PasskeyGlyph class="size-9 text-ink" />
        <p class="mt-6 text-lg font-medium text-ink">
          {t('demoSynclogin.passkeyTitle')}
        </p>
        <p class="mt-1 text-sm text-ink-muted">
          {t('demoSynclogin.passkeyBody')}
        </p>
        <p
          role="status"
          class="mt-3 flex items-center gap-2 text-xs text-ink-extra-muted"
        >
          <Spinner size="sm" decorative />
          {t('demoSynclogin.passkeyWaiting')}
        </p>
      </div>
      <Button variant="ghost" class="mx-auto" onClick={cancel}>
        {t('demoSynclogin.cancel')}
      </Button>
    </div>
  );
}
