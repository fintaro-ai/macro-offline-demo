import { AuthButton } from '@app/features/auth/components/form-fields';
import type { AuthContext } from '@app/features/auth/context/auth-context';
import { useAuthContext } from '@app/features/auth/context/auth-context';
import { MacroMarkIcon } from '@app/features/onboarding/components/macro-mark-icon';
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import BuildingsIcon from '@icon/system/regular/buildings.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import EnvelopeIcon from '@icon/system/regular/envelope-simple.svg';
import UserPlusIcon from '@icon/system/regular/user-plus.svg';
import { Avatar } from '@ui';
import {
  type Component,
  createSignal,
  type JSX,
  Match,
  onCleanup,
  Switch,
} from 'solid-js';
import { DEMO_TEAM, DEMO_VIEWER } from '../seed/world';
import { PasskeyGlyph, SyncLoginMark } from './mark';

/** How long the simulated passkey prompt waits before it confirms. */
const PASSKEY_CONFIRM_MS = 1400;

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
 * a passkey, the company's sign-in, and what Macro receives. Demo tools only.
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

  let passkeyTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(passkeyTimer));

  const goTo = (next: FlowStep) => {
    clearTimeout(passkeyTimer);
    setStep(next);
    if (next === 'passkey') {
      passkeyTimer = setTimeout(() => setStep('consent'), PASSKEY_CONFIRM_MS);
    }
  };

  const allow = async () => {
    goTo('signing-in');
    const signedIn = await signInAsViewer(context, DEMO_VIEWER.email);
    if (!signedIn) {
      goTo('failed');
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
          <AccountStep
            onPasskey={() => goTo('passkey')}
            onEmailCode={() => props.onEmail(DEMO_VIEWER.email)}
            onCompany={() => goTo('company')}
            onOtherAccount={() => props.onEmail()}
            onBack={props.onExit}
          />
        </Match>
        <Match when={step() === 'passkey'}>
          <PasskeyStep onCancel={() => goTo('account')} />
        </Match>
        <Match when={step() === 'company'}>
          <CompanyStep
            onContinue={() => goTo('consent')}
            onOtherAddress={() => props.onEmail()}
            onBack={() => goTo('account')}
          />
        </Match>
        <Match when={step() === 'consent'}>
          <ConsentStep
            onAllow={() => fireAndForget(allow(), 'demo-synclogin')}
            onCancel={() => goTo('account')}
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
            <AuthButton variant="secondary" onClick={() => goTo('account')}>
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

function ViewerAvatar(props: { class?: string }) {
  return (
    <div class={props.class}>
      <Avatar size="fill">
        <Avatar.Image src={DEMO_VIEWER.avatarUrl} alt="" />
        <Avatar.Fallback>
          {DEMO_VIEWER.firstName.charAt(0)}
          {DEMO_VIEWER.lastName.charAt(0)}
        </Avatar.Fallback>
      </Avatar>
    </div>
  );
}

function AccountStep(props: {
  onPasskey: () => void;
  onEmailCode: () => void;
  onCompany: () => void;
  onOtherAccount: () => void;
  onBack: () => void;
}) {
  return (
    <div class="flex flex-col">
      <div class="flex flex-col items-center text-center">
        <ViewerAvatar class="size-[76px]" />
        <p class="mt-4 text-lg font-medium text-ink">{DEMO_VIEWER.name}</p>
        <p class="text-sm text-ink-muted">{DEMO_VIEWER.email}</p>
        <p class="mt-2 text-xs text-ink-extra-muted">
          {t('demoSynclogin.lastUsedHere')}
        </p>
      </div>
      <AuthButton autofocus class="mt-7" onClick={props.onPasskey}>
        <PasskeyGlyph />
        {t('demoSynclogin.continueWithPasskey')}
      </AuthButton>
      <p class="mt-7 text-center text-xs text-ink-extra-muted">
        {t('demoSynclogin.otherWays')}
      </p>
      <div class="mt-2 grid grid-cols-3 gap-2">
        <WayButton
          icon={EnvelopeIcon}
          label={t('demoSynclogin.wayEmailCode')}
          onClick={props.onEmailCode}
        />
        <WayButton
          icon={BuildingsIcon}
          label={t('demoSynclogin.wayCompany')}
          onClick={props.onCompany}
        />
        <WayButton
          icon={UserPlusIcon}
          label={t('demoSynclogin.wayOtherAccount')}
          onClick={props.onOtherAccount}
        />
      </div>
      <BackLink onClick={props.onBack} />
    </div>
  );
}

/** A labelled circle: one more way to sign in, recognised by its icon. */
function WayButton(props: {
  icon: Component<{ class?: string }>;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      class="flex flex-col items-center gap-2 rounded-2xl px-1 py-2 text-ink outline-none transition-colors not-touch:hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-ink"
    >
      <span class="flex size-12 items-center justify-center rounded-full border border-edge">
        <props.icon class="size-5" />
      </span>
      <span class="text-xs leading-tight text-ink-muted">{props.label}</span>
    </button>
  );
}

function BackLink(props: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      class="mx-auto mt-5 rounded-md px-2 py-1 text-sm text-ink-muted underline-offset-2 outline-none not-touch:hover:text-ink not-touch:hover:underline focus-visible:outline-2 focus-visible:outline-ink"
    >
      {props.label ?? t('demoSynclogin.back')}
    </button>
  );
}

function PasskeyStep(props: { onCancel: () => void }) {
  return (
    <div class="flex flex-col items-center text-center">
      <span class="relative flex size-20 items-center justify-center">
        <span
          aria-hidden="true"
          class="absolute inset-0 animate-ping rounded-full border border-ink/20 motion-reduce:animate-none"
        />
        <span class="flex size-20 items-center justify-center rounded-full border border-edge">
          <PasskeyGlyph class="size-9" />
        </span>
      </span>
      <p role="status" class="mt-6 text-lg font-medium text-ink">
        {t('demoSynclogin.passkeyTitle')}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {t('demoSynclogin.passkeyBody')}
      </p>
      <BackLink onClick={props.onCancel} label={t('demoSynclogin.cancel')} />
    </div>
  );
}

function CompanyStep(props: {
  onContinue: () => void;
  onOtherAddress: () => void;
  onBack: () => void;
}) {
  return (
    <div class="flex flex-col">
      <div class="flex flex-col items-center text-center">
        <span
          aria-hidden="true"
          class="flex size-14 items-center justify-center rounded-2xl bg-ink text-xl font-medium text-surface"
        >
          {DEMO_TEAM.name.charAt(0)}
        </span>
        <p class="mt-4 text-lg font-medium text-ink">
          {t('demoSynclogin.companyTitle')}
        </p>
        <p class="mt-1 text-sm text-ink-muted [text-wrap:balance]">
          {t('demoSynclogin.companyBody', { domain: DEMO_TEAM.domain })}
        </p>
      </div>
      <AuthButton autofocus class="mt-7" onClick={props.onContinue}>
        {t('demoSynclogin.companyContinue', { company: DEMO_TEAM.name })}
      </AuthButton>
      <AuthButton
        variant="secondary"
        class="mt-3"
        onClick={props.onOtherAddress}
      >
        {t('demoSynclogin.companyOtherAddress')}
      </AuthButton>
      <BackLink onClick={props.onBack} />
    </div>
  );
}

function ConsentStep(props: { onAllow: () => void; onCancel: () => void }) {
  return (
    <div class="flex flex-col">
      <div class="flex items-center justify-center gap-3" aria-hidden="true">
        <MarkTile>
          <MacroMarkIcon class="h-[14px] w-5" />
        </MarkTile>
        <span class="flex gap-1">
          <span class="size-1 rounded-full bg-ink/25" />
          <span class="size-1 rounded-full bg-ink/25" />
          <span class="size-1 rounded-full bg-ink/25" />
        </span>
        <MarkTile>
          <SyncLoginMark class="size-5" />
        </MarkTile>
      </div>
      <p class="mt-5 text-center text-lg font-medium text-ink">
        {t('demoSynclogin.consentTitle')}
      </p>
      <ul class="mt-4 flex flex-col gap-2.5 rounded-2xl border border-edge p-4">
        <ConsentItem>{t('demoSynclogin.consentName')}</ConsentItem>
        <ConsentItem>{t('demoSynclogin.consentEmail')}</ConsentItem>
        <ConsentItem>
          {t('demoSynclogin.consentTeam', { team: DEMO_TEAM.name })}
        </ConsentItem>
      </ul>
      <AuthButton autofocus class="mt-6" onClick={props.onAllow}>
        {t('demoSynclogin.consentAllow')}
      </AuthButton>
      <AuthButton variant="secondary" class="mt-3" onClick={props.onCancel}>
        {t('demoSynclogin.cancel')}
      </AuthButton>
      <p class="mt-4 text-center text-xs text-ink-extra-muted">
        {t('demoSynclogin.consentLater')}
      </p>
    </div>
  );
}

function MarkTile(props: { children: JSX.Element }) {
  return (
    <span class="flex size-12 items-center justify-center rounded-[14px] border border-edge text-ink">
      {props.children}
    </span>
  );
}

function ConsentItem(props: { children: JSX.Element }) {
  return (
    <li class="flex items-center gap-2.5 text-sm text-ink">
      <CheckIcon class="size-4 shrink-0 text-ink-muted" />
      {props.children}
    </li>
  );
}
