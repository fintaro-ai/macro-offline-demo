import { t } from '@app/lib/i18n';
import IconApple from '@icon/macro-apple.svg';
import IconGoogle from '@icon/macro-google.svg';
import IconMicrosoft from '@icon/microsoft-color.svg';
import { type JSX, Show } from 'solid-js';
import { AuthButton } from './form-fields';

export function LoginPicker(props: {
  /** Sign in with Apple is required for App Store review and iOS-only. */
  showApple: boolean;
  showMicrosoft: boolean;
  onGoogle: () => void;
  onMicrosoft: () => void;
  onApple: () => void;
  onEmail: () => void;
  /** A choice above Google that then leads; Google steps back to outlined. */
  leading?: JSX.Element;
}) {
  return (
    <div class="flex flex-col gap-3">
      {props.leading}
      <AuthButton
        autofocus={!props.leading}
        variant={props.leading ? 'secondary' : undefined}
        onClick={props.onGoogle}
      >
        <IconGoogle
          viewBox="0 0 24 24"
          class="size-5 shrink-0"
          fill="currentColor"
          stroke="none"
          aria-hidden="true"
        />
        {t('auth.continueWithGoogle')}
      </AuthButton>
      <Show when={props.showMicrosoft}>
        <AuthButton variant="secondary" onClick={props.onMicrosoft}>
          <IconMicrosoft class="size-[18px] shrink-0" aria-hidden="true" />
          {t('auth.continueWithMicrosoft')}
        </AuthButton>
      </Show>
      <Show when={props.showApple}>
        <AuthButton variant="secondary" onClick={props.onApple}>
          <IconApple
            viewBox="0 0 24 24"
            class="size-5 shrink-0"
            aria-hidden="true"
          />
          {t('auth.continueWithApple')}
        </AuthButton>
      </Show>
      <AuthButton variant="secondary" onClick={props.onEmail}>
        {t('auth.continueWithEmail')}
      </AuthButton>
    </div>
  );
}
