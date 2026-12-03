// The built-in tool inspector: lists the page's WebMCP tools and runs one
// with JSON arguments, the way an agent would. It needs no browser support,
// so the tools can be shown in every browser.
import { t } from '@app/lib/i18n';
import {
  ActionDialogShell,
  Badge,
  Button,
  Dialog,
  type ManagedDialogProps,
  Tabs,
} from '@ui';
import { cn } from '@ui/utils/classname';
import { createMemo, createSignal, For, Match, Show, Switch } from 'solid-js';
import { detach } from '../runtime/timing';
import { webMcp } from './instance';
import type { DemoTool, ToolCall, ToolInput, ToolOutcome } from './types';

type InspectorTab = 'tools' | 'calls' | 'how-to';

const HOW_TO_STEPS = [
  'demo.webmcpHowToStep1',
  'demo.webmcpHowToStep2',
  'demo.webmcpHowToStep3',
  'demo.webmcpHowToStep4',
] as const;

/** Arguments to start from: every required one, with its first allowed value. */
function sampleArguments(tool: DemoTool): string {
  const sample = Object.fromEntries(
    tool.inputSchema.required.map((name) => [
      name,
      tool.inputSchema.properties[name]?.enum?.[0] ?? '',
    ])
  );
  return JSON.stringify(sample, null, 2);
}

function parseArguments(text: string): ToolInput | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text.trim() || '{}');
  } catch {
    return undefined;
  }
  const isObject =
    typeof value === 'object' && value !== null && !Array.isArray(value);
  return isObject ? (value as ToolInput) : undefined;
}

function KindBadge(props: { tool: DemoTool }) {
  return (
    <span class="flex shrink-0 items-center gap-1">
      <Badge
        size="xs"
        variant={props.tool.kind === 'read' ? 'outline' : 'accent'}
      >
        {props.tool.kind === 'read'
          ? t('demo.webmcpKindRead')
          : t('demo.webmcpKindAction')}
      </Badge>
      <Show when={props.tool.consequential}>
        <Badge size="xs" variant="violet">
          {t('demo.webmcpConfirms')}
        </Badge>
      </Show>
    </span>
  );
}

function ToolRunner(props: { tool: DemoTool }) {
  const [args, setArgs] = createSignal(sampleArguments(props.tool));
  const [running, setRunning] = createSignal(false);
  const [invalid, setInvalid] = createSignal(false);
  const [outcome, setOutcome] = createSignal<ToolOutcome>();

  const run = async () => {
    const input = parseArguments(args());
    setInvalid(input === undefined);
    if (!input) return;

    setRunning(true);
    setOutcome(undefined);
    try {
      setOutcome(await webMcp()?.call(props.tool.name, input, 'inspector'));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div class="flex min-w-0 flex-col gap-3">
      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap items-center gap-2">
          <code class="text-sm font-medium text-ink">{props.tool.name}</code>
          <KindBadge tool={props.tool} />
        </div>
        <p class="text-xs leading-5 text-ink-muted">{props.tool.description}</p>
      </div>

      <details class="text-xs text-ink-muted">
        <summary class="cursor-default select-none">
          {t('demo.webmcpSchema')}
        </summary>
        <pre
          data-webmcp-schema
          class="mt-1 max-h-48 overflow-auto rounded-lg bg-hover p-2 font-mono text-[11px] leading-4 text-ink"
        >
          {JSON.stringify(props.tool.inputSchema, null, 2)}
        </pre>
      </details>

      <label class="flex flex-col gap-1 text-xs font-medium text-ink">
        {t('demo.webmcpArguments')}
        <textarea
          data-webmcp-args
          rows={4}
          spellcheck={false}
          autocapitalize="off"
          class="w-full resize-y rounded-lg border border-edge-muted bg-transparent p-2 font-mono text-xs font-normal leading-5 text-ink outline-none focus-visible:border-accent"
          aria-invalid={invalid()}
          value={args()}
          onInput={(event) => {
            setArgs(event.currentTarget.value);
            setInvalid(false);
          }}
        />
      </label>
      <Show when={invalid()}>
        <p role="alert" class="text-xs text-failure-ink">
          {t('demo.webmcpInvalidJson')}
        </p>
      </Show>

      <div>
        <Button
          data-webmcp-run
          variant="primary"
          size="sm"
          disabled={running()}
          onClick={() => detach(run(), 'the webmcp inspector')}
        >
          {running() ? t('demo.webmcpRunning') : t('demo.webmcpRun')}
        </Button>
      </div>

      <Show when={outcome()}>
        {(result) => (
          <div class="flex flex-col gap-1">
            <span class="text-xs font-medium text-ink">
              {result().ok
                ? t('demo.webmcpResult')
                : t('demo.webmcpResultFailed')}
            </span>
            <pre
              data-webmcp-result
              data-ok={String(result().ok)}
              aria-live="polite"
              class={cn(
                'max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-hover p-2 font-mono text-[11px] leading-4 text-ink',
                !result().ok && 'text-failure-ink'
              )}
            >
              {result().text}
            </pre>
          </div>
        )}
      </Show>
    </div>
  );
}

function ToolsTab() {
  const tools = createMemo(() => {
    const runtime = webMcp();
    // Reading the revision makes the list follow a rebuilt catalogue.
    return runtime && runtime.state.revision >= 0 ? runtime.tools() : [];
  });
  const [selectedName, setSelectedName] = createSignal<string>();
  const selected = () =>
    tools().find((tool) => tool.name === selectedName()) ?? tools()[0];

  return (
    <div class="grid min-h-0 gap-4 sm:grid-cols-[13rem_minmax(0,1fr)]">
      <ul
        data-webmcp-tools
        class="flex max-h-44 flex-col gap-0.5 overflow-y-auto sm:max-h-[55dvh]"
      >
        <For each={tools()}>
          {(tool) => (
            <li>
              <button
                type="button"
                data-webmcp-tool={tool.name}
                aria-current={selected()?.name === tool.name}
                class={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-hover touch:min-h-11',
                  selected()?.name === tool.name && 'bg-hover'
                )}
                onClick={() => setSelectedName(tool.name)}
              >
                <code class="min-w-0 truncate text-xs text-ink">
                  {tool.name}
                </code>
                <span
                  class={cn(
                    'size-1.5 shrink-0 rounded-full',
                    tool.kind === 'read' ? 'bg-ink/30' : 'bg-accent'
                  )}
                />
              </button>
            </li>
          )}
        </For>
      </ul>
      {/* Keyed by the tool: its arguments and result start fresh. */}
      <Show when={selected()} keyed>
        {(tool) => <ToolRunner tool={tool} />}
      </Show>
    </div>
  );
}

function callStatus(call: ToolCall): string {
  if (call.status === 'running') return t('demo.webmcpStatusRunning');
  if (call.status === 'done') return t('demo.webmcpStatusDone');
  return t('demo.webmcpStatusFailed');
}

function CallsTab() {
  const calls = () => webMcp()?.state.calls ?? [];

  return (
    <Show
      when={calls().length > 0}
      fallback={<p class="text-sm text-ink-muted">{t('demo.webmcpNoCalls')}</p>}
    >
      <ul
        data-webmcp-calls
        class="flex max-h-[55dvh] flex-col gap-2 overflow-y-auto"
      >
        <For each={calls()}>
          {(call) => (
            <li
              data-webmcp-call={call.tool}
              data-from={call.from}
              data-status={call.status}
              class="flex flex-col gap-1 rounded-lg border border-edge-muted p-2"
            >
              <div class="flex flex-wrap items-center gap-2">
                <code class="text-xs font-medium text-ink">{call.tool}</code>
                <Badge
                  size="xs"
                  variant={call.from === 'webmcp' ? 'accent' : 'outline'}
                >
                  {call.from === 'webmcp'
                    ? t('demo.webmcpCallFromAgent')
                    : t('demo.webmcpCallFromInspector')}
                </Badge>
                <span class="text-xs text-ink-muted">{callStatus(call)}</span>
              </div>
              <code class="break-all text-[11px] text-ink-muted">
                {JSON.stringify(call.input)}
              </code>
              <Show when={call.outcome}>
                {(outcome) => (
                  <pre class="max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-4 text-ink">
                    {outcome().text}
                  </pre>
                )}
              </Show>
            </li>
          )}
        </For>
      </ul>
    </Show>
  );
}

function HowToTab() {
  return (
    <div class="flex flex-col gap-3 text-sm leading-6 text-ink">
      <p>{t('demo.webmcpHowToIntro')}</p>
      <ol class="flex list-decimal flex-col gap-1 pl-5">
        <For each={HOW_TO_STEPS}>{(step) => <li>{t(step)}</li>}</For>
      </ol>
      <p class="text-xs text-ink-muted">{t('demo.webmcpHowToNote')}</p>
    </div>
  );
}

/** Opened with `openDialog` from the demo controls' WebMCP section. */
export function WebMcpInspector(props: ManagedDialogProps) {
  const [tab, setTab] = createSignal<InspectorTab>('tools');

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      position="center"
      class="w-180"
    >
      <ActionDialogShell data-demo-webmcp-inspector class="max-h-[90dvh]">
        <ActionDialogShell.Body class="space-y-4">
          <ActionDialogShell.Header>
            <ActionDialogShell.Title>
              {t('demo.webmcpInspectorTitle')}
            </ActionDialogShell.Title>
            <ActionDialogShell.Description>
              {t('demo.webmcpInspectorDescription')}
            </ActionDialogShell.Description>
          </ActionDialogShell.Header>
          <Tabs<InspectorTab>
            aria-label={t('demo.webmcpInspectorTitle')}
            options={[
              { value: 'tools', label: t('demo.webmcpTabTools') },
              { value: 'calls', label: t('demo.webmcpTabCalls') },
              { value: 'how-to', label: t('demo.webmcpTabHowTo') },
            ]}
            value={tab()}
            onChange={setTab}
            size="sm"
          />
          <Switch>
            <Match when={tab() === 'tools'}>
              <ToolsTab />
            </Match>
            <Match when={tab() === 'calls'}>
              <CallsTab />
            </Match>
            <Match when={tab() === 'how-to'}>
              <HowToTab />
            </Match>
          </Switch>
        </ActionDialogShell.Body>
        <ActionDialogShell.Footer>
          <Button variant="secondary" onClick={() => props.onOpenChange(false)}>
            {t('demo.close')}
          </Button>
        </ActionDialogShell.Footer>
      </ActionDialogShell>
    </Dialog>
  );
}
