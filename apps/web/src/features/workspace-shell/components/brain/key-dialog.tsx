import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import KeyIcon from '@icon/system/regular/key.svg';
import XIcon from '@icon/system/regular/x.svg';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { wordmarkName } from '../kugel';

/**
 * Confirming a release with a hardware key or passkey (WebAuthn). In
 * operation the identity provider checks the signature; in the demo the
 * successful gesture on the device is enough.
 */
async function passkeyGesture(): Promise<boolean> {
  if (!('PublicKeyCredential' in window) || !navigator.credentials)
    return false;
  try {
    const cred = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        timeout: 60000,
        userVerification: 'preferred',
        rpId: location.hostname,
      },
    });
    return Boolean(cred);
  } catch {
    try {
      const name = wordmarkName();
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name, id: location.hostname },
          user: {
            id: crypto.getRandomValues(new Uint8Array(16)),
            name: 'approval',
            displayName: name,
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          timeout: 60000,
          authenticatorSelection: { userVerification: 'preferred' },
        },
      });
      return Boolean(cred);
    } catch {
      return false;
    }
  }
}

export function KeyDialog(props: {
  titel: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  onMount(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.onClose();
    };
    document.addEventListener('keydown', esc);
    onCleanup(() => document.removeEventListener('keydown', esc));
  });
  async function start() {
    setBusy(true);
    setFailed(false);
    const ok = await passkeyGesture();
    setBusy(false);
    if (ok) props.onDone();
    else setFailed(true);
  }
  return (
    <Portal>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.25)] p-4 backdrop-blur-[6px]"
        role="dialog"
        aria-modal="true"
        aria-label={t('workspaceBrain.keyDialogLabel')}
      >
        <div class="ws-card ws-glass-strong ws-fade-up w-full max-w-sm p-6 text-center text-ws-ink">
          <button
            type="button"
            onClick={() => props.onClose()}
            class="float-right text-ws-muted hover:text-ws-ink"
            aria-label={t('workspaceBrain.cancel')}
          >
            <XIcon class="size-[18px]" />
          </button>
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ws-accent-soft text-ws-accent-readable">
            <KeyIcon class="size-[26px]" />
          </div>
          <h2 class="mt-4 font-semibold">{t('workspaceBrain.keyTitle')}</h2>
          <p class="mt-1 text-sm text-ws-muted">
            {t('workspaceBrain.keyText', { title: props.titel })}
          </p>
          <button
            type="button"
            onClick={() => fireAndForget(start(), 'workspace-brain.key')}
            disabled={busy()}
            class="ws-btn ws-btn-primary mt-5 w-full justify-center"
          >
            <Show when={busy()} fallback={<KeyIcon class="size-4" />}>
              <CircleNotchIcon class="size-4 animate-spin" />
            </Show>{' '}
            {t('workspaceBrain.keyUse')}
          </button>
          <Show when={!failed() && !busy()}>
            <button
              type="button"
              onClick={() => props.onDone()}
              class="mt-3 text-xs text-ws-muted underline-offset-2 hover:underline"
            >
              {t('workspaceBrain.keyNone')}
            </button>
          </Show>
          <Show when={failed()}>
            <div class="mt-4 rounded-[10px] bg-ws-bg p-3 text-left text-xs text-ws-muted">
              {t('workspaceBrain.keyNotFound')}
              <button
                type="button"
                onClick={() => props.onDone()}
                class="ws-btn mt-2 w-full justify-center text-xs"
              >
                {t('workspaceBrain.keyContinue')}
              </button>
            </div>
          </Show>
        </div>
      </div>
    </Portal>
  );
}
