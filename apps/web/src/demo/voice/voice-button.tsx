/**
 * The microphone button of the local speech input: one button that starts
 * and stops listening, a waveform that follows the microphone while it
 * listens, and the transcript as it forms (settled words in full ink, the
 * newest words lighter until the next pass confirms them). When the model is
 * missing it offers the models folder.
 *
 * Presentational: everything comes from a `VoiceInputState`
 * (`createVoiceInputState`), which tests replace with plain accessors.
 */
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import MicrophoneIcon from '@icon/system/regular/microphone.svg?component-solid';
import StopIcon from '@icon/system/regular/stop.svg?component-solid';
import { Button, Spinner } from '@ui';
import { cn } from '@ui/utils/classname';
import { Index, Match, Show, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import type { VoiceErrorKind } from './core/types';
import type { VoiceInputState } from './create-voice-input';

const SURFACE = 'demo-voice';

function errorText(kind: VoiceErrorKind): string {
  return match(kind)
    .with('unsupported', () => t('demo.voiceUnsupported'))
    .with('no-model', () => t('demo.voiceNoModel'))
    .with('incomplete-model', () => t('demo.voiceIncompleteModel'))
    .with('microphone-denied', () => t('demo.voiceMicrophoneDenied'))
    .with('no-microphone', () => t('demo.voiceNoMicrophone'))
    .with('load-failed', () => t('demo.voiceLoadFailed'))
    .with('engine-failed', () => t('demo.voiceEngineFailed'))
    .exhaustive();
}

/** The microphone's recent levels as bars; the newest is on the right. */
export function VoiceWaveform(props: {
  levels: readonly number[];
  speaking: boolean;
  class?: string;
}) {
  return (
    <div
      aria-hidden="true"
      data-testid="demo-voice-waveform"
      data-speaking={String(props.speaking)}
      class={cn('flex h-8 shrink-0 items-center gap-[2px]', props.class)}
    >
      <Index each={props.levels}>
        {(level) => (
          <span
            class={cn(
              'w-[3px] rounded-full transition-[height,background-color] duration-75 ease-out motion-reduce:transition-none',
              props.speaking ? 'bg-accent' : 'bg-ink/30'
            )}
            style={{ height: `${Math.round(10 + level() * 90)}%` }}
          />
        )}
      </Index>
    </div>
  );
}

export function VoiceButton(props: {
  voice: VoiceInputState;
  /** Hides the transcript when the host shows the text itself. */
  transcript?: boolean;
  class?: string;
}) {
  const voice = () => props.voice;
  const state = () => voice().state();
  const listening = () => state() === 'listening';
  const loading = () => state() === 'loading';
  const label = () => {
    if (listening()) return t('demo.voiceStop');
    if (loading()) return t('demo.voiceLoadingLabel');
    return t('demo.voiceStart');
  };
  const needsFolder = () => {
    const kind = voice().error()?.kind;
    return kind === 'no-model' || kind === 'incomplete-model';
  };
  const percent = () => Math.round((voice().progress()?.ratio ?? 0) * 100);
  /** The current level as a soft ring around the button. */
  const ring = () => {
    const level = voice().levels().at(-1) ?? 0;
    return listening() ? `0 0 0 ${Math.round(2 + level * 8)}px` : '0 0 0 0';
  };
  let folderInput: HTMLInputElement | undefined;

  const chooseFolder = () => {
    if (voice().canPickFolder) {
      fireAndForget(voice().chooseFolder(), SURFACE);
    } else {
      folderInput?.click();
    }
  };

  return (
    <div
      data-testid="demo-voice"
      data-state={state()}
      data-speaking={String(voice().speaking())}
      class={cn('flex min-w-0 flex-col gap-2 text-ink text-sm', props.class)}
    >
      <div class="flex min-w-0 items-center gap-3">
        <Button
          data-testid="demo-voice-button"
          aria-label={label()}
          aria-pressed={listening()}
          aria-busy={loading()}
          tooltip={label()}
          variant={listening() ? 'accent' : 'secondary'}
          size="icon-lg"
          class="shrink-0 rounded-full transition-shadow duration-100 ease-out motion-reduce:transition-none"
          style={{
            'box-shadow': `${ring()} color-mix(in srgb, var(--color-accent) 30%, transparent)`,
          }}
          disabled={state() === 'unsupported' || loading()}
          onClick={() => fireAndForget(voice().toggle(), SURFACE)}
        >
          <Switch
            fallback={
              <MicrophoneIcon class="size-5 shrink-0 pointer-events-none" />
            }
          >
            <Match when={loading()}>
              <Spinner size="sm" />
            </Match>
            <Match when={listening()}>
              <StopIcon class="size-5 shrink-0 pointer-events-none" />
            </Match>
          </Switch>
        </Button>

        <Switch>
          <Match when={listening()}>
            <VoiceWaveform
              levels={voice().levels()}
              speaking={voice().speaking()}
            />
            <span class="min-w-0 truncate text-ink-muted">
              {voice().speaking()
                ? t('demo.voiceHearing')
                : t('demo.voiceListening')}
            </span>
          </Match>
          <Match when={loading()}>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <span class="truncate text-ink-muted">
                {t('demo.voiceLoading', { percent: percent() })}
              </span>
              <div
                role="progressbar"
                aria-label={t('demo.voiceLoadingLabel')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent()}
                class="h-1 w-full max-w-48 overflow-hidden rounded-full bg-ink/10"
              >
                <div
                  class="h-full rounded-full bg-accent transition-[width] duration-150 motion-reduce:transition-none"
                  style={{ width: `${percent()}%` }}
                />
              </div>
            </div>
          </Match>
          <Match when={voice().error()}>
            {(problem) => (
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  role="alert"
                  data-testid="demo-voice-error"
                  data-kind={problem().kind}
                  class="min-w-0 text-ink"
                >
                  {errorText(problem().kind)}
                </span>
                <Show when={needsFolder()}>
                  <Button
                    data-testid="demo-voice-choose-folder"
                    variant="secondary"
                    size="sm"
                    onClick={chooseFolder}
                  >
                    {t('demo.voiceChooseFolder')}
                  </Button>
                </Show>
              </div>
            )}
          </Match>
          <Match when={state() === 'ready' || state() === 'idle'}>
            <span class="min-w-0 truncate text-ink-muted">
              {t('demo.voiceLocalNote')}
            </span>
          </Match>
        </Switch>
      </div>

      <input
        ref={folderInput}
        data-testid="demo-voice-folder-input"
        type="file"
        class="hidden"
        aria-label={t('demo.voiceChooseFolder')}
        multiple
        // @ts-expect-error -- `webkitdirectory` is not in Solid's input attributes.
        webkitdirectory
        onChange={(event) => {
          const files = [...(event.currentTarget.files ?? [])];
          event.currentTarget.value = '';
          fireAndForget(voice().useFolderFiles(files), SURFACE);
        }}
      />

      <Show when={props.transcript !== false}>
        <p
          data-testid="demo-voice-transcript"
          aria-live="polite"
          aria-label={t('demo.voiceTranscript')}
          class="min-h-5 min-w-0 whitespace-pre-wrap wrap-anywhere leading-5"
        >
          <Index each={voice().finals()}>
            {(final) => (
              <span
                data-testid="demo-voice-final"
                data-language={final().language}
              >
                {final().text}{' '}
              </span>
            )}
          </Index>
          <Show when={voice().partial()}>
            {(partial) => (
              <span data-testid="demo-voice-partial">
                <span>{partial().stable}</span>
                <Show when={partial().stable && partial().unstable}> </Show>
                <span class="text-ink-muted">{partial().unstable}</span>
              </span>
            )}
          </Show>
        </p>
      </Show>
    </div>
  );
}
