/**
 * "Zusammen live" (S0–S5, S9, S10 inline): the @ui Dialog, a bottom sheet on
 * phones. One primary action per step, in the footer, so it stays above the
 * keyboard. Never connects without a click, except the paste of a valid
 * reply on device A (README.md).
 */
import { t } from '@app/lib/i18n';
import { isMobile } from '@core/mobile/isMobile';
import { fireAndForget } from '@core/util/fireAndForget';
import CaretDownIcon from '@icon/system/regular/caret-down.svg';
import CopyIcon from '@icon/system/regular/copy.svg';
import ShareIcon from '@icon/system/regular/share-network.svg';
import {
  Avatar,
  Button,
  cn,
  Dialog,
  Input,
  Panel,
  Spinner,
  TextField,
} from '@ui';
import { CollapseTransition } from '@ui/components/CollapseTransition';
import { CopyButton } from '@ui/components/CopyButton';
import { ResultAsync } from 'neverthrow';
import {
  createSignal,
  type JSX,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import {
  type LiveReason,
  type LiveTogether,
  looksLikeCode,
  reasonText,
  routeLabel,
} from './bridge';
import { LiveQrCode } from './qr-code';

/** The link a camera opens: the invite in the hash, or the bare code over file://. */
export function inviteLink(code: string): string {
  if (!/^https?:$/.test(location.protocol)) return code;
  return `${location.origin}${location.pathname}?demo-connect=join#offer=${code}`;
}

/** Errors about pasted text: the invite or reply on screen still stands. */
const TEXT_ERRORS: readonly LiveReason[] = [
  'bad-code',
  'not-reply',
  'not-invite',
  'stale-reply',
];

/**
 * Why this device's invite or reply can no longer connect (expired, no
 * path, …), or null while it still can. Only a new invite helps then.
 */
function endedReason(live: LiveTogether): LiveReason | null {
  const error = live.state.inlineError;
  if (error && !TEXT_ERRORS.includes(error)) return error;
  if (
    live.state.status.state === 'error' &&
    live.state.status.route === 'direct'
  )
    return live.state.status.reason ?? 'no-path';
  return null;
}

/** The inline error about pasted text, if that is what went wrong. */
function textError(live: LiveTogether): LiveReason | null {
  const error = live.state.inlineError;
  return error && TEXT_ERRORS.includes(error) ? error : null;
}

function formatRemaining(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function createNow() {
  const [now, setNow] = createSignal(Date.now());
  onMount(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    onCleanup(() => clearInterval(timer));
  });
  return now;
}

const canShare = () =>
  typeof navigator !== 'undefined' &&
  typeof navigator.share === 'function' &&
  window.isSecureContext;

/** A readonly field with copy (and share where the browser can). */
function CodeField(props: {
  value: string;
  /** What the field holds (its accessible name), not what its button does. */
  label: string;
  copyLabel: string;
  shareLabel?: string;
  /** Share is the primary way out (the phone's reply). */
  primaryShare?: boolean;
}) {
  let input: HTMLInputElement | undefined;
  const [manual, setManual] = createSignal(false);
  const copy = async () => {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(props.value);
      return true;
    }
    // Plain HTTP has no clipboard API: select the text and say how to copy it.
    input?.focus();
    input?.select();
    setManual(true);
    return false;
  };
  const share = async () => {
    if (!canShare()) return copy();
    // Closing the share sheet rejects; that is not a failure.
    await ResultAsync.fromPromise(
      navigator.share({ text: props.value }),
      () => undefined
    );
    return true;
  };
  return (
    <div class="flex flex-col gap-1.5">
      <div class="flex items-center gap-2">
        <Input
          ref={(element: HTMLInputElement) => (input = element)}
          readOnly
          value={props.value}
          size={isMobile() ? 'xl' : 'md'}
          class="min-w-0 flex-1 font-mono text-base sm:text-xs"
          aria-label={props.label}
          data-demo-live-code
          onFocus={(event) => event.currentTarget.select()}
        />
        <Show when={!props.primaryShare || !canShare()}>
          <CopyButton
            variant="secondary"
            size={isMobile() ? 'sheet' : 'md'}
            icon={<CopyIcon class="size-4" />}
            onClick={copy}
            data-demo-live-copy
          >
            {props.copyLabel}
          </CopyButton>
        </Show>
        <Show when={props.shareLabel && canShare() && !props.primaryShare}>
          <Button
            variant="ghost"
            size={isMobile() ? 'sheet' : 'md'}
            onClick={share}
          >
            <ShareIcon class="size-4" />
            {props.shareLabel}
          </Button>
        </Show>
      </div>
      <Show when={manual()}>
        <p class="text-xs text-ink-muted" role="status">
          {t('demoLiveTogether.copyManual')}
        </p>
      </Show>
    </div>
  );
}

function InlineError(props: { reason: LiveReason | null; device: string }) {
  return (
    <Show when={props.reason}>
      {(reason) => (
        <p
          class="rounded-lg bg-failure/8 px-3 py-2 text-sm text-failure"
          role="alert"
          data-demo-live-error={reason()}
        >
          {reasonText(reason(), props.device)}
        </p>
      )}
    </Show>
  );
}

function StatusLine(props: { children: JSX.Element }) {
  return (
    <p
      class="flex items-center gap-2 text-sm text-ink-muted"
      data-demo-live-status
    >
      <Spinner size="sm" decorative />
      <span>{props.children}</span>
    </p>
  );
}

function Presence() {
  return (
    <div class="flex items-center gap-6 py-1">
      <div class="flex items-center gap-2">
        <Avatar size="lg">
          <Avatar.Fallback class="text-sm font-medium">A</Avatar.Fallback>
        </Avatar>
        <span class="text-sm text-ink">{t('demoLiveTogether.thisDevice')}</span>
      </div>
      <div class="flex items-center gap-2">
        <span class="flex size-10 items-center justify-center rounded-full border border-dashed border-edge text-sm text-ink-muted">
          B
        </span>
        <span class="text-sm text-ink-muted">
          {t('demoLiveTogether.secondDevice')}
        </span>
      </div>
    </div>
  );
}

function StartScreen(props: { live: LiveTogether }) {
  const [techOpen, setTechOpen] = createSignal(false);
  return (
    <div class="flex flex-col gap-4">
      <p class="text-sm leading-6 text-ink">{t('demoLiveTogether.intro')}</p>
      <Presence />
      <Button
        variant="link"
        class="self-start px-0"
        onClick={() => props.live.openDialog('paste')}
        data-demo-live-have-invite
      >
        {t('demoLiveTogether.haveInvite')}
      </Button>
      <div class="flex flex-col border-t border-edge-muted pt-3">
        <Button
          variant="ghost"
          size="sm"
          class="self-start"
          aria-expanded={techOpen()}
          onClick={() => setTechOpen((open) => !open)}
        >
          {t('demoLiveTogether.techTitle')}
          <CaretDownIcon
            class={cn(
              'size-3.5 transition-transform',
              techOpen() && 'rotate-180'
            )}
          />
        </Button>
        <CollapseTransition open={techOpen()}>
          <div class="flex flex-col items-start gap-2 px-2 pt-2">
            <p class="text-xs leading-5 text-ink-muted">
              {t('demoLiveTogether.techBody')}
            </p>
            <Show when={netMap()}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  props.live.closeDialog();
                  netMap()?.open();
                }}
              >
                {t('demoLiveTogether.mapOpen')}
              </Button>
            </Show>
          </div>
        </CollapseTransition>
      </div>
    </div>
  );
}

/** The Netzplan add-on (`public/demo-live/map.js`), when the page has it. */
export function netMap(): { open(): void; close(): void } | undefined {
  return (
    window as unknown as { MacroNetMap?: { open(): void; close(): void } }
  ).MacroNetMap;
}

function QrSlot(props: {
  value: string | null;
  label: string;
  busy: boolean;
  /** Why the code can no longer connect; shown in its place. */
  ended: LiveReason | null;
  device: string;
}) {
  return (
    <div class="flex justify-center">
      <Switch>
        <Match when={props.ended}>
          {(reason) => (
            <div
              class="flex size-56 flex-col items-center justify-center gap-3 rounded-xl border border-edge-muted p-6 text-center mobile:size-50"
              role="alert"
              data-demo-live-ended={reason()}
              data-demo-live-error={reason()}
              data-demo-live-expired={reason() === 'expired' ? '' : undefined}
            >
              <p class="text-sm text-ink">
                {reasonText(reason(), props.device)}
              </p>
            </div>
          )}
        </Match>
        <Match when={props.busy}>
          <div class="flex size-56 items-center justify-center rounded-xl border border-edge-muted mobile:size-50">
            <Spinner size="lg" label={t('demoLiveTogether.connecting')} />
          </div>
        </Match>
        <Match when={props.value?.includes('ML2.') ? props.value : null}>
          {(value) => <LiveQrCode value={value()} label={props.label} />}
        </Match>
      </Switch>
    </div>
  );
}

function InviteScreen(props: { live: LiveTogether }) {
  const now = createNow();
  const device = () => props.live.peerName();
  const ended = () => endedReason(props.live);
  const code = () => props.live.state.code;
  const remaining = () => {
    const at = props.live.state.status.expiresAt;
    return at ? formatRemaining(at - now()) : null;
  };
  const link = () => (code() ? inviteLink(code() ?? '') : null);
  const linked = () => /^https?:$/.test(location.protocol);
  return (
    <div class="flex flex-col gap-4" data-demo-live-screen="invite">
      <QrSlot
        value={link()}
        label={t('demoLiveTogether.a11yQr')}
        busy={props.live.state.busy}
        ended={ended()}
        device={device()}
      />
      <Show when={!ended()}>
        <Show when={link()}>
          {(value) => (
            <>
              <p class="text-center text-sm text-ink-muted">
                {t('demoLiveTogether.scanHint', { device: device() })}
              </p>
              <CodeField
                value={value()}
                label={
                  linked()
                    ? t('demoLiveTogether.inviteLinkField')
                    : t('demoLiveTogether.inviteCodeField')
                }
                copyLabel={
                  linked()
                    ? t('demoLiveTogether.copyLink')
                    : t('demoLiveTogether.copyCode')
                }
                shareLabel={t('demoLiveTogether.share')}
              />
              <StatusLine>
                {t('demoLiveTogether.waiting', { device: device() })}
                <Show when={remaining()}>
                  {(time) => (
                    <> · {t('demoLiveTogether.expiresIn', { time: time() })}</>
                  )}
                </Show>
              </StatusLine>
            </>
          )}
        </Show>
      </Show>
    </div>
  );
}

function ReplyField(props: {
  live: LiveTogether;
  value: string;
  onInput: (value: string) => void;
}) {
  const device = () => props.live.peerName();
  return (
    <div class="flex flex-col gap-2 border-t border-edge-muted pt-4">
      <TextField
        class="flex flex-col gap-1.5"
        value={props.value}
        onChange={(value) => {
          // A valid paste (not a keystroke) connects at once.
          const pasted = value.length - props.value.length > 8;
          props.onInput(value);
          props.live.checkCode(value, false);
          if (pasted && looksLikeCode(value))
            fireAndForget(
              props.live.accept(value.trim()),
              'live-together-accept'
            );
        }}
      >
        <TextField.Label class="text-sm font-medium text-ink">
          {t('demoLiveTogether.replyLabel', { device: device() })}
        </TextField.Label>
        <TextField.Input
          placeholder={t('demoLiveTogether.replyPlaceholder')}
          class="font-mono text-base sm:text-sm"
          data-demo-live-reply-input
          autocomplete="off"
          spellcheck={false}
          onBlur={() => props.live.checkCode(props.value, true)}
        />
      </TextField>
      <InlineError reason={textError(props.live)} device={device()} />
    </div>
  );
}

function ScanScreen(props: { live: LiveTogether }) {
  return (
    <div class="flex flex-col gap-4" data-demo-live-screen="scan">
      <p class="text-sm leading-6 text-ink">
        {t('demoLiveTogether.joinPrivacy', {
          device: t('demoLiveTogether.deviceA'),
        })}
      </p>
      <InlineError
        reason={props.live.state.inlineError}
        device={t('demoLiveTogether.deviceA')}
      />
    </div>
  );
}

function PasteScreen(props: {
  live: LiveTogether;
  value: string;
  onInput: (value: string) => void;
}) {
  return (
    <div class="flex flex-col gap-4" data-demo-live-screen="paste">
      <TextField
        class="flex flex-col gap-1.5"
        value={props.value}
        onChange={(value) => {
          props.onInput(value);
          props.live.checkCode(value, false);
        }}
      >
        <TextField.Label class="text-sm font-medium text-ink">
          {t('demoLiveTogether.pasteInvite')}
        </TextField.Label>
        <TextField.Input
          class="font-mono text-base sm:text-sm"
          data-demo-live-paste-input
          autocomplete="off"
          spellcheck={false}
          onBlur={() => props.live.checkCode(props.value, true)}
        />
      </TextField>
      <p class="text-xs leading-5 text-ink-muted">
        {t('demoLiveTogether.joinPrivacy', {
          device: t('demoLiveTogether.deviceA'),
        })}
      </p>
      <InlineError
        reason={props.live.state.inlineError}
        device={t('demoLiveTogether.deviceA')}
      />
    </div>
  );
}

function ReplyScreen(props: { live: LiveTogether }) {
  const code = () => props.live.state.code ?? '';
  const device = () => t('demoLiveTogether.deviceA');
  const ended = () => endedReason(props.live);
  return (
    <div class="flex flex-col gap-4" data-demo-live-screen="reply">
      <QrSlot
        value={code()}
        label={t('demoLiveTogether.a11yQrReply')}
        busy={props.live.state.busy}
        ended={ended()}
        device={device()}
      />
      <Show
        when={!ended()}
        fallback={
          <p class="text-center text-sm text-ink-muted">
            {t('demoLiveTogether.askNewInvite', { device: device() })}
          </p>
        }
      >
        <p class="text-center text-sm text-ink-muted">
          {t('demoLiveTogether.replyHint', { device: device() })}
        </p>
        <CodeField
          value={code()}
          label={t('demoLiveTogether.replyField')}
          copyLabel={t('demoLiveTogether.copyReply')}
          primaryShare={isMobile()}
        />
        <StatusLine>
          {t('demoLiveTogether.waitingForAccept', { device: device() })}
        </StatusLine>
      </Show>
    </div>
  );
}

function HostScreen(props: { live: LiveTogether }) {
  const invite = () => props.live.state.status.invite;
  // Until the host answers, the link may still be refused (in use, over):
  // no invite to hand out yet, and no network to name.
  const answered = () => props.live.state.status.state === 'waiting';
  const route = () => routeLabel(props.live.state.status);
  return (
    <div class="flex flex-col gap-4" data-demo-live-screen="host">
      <Switch>
        <Match when={!answered()}>
          <StatusLine>{t('demoLiveTogether.connecting')}</StatusLine>
        </Match>
        <Match when={invite()}>
          {(value) => (
            <>
              <div class="flex justify-center">
                <LiveQrCode
                  value={value()}
                  label={t('demoLiveTogether.a11yQr')}
                />
              </div>
              <p class="text-center text-sm text-ink-muted">
                {t('demoLiveTogether.scanHint', {
                  device: t('demoLiveTogether.deviceB'),
                })}
              </p>
              <CodeField
                value={value()}
                label={t('demoLiveTogether.guestLinkField', {
                  device: t('demoLiveTogether.deviceB'),
                })}
                copyLabel={t('demoLiveTogether.copyLink')}
                shareLabel={t('demoLiveTogether.share')}
              />
            </>
          )}
        </Match>
        <Match when={true}>
          <p class="rounded-lg bg-ink/4 px-3 py-2 text-sm text-ink">
            {t('demoLiveTogether.hostGuestInTerminal')}
          </p>
        </Match>
      </Switch>
      <Show when={answered()}>
        <StatusLine>
          {t('demoLiveTogether.waiting', {
            device: t('demoLiveTogether.deviceB'),
          })}
          <Show when={route()}>{(label) => <> · {label()}</>}</Show>
        </StatusLine>
      </Show>
    </div>
  );
}

export function LiveTogetherDialog(props: { live: LiveTogether }) {
  const live = props.live;
  const [reply, setReply] = createSignal('');
  const [paste, setPaste] = createSignal('');
  const screen = () => live.state.screen;
  const size = () => (isMobile() ? 'sheet' : 'md');
  const title = () =>
    screen() === 'scan'
      ? t('demoLiveTogether.inviteFrom', {
          device: t('demoLiveTogether.deviceA'),
        })
      : t('demoLiveTogether.title');
  const backToStart = () => {
    setReply('');
    setPaste('');
    live.cancel();
  };
  const footer = () => (
    <div class="flex w-full flex-wrap items-center justify-end gap-2">
      <Switch>
        <Match when={screen() === 'start'}>
          <Button
            size={size()}
            class="max-sm:flex-1"
            onClick={() => fireAndForget(live.start(), 'live-together')}
            data-demo-live-start
          >
            {t('demoLiveTogether.start')}
          </Button>
        </Match>
        <Match when={screen() === 'invite'}>
          <Button variant="ghost" size={size()} onClick={backToStart}>
            {t('demoLiveTogether.cancel')}
          </Button>
          <Show
            when={endedReason(live)}
            fallback={
              <Button
                size={size()}
                class="max-sm:flex-1"
                disabled={!reply().trim() || live.state.busy}
                onClick={() =>
                  fireAndForget(live.accept(reply().trim()), 'live-together')
                }
                data-demo-live-connect
              >
                {t('demoLiveTogether.connect')}
              </Button>
            }
          >
            <Button
              size={size()}
              class="max-sm:flex-1"
              onClick={() => {
                setReply('');
                fireAndForget(live.start(), 'live-together');
              }}
              data-demo-live-new-invite
            >
              {t('demoLiveTogether.newInvite')}
            </Button>
          </Show>
        </Match>
        <Match when={screen() === 'scan'}>
          <Button
            variant="secondary"
            size={size()}
            onClick={() => live.closeDialog()}
          >
            {t('demoLiveTogether.cancel')}
          </Button>
          <Button
            size={size()}
            class="max-sm:flex-1"
            disabled={live.state.busy}
            onClick={() => fireAndForget(live.join(), 'live-together')}
            data-demo-live-join
          >
            {t('demoLiveTogether.join')}
          </Button>
        </Match>
        <Match when={screen() === 'paste'}>
          <Button variant="ghost" size={size()} onClick={backToStart}>
            {t('demoLiveTogether.cancel')}
          </Button>
          <Button
            size={size()}
            class="max-sm:flex-1"
            disabled={!paste().trim() || live.state.busy}
            onClick={() =>
              fireAndForget(live.join(paste().trim()), 'live-together')
            }
            data-demo-live-join
          >
            {t('demoLiveTogether.join')}
          </Button>
        </Match>
        <Match when={screen() === 'reply'}>
          <Button variant="ghost" size={size()} onClick={backToStart}>
            {t('demoLiveTogether.cancel')}
          </Button>
          <Show when={endedReason(live)}>
            <Button
              size={size()}
              class="max-sm:flex-1"
              onClick={() => {
                setPaste('');
                live.openDialog('paste');
              }}
              data-demo-live-paste-new
            >
              {t('demoLiveTogether.pasteNewInvite')}
            </Button>
          </Show>
        </Match>
        <Match when={screen() === 'host'}>
          <Button
            variant="secondary"
            size={size()}
            onClick={() => live.end()}
            data-demo-live-end
          >
            {t('demoLiveTogether.endSession')}
          </Button>
        </Match>
      </Switch>
    </div>
  );
  return (
    <Dialog
      open={live.state.dialogOpen}
      onOpenChange={(open) => {
        if (!open) live.closeDialog();
      }}
      position="center"
      class={isMobile() ? undefined : 'w-118'}
    >
      <Panel
        depth={2}
        class={isMobile() ? undefined : 'max-h-[85dvh] rounded-xl'}
        data-demo-live-dialog={screen()}
      >
        <Panel.Header class="px-5">
          <Dialog.Title class="text-[18px] leading-6 font-semibold tracking-tight">
            {title()}
          </Dialog.Title>
        </Panel.Header>
        <Panel.Body scroll={!isMobile()} class="p-5">
          <Switch>
            <Match when={screen() === 'start'}>
              <StartScreen live={live} />
            </Match>
            <Match when={screen() === 'invite'}>
              <InviteScreen live={live} />
              <Show when={live.state.code && !endedReason(live)}>
                <div class="pt-4">
                  <ReplyField live={live} value={reply()} onInput={setReply} />
                </div>
              </Show>
            </Match>
            <Match when={screen() === 'scan'}>
              <ScanScreen live={live} />
            </Match>
            <Match when={screen() === 'paste'}>
              <PasteScreen live={live} value={paste()} onInput={setPaste} />
            </Match>
            <Match when={screen() === 'reply'}>
              <ReplyScreen live={live} />
            </Match>
            <Match when={screen() === 'host'}>
              <HostScreen live={live} />
            </Match>
          </Switch>
        </Panel.Body>
        <Dialog.Footer class="justify-end px-5 py-3">{footer()}</Dialog.Footer>
      </Panel>
    </Dialog>
  );
}
