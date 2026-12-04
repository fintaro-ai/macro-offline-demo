/**
 * „Lokale KI (WebGPU)“: the demo panel's section for the optional local
 * model. It shows each state plainly (checking, not supported, no model,
 * not loaded, loading n %, ready, error with the prepared answers as
 * fallback) and offers the actions that state allows. Mount it anywhere in
 * demo builds: the demo panel, a settings page, a dialog.
 */

import { fireAndForget } from '@core/util/fireAndForget';
import { Button, ToggleSwitch } from '@ui';
import { cn } from '@ui/utils/classname';
import { createSignal, Match, onCleanup, Show, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import { getDemoStore } from '../../store/current';
import type { DemoLocale } from '../../store/types';
import { canRememberFolder } from '../local/folder';
import { gpuLabel } from '../local/gpu';
import {
  formatBytes,
  type LocalAiMessage,
  localAiText,
} from '../local/messages';
import {
  chooseModelFolder,
  isLocalAiFallback,
  type LocalAiState,
  loadLocalModel,
  localAiState,
  removeLocalModel,
  setLocalAiEnabled,
  subscribeLocalAi,
  unloadLocalModel,
  useModelFiles,
} from '../local-model';

function demoLocale(): DemoLocale {
  try {
    return getDemoStore().locale;
  } catch {
    return 'de';
  }
}

const TONES: Record<LocalAiState['status'], string> = {
  checking: 'bg-ink/30',
  unsupported: 'bg-ink/30',
  'no-model': 'bg-warning',
  'not-loaded': 'bg-warning',
  loading: 'bg-accent',
  ready: 'bg-success',
  error: 'bg-failure',
};

function statusText(locale: DemoLocale, state: LocalAiState): string {
  return match(state.status)
    .with('checking', () => localAiText(locale, 'checking'))
    .with('unsupported', () => localAiText(locale, 'unsupported'))
    .with('no-model', () => localAiText(locale, 'noModelShort'))
    .with('not-loaded', () => localAiText(locale, 'notLoaded'))
    .with('loading', () =>
      localAiText(locale, 'loading', {
        percent: Math.round(state.progress * 100),
      })
    )
    .with('ready', () => localAiText(locale, 'ready'))
    .with('error', () => localAiText(locale, 'error'))
    .exhaustive();
}

function detailText(locale: DemoLocale, state: LocalAiState): string {
  if (state.status === 'unsupported' && state.unsupported) {
    return localAiText(
      locale,
      `unsupported.${state.unsupported.reason}` as LocalAiMessage,
      {
        detail: state.unsupported.detail ?? '',
      }
    );
  }
  if (state.error) {
    return localAiText(locale, `error.${state.error.kind}` as LocalAiMessage, {
      detail: state.error.detail ?? '',
      count: state.error.count ?? 0,
    });
  }
  if (state.status === 'ready' && state.model) {
    return localAiText(locale, 'readyDetail', { model: state.model.name });
  }
  if (state.status === 'loading') return state.progressText;
  if (state.status === 'not-loaded') {
    if (state.folder?.complete.length)
      return state.folder.kind === 'hosted'
        ? localAiText(locale, 'hostedReady', {
            size: formatBytes(locale, state.model?.bytes ?? 0),
          })
        : localAiText(locale, 'folderReady', { name: state.folder.name });
    return localAiText(locale, 'cached');
  }
  if (state.status === 'no-model') return localAiText(locale, 'noModel');
  return '';
}

export function LocalAiSection(props: { class?: string; compact?: boolean }) {
  const locale = demoLocale();
  const text = (
    key: LocalAiMessage,
    values?: Record<string, string | number>
  ) => localAiText(locale, key, values);
  const [state, setState] = createSignal(localAiState());
  onCleanup(subscribeLocalAi(setState));
  const [busy, setBusy] = createSignal(false);
  let filesInput: HTMLInputElement | undefined;

  const run = (work: () => Promise<void>, surface: string) => {
    setBusy(true);
    fireAndForget(
      (async () => {
        try {
          await work();
        } finally {
          setBusy(false);
        }
      })(),
      surface
    );
  };

  const supported = () =>
    state().status !== 'unsupported' && state().status !== 'checking';
  const hasModel = () =>
    (state().folder?.complete.length ?? 0) > 0 || state().cached.length > 0;
  const canLoad = () =>
    supported() &&
    hasModel() &&
    (state().status === 'not-loaded' || state().status === 'error');

  return (
    <section
      data-testid="local-ai-section"
      data-status={state().status}
      data-enabled={String(state().enabled)}
      class={cn(
        'flex flex-col text-ink',
        props.compact ? 'gap-2 px-2 py-1.5 text-xs' : 'gap-3 text-sm',
        props.class
      )}
      aria-labelledby="demo-local-ai-title"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="flex min-w-0 flex-col gap-1">
          <h3
            id="demo-local-ai-title"
            class={cn(
              'font-medium text-ink',
              props.compact ? 'text-sm' : 'text-base'
            )}
          >
            {text('title')}
          </h3>
          <div
            class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted"
            data-testid="local-ai-status"
          >
            <span
              class={cn('size-2 shrink-0 rounded-full', TONES[state().status])}
            />
            <span>{statusText(locale, state())}</span>
          </div>
          <Show when={isLocalAiFallback(state())}>
            <span
              data-testid="local-ai-fallback"
              class="text-xs text-warning-ink"
            >
              {text('fallback')}
            </span>
          </Show>
        </div>
        <ToggleSwitch
          size="md"
          data-testid="local-ai-toggle"
          aria-label={text('toggle')}
          checked={state().enabled}
          disabled={!supported() || busy()}
          onChange={(checked) =>
            run(() => setLocalAiEnabled(checked), 'demo-local-ai-toggle')
          }
        />
      </div>

      <Show when={!props.compact}>
        <p class="leading-relaxed text-ink/70">{text('description')}</p>
      </Show>

      <Show when={detailText(locale, state())}>
        <p
          data-testid="local-ai-detail"
          class={cn(
            'leading-relaxed',
            state().status === 'error' ? 'text-failure-ink' : 'text-ink/70'
          )}
        >
          {detailText(locale, state())}
        </p>
      </Show>

      <Show when={state().status === 'loading'}>
        <div
          class="h-1.5 w-full overflow-hidden rounded-full bg-ink/10"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(state().progress * 100)}
        >
          <div
            class="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{
              width: `${Math.max(2, Math.round(state().progress * 100))}%`,
            }}
          />
        </div>
      </Show>

      <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-ink/70">
        <Show when={state().gpu}>
          {(gpu) => (
            <>
              <dt class="text-ink/50">{text('gpuLabel')}</dt>
              <dd class="min-w-0 truncate" data-testid="local-ai-gpu">
                {gpuLabel(gpu())} · {gpu().f16 ? text('f16Yes') : text('f16No')}
              </dd>
            </>
          )}
        </Show>
        <Show when={state().model}>
          {(model) => (
            <>
              <dt class="text-ink/50">{text('modelLabel')}</dt>
              <dd class="min-w-0 truncate">
                {model().name} · {model().f16 ? 'q4f16' : 'q4f32'} ·{' '}
                {formatBytes(locale, model().bytes)}
              </dd>
            </>
          )}
        </Show>
        <Show when={state().folder}>
          {(folder) => (
            <>
              <dt class="text-ink/50">{text('folderLabel')}</dt>
              <dd class="min-w-0 truncate" data-testid="local-ai-folder">
                {folder().kind === 'hosted'
                  ? text('hostedFolder', { path: folder().name })
                  : folder().name}
              </dd>
            </>
          )}
        </Show>
      </dl>

      <Show when={state().gpu?.fallback}>
        <p class="text-ink/60">{text('softwareGpu')}</p>
      </Show>
      <Show when={state().lastAnswer}>
        {(answer) => (
          <p class="text-ink/60">
            {text('speed', {
              tokens: answer().tokens,
              rate: new Intl.NumberFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
                maximumFractionDigits: 1,
              }).format(answer().tokensPerSecond),
            })}
          </p>
        )}
      </Show>
      <Show when={state().storage && state().cached.length}>
        <p class="text-ink/60">
          {text('storage', {
            used: formatBytes(locale, state().storage?.usage ?? 0),
            quota: formatBytes(locale, state().storage?.quota ?? 0),
          })}
        </p>
      </Show>

      <Show when={supported()}>
        <div class="flex flex-wrap gap-2">
          <Switch>
            <Match
              when={state().status === 'ready' || state().status === 'loading'}
            >
              <Button
                size="sm"
                variant="secondary"
                data-testid="local-ai-unload"
                disabled={state().status === 'loading' || busy()}
                onClick={() => run(unloadLocalModel, 'demo-local-ai-unload')}
              >
                {text('unload')}
              </Button>
            </Match>
            <Match when={true}>
              <Button
                size="sm"
                variant="secondary"
                data-testid="local-ai-choose-folder"
                disabled={busy()}
                onClick={() => run(chooseModelFolder, 'demo-local-ai-folder')}
              >
                {state().folderNeedsPermission
                  ? text('reconnectFolder')
                  : text('chooseFolder')}
              </Button>
              <Show when={canRememberFolder()}>
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="local-ai-upload-folder"
                  disabled={busy()}
                  onClick={() => filesInput?.click()}
                >
                  {text('chooseFiles')}
                </Button>
              </Show>
              <Show when={canLoad()}>
                <Button
                  size="sm"
                  variant="primary"
                  data-testid="local-ai-load"
                  disabled={busy()}
                  onClick={() =>
                    run(async () => {
                      if (!state().enabled) await setLocalAiEnabled(true);
                      else await loadLocalModel();
                    }, 'demo-local-ai-load')
                  }
                >
                  {text('load')}
                </Button>
              </Show>
            </Match>
          </Switch>
          <Show
            when={
              state().cached.length > 0 ||
              (state().folder && state().folder?.kind !== 'hosted')
            }
          >
            <Button
              size="sm"
              variant="danger-ghost"
              data-testid="local-ai-remove"
              disabled={busy() || state().status === 'loading'}
              onClick={() => run(removeLocalModel, 'demo-local-ai-remove')}
            >
              {text('remove')}
            </Button>
          </Show>
        </div>
        <input
          ref={filesInput}
          type="file"
          class="hidden"
          data-testid="local-ai-files"
          // @ts-expect-error webkitdirectory is a standard attribute TS does not type on JSX inputs
          webkitdirectory=""
          multiple
          onChange={(event) => {
            const files = [...(event.currentTarget.files ?? [])];
            event.currentTarget.value = '';
            run(() => useModelFiles(files), 'demo-local-ai-files');
          }}
        />
      </Show>

      <Show when={!props.compact}>
        <p class="text-xs text-ink/50">{text('privacy')}</p>
      </Show>
    </section>
  );
}
