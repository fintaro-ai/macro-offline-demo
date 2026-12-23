// The agent's controls. While it works they live in its call window
// (`explain-window.tsx`): pause or resume, skip, mute, stop and the full
// panel, beside the transcript and the steps (a show brings its own controls,
// `../show/ui/show-bar.tsx`). Afterwards this bar offers the
// run again, with the finished run's numbers.
import { t } from '@app/lib/i18n';
import ArrowClockwiseIcon from '@icon/system/regular/arrow-clockwise.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button } from '@ui';
import { createMemo, type JSX, Match, Show, Switch } from 'solid-js';
import { detach } from '../../runtime/timing';
import { summaryCounts } from '../fx/caption-bar';
import { fxDock } from '../fx/dock';
import { finishedSummary } from '../fx/summary';
import { showState } from '../show/state';
import { useLiveAgent } from './context';
import { ExplainWindow } from './explain-window';

export function AgentControls() {
  const agent = useLiveAgent();
  const run = () => agent.state.run;
  const status = () => run()?.status ?? 'idle';
  const active = () =>
    status() === 'running' || status() === 'paused' || status() === 'takeover';

  const again = async () => {
    const first = agent.state.scenes.find((scene) => scene.chapterId);
    const { mode } = agent.state;
    if (mode === 'tour') return agent.runTour();
    if ((mode === 'chapter' || mode === 'lesson') && first?.chapterId)
      return agent.runChapter(first.chapterId, { learn: mode === 'lesson' });
    const request = agent.state.lastAnswer?.text;
    return request ? agent.ask(request) : undefined;
  };
  const replay = () => detach(again(), 'the live agent replay');

  // Once the run is over the bar docks where the effects layer measured
  // that it covers nothing the visitor needs (`fx/tracking.ts`): the bottom
  // edge, above a phone's dock, or the top when the run's last control, a
  // composer or a primary action lies at the bottom.
  const docked = (): JSX.CSSProperties => {
    if (fxDock.side === 'bottom') return { bottom: `${fxDock.inset}px` };
    return { top: `calc(${fxDock.inset}px + var(--safe-top, 0px))` };
  };
  // The summary folded into the bar: its numbers stay beside "Done".
  const summary = createMemo(() => finishedSummary(agent));
  const folded = () => (fxDock.summaryOpen ? undefined : summary());

  return (
    <Show when={run()}>
      <Show
        when={!active()}
        fallback={
          // A show has its own figure, words and controls (`../show/`).
          <Show when={!showState.on}>
            <ExplainWindow />
          </Show>
        }
      >
        <div
          data-demo-agent-controls={status()}
          data-demo-agent-dock={fxDock.side}
          role="toolbar"
          aria-label={t('demo.agentControls')}
          class="menu-surface pointer-events-auto fixed left-1/2 flex max-w-[calc(100vw-16px)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2 text-sm text-ink"
          style={docked()}
        >
          <div class="flex min-w-0 items-center gap-2">
            <CursorIcon class="size-4 shrink-0 text-accent" />
            <div class="flex min-w-0 flex-col">
              <span class="truncate text-[13px] font-medium">
                {agent.state.title}
              </span>
              <span class="truncate text-xs text-ink-muted" aria-live="polite">
                <Switch>
                  <Match when={status() === 'done'}>
                    <Show when={folded()} fallback={t('demo.agentDone')}>
                      {(counts) =>
                        [t('demo.agentDone'), ...summaryCounts(counts())].join(
                          ' · '
                        )
                      }
                    </Show>
                  </Match>
                  <Match when={status() === 'stopped'}>
                    {t('demo.agentStopped')}
                  </Match>
                  <Match when={status() === 'failed'}>
                    {t('demo.agentFailedShort')}
                  </Match>
                </Switch>
              </span>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <Button variant="secondary" size="sm" onClick={replay}>
              <ArrowClockwiseIcon class="size-3.5 shrink-0" />
              {t('demo.agentReplay')}
            </Button>
            <Button variant="ghost" size="sm" onClick={agent.openPanel}>
              {t('demo.agentOpenPanel')}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('demo.agentDismiss')}
              tooltip={t('demo.agentDismiss')}
              onClick={agent.dismiss}
            >
              <XIcon class="size-4 shrink-0" />
            </Button>
          </div>
        </div>
      </Show>
    </Show>
  );
}
