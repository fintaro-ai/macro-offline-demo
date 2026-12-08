import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  AuthButton,
  FormError,
  FormInput,
} from '@app/features/auth/components/form-fields';
import { t } from '@app/lib/i18n';
import ArrowRightIcon from '@icon/system/regular/arrow-right.svg';
import BuildingsIcon from '@icon/system/regular/buildings.svg';
import UserCircleIcon from '@icon/system/regular/user-circle.svg';
import { Button } from '@ui';
import { createSignal } from 'solid-js';
import { DEMO_VIEWER } from '../../seed/world';
import { PasskeyGlyph } from '../mark';

/**
 * The actions the sign-in start hands back to the sign-in card. The email
 * field's Weiter passes the typed address on; the three ways each open their
 * own step.
 */
export type LoginAccountProps = {
  onPasskey: () => void;
  /** Continue with the known account: Macro's emailed-code step for it. */
  onEmailCode: () => void;
  onCompany: () => void;
  /** Weiter with a typed address: Macro's emailed-code step for it. */
  onOtherAccount: (email: string) => void;
  onBack: () => void;
};

/**
 * Sign-in start with SyncLogin in Macro's sign-in card: an email field that
 * continues to the next step, and the other ways to sign in beneath it.
 *
 * AuthButton stays for the sign-in actions: it is Macro's own sign-in button
 * (login-picker and email-form use it), so the look matches the real card.
 * The ways are full-width rows of that same button, not a grid of tiles, for
 * the same reason. Demo tools only.
 */
export function LoginAccount(props: LoginAccountProps) {
  const [email, setEmail] = createSignal('');
  const [emailMissing, setEmailMissing] = createSignal(false);
  let emailField: HTMLDivElement | undefined;

  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <div class="flex flex-col">
      <div class="flex flex-col items-center text-center">
        <p class="text-lg font-medium text-ink">
          {t('demoSynclogin.signInTitle')}
        </p>
        <p class="mt-1 text-balance text-sm text-ink-muted">
          {t('demoSynclogin.signInIntro')}
        </p>
      </div>
      <form
        class="mt-6 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const address = email().trim();
          if (!address) {
            // Say what is missing and move the caret there; the browser's own
            // required bubble is off so this message is the one shown.
            setEmailMissing(true);
            emailField?.querySelector('input')?.focus();
            return;
          }
          props.onOtherAccount(address);
        }}
      >
        <div ref={emailField} class="flex flex-col gap-2">
          {/* autoFocus is off: the field takes focus only when the person clicks it. */}
          <FormInput
            id="email"
            type="email"
            autoFocus={false}
            required={false}
            placeholder={t('demoSynclogin.emailPlaceholder')}
            value={email()}
            onInput={(value) => {
              setEmail(value);
              setEmailMissing(false);
            }}
          />
          <FormError
            message={
              emailMissing() ? t('demoSynclogin.emailRequired') : undefined
            }
          />
        </div>
        <AuthButton type="submit">
          {t('demoSynclogin.nextStep')}
          <ArrowRightIcon class="size-5 shrink-0" />
        </AuthButton>
      </form>
      <p class="mt-7 text-center text-xs text-ink-extra-muted">
        {t('demoSynclogin.otherWays')}
      </p>
      <div class="mt-2 flex flex-col gap-3">
        <AuthButton variant="secondary" onClick={props.onEmailCode}>
          <UserCircleIcon class="size-5 shrink-0" />
          {t('demoSynclogin.wayAccount', { name: DEMO_VIEWER.name })}
        </AuthButton>
        <AuthButton variant="secondary" onClick={props.onPasskey}>
          <PasskeyGlyph class="size-5 shrink-0" />
          {t('demoSynclogin.continueWithPasskey')}
        </AuthButton>
        <AuthButton variant="secondary" onClick={props.onCompany}>
          <BuildingsIcon class="size-5 shrink-0" />
          {t('demoSynclogin.wayCompany')}
        </AuthButton>
      </div>
      <Button variant="ghost" class="mx-auto mt-5" onClick={props.onBack}>
        {t('demoSynclogin.back')}
      </Button>
    </div>
  );
}
