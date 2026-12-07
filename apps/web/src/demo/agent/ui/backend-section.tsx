// "Model": the live agent panel's choice of what picks a command for a
// request: the scripted matcher (default, offline), Chrome's built-in model
// (on this device) or Claude with the presenter's API key. Built from the
// app's own RadioGroup, Select, ApiKeyInput and Buttons. Each state that does
// not work says so here; the agent then falls back to the scripted matcher.
// The key is write-only: once saved the field shows a mask, never the key.

import { t } from '@app/lib/i18n';
import type { TModel } from '@core/component/AI/constant/model';
import { ApiKeyInput, Button, RadioGroup, Select } from '@ui';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { fetchModelProvider } from '../../runtime/network';
import { detach } from '../../runtime/timing';
import { type ClaudeError, checkClaudeKey } from '../backend/anthropic';
import {
  backendChoice,
  claudeModelName,
  LIVE_AGENT_CLAUDE_MODELS,
  type LiveAgentBackendId,
  setBackendChoice,
} from '../backend/choice';
import {
  type ChromeAiStatus,
  chromeAiStatus,
  prepareChromeModel,
} from '../backend/chrome';
import {
  ANTHROPIC_KEY_PREFIX,
  forgetLiveAgentKey,
  isAnthropicKeyShape,
  liveAgentKeyStored,
  readLiveAgentKey,
  storeLiveAgentKey,
} from '../backend/key';
import {
  clearPlannerIssue,
  lastPlannerIssue,
  type PlannerIssue,
} from '../backend/planner';

const KEY_CHECK_TIMEOUT_MS = 10_000;

type KeyNote =
  | { kind: 'none' }
  | { kind: 'saved' }
  | { kind: 'shape' }
  | { kind: 'storage' }
  | { kind: 'checking' }
  | { kind: 'valid' }
  | { kind: 'failed'; error: ClaudeError };

function claudeErrorText(
  error: ClaudeError | 'timeout' | 'unavailable'
): string {
  return match(error)
    .with('unauthorized', () => t('demo.agentBackendErrorUnauthorized'))
    .with('rate-limited', () => t('demo.agentBackendErrorRateLimited'))
    .with('overloaded', () => t('demo.agentBackendErrorOverloaded'))
    .with('refused', () => t('demo.agentBackendErrorRefused'))
    .with('bad-answer', () => t('demo.agentBackendErrorBadAnswer'))
    .with('network', () => t('demo.agentBackendErrorNetwork'))
    .with('aborted', 'timeout', () => t('demo.agentBackendErrorTimeout'))
    .with('unavailable', () => t('demo.agentBackendErrorUnavailable'))
    .exhaustive();
}

function issueText(issue: PlannerIssue): string {
  return t('demo.agentBackendFellBack', {
    reason: claudeErrorText(issue.error),
  });
}

function chromeStatusText(status: ChromeAiStatus | undefined, percent: number) {
  return match(status)
    .with(undefined, () => t('demo.agentBackendChromeChecking'))
    .with('unsupported', () => t('demo.agentBackendChromeUnsupported'))
    .with('unavailable', () => t('demo.agentBackendChromeUnavailable'))
    .with('downloadable', () => t('demo.agentBackendChromeDownloadable'))
    .with('downloading', () =>
      t('demo.agentBackendChromeDownloading', { percent })
    )
    .with('available', () => t('demo.agentBackendChromeReady'))
    .exhaustive();
}

function keyNoteText(note: KeyNote): string | undefined {
  return match(note)
    .with({ kind: 'none' }, () => undefined)
    .with({ kind: 'saved' }, () => t('demo.agentBackendKeySaved'))
    .with({ kind: 'shape' }, () =>
      t('demo.agentBackendKeyShape', { prefix: ANTHROPIC_KEY_PREFIX })
    )
    .with({ kind: 'storage' }, () => t('demo.agentBackendKeyStorage'))
    .with({ kind: 'checking' }, () => t('demo.agentBackendKeyChecking'))
    .with({ kind: 'valid' }, () => t('demo.agentBackendKeyValid'))
    .with({ kind: 'failed' }, ({ error }) => claudeErrorText(error))
    .exhaustive();
}

function ChromeOption(props: {
  status: ChromeAiStatus | undefined;
  percent: number;
  onDownload: () => void;
}) {
  return (
    <div class="flex flex-col gap-1.5">
      <span
        class="text-xs leading-5 text-ink-muted"
        data-demo-agent-chrome-status
      >
        {chromeStatusText(props.status, props.percent)}
      </span>
      <Show when={props.status === 'downloadable'}>
        <Button
          variant="secondary"
          size="sm"
          class="self-start"
          onClick={() => props.onDownload()}
        >
          {t('demo.agentBackendChromeDownload')}
        </Button>
      </Show>
    </div>
  );
}

function ClaudeOptions() {
  const [draft, setDraft] = createSignal('');
  const [saved, setSaved] = createSignal(liveAgentKeyStored());
  const [note, setNote] = createSignal<KeyNote>({ kind: 'none' });
  let checking: AbortController | undefined;
  onCleanup(() => checking?.abort());

  const save = () => {
    const value = draft();
    if (!isAnthropicKeyShape(value)) {
      setNote({ kind: 'shape' });
      return;
    }
    if (!storeLiveAgentKey(value)) {
      setNote({ kind: 'storage' });
      return;
    }
    setDraft('');
    setSaved(true);
    clearPlannerIssue();
    setNote({ kind: 'saved' });
  };

  const check = async () => {
    // Read here, never kept in the component: only the request sees it.
    const key = readLiveAgentKey();
    if (!key) return;
    checking?.abort();
    const controller = new AbortController();
    checking = controller;
    const timer = setTimeout(() => controller.abort(), KEY_CHECK_TIMEOUT_MS);
    setNote({ kind: 'checking' });
    const result = await checkClaudeKey({
      fetch: fetchModelProvider,
      key,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (checking !== controller) return;
    setNote(
      result.ok ? { kind: 'valid' } : { kind: 'failed', error: result.error }
    );
  };

  const remove = () => {
    // Drop the check too, so its aborted answer cannot overwrite the note.
    checking?.abort();
    checking = undefined;
    forgetLiveAgentKey();
    setSaved(false);
    setDraft('');
    clearPlannerIssue();
    setNote({ kind: 'none' });
  };

  return (
    <div class="flex flex-col gap-2" data-demo-agent-claude>
      <Select<TModel>
        class="w-full min-w-0"
        options={[...LIVE_AGENT_CLAUDE_MODELS]}
        value={backendChoice().claudeModel}
        onChange={(model) => model && setBackendChoice({ claudeModel: model })}
        disallowEmptySelection
        itemComponent={(itemProps) => (
          <Select.Item item={itemProps.item}>
            <Select.ItemLabel class="block truncate">
              {claudeModelName(itemProps.item.rawValue)}
            </Select.ItemLabel>
            <Select.ItemIndicator />
          </Select.Item>
        )}
      >
        <Select.Trigger
          aria-label={t('demo.agentBackendClaudeModel')}
          class="w-full"
        >
          <Select.Value<TModel>>
            {(state) => (
              <span class="truncate">
                {claudeModelName(state.selectedOption())}
              </span>
            )}
          </Select.Value>
          <Select.Icon />
        </Select.Trigger>
        <Select.Content class="max-w-[calc(100vw-1rem)]" portalScope="local">
          <Select.Listbox />
        </Select.Content>
      </Select>

      <div class="flex flex-wrap items-center gap-2">
        <div class="min-w-0 flex-1 basis-56">
          <ApiKeyInput
            prefix={ANTHROPIC_KEY_PREFIX}
            saved={saved()}
            value={draft()}
            onValueChange={setDraft}
            onSubmit={save}
            aria-label={t('demo.agentBackendKeyLabel')}
            data-demo-agent-key
          />
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={!draft().trim()}
          onClick={save}
        >
          {t('demo.agentBackendKeySave')}
        </Button>
        <Show when={saved()}>
          <Button
            variant="secondary"
            size="sm"
            disabled={note().kind === 'checking'}
            onClick={() => detach(check(), 'the live agent key check')}
          >
            {t('demo.agentBackendKeyCheck')}
          </Button>
          <Button variant="secondary" size="sm" onClick={remove}>
            {t('demo.agentBackendKeyRemove')}
          </Button>
        </Show>
      </div>
      <Show when={keyNoteText(note())}>
        {(text) => (
          <span class="text-xs leading-5 text-ink" data-demo-agent-key-note>
            {text()}
          </span>
        )}
      </Show>
      <span class="text-xs leading-5 text-ink-muted">
        {saved()
          ? t('demo.agentBackendKeyPrivacy')
          : t('demo.agentBackendKeyMissing')}
      </span>
    </div>
  );
}

export function AgentBackendSection() {
  const [chrome, setChrome] = createSignal<ChromeAiStatus | undefined>();
  const [percent, setPercent] = createSignal(0);
  let alive = true;
  onCleanup(() => {
    alive = false;
  });
  onMount(() =>
    detach(
      (async () => {
        const status = await chromeAiStatus();
        if (alive) setChrome(status);
      })(),
      'the Chrome AI check'
    )
  );

  const download = () => {
    setChrome('downloading');
    setPercent(0);
    detach(
      (async () => {
        const status = await prepareChromeModel((loaded) =>
          setPercent(Math.round(loaded * 100))
        );
        if (alive) setChrome(status);
      })(),
      'the Chrome AI download'
    );
  };

  const chromeOff = () =>
    chrome() === 'unsupported' || chrome() === 'unavailable';

  return (
    <section class="flex flex-col gap-2" data-demo-agent-backend>
      <h3 class="text-[13px] font-medium text-ink">
        {t('demo.agentBackendTitle')}
      </h3>
      <RadioGroup
        value={backendChoice().backend}
        onChange={(value) => {
          if (
            value !== 'scripted' &&
            value !== 'chrome' &&
            value !== 'anthropic'
          ) {
            return;
          }
          const backend: LiveAgentBackendId = value;
          clearPlannerIssue();
          setBackendChoice({ backend });
        }}
        aria-label={t('demo.agentBackendTitle')}
        size="sm"
        class="gap-3"
      >
        <RadioGroup.Item value="scripted" class="items-start">
          <RadioGroup.ItemControl class="mt-0.5" />
          <div class="flex min-w-0 flex-col gap-0.5">
            <RadioGroup.ItemLabel class="text-sm font-medium text-ink">
              {t('demo.agentBackendScripted')}
            </RadioGroup.ItemLabel>
            <RadioGroup.ItemDescription class="text-xs leading-5 text-ink-muted">
              {t('demo.agentBackendScriptedHint')}
            </RadioGroup.ItemDescription>
          </div>
        </RadioGroup.Item>

        <RadioGroup.Item
          value="chrome"
          class="items-start"
          disabled={chromeOff() && backendChoice().backend !== 'chrome'}
        >
          <RadioGroup.ItemControl class="mt-0.5" />
          <div class="flex min-w-0 flex-col gap-0.5">
            <RadioGroup.ItemLabel class="text-sm font-medium text-ink">
              {t('demo.agentBackendChrome')}
            </RadioGroup.ItemLabel>
            <RadioGroup.ItemDescription class="text-xs leading-5 text-ink-muted">
              {t('demo.agentBackendChromeHint')}
            </RadioGroup.ItemDescription>
          </div>
        </RadioGroup.Item>

        <RadioGroup.Item value="anthropic" class="items-start">
          <RadioGroup.ItemControl class="mt-0.5" />
          <div class="flex min-w-0 flex-col gap-0.5">
            <RadioGroup.ItemLabel class="text-sm font-medium text-ink">
              {t('demo.agentBackendClaude')}
            </RadioGroup.ItemLabel>
            <RadioGroup.ItemDescription class="text-xs leading-5 text-ink-muted">
              {t('demo.agentBackendClaudeHint')}
            </RadioGroup.ItemDescription>
          </div>
        </RadioGroup.Item>
      </RadioGroup>

      <Show when={backendChoice().backend === 'chrome' || chromeOff()}>
        <ChromeOption
          status={chrome()}
          percent={percent()}
          onDownload={download}
        />
      </Show>
      <Show when={backendChoice().backend === 'anthropic'}>
        <ClaudeOptions />
      </Show>
      <Show when={lastPlannerIssue()}>
        {(issue) => (
          <span
            class="text-xs leading-5 text-ink"
            data-demo-agent-backend-issue
          >
            {issueText(issue())}
          </span>
        )}
      </Show>
    </section>
  );
}
