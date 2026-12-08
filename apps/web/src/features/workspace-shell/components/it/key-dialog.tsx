import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import KeyIcon from '@icon/system/regular/key.svg';
import XIcon from '@icon/system/regular/x.svg';
import { ResultAsync } from 'neverthrow';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { Portal } from 'solid-js/web';

/** The two ways a confirmation can end; the backend takes only these. */
export type KeyConfirmation = 'Hardware-Key' | 'Demo ohne Key';

const credentialGet = (challenge: Uint8Array<ArrayBuffer>) =>
  ResultAsync.fromPromise(
    navigator.credentials.get({
      publicKey: {
        challenge,
        timeout: 60000,
        userVerification: 'preferred',
        rpId: location.hostname,
      },
    }),
    () => 'failed' as const
  );

const credentialCreate = (challenge: Uint8Array<ArrayBuffer>) =>
  ResultAsync.fromPromise(
    navigator.credentials.create({
      publicKey: {
        challenge,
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
        timeout: 60000,
        authenticatorSelection: { userVerification: 'preferred' },
      },
    }),
    () => 'failed' as const
  );

/**
 * The gesture on a hardware key or passkey (WebAuthn). In operation the
 * identity provider checks the signature; in the demo a successful gesture
 * is enough. Tries an existing credential, then creating one.
 */
async function passkeyGesture(): Promise<boolean> {
  if (!('PublicKeyCredential' in window) || !navigator.credentials)
    return false;
  const existing = await credentialGet(
    crypto.getRandomValues(new Uint8Array(32))
  );
  if (existing.isOk()) return Boolean(existing.value);
  const created = await credentialCreate(
    crypto.getRandomValues(new Uint8Array(32))
  );
  return created.isOk() && Boolean(created.value);
}

/**
 * Confirms an approval with a hardware key or passkey; the demo offers to go
 * on without one. Escape cancels, as in every dialog.
 */
export function KeyDialog(props: {
  titel: string;
  onDone: (how: KeyConfirmation) => void;
  onClose: () => void;
}) {
  const [running, setRunning] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.onClose();
    };
    document.addEventListener('keydown', onKey);
    onCleanup(() => document.removeEventListener('keydown', onKey));
  });
  const start = async () => {
    setRunning(true);
    setFailed(false);
    const ok = await passkeyGesture();
    setRunning(false);
    if (ok) props.onDone('Hardware-Key');
    else setFailed(true);
  };
  return (
    <Portal>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,.25)] p-4 backdrop-blur-[6px]"
        role="dialog"
        aria-modal="true"
        aria-label={t('workspaceIt.keyDialogLabel')}
      >
        <div class="ws-card ws-glass-strong ws-fade-up w-full max-w-sm p-6 text-center text-ws-ink">
          <button
            type="button"
            onClick={() => props.onClose()}
            class="float-right text-ws-muted hover:text-ws-ink"
            aria-label={t('workspaceIt.cancel')}
          >
            <XIcon class="size-[18px]" />
          </button>
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ws-accent-soft text-ws-accent-readable">
            <KeyIcon class="size-[26px]" />
          </div>
          <h2 class="mt-4 font-semibold">{t('workspaceIt.keyTitle')}</h2>
          <p class="mt-1 text-sm text-ws-muted">
            {t('workspaceIt.keyText', { title: props.titel })}
          </p>
          <button
            type="button"
            onClick={() => fireAndForget(start(), 'workspace-it.key')}
            disabled={running()}
            class="ws-btn ws-btn-primary mt-5 w-full justify-center"
          >
            <Show when={running()} fallback={<KeyIcon class="size-4" />}>
              <CircleNotchIcon class="size-4 animate-spin" />
            </Show>{' '}
            {t('workspaceIt.keyUse')}
          </button>
          <Show when={!failed() && !running()}>
            <button
              type="button"
              onClick={() => props.onDone('Demo ohne Key')}
              class="mt-3 text-xs text-ws-muted underline-offset-2 hover:underline"
            >
              {t('workspaceIt.keyNoKey')}
            </button>
          </Show>
          <Show when={failed()}>
            <div class="mt-4 rounded-[10px] bg-ws-bg p-3 text-left text-xs text-ws-muted">
              {t('workspaceIt.keyFailed')}
              <button
                type="button"
                onClick={() => props.onDone('Demo ohne Key')}
                class="ws-btn mt-2 w-full justify-center text-xs"
              >
                {t('workspaceIt.keyContinueDemo')}
              </button>
            </div>
          </Show>
        </div>
      </div>
    </Portal>
  );
}
