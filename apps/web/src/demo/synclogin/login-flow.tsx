import { AuthButton } from '@app/features/auth/components/form-fields';
import type { AuthContext } from '@app/features/auth/context/auth-context';
import { useAuthContext } from '@app/features/auth/context/auth-context';
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { createSignal, Match, Switch } from 'solid-js';
import { DEMO_VIEWER } from '../seed/world';
import { SyncLoginMark } from './mark';
import { LoginAccount } from './screens/login-account';
import { LoginCompany } from './screens/login-company';
import { LoginConsentScreen } from './screens/login-consent';
import { LoginPasskeyScreen } from './screens/login-passkey';

/** The code the demo's passwordless route accepts when it returns none. */
const DEMO_CODE = '424242';

type FlowStep =
  | 'account'
  | 'passkey'
  | 'company'
  | 'consent'
  | 'signing-in'
  | 'failed';

type SignInCapabilities = Pick<
  AuthContext,
  'sendEmailCode' | 'verifyEmailCode' | 'completeLogin'
>;

/**
 * Signs in the demo person through the demo's own passwordless routes, which
 * answer in the page: SyncLogin is simulated, so nothing leaves the browser.
 */
async function signInAsViewer(
  context: SignInCapabilities,
  email: string
): Promise<boolean> {
  const sent = await context.sendEmailCode({ email, isAgent: false });
  if (sent.t === 'signed-in') {
    await context.completeLogin();
    return true;
  }
  if (sent.t !== 'code-sent') return false;
  const verified = await context.verifyEmailCode({
    email,
    code: sent.autoCode ?? DEMO_CODE,
  });
  if (verified.t !== 'verified') return false;
  await context.completeLogin();
  return true;
}

/**
 * Sign-in with SyncLogin inside Macro's own sign-in card: the known account,
 * a passkey, the company's sign-in, and what Macro receives. The four steps
 * are the SyncLogin screens (`./screens`); the signing-in and failed steps are
 * the flow's own. Demo tools only.
 */
export function SyncLoginFlow(props: {
  /** Back to Macro's sign-in choices. */
  onExit: () => void;
  /** Macro's emailed-code step, for this address or a new one. */
  onEmail: (email?: string) => void;
  onVerified?: () => void;
}) {
  const context = useAuthContext();
  const [step, setStep] = createSignal<FlowStep>('account');

  const allow = async () => {
    setStep('signing-in');
    const signedIn = await signInAsViewer(context, DEMO_VIEWER.email);
    if (!signedIn) {
      setStep('failed');
      return;
    }
    props.onVerified?.();
  };

  return (
    <div class="flex flex-col">
      <p class="mx-auto mb-5 flex items-center gap-1.5 rounded-full border border-edge px-2.5 py-1 text-xs text-ink-muted">
        <SyncLoginMark class="size-3" />
        {t('demoSynclogin.demoBadge')}
      </p>
      <Switch>
        <Match when={step() === 'account'}>
          <LoginAccount
            onPasskey={() => setStep('passkey')}
            onEmailCode={() => props.onEmail(DEMO_VIEWER.email)}
            onCompany={() => setStep('company')}
            onOtherAccount={(email) => props.onEmail(email)}
            onBack={props.onExit}
          />
        </Match>
        <Match when={step() === 'passkey'}>
          <LoginPasskeyScreen
            onCancel={() => setStep('account')}
            onDone={() => setStep('consent')}
          />
        </Match>
        <Match when={step() === 'company'}>
          <LoginCompany
            onDone={() => setStep('consent')}
            onBack={() => setStep('account')}
          />
        </Match>
        <Match when={step() === 'consent'}>
          <LoginConsentScreen
            onDone={(allowed) => {
              if (allowed) fireAndForget(allow(), 'demo-synclogin');
              else setStep('account');
            }}
          />
        </Match>
        <Match when={step() === 'signing-in'}>
          <p role="status" class="py-10 text-center text-sm text-ink-muted">
            {t('demoSynclogin.signingIn')}
          </p>
        </Match>
        <Match when={step() === 'failed'}>
          <div class="flex flex-col gap-3">
            <p role="alert" class="text-center text-sm text-failure">
              {t('demoSynclogin.signInFailed')}
            </p>
            <AuthButton variant="secondary" onClick={() => setStep('account')}>
              {t('demoSynclogin.back')}
            </AuthButton>
          </div>
        </Match>
      </Switch>
    </div>
  );
}

/** The SyncLogin choice at the top of Macro's sign-in options. */
export function SyncLoginButton(props: { onClick: () => void }) {
  return (
    <AuthButton autofocus onClick={props.onClick}>
      <SyncLoginMark class="size-[18px]" />
      {t('demoSynclogin.continueWithSyncLogin')}
    </AuthButton>
  );
}
