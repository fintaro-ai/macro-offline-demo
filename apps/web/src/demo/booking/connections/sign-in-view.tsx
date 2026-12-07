/**
 * The demo's stand-in for the Google and Microsoft consent pages, clearly
 * marked as a simulation: neutral icons and the provider's name only, no
 * copied page or logo. The visitor picks the account (the scripted one, or
 * any address), sees what Macro asks for, and allows or cancels; the page
 * then returns to the app's own `/inbox-link-callback`, as the provider
 * would, and `POST /email/init` runs the first sync. With
 * `?connect=dialpad` it shows the simulated Dialpad consent instead
 * (`telephony/dialpad-consent.tsx`).
 */
import { t } from '@app/lib/i18n';
import {
  readInboxLinkReturn,
  rememberInboxLinkReturn,
} from '@core/email-link/return-layout';
import CalendarIcon from '@icon/system/regular/calendar.svg';
import EnvelopeIcon from '@icon/system/regular/envelope-simple.svg';
import LockIcon from '@icon/system/regular/lock.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import UserCircleIcon from '@icon/system/regular/user-circle.svg';
import { useNavigate, useSearchParams } from '@solidjs/router';
import { Button, Card, Input, RadioGroup } from '@ui';
import { createResource, createSignal, onMount, Show } from 'solid-js';
import {
  type DemoPendingEmailLink,
  PENDING_EMAIL_LINKS_KV,
} from '../../handlers/auth/integrations';
import { getDemoStore } from '../../store/current';
import type { DemoStore } from '../../store/store';
import {
  DialpadConsent,
  DialpadExpired,
} from '../../telephony/dialpad-consent';
import { accountTemplate } from './accounts';
import { providerName } from './labels';

const CALLBACK_PATH = '/inbox-link-callback';
const SETTINGS_CALENDAR_ROUTE = '/settings/calendar';
const OTHER = 'other';
const LOGIN_HINT_PARAM = 'login_hint';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function storeOrUndefined(): DemoStore | undefined {
  try {
    return getDemoStore();
  } catch {
    return undefined;
  }
}

function pendingLinks(store: DemoStore): DemoPendingEmailLink[] {
  return store.kv.get<DemoPendingEmailLink[]>(PENDING_EMAIL_LINKS_KV) ?? [];
}

/** Records the chosen address on the pending link (before the callback). */
function chooseAddress(store: DemoStore, linkId: string, email: string): void {
  store.kv.set(
    PENDING_EMAIL_LINKS_KV,
    pendingLinks(store).map((link) =>
      link.id === linkId ? { ...link, email } : link
    )
  );
}

/**
 * The connect flow stashes the page it left as path, query and hash. The demo
 * routes in the hash, so the callback's navigation to that whole URL would
 * land on the default route: keep only the hash route, which the router
 * resolves to the page the visitor started from (Settings → Calendar).
 */
function keepReturnInHash(linkId: string): void {
  const stored = readInboxLinkReturn(linkId);
  const hash = stored?.url.split('#')[1];
  if (!stored || !hash) return;
  rememberInboxLinkReturn(linkId, { ...stored, url: hash });
}

function Scope(props: { icon: typeof LockIcon; children: string }) {
  return (
    <li class="flex items-start gap-2 text-sm text-ink">
      <props.icon class="mt-0.5 size-4 shrink-0 text-ink-muted" />
      <span>{props.children}</span>
    </li>
  );
}

function Expired() {
  const navigate = useNavigate();
  return (
    <Card variant="raised" class="w-full max-w-md">
      <Card.Body class="flex flex-col gap-3">
        <p class="text-sm text-ink">{t('bookingDemo.signInExpired')}</p>
        <div>
          <Button
            variant="secondary"
            onClick={() => navigate(SETTINGS_CALENDAR_ROUTE, { replace: true })}
          >
            {t('bookingDemo.signInBack')}
          </Button>
        </div>
      </Card.Body>
    </Card>
  );
}

function Consent(props: { store: DemoStore; link: DemoPendingEmailLink }) {
  const navigate = useNavigate();
  const template = () => accountTemplate(props.link.provider);
  const provider = () => providerName(props.link.provider);
  const [choice, setChoice] = createSignal<string>(template().address);
  const [other, setOther] = createSignal('');
  const [invalid, setInvalid] = createSignal(false);

  const callback = (extra = '') =>
    `${CALLBACK_PATH}?link_id=${encodeURIComponent(props.link.id)}${extra}`;

  const allow = () => {
    if (!props.link.reconnect) {
      const email = (choice() === OTHER ? other() : choice())
        .trim()
        .toLowerCase();
      if (!EMAIL_PATTERN.test(email)) {
        setInvalid(true);
        return;
      }
      chooseAddress(props.store, props.link.id, email);
    }
    keepReturnInHash(props.link.id);
    navigate(callback(), { replace: true });
  };

  const cancel = () => {
    keepReturnInHash(props.link.id);
    navigate(callback('&email_link_error=cancelled'), { replace: true });
  };

  return (
    <Card variant="raised" class="w-full max-w-md" data-demo-sign-in>
      <Card.Body class="flex flex-col gap-4">
        <span class="inline-flex w-fit items-center gap-1.5 rounded-full border border-warning px-2.5 py-0.5 text-xs font-medium text-warning">
          <ShieldCheckIcon class="size-3.5" />
          {t('bookingDemo.signInBadge')}
        </span>
        <div class="flex flex-col gap-1">
          <h1 class="text-lg font-semibold text-ink">
            {t('bookingDemo.signInTitle', { provider: provider() })}
          </h1>
          <p class="text-sm text-ink-muted">
            {t('bookingDemo.signInDescription', { provider: provider() })}
          </p>
        </div>

        <Show
          when={!props.link.reconnect}
          fallback={
            <p class="flex items-center gap-2 text-sm text-ink">
              <UserCircleIcon class="size-5 shrink-0 text-ink-muted" />
              {t('bookingDemo.signInReconnecting', { email: props.link.email })}
            </p>
          }
        >
          <RadioGroup
            variant="cards"
            aria-label={t('bookingDemo.signInAccount')}
            class="grid grid-cols-1 gap-2"
            value={choice()}
            onChange={(value) => {
              setChoice(value);
              setInvalid(false);
            }}
          >
            <RadioGroup.Item value={template().address}>
              <RadioGroup.ItemControl class="mt-0.5" />
              <RadioGroup.ItemLabel class="flex min-w-0 flex-1 flex-col">
                <span class="truncate text-sm text-ink">
                  {template().displayName[props.store.locale]}
                </span>
                <span class="truncate text-xs text-ink-muted">
                  {template().address}
                </span>
              </RadioGroup.ItemLabel>
            </RadioGroup.Item>
            <RadioGroup.Item value={OTHER}>
              <RadioGroup.ItemControl class="mt-0.5" />
              <RadioGroup.ItemLabel class="text-sm text-ink">
                {t('bookingDemo.signInOtherAddress')}
              </RadioGroup.ItemLabel>
            </RadioGroup.Item>
          </RadioGroup>
          <Show when={choice() === OTHER}>
            <label class="flex flex-col gap-1">
              <span class="text-xs font-medium text-ink-muted">
                {t('bookingDemo.signInAddressLabel')}
              </span>
              <Input
                type="email"
                autocomplete="off"
                value={other()}
                placeholder={t('bookingDemo.signInAddressPlaceholder')}
                aria-invalid={invalid()}
                onInput={(event) => {
                  setOther(event.currentTarget.value);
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
              {t('bookingDemo.signInAddressInvalid')}
            </p>
          </Show>
        </Show>

        <div class="flex flex-col gap-2">
          <p class="text-sm font-medium text-ink">
            {t('bookingDemo.signInScopes')}
          </p>
          <ul class="flex flex-col gap-1.5">
            <Scope icon={EnvelopeIcon}>
              {t('bookingDemo.signInScopeMail')}
            </Scope>
            <Show when={props.link.calendar}>
              <Scope icon={CalendarIcon}>
                {t('bookingDemo.signInScopeCalendar')}
              </Scope>
            </Show>
            <Scope icon={UserCircleIcon}>
              {t('bookingDemo.signInScopeProfile')}
            </Scope>
          </ul>
          <Show when={props.link.calendar}>
            <p class="text-xs text-ink-muted">
              {t('bookingDemo.signInCalendarNote')}
            </p>
          </Show>
        </div>
      </Card.Body>
      <Card.Footer>
        <span class="flex items-center gap-1.5 text-xs text-ink-muted">
          <LockIcon class="size-3.5" />
          {provider()}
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
  );
}

/**
 * The app names the account when it connects one again (`login_hint`), which
 * makes its way here a new page load: the page waits for the demo world,
 * which holds the pending link.
 */
async function loadedStore(): Promise<DemoStore | undefined> {
  const store = storeOrUndefined();
  await store?.ready;
  return store;
}

/** The account hint in the address has done its work once this page shows. */
function dropLoginHint(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(LOGIN_HINT_PARAM)) return;
  url.searchParams.delete(LOGIN_HINT_PARAM);
  window.history.replaceState(window.history.state, '', url);
}

/** `?connect=dialpad&enrollment=<id>`: the Dialpad connect, not an inbox link. */
function DialpadSignIn(props: { enrollment: string | undefined }) {
  return (
    <div class="flex min-h-full w-full items-center justify-center bg-page p-4">
      <Show when={props.enrollment} keyed fallback={<DialpadExpired />}>
        {(enrollment) => <DialpadConsent enrollment={enrollment} />}
      </Show>
    </div>
  );
}

function InboxSignIn() {
  const [params] = useSearchParams();
  const [store] = createResource(loadedStore);
  onMount(dropLoginHint);
  const consent = () => {
    const current = store.state === 'ready' ? store() : undefined;
    const id = typeof params.link_id === 'string' ? params.link_id : undefined;
    if (!current || !id) return undefined;
    const link = pendingLinks(current).find((pending) => pending.id === id);
    return link ? { store: current, link } : undefined;
  };
  return (
    <div class="flex min-h-full w-full items-center justify-center bg-page p-4">
      <Show when={!store.loading}>
        <Show when={consent()} keyed fallback={<Expired />}>
          {(found) => <Consent store={found.store} link={found.link} />}
        </Show>
      </Show>
    </div>
  );
}

export function DemoSignInView() {
  const [params] = useSearchParams();
  const enrollment = () =>
    typeof params.enrollment === 'string' ? params.enrollment : undefined;
  return (
    <Show when={params.connect === 'dialpad'} fallback={<InboxSignIn />}>
      <DialpadSignIn enrollment={enrollment()} />
    </Show>
  );
}
