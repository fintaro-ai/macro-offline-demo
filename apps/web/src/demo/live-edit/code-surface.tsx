/**
 * The demo's part of the Code block (`features/block-code/component/CodeContent`):
 * it shows what an agent writes into the open file. It wraps the block's own
 * body and changes nothing until a live-edit run publishes a frame for the
 * file (`code-bridge.ts`):
 *
 * - the frame's text goes into the host's text, so the editor shows it the
 *   way it shows any text that arrives from outside (no save, no request);
 * - a frame with `split` shows the source and the preview side by side (an
 *   HTML page being written), the preview following `frame.preview`;
 * - a frame with a `panel` shows the scripted run output under the editor.
 *
 * Everything here is a component that takes props and knows no session.
 */
import { t } from '@app/lib/i18n';
import { cn } from '@ui/utils/classname';
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  For,
  type JSX,
  on,
  onCleanup,
  Show,
} from 'solid-js';
import {
  type LiveCodeFrame,
  type LivePanel,
  type LivePanelLine,
  subscribeLiveCode,
} from './code-bridge';

export type LiveCodeSurfaceProps = {
  /** The file; without it nothing is shown or subscribed. */
  documentId?: string;
  /** Hands the agent's text to the host, which holds the file's text. */
  onText: (text: string) => void;
  /** The block's own body (editor, or the plain preview). */
  children: JSX.Element;
  /** The editor, for the split. */
  source: () => JSX.Element;
  /** The preview, for the split; `html` is the page as it is to be shown. */
  preview: (html: Accessor<string>) => JSX.Element;
};

const TONE_CLASS: Record<LivePanelLine['tone'], string> = {
  info: 'text-ink',
  ok: 'text-success',
  fail: 'text-failure',
  dim: 'text-ink-extra-muted',
};

function stateLabel(state: LivePanel['state']): string {
  if (state === 'passed') return t('demoLiveEdit.panelPassed');
  if (state === 'failed') return t('demoLiveEdit.panelFailed');
  return t('demoLiveEdit.panelRunning');
}

/** The scripted terminal under the editor. */
export function LiveRunPanel(props: { panel: LivePanel }) {
  let scroller: HTMLDivElement | undefined;
  // The newest line stays in view, like a terminal.
  createEffect(
    on(
      () => props.panel.lines.length,
      () => {
        if (scroller) scroller.scrollTop = scroller.scrollHeight;
      }
    )
  );
  return (
    <section
      data-demo-live-panel
      data-state={props.panel.state}
      aria-label={t('demoLiveEdit.panelLabel')}
      class="flex max-h-[40%] min-h-0 shrink-0 flex-col border-edge-muted border-t bg-inset"
    >
      <header class="flex shrink-0 items-center gap-2 px-3 py-1.5 text-xs">
        <span class="font-medium text-ink">{props.panel.title}</span>
        <span
          data-demo-live-panel-state
          class={cn(
            'rounded-full px-2 py-0.5 font-medium',
            props.panel.state === 'passed' && 'bg-success/15 text-success-ink',
            props.panel.state === 'failed' && 'bg-failure/15 text-failure-ink',
            props.panel.state === 'running' && 'bg-accent/15 text-accent-ink'
          )}
        >
          {stateLabel(props.panel.state)}
        </span>
      </header>
      <div
        ref={scroller}
        role="log"
        aria-live="polite"
        class="min-h-0 flex-1 overflow-auto px-3 pb-2 font-mono text-xs leading-5"
      >
        <For each={props.panel.lines}>
          {(line) => (
            <div class={cn('whitespace-pre-wrap', TONE_CLASS[line.tone])}>
              {line.text}
            </div>
          )}
        </For>
      </div>
    </section>
  );
}

export function LiveCodeSurface(props: LiveCodeSurfaceProps) {
  const [frame, setFrame] = createSignal<LiveCodeFrame>();
  const previewText = createMemo(() => frame()?.preview ?? '');

  createEffect(
    on(
      () => props.documentId,
      (documentId) => {
        if (!documentId) return;
        onCleanup(
          subscribeLiveCode(documentId, (next) => {
            setFrame(next);
            if (next) props.onText(next.text);
          })
        );
      }
    )
  );

  return (
    <div
      data-demo-live-code-surface
      class="flex size-full min-h-0 min-w-0 flex-col"
    >
      <div class="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <Show when={frame()?.split} fallback={props.children}>
          <div class="@container size-full">
            <div
              data-demo-live-split
              class="flex size-full flex-col @3xl:flex-row"
            >
              <div
                data-demo-live-source
                class="relative min-h-0 min-w-0 flex-1 overflow-hidden"
              >
                {props.source()}
              </div>
              <div
                data-demo-live-preview
                class="relative min-h-0 min-w-0 flex-1 overflow-hidden border-edge-muted border-t @3xl:border-t-0 @3xl:border-l"
              >
                {props.preview(previewText)}
              </div>
            </div>
          </div>
        </Show>
      </div>
      <Show when={frame()?.panel}>
        {(panel) => <LiveRunPanel panel={panel()} />}
      </Show>
    </div>
  );
}
