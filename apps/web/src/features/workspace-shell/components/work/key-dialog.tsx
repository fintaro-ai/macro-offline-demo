/**
 * Confirming an acceptance with a hardware key or passkey (WebAuthn). In
 * operation the identity provider checks the signature; the demo is content
 * with the gesture on the device, or goes on without a key.
 */
import { t } from '@app/lib/i18n';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import KeyIcon from '@icon/system/regular/key.svg';
import XIcon from '@icon/system/regular/x.svg';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { Portal } from 'solid-js/web';

async function passkeyGesture(): Promise<boolean> {
  if (!('PublicKeyCredential' in window) || !navigator.credentials) {
    return false;
  }
  try {
    const credential = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        timeout: 60_000,
        userVerification: 'preferred',
        rpId: location.hostname,
      },
    });
    return Boolean(credential);
  } catch {
    try {
      const credential = await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name: 'Approval', id: location.hostname },
          user: {
            id: crypto.getRandomValues(new Uint8Array(16)),
            name: 'approval',
            displayName: 'Approval',
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          timeout: 60_000,
          authenticatorSelection: { userVerification: 'preferred' },
        },
      });
      return Boolean(credential);
    } catch {
      return false;
    }
  }
}

/** `onDone` gets how it was confirmed (`Hardware-Key` / `Demo ohne Key`, stored as data). */
export function KeyDialog(props: {
  title: string;
  onDone: (how: string) => void;
  onClose: () => void;
}) {
  const [running, setRunning] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') props.onClose();
    };
    document.addEventListener('keydown', onKey);
    onCleanup(() => document.removeEventListener('keydown', onKey));
  });
  const start = async () => {
    setRunning(true);
    setFailed(false);
    const confirmed = await passkeyGesture();
    setRunning(false);
    if (confirmed) props.onDone('Hardware-Key');
    else setFailed(true);
  };
  return (
    <Portal>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,.25)] p-4 backdrop-blur-[6px]"
        role="dialog"
        aria-modal="true"
        aria-label={t('workspaceWork.keyConfirmLabel')}
      >
        <div class="ws-card ws-glass-strong ws-fade-up w-full max-w-sm p-6 text-center">
          <button
            type="button"
            onClick={() => props.onClose()}
            class="float-right text-ws-muted hover:text-ws-ink"
            aria-label={t('workspaceWork.cancel')}
          >
            <XIcon class="size-[18px]" />
          </button>
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ws-accent-soft text-ws-accent-readable">
            <KeyIcon class="size-[26px]" />
          </div>
          <h2 class="mt-4 font-semibold">{t('workspaceWork.keyTitle')}</h2>
          <p class="mt-1 text-sm text-ws-muted">
            {t('workspaceWork.keyText', { title: props.title })}
          </p>
          <button
            type="button"
            onClick={() => {
              start().catch(() => setRunning(false));
            }}
            disabled={running()}
            class="ws-btn ws-btn-primary mt-5 w-full justify-center"
          >
            <Show when={running()} fallback={<KeyIcon class="size-4" />}>
              <CircleNotchIcon class="size-4 animate-spin" />
            </Show>
            {t('workspaceWork.keyUse')}
          </button>
          <Show when={!failed() && !running()}>
            <button
              type="button"
              onClick={() => props.onDone('Demo ohne Key')}
              class="mt-3 text-ws-muted text-xs underline-offset-2 hover:underline"
            >
              {t('workspaceWork.keyNoKey')}
            </button>
          </Show>
          <Show when={failed()}>
            <div class="mt-4 rounded-[10px] bg-ws-bg p-3 text-left text-ws-muted text-xs">
              {t('workspaceWork.keyNotFound')}
              <button
                type="button"
                onClick={() => props.onDone('Demo ohne Key')}
                class="ws-btn mt-2 w-full justify-center text-xs"
              >
                {t('workspaceWork.keyContinueWithout')}
              </button>
            </div>
          </Show>
        </div>
      </div>
    </Portal>
  );
}
