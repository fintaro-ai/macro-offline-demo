import { formatLocale, t } from '@app/lib/i18n';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import ClockIcon from '@icon/system/regular/clock.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import { Badge, Button, Card, ProgressPill } from '@ui';
import {
  createSignal,
  For,
  type JSX,
  Match,
  onCleanup,
  Show,
  Switch,
} from 'solid-js';
import { DEMO_VIEWER, demoPersonOrViewer } from '../../seed/world';
import type { Approval } from './sample';
import { contractSigners } from './sample';

/*
 * The body of one approval in Settings › Freigaben: what is being approved,
 * in the form that suits it. A payment lists its facts, a contract its
 * signers, a call plays its recording beside the transcript, a document
 * names where it differs from the template, a meeting its time and people,
 * an email its text. Sample content only; nothing leaves the page.
 */
export function ApprovalBody(props: { approval: Approval }) {
  return (
    <Switch>
      <Match when={props.approval.kind === 'payment'}>
        <PaymentBody amount={props.approval.amountEur ?? 0} />
      </Match>
      <Match when={props.approval.kind === 'contract'}>
        <ContractBody />
      </Match>
      <Match when={props.approval.kind === 'call'}>
        <CallBody />
      </Match>
      <Match when={props.approval.kind === 'document'}>
        <DocumentBody amount={props.approval.amountEur ?? 0} />
      </Match>
      <Match when={props.approval.kind === 'meeting'}>
        <MeetingBody />
      </Match>
      <Match when={props.approval.kind === 'email'}>
        <EmailBody />
      </Match>
    </Switch>
  );
}

export function formatEur(amount: number): string {
  return new Intl.NumberFormat(formatLocale(), {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function Facts(props: { children: JSX.Element }) {
  return (
    <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      {props.children}
    </dl>
  );
}

function Fact(props: { label: string; children: JSX.Element }) {
  return (
    <>
      <dt class="text-ink-muted">{props.label}</dt>
      <dd class="min-w-0 text-ink wrap-anywhere">{props.children}</dd>
    </>
  );
}

function PaymentBody(props: { amount: number }) {
  return (
    <div class="flex flex-col gap-3">
      <p class="text-2xl font-semibold text-ink tabular-nums">
        {formatEur(props.amount)}
      </p>
      <Facts>
        <Fact label={t('demoSynclogin.apprPaymentRecipient')}>
          {t('demoSynclogin.apprPaymentRecipientValue')}
        </Fact>
        <Fact label={t('demoSynclogin.apprPaymentReference')}>
          {t('demoSynclogin.apprPaymentReferenceValue')}
        </Fact>
        <Fact label={t('demoSynclogin.apprPaymentAccount')}>
          <span class="tabular-nums">AT•• •••• •••• 4821</span>
        </Fact>
      </Facts>
      <p class="text-sm text-ink-muted">{t('demoSynclogin.apprPaymentWhy')}</p>
    </div>
  );
}

function ContractBody() {
  const signers = contractSigners();
  const signed = signers.filter((signer) => signer.signed).length;
  return (
    <div class="flex flex-col gap-3">
      <ProgressPill
        class="self-start"
        size="sm"
        value={signed}
        max={signers.length}
        label={t('demoSynclogin.apprContractQuorum', {
          signed,
          total: signers.length,
        })}
      />
      <ul class="flex flex-col gap-1.5">
        <For each={signers}>
          {(signer) => (
            <li class="flex items-center justify-between gap-3 text-sm">
              <span class="min-w-0 truncate text-ink">
                {signer.name}
                <Show when={signer.you}>
                  <span class="text-ink-muted">
                    {' '}
                    · {t('demoSynclogin.apprContractYou')}
                  </span>
                </Show>
              </span>
              <Show
                when={signer.signed}
                fallback={
                  <Badge variant="outline" size="xs">
                    <ClockIcon class="size-3" />
                    {t('demoSynclogin.apprContractPending')}
                  </Badge>
                }
              >
                <Badge variant="success" size="xs">
                  <CheckCircleIcon class="size-3" />
                  {t('demoSynclogin.apprContractSigned')}
                </Badge>
              </Show>
            </li>
          )}
        </For>
      </ul>
      <p class="text-sm text-ink-muted">
        {t('demoSynclogin.apprContractCompletes')}
      </p>
    </div>
  );
}

const CALL_SECONDS = 42;

function CallBody() {
  const [playing, setPlaying] = createSignal(false);
  const [elapsed, setElapsed] = createSignal(0);
  let timer: ReturnType<typeof setInterval> | undefined;

  const stop = () => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    setPlaying(false);
  };
  const toggle = () => {
    if (playing()) return stop();
    if (elapsed() >= CALL_SECONDS) setElapsed(0);
    setPlaying(true);
    timer = setInterval(() => {
      const next = elapsed() + 1;
      setElapsed(next);
      if (next >= CALL_SECONDS) stop();
    }, 250);
  };
  onCleanup(stop);

  const clock = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  /** Transcript lines and the second each starts at. */
  const lines = () => [
    {
      at: 0,
      speaker: DEMO_VIEWER.firstName,
      text: t('demoSynclogin.apprCallLine1'),
    },
    {
      at: 9,
      speaker: t('demoSynclogin.apprCallCustomer'),
      text: t('demoSynclogin.apprCallLine2'),
    },
    {
      at: 21,
      speaker: DEMO_VIEWER.firstName,
      text: t('demoSynclogin.apprCallLine3'),
    },
    {
      at: 33,
      speaker: t('demoSynclogin.apprCallCustomer'),
      text: t('demoSynclogin.apprCallLine4'),
    },
  ];
  const current = () =>
    lines().reduce((index, line, i) => (elapsed() >= line.at ? i : index), 0);

  return (
    <div class="flex flex-col gap-3">
      <div class="flex items-center gap-3">
        <Button
          variant="secondary"
          size="icon-md"
          aria-label={
            playing()
              ? t('demoSynclogin.apprCallPause')
              : t('demoSynclogin.apprCallPlay')
          }
          onClick={toggle}
        >
          <Show when={playing()} fallback={<PlayIcon class="size-4" />}>
            <PauseIcon class="size-4" />
          </Show>
        </Button>
        <div
          class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-edge-muted"
          role="progressbar"
          aria-label={t('demoSynclogin.apprCallProgress')}
          aria-valuemin={0}
          aria-valuemax={CALL_SECONDS}
          aria-valuenow={elapsed()}
        >
          <div
            class="h-full w-full origin-left rounded-full bg-accent motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-linear"
            style={{ transform: `scaleX(${elapsed() / CALL_SECONDS})` }}
          />
        </div>
        <span class="text-xs text-ink-muted tabular-nums">
          {clock(elapsed())} / {clock(CALL_SECONDS)}
        </span>
      </div>
      <ol class="flex flex-col gap-2">
        <For each={lines()}>
          {(line, index) => (
            <li
              class="flex gap-3 text-sm"
              data-current={index() === current() && elapsed() > 0}
            >
              <span class="w-14 shrink-0 text-xs leading-6 text-ink-muted tabular-nums">
                {clock(line.at)}
              </span>
              <span
                class="min-w-0"
                classList={{
                  'text-ink': index() === current() || elapsed() === 0,
                  'text-ink-muted': index() !== current() && elapsed() > 0,
                }}
              >
                <span class="font-medium">{line.speaker}: </span>
                {line.text}
              </span>
            </li>
          )}
        </For>
      </ol>
      <p class="text-sm text-ink-muted">{t('demoSynclogin.apprCallWhat')}</p>
    </div>
  );
}

function DocumentBody(props: { amount: number }) {
  return (
    <div class="flex flex-col gap-3">
      <Facts>
        <Fact label={t('demoSynclogin.apprDocumentFile')}>
          {t('demoSynclogin.apprDocumentFileValue', { count: 4 })}
        </Fact>
        <Fact label={t('demoSynclogin.apprDocumentTotal')}>
          <span class="tabular-nums">{formatEur(props.amount)}</span>
        </Fact>
        <Fact label={t('demoSynclogin.apprDocumentTerms')}>
          {t('demoSynclogin.apprDocumentTermsValue', { days: 14 })}
        </Fact>
      </Facts>
      <Card variant="filled" offset={1} class="flex flex-col gap-1 p-3">
        <span class="text-xs font-medium text-ink-muted">
          {t('demoSynclogin.apprDocumentChange')}
        </span>
        <span class="text-sm text-ink">
          {t('demoSynclogin.apprDocumentChangeValue', { now: 8, usual: 5 })}
        </span>
      </Card>
    </div>
  );
}

function MeetingBody() {
  const start = () => {
    const day = new Date();
    day.setDate(day.getDate() + 1);
    day.setHours(10, 0, 0, 0);
    return day;
  };
  const when = () => {
    const from = start();
    const to = new Date(from.getTime() + 30 * 60_000);
    const day = new Intl.DateTimeFormat(formatLocale(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(from);
    const time = new Intl.DateTimeFormat(formatLocale(), {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `${day}, ${time.format(from)} – ${time.format(to)}`;
  };
  return (
    <Facts>
      <Fact label={t('demoSynclogin.apprMeetingWhen')}>{when()}</Fact>
      <Fact label={t('demoSynclogin.apprMeetingWho')}>
        {new Intl.ListFormat(formatLocale(), {
          style: 'long',
          type: 'conjunction',
        }).format([
          DEMO_VIEWER.name,
          demoPersonOrViewer('max').name,
          t('demoSynclogin.apprPaymentRecipientValue'),
        ])}
      </Fact>
      <Fact label={t('demoSynclogin.apprMeetingWhere')}>
        {t('demoSynclogin.apprMeetingWhereValue')}
      </Fact>
    </Facts>
  );
}

function EmailBody() {
  return (
    <div class="flex flex-col gap-3">
      <Facts>
        <Fact label={t('demoSynclogin.apprEmailTo')}>
          service@bergwerk-druck.example
        </Fact>
        <Fact label={t('demoSynclogin.apprEmailSubject')}>
          {t('demoSynclogin.apprEmailSubjectValue')}
        </Fact>
      </Facts>
      <Card
        variant="filled"
        offset={1}
        class="whitespace-pre-line p-3 text-sm text-ink"
      >
        {t('demoSynclogin.apprEmailText', { name: DEMO_VIEWER.firstName })}
      </Card>
    </div>
  );
}
