import { t } from '@app/lib/i18n';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import KeyIcon from '@icon/system/regular/key.svg';
import LockKeyIcon from '@icon/system/regular/lock-key.svg';
import { Button, Dialog, HoldButton, Panel, Spinner } from '@ui';
import { createSignal, Match, onCleanup, Show, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import { PasskeyGlyph } from '../mark';
import { methodLabel, verifyPrompt } from './labels';
import { GESTURES, type Level, type Method, needsVerification } from './ladder';

/** How long the simulated key, face or mail check takes, in ms. */
const VERIFY_MS = 1400;
/** How long the confirmed state shows before the dialog closes, in ms. */
const DONE_MS = 700;

/*
 * The decision row of one approval: Decline, and the confirm control of its
 * level. Quick confirms with a tap, Standard and Critical with a press held
 * down (`HoldButton`), and any method beyond a tap then runs a simulated
 * check in a dialog: passkey, Face ID, a security key or a mailed link.
 */
export function ApprovalDecision(props: {
  level: Level;
  method: Method;
  onApprove: () => void;
  onDecline: () => void;
}) {
  const [verifying, setVerifying] = createSignal(false);

  const confirm = () => {
    if (needsVerification(props.method)) setVerifying(true);
    else props.onApprove();
  };

  const gesture = () => GESTURES[props.level];

  return (
    <>
      <p class="min-w-0 flex-1 basis-48 text-xs text-ink-muted">
        {t('demoSynclogin.apprNeeds', { method: methodLabel(props.method) })}
        {' · '}
        {reversibility(props.level)}
      </p>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => props.onDecline()}>
          {t('demoSynclogin.apprDecline')}
        </Button>
        <Switch>
          <Match when={gesture().kind === 'tap'}>
            <Button
              variant="secondary"
              size="sm"
              data-synclogin-confirm={props.level}
              onClick={confirm}
            >
              {t('demoSynclogin.apprConfirmTap')}
            </Button>
          </Match>
          <Match when={gesture().kind === 'hold'}>
            <HoldButton
              variant="secondary"
              size="sm"
              data-synclogin-confirm={props.level}
              duration={holdMs(props.level)}
              onConfirm={confirm}
            >
              {t('demoSynclogin.apprHoldApprove')}
            </HoldButton>
          </Match>
        </Switch>
      </div>
      <Show when={verifying()}>
        <VerifyDialog
          method={props.method}
          onDone={() => {
            setVerifying(false);
            props.onApprove();
          }}
          onCancel={() => setVerifying(false)}
        />
      </Show>
    </>
  );
}

function holdMs(level: Level): number {
  const gesture = GESTURES[level];
  return gesture.kind === 'hold' ? gesture.ms : 0;
}

function reversibility(level: Level): string {
  return match(level)
    .with('quick', () => t('demoSynclogin.apprReversible'))
    .with('standard', () => t('demoSynclogin.apprReversibleWindow'))
    .with('critical', () => t('demoSynclogin.apprIrreversible'))
    .exhaustive();
}

function MethodGlyph(props: { method: Method }) {
  return (
    <Switch fallback={<LockKeyIcon class="size-8" />}>
      <Match when={props.method === 'security-key'}>
        <KeyIcon class="size-8" />
      </Match>
      <Match
        when={props.method === 'passkey' || props.method === 'passkey-face-id'}
      >
        <PasskeyGlyph class="size-8" />
      </Match>
    </Switch>
  );
}

/** The simulated check: waits, shows it confirmed, then reports done. */
function VerifyDialog(props: {
  method: Method;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [done, setDone] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
    setDone(true);
    timer = setTimeout(() => props.onDone(), DONE_MS);
  }, VERIFY_MS);
  onCleanup(() => clearTimeout(timer));

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // Once confirmed, the dialog closes by itself and approves.
        if (!open && !done()) props.onCancel();
      }}
      position="center"
      visibleScrim
      class="w-[min(24rem,calc(100vw-2rem))]"
      aria-label={t('demoSynclogin.apprVerifyTitle')}
    >
      <Panel depth={2} class="rounded-xl">
        <Panel.Body class="flex flex-col items-center gap-4 p-6 text-center">
          <div class="flex size-16 items-center justify-center rounded-full bg-hover text-ink">
            <Show
              when={done()}
              fallback={<MethodGlyph method={props.method} />}
            >
              <CheckCircleIcon class="size-8 text-success" />
            </Show>
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-sm font-semibold text-ink">
              {done()
                ? t('demoSynclogin.apprVerifyDone')
                : t('demoSynclogin.apprVerifyTitle')}
            </span>
            <span class="text-sm text-ink-muted" aria-live="polite">
              {done() ? '' : verifyPrompt(props.method)}
            </span>
          </div>
          <Show when={!done()}>
            <Spinner size="md" decorative />
          </Show>
          <span class="text-xs text-ink-muted">
            {t('demoSynclogin.apprVerifyDemo')}
          </span>
          <Show when={!done()}>
            <Button
              variant="ghost"
              size="sheet"
              onClick={() => props.onCancel()}
            >
              {t('demoSynclogin.apprCancel')}
            </Button>
          </Show>
        </Panel.Body>
      </Panel>
    </Dialog>
  );
}
