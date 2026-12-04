// The agent's controls while it works: what it is doing, previous, pause or
// resume, next, the chapter, the speed, and stop. When the visitor takes
// over, it asks whether to continue; afterwards it offers the run again.
import { t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import ArrowClockwiseIcon from '@icon/system/regular/arrow-clockwise.svg';
import CaretLeftIcon from '@icon/system/regular/caret-left.svg';
import CaretRightIcon from '@icon/system/regular/caret-right.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import StopIcon from '@icon/system/regular/stop.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button, cn, Select, Tabs } from '@ui';
import { createMemo, type JSX, Match, Show, Switch } from 'solid-js';
import { detach } from '../../runtime/timing';
import { summaryCounts } from '../fx/caption-bar';
import { fxDock } from '../fx/dock';
import { finishedSummary } from '../fx/summary';
import { AGENT_SPEEDS, type SceneInfo } from '../runtime/agent';
import { useLiveAgent } from './context';

type ChapterOption = { id: string; title: string };

const SPEED_OPTIONS = AGENT_SPEEDS.map((speed) => ({
  value: String(speed),
  label: `${speed}×`,
}));

/** Above the phone's dock and its New button, or the window's edge on desktop. */
const BAR_PLACEMENT = {
  top: 'top-[calc(8px+var(--safe-top,0px))]',
  bottom: 'bottom-[calc(16px+var(--safe-bottom,0px))]',
  'above-dock': 'bottom-[calc(132px+var(--safe-bottom,0px))]',
};

/** The part of the window's height the cursor must be in for the bar to move away. */
const TOUCH_TOP_SHARE = 0.45;
const DESKTOP_BOTTOM_SHARE = 0.8;

/** The chapters of the run on screen, in order. */
function chaptersOf(scenes: readonly SceneInfo[]): ChapterOption[] {
  const chapters: ChapterOption[] = [];
  for (const entry of scenes) {
    if (!entry.chapterId || !entry.chapterTitle) continue;
    if (chapters.some((chapter) => chapter.id === entry.chapterId)) continue;
    chapters.push({ id: entry.chapterId, title: entry.chapterTitle });
  }
  return chapters;
}

function ChapterSelect(props: {
  chapters: ChapterOption[];
  current: ChapterOption | undefined;
  onChange: (chapterId: string) => void;
}) {
  return (
    <Select<ChapterOption>
      class="min-w-0 max-w-56"
      options={props.chapters}
      optionValue="id"
      optionTextValue="title"
      value={props.current}
      onChange={(chapter) => {
        if (chapter) props.onChange(chapter.id);
      }}
      disallowEmptySelection
      itemComponent={(itemProps) => (
        <Select.Item item={itemProps.item}>
          <Select.ItemLabel class="truncate">
            {itemProps.item.rawValue.title}
          </Select.ItemLabel>
          <Select.ItemIndicator />
        </Select.Item>
      )}
    >
      <Select.Trigger aria-label={t('demo.agentChapter')}>
        <Select.Value<ChapterOption>>
          {(state) => (
            <span class="truncate">{state.selectedOption().title}</span>
          )}
        </Select.Value>
        <Select.Icon />
      </Select.Trigger>
      <Select.Content class="max-w-[calc(100vw-1rem)]" portalScope="local">
        <Select.Listbox />
      </Select.Content>
    </Select>
  );
}

export function AgentControls() {
  const agent = useLiveAgent();
  const run = () => agent.state.run;
  const status = () => run()?.status ?? 'idle';
  const active = () =>
    status() === 'running' || status() === 'paused' || status() === 'takeover';
  const scene = () => agent.state.scenes[run()?.sceneIndex ?? 0];
  const chapters = createMemo(() => chaptersOf(agent.state.scenes));
  const currentChapter = () =>
    chapters().find((chapter) => chapter.id === scene()?.chapterId);

  const again = async () => {
    const [first] = chapters();
    if (agent.state.mode === 'tour') return agent.runTour();
    if (agent.state.mode === 'chapter' && first)
      return agent.runChapter(first.id);
    const request = agent.state.lastAnswer?.text;
    return request ? agent.ask(request) : undefined;
  };
  const replay = () => detach(again(), 'the live agent replay');

  // While the agent works the bar keeps out of the cursor's way: it sits at
  // the top on a phone and at the bottom on desktop, and changes sides while
  // the cursor works there.
  const side = (): keyof typeof BAR_PLACEMENT => {
    const share = agent.stage.state.y / window.innerHeight;
    const cursorShown = agent.stage.state.visible;
    if (isTouchDevice()) {
      return cursorShown && share < TOUCH_TOP_SHARE ? 'above-dock' : 'top';
    }
    return cursorShown && share > DESKTOP_BOTTOM_SHARE ? 'top' : 'bottom';
  };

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
      <div
        data-demo-agent-controls={status()}
        data-demo-agent-dock={active() ? undefined : fxDock.side}
        role="toolbar"
        aria-label={t('demo.agentControls')}
        class={cn(
          'menu-surface pointer-events-auto fixed left-1/2 flex max-w-[calc(100vw-16px)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2 text-sm text-ink',
          active() && BAR_PLACEMENT[side()]
        )}
        style={active() ? undefined : docked()}
      >
        <div class="flex min-w-0 items-center gap-2">
          <CursorIcon class="size-4 shrink-0 text-accent" />
          <div class="flex min-w-0 flex-col">
            <span class="truncate text-[13px] font-medium">
              {agent.state.title}
            </span>
            <span class="truncate text-xs text-ink-muted" aria-live="polite">
              <Switch>
                <Match when={status() === 'takeover'}>
                  {t('demo.agentTakeover')}
                </Match>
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
                <Match when={active()}>
                  {t('demo.agentSceneOf', {
                    index: (run()?.sceneIndex ?? 0) + 1,
                    count: run()?.sceneCount ?? 0,
                    title: scene()?.title ?? '',
                  })}
                </Match>
              </Switch>
            </span>
          </div>
        </div>

        <Show
          when={active()}
          fallback={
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
          }
        >
          <Show when={agent.state.mode === 'tour' && chapters().length > 1}>
            <ChapterSelect
              chapters={chapters()}
              current={currentChapter()}
              onChange={agent.goToChapter}
            />
          </Show>
          <div class="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('demo.agentPrevious')}
              tooltip={t('demo.agentPrevious')}
              onClick={agent.previous}
            >
              <CaretLeftIcon class="size-4 shrink-0" />
            </Button>
            <Show
              when={status() === 'running'}
              fallback={
                <Button variant="primary" size="sm" onClick={agent.resume}>
                  <PlayIcon class="size-3.5 shrink-0" />
                  {t('demo.agentResume')}
                </Button>
              }
            >
              <Button variant="secondary" size="sm" onClick={agent.pause}>
                <PauseIcon class="size-3.5 shrink-0" />
                {t('demo.agentPause')}
              </Button>
            </Show>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('demo.agentNext')}
              tooltip={t('demo.agentNext')}
              onClick={agent.next}
            >
              <CaretRightIcon class="size-4 shrink-0" />
            </Button>
          </div>
          <Tabs<string>
            aria-label={t('demo.agentSpeed')}
            options={SPEED_OPTIONS}
            value={String(agent.state.speed)}
            onChange={(value) => agent.setSpeed(Number(value))}
            size="sm"
          />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('demo.agentStop')}
            tooltip={t('demo.agentStop')}
            onClick={() => detach(agent.stop(), 'the live agent stop')}
          >
            <StopIcon class="size-4 shrink-0" />
          </Button>
        </Show>
      </div>
    </Show>
  );
}
