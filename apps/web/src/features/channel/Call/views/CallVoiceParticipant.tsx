import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { t } from '@app/lib/i18n';
import { MobileDrawer } from '@components/app/mobile/MobileDrawer';
import { enableSpeakingCallParticipant } from '@core/constant/featureFlags';
import { isMobile } from '@core/mobile/isMobile';
import { fireAndForget } from '@core/util/fireAndForget';
import { Popover } from '@kobalte/core/popover';
import { Badge, Button } from '@ui';
import { createSignal, onCleanup, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { useCallContext } from '../CallContext';
import { isTrustedVoiceParticipant } from '../core/voice-participant';

type VoiceControlProps = {
  compact?: boolean;
  onOpenChange?: (open: boolean) => void;
};

function VoiceControls(props: VoiceControlProps) {
  const call = useCallContext();
  const voice = call.voice;
  const flag = useFeatureFlag(enableSpeakingCallParticipant);
  const [open, setOpen] = createSignal(false);
  let triggerButton: HTMLButtonElement | undefined;
  onCleanup(() => props.onOpenChange?.(false));
  const changeOpen = (value: boolean) => {
    setOpen(value);
    props.onOpenChange?.(value);
  };
  const active = () => {
    const status = voice.status()?.status;
    return !!status && !['absent', 'stopped', 'unavailable'].includes(status);
  };
  const disabled = () =>
    voice.pending() || voice.loading() || call.isConnecting();
  const stopping = () => voice.status()?.status === 'stopping';
  const failed = () => voice.status()?.status === 'error';
  const failureLabel = () =>
    match(voice.status()?.failure)
      .with('startup_timeout', () => t('calls.voiceStartupTimeout'))
      .with('worker_lost', () => t('calls.voiceWorkerLost'))
      .with('provider_error', () => t('calls.voiceProviderError'))
      .with('expired', () => t('calls.voiceExpired'))
      .with('no_humans', () => t('calls.voiceNoHumans'))
      .with('dispatch_error', () => t('calls.voiceDispatchError'))
      .otherwise(() => t('calls.voiceError'));
  const statusLabel = () => {
    if (voice.loading()) return t('calls.voiceLoading');
    const status = voice.status();
    if (!status) {
      if (voice.error()) return t('calls.voiceCommandError');
      return t('calls.voiceUnavailable');
    }
    if (status.muted && status.status === 'paused')
      return t('calls.voiceMuted');
    return match(status.status)
      .with('connecting', () => t('calls.voiceConnecting'))
      .with('listening', () => t('calls.voiceListening'))
      .with('speaking', () => t('calls.voiceSpeaking'))
      .with('paused', () => t('calls.voicePaused'))
      .with('stopping', () => t('calls.voiceStopping'))
      .with('stopped', 'absent', () => t('calls.voiceStopped'))
      .with('error', () => t('calls.voiceError'))
      .otherwise(() => t('calls.voiceUnavailable'));
  };
  const content = () => (
    <div class="flex flex-col gap-3 p-3" data-call-voice-controls>
      <div class="flex items-center gap-2">
        <Badge variant="secondary" size="xs">
          {t('calls.voiceBadge')}
        </Badge>
        <span
          role="status"
          aria-label={t('calls.voiceParticipant')}
          aria-live="polite"
          class="text-sm"
        >
          {statusLabel()}
        </span>
      </div>
      <p class="text-xs text-ink-muted">{t('calls.voiceDisclosure')}</p>
      <p class="text-xs text-ink-muted">{t('calls.voiceReset')}</p>
      <Show when={failed()}>
        <p role="alert" class="text-xs text-failure">
          {failureLabel()}
        </p>
        <Button
          size="sm"
          disabled={
            disabled() || !flag().enabled || !voice.status()?.providerAvailable
          }
          onClick={() => voice.execute('add')}
        >
          {t('calls.voiceRestart')}
        </Button>
      </Show>
      <Show when={voice.error()}>
        <p role="alert" class="text-xs text-failure">
          {t('calls.voiceCommandError')}
        </p>
        <Button
          size="sm"
          onClick={() => fireAndForget(voice.refresh(), 'call-voice-refresh')}
        >
          {t('calls.voiceRetry')}
        </Button>
      </Show>
      <Show
        when={!active()}
        fallback={
          <>
            <Button
              size="sm"
              disabled={disabled() || stopping() || failed()}
              onClick={() =>
                voice.execute(voice.status()?.paused ? 'resume' : 'pause')
              }
            >
              {voice.status()?.paused
                ? t('calls.voiceResume')
                : t('calls.voicePause')}
            </Button>
            <Button
              size="sm"
              disabled={disabled() || stopping() || failed()}
              onClick={() =>
                voice.execute(voice.status()?.muted ? 'unmute' : 'mute')
              }
            >
              {voice.status()?.muted
                ? t('calls.voiceUnmute')
                : t('calls.voiceMute')}
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={disabled() || stopping()}
              onClick={() => voice.execute('remove')}
            >
              {t('calls.voiceRemove')}
            </Button>
          </>
        }
      >
        <Button
          size="sm"
          disabled={
            disabled() || !flag().enabled || !voice.status()?.providerAvailable
          }
          onClick={() => voice.execute('add')}
        >
          {t('calls.voiceAdd')}
        </Button>
      </Show>
    </div>
  );
  const trigger = () => (
    <Button
      ref={triggerButton}
      size={props.compact ? 'icon-md' : 'icon-lg'}
      variant={active() ? 'accent' : 'secondary'}
      aria-label={t('calls.voiceParticipant')}
      tooltip={{ content: t('calls.voiceParticipant'), disabled: open() }}
      aria-expanded={open()}
      aria-haspopup="dialog"
      onClick={() => changeOpen(!open())}
    >
      <span class="text-xs font-semibold">{t('calls.voiceBadge')}</span>
    </Button>
  );
  return (
    <Show when={flag().enabled || active()}>
      <Show
        when={isMobile()}
        fallback={
          <Popover
            open={open()}
            onOpenChange={changeOpen}
            placement="top"
            gutter={8}
          >
            <Popover.Anchor>{trigger()}</Popover.Anchor>
            <Popover.Portal
              mount={
                triggerButton?.closest<HTMLElement>('.portal-scope') ??
                undefined
              }
            >
              <Popover.Content
                class="menu-surface z-modal w-80 max-w-[calc(100vw-2rem)] rounded-xl outline-none"
                aria-label={t('calls.voiceParticipant')}
              >
                <Popover.Title class="sr-only">
                  {t('calls.voiceParticipant')}
                </Popover.Title>
                {content()}
              </Popover.Content>
            </Popover.Portal>
          </Popover>
        }
      >
        <MobileDrawer
          open={open()}
          onOpenChange={changeOpen}
          restoreFocus
          noOutsidePointerEvents
        >
          {trigger()}
          <MobileDrawer.Portal>
            <MobileDrawer.Overlay />
            <MobileDrawer.Content>
              <MobileDrawer.Handle />
              <MobileDrawer.Title class="px-6 pb-3 text-sm font-medium">
                {t('calls.voiceParticipant')}
              </MobileDrawer.Title>
              <MobileDrawer.ScrollBody>{content()}</MobileDrawer.ScrollBody>
            </MobileDrawer.Content>
          </MobileDrawer.Portal>
        </MobileDrawer>
      </Show>
    </Show>
  );
}

export function CallVoiceParticipant(props: VoiceControlProps) {
  return <VoiceControls {...props} />;
}

/** All room participants see the processing notice, including those who did not add the bot. */
export function CallVoiceDisclosure() {
  const call = useCallContext();
  const present = () => {
    call.trackVersion();
    return Array.from(call.remoteParticipants().values()).some((participant) =>
      isTrustedVoiceParticipant(participant, call.voice?.expectedParticipant())
    );
  };
  return (
    <Show when={present()}>
      <p
        data-call-voice-disclosure
        role="note"
        class="max-w-lg px-4 text-center text-xs text-ink-muted"
      >
        {t('calls.voiceDisclosureShort')}
      </p>
    </Show>
  );
}
