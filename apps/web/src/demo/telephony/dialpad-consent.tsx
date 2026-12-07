/**
 * The demo's stand-in for Dialpad's consent page, clearly marked as a
 * simulation: a neutral icon and the provider's name only, no copied page or
 * logo. The visitor picks the line (the demo line or their own number), sees
 * what Macro asks for, and allows or cancels. This tab has its own copy of
 * the demo world, so the answer goes to localStorage, where the app's
 * `complete` poll in the other tab picks it up (`handlers/…/dialpad.ts`).
 */
import { t } from '@app/lib/i18n';
import AddressBookIcon from '@icon/system/regular/address-book.svg';
import LockIcon from '@icon/system/regular/lock.svg';
import PhoneIcon from '@icon/system/regular/phone.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import TextAlignLeftIcon from '@icon/system/regular/text-align-left.svg';
import { useNavigate } from '@solidjs/router';
import { Button, Card, Input, RadioGroup } from '@ui';
import { createSignal, Match, Show, Switch } from 'solid-js';
import { DIALPAD_CONSENT_KEY_PREFIX } from '../handlers/channels-calls-notifications/dialpad';
import { DIALPAD_DEMO_LINE } from '../seed/channels-calls-notifications/dialpad';
import { validPhone } from './phone';

const SETTINGS_INTEGRATIONS_ROUTE = '/settings/connections';
const OWN = 'own';
const PROVIDER = 'Dialpad';

type Answer = 'pending' | 'allowed' | 'cancelled';

function writeAnswer(enrollment: string, value: string): void {
  try {
    localStorage.setItem(DIALPAD_CONSENT_KEY_PREFIX + enrollment, value);
  } catch {
    // Storage blocked: the app keeps waiting and the visitor can cancel there.
  }
}

/** The app opened this tab for the consent; it can close it again. */
function closeTab(): void {
  try {
    window.close();
  } catch {
    // Not opened by script: the Back button stays.
  }
}

function Scope(props: { icon: typeof LockIcon; children: string }) {
  return (
    <li class="flex items-start gap-2 text-sm text-ink">
      <props.icon class="mt-0.5 size-4 shrink-0 text-ink-muted" />
      <span>{props.children}</span>
    </li>
  );
}

function BackToMacro() {
  const navigate = useNavigate();
  return (
    <div>
      <Button
        variant="secondary"
        onClick={() => navigate(SETTINGS_INTEGRATIONS_ROUTE, { replace: true })}
      >
        {t('demoTelephony.consentBack')}
      </Button>
    </div>
  );
}

function Message(props: { text: string }) {
  return (
    <Card variant="raised" class="w-full max-w-md" data-demo-dialpad-consent>
      <Card.Body class="flex flex-col gap-3">
        <p class="text-sm text-ink">{props.text}</p>
        <BackToMacro />
      </Card.Body>
    </Card>
  );
}

export function DialpadExpired() {
  return <Message text={t('demoTelephony.consentExpired')} />;
}

export function DialpadConsent(props: { enrollment: string }) {
  const [choice, setChoice] = createSignal<string>(DIALPAD_DEMO_LINE);
  const [own, setOwn] = createSignal('');
  const [invalid, setInvalid] = createSignal(false);
  const [answer, setAnswer] = createSignal<Answer>('pending');

  const allow = () => {
    const line = choice() === OWN ? own().trim() : DIALPAD_DEMO_LINE;
    if (!validPhone(line)) {
      setInvalid(true);
      return;
    }
    writeAnswer(props.enrollment, `allowed:${line}`);
    setAnswer('allowed');
    closeTab();
  };

  const cancel = () => {
    writeAnswer(props.enrollment, 'cancelled');
    setAnswer('cancelled');
    closeTab();
  };

  return (
    <Switch>
      <Match when={answer() === 'allowed'}>
        <Message text={t('demoTelephony.consentDone')} />
      </Match>
      <Match when={answer() === 'cancelled'}>
        <Message text={t('demoTelephony.consentCancelled')} />
      </Match>
      <Match when={answer() === 'pending'}>
        <Card
          variant="raised"
          class="w-full max-w-md"
          data-demo-dialpad-consent
        >
          <Card.Body class="flex flex-col gap-4">
            <span class="inline-flex w-fit items-center gap-1.5 rounded-full border border-warning px-2.5 py-0.5 text-xs font-medium text-warning">
              <ShieldCheckIcon class="size-3.5" />
              {t('bookingDemo.signInBadge')}
            </span>
            <div class="flex flex-col gap-1">
              <h1 class="text-lg font-semibold text-ink">
                {t('demoTelephony.consentTitle')}
              </h1>
              <p class="text-sm text-ink-muted">
                {t('demoTelephony.consentDescription')}
              </p>
            </div>

            <RadioGroup
              variant="cards"
              aria-label={t('demoTelephony.consentLine')}
              class="grid grid-cols-1 gap-2"
              value={choice()}
              onChange={(value) => {
                setChoice(value);
                setInvalid(false);
              }}
            >
              <RadioGroup.Item value={DIALPAD_DEMO_LINE}>
                <RadioGroup.ItemControl class="mt-0.5" />
                <RadioGroup.ItemLabel class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate text-sm text-ink">
                    {t('demoTelephony.consentDemoLine')}
                  </span>
                  <span class="truncate text-xs text-ink-muted">
                    {DIALPAD_DEMO_LINE}
                  </span>
                </RadioGroup.ItemLabel>
              </RadioGroup.Item>
              <RadioGroup.Item value={OWN}>
                <RadioGroup.ItemControl class="mt-0.5" />
                <RadioGroup.ItemLabel class="text-sm text-ink">
                  {t('demoTelephony.consentOwnNumber')}
                </RadioGroup.ItemLabel>
              </RadioGroup.Item>
            </RadioGroup>
            <Show when={choice() === OWN}>
              <label class="flex flex-col gap-1">
                <span class="text-xs font-medium text-ink-muted">
                  {t('demoTelephony.consentLine')}
                </span>
                <Input
                  type="tel"
                  autocomplete="off"
                  value={own()}
                  placeholder={t('demoTelephony.consentOwnNumberPlaceholder')}
                  aria-invalid={invalid()}
                  onInput={(event) => {
                    setOwn(event.currentTarget.value);
                    setInvalid(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') allow();
                  }}
                />
              </label>
            </Show>
            <Show when={invalid()}>
              <p class="text-xs text-failure" role="alert">
                {t('demoTelephony.consentInvalid')}
              </p>
            </Show>

            <div class="flex flex-col gap-2">
              <p class="text-sm font-medium text-ink">
                {t('demoTelephony.consentScopes')}
              </p>
              <ul class="flex flex-col gap-1.5">
                <Scope icon={PhoneIcon}>
                  {t('demoTelephony.consentScopeCalls')}
                </Scope>
                <Scope icon={TextAlignLeftIcon}>
                  {t('demoTelephony.consentScopeTranscripts')}
                </Scope>
                <Scope icon={AddressBookIcon}>
                  {t('demoTelephony.consentScopeContacts')}
                </Scope>
              </ul>
              <p class="text-xs text-ink-muted">
                {t('demoTelephony.consentNote')}
              </p>
            </div>
          </Card.Body>
          <Card.Footer>
            <span class="flex items-center gap-1.5 text-xs text-ink-muted">
              <LockIcon class="size-3.5" />
              {PROVIDER}
            </span>
            <div class="flex gap-2">
              <Button variant="ghost" onClick={cancel}>
                {t('bookingDemo.signInCancel')}
              </Button>
              <Button variant="primary" onClick={allow}>
                {t('bookingDemo.signInAllow')}
              </Button>
            </div>
          </Card.Footer>
        </Card>
      </Match>
    </Switch>
  );
}
