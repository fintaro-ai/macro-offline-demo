// The agent's call window while it explains: a small video tile of the agent
// in a corner, styled like the app's own call player (`CallMiniPlayer`), with
// the live transcript of what it says (word by word, and what the visitor
// said), the chapter's steps, and the run's controls. It takes the place of
// the controls bar and the caption's narration while a run is on, keeps
// clear of what the cursor works on by moving to another corner, and folds
// to one sentence above the dock on a phone. Finished runs go back to the
// controls bar (`controls.tsx`).
import { interfaceLanguage, t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { isMobileWidth } from '@core/mobile/mobileWidth';
import CaretDownIcon from '@icon/system/regular/caret-down.svg';
import CaretLeftIcon from '@icon/system/regular/caret-left.svg';
import CaretRightIcon from '@icon/system/regular/caret-right.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import CircleIcon from '@icon/system/regular/circle.svg';
import CornersOutIcon from '@icon/system/regular/corners-out.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PhoneDisconnectIcon from '@icon/system/regular/phone-disconnect.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import SpeakerHighIcon from '@icon/system/regular/speaker-high.svg';
import SpeakerSlashIcon from '@icon/system/regular/speaker-slash.svg';
import { Telemetry } from '@macro-inc/observability';
import { Button, cn, Select } from '@ui';
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  type JSX,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { CallLiveChip } from '../../../features/channel/Call/components/CallLiveChip';
import { detach } from '../../runtime/timing';
import { spokenLanguageFor } from '../call/agent-call';
import { type Box, oversized } from '../fx/geometry';
import { usePersona } from '../persona/context';
import { PersonaAvatar } from '../persona/persona-avatar';
import type { SceneInfo } from '../runtime/agent';
import { prefersReducedMotion } from '../runtime/stage';
import { useLiveAgent } from './context';
import { useExplainVoice } from './explain-voice';
import {
  appendLine,
  type Corner,
  type CornerInsets,
  currentSentence,
  type ExplainWindowAction,
  explainSteps,
  initialView,
  pickCorner,
  reduceView,
  spokenPart,
  type TranscriptLine,
} from './explain-window-model';
import { AgentSpeedTabs } from './speed-tabs';

type ChapterOption = { id: string; title: string };

/** The window's distance from the edges; a phone keeps above its dock. */
const DESKTOP_INSETS: CornerInsets = { side: 16, top: 16, bottom: 16 };
const PHONE_INSETS: CornerInsets = { side: 8, top: 12, bottom: 132 };
/** What the window keeps clear of around the cursor's point. */
const CURSOR_BOX = { left: -8, top: -8, width: 48, height: 48 };
/** How often the word-by-word transcript moves on. */
const WORD_TICK_MS = 60;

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
      class="min-w-0 flex-1"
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

/** A part of the window that opens and closes, like a call panel's section. */
function Section(props: {
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  children: JSX.Element;
}) {
  return (
    <section class="border-t border-edge-muted px-3 py-2">
      <button
        type="button"
        class="flex w-full items-center gap-1.5 rounded text-left text-xs font-medium text-ink-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-accent"
        aria-expanded={props.open}
        aria-controls={props.id}
        onClick={props.onToggle}
      >
        <CaretDownIcon
          class={cn(
            'size-3.5 shrink-0 transition-transform motion-reduce:transition-none',
            !props.open && 'rotate-180'
          )}
        />
        <span class="truncate">{props.title}</span>
      </button>
      <Show when={props.open}>
        <div id={props.id} class="pt-2">
          {props.children}
        </div>
      </Show>
    </section>
  );
}

function boxOf(rect: DOMRect): Box {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

/** The app's call player, when a call is on: the window keeps clear of it. */
function callPlayerBox(): Box | undefined {
  const player = document
    .querySelector('[data-call-player-participant]')
    ?.closest('[role="region"]');
  return player ? boxOf(player.getBoundingClientRect()) : undefined;
}

function cornerStyle(corner: Corner, insets: CornerInsets): JSX.CSSProperties {
  const side = `${insets.side}px`;
  return {
    left: corner.endsWith('left') ? side : 'auto',
    right: corner.endsWith('right') ? side : 'auto',
    top: corner.startsWith('top')
      ? `calc(${insets.top}px + var(--safe-top, 0px))`
      : 'auto',
    bottom: corner.startsWith('bottom')
      ? `calc(${insets.bottom}px + var(--safe-bottom, 0px))`
      : 'auto',
  };
}

export function ExplainWindow() {
  const agent = useLiveAgent();
  const persona = usePersona();
  const voice = useExplainVoice();
  const stage = agent.stage.state;
  const phone = () => isTouchDevice() && isMobileWidth();
  const insets = () => (phone() ? PHONE_INSETS : DESKTOP_INSETS);

  const run = () => agent.state.run;
  const status = () => run()?.status ?? 'idle';
  const scene = () => agent.state.scenes[run()?.sceneIndex ?? 0];
  const steps = createMemo(() => explainSteps(agent.state.scenes, scene()?.id));
  const currentStep = () =>
    steps().findIndex((step) => step.state === 'current') + 1;
  const chapters = createMemo(() => chaptersOf(agent.state.scenes));
  const currentChapter = () =>
    chapters().find((chapter) => chapter.id === scene()?.chapterId);

  const [view, setView] = createSignal(initialView(phone()));
  const [corner, setCorner] = createSignal<Corner>('bottom-right');
  const [lines, setLines] = createSignal<readonly TranscriptLine[]>([]);
  const [lineStart, setLineStart] = createSignal(performance.now());
  const [now, setNow] = createSignal(performance.now());
  const startedAt = new Date().toISOString();
  let root: HTMLDivElement | undefined;
  let log: HTMLOListElement | undefined;

  /** One span per press in the window: which control, where, in which mode. */
  const traced = (action: string, perform: () => void) => () => {
    const span = Telemetry.span('demo.agent_window.action');
    span.setAttr('agent_window.action', action);
    span.setAttr('agent_window.corner', corner());
    span.setAttr('agent_window.mode', agent.state.mode ?? 'none');
    span.setAttr('agent_window.phone', phone());
    perform();
    span.end();
  };
  const toggle = (action: ExplainWindowAction) =>
    traced(action, () => setView((current) => reduceView(current, action)));

  // What the agent says, as it says it, and what the visitor asked.
  createEffect(
    on(
      () => stage.bubble,
      (text) => {
        if (!text) return;
        setLines((current) => appendLine(current, 'agent', text));
        setLineStart(performance.now());
        if (voice.audible() && !voice.inCall()) {
          detach(
            voice.narration.speak(text, spokenLanguageFor(interfaceLanguage())),
            'the agent window line'
          );
        }
      }
    )
  );
  let heard = agent.state.transcript.length;
  createEffect(
    on(
      () => agent.state.transcript.length,
      (count) => {
        const fresh = agent.state.transcript.slice(heard, count);
        heard = count;
        for (const entry of fresh) {
          if (entry.from === 'visitor')
            setLines((current) => appendLine(current, 'visitor', entry.text));
        }
      },
      { defer: true }
    )
  );

  const lastAgentLine = () =>
    [...lines()].reverse().find((line) => line.from === 'agent');
  const reducedMotion = prefersReducedMotion();
  const spoken = (line: TranscriptLine) =>
    line === lastAgentLine()
      ? spokenPart(
          line.text,
          now() - lineStart(),
          agent.state.speed,
          reducedMotion
        )
      : line.text;
  const speaking = () => {
    const line = lastAgentLine();
    return (
      status() === 'running' &&
      line !== undefined &&
      spoken(line).length < line.text.length
    );
  };

  // The words move on while the newest line is still being said.
  createEffect(
    on(lastAgentLine, (line) => {
      if (!line || reducedMotion) return;
      const timer = setInterval(() => {
        setNow(performance.now());
        if (spoken(line).length >= line.text.length) clearInterval(timer);
      }, WORD_TICK_MS);
      onCleanup(() => clearInterval(timer));
    })
  );

  // The newest line stays in view.
  createEffect(
    on(
      () => lines().length,
      () => {
        if (log) log.scrollTop = log.scrollHeight;
      }
    )
  );

  // The window keeps clear of what the cursor points at, the cursor and the
  // app's call player, measured at most once a frame.
  let frame = 0;
  const place = () => {
    frame = 0;
    if (!root) return;
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const avoid: Box[] = [];
    const focused =
      stage.focus === undefined ? undefined : agent.stage.focused();
    if (focused) {
      const box = boxOf(focused.getBoundingClientRect());
      if (!oversized(box, viewport)) avoid.push(box);
    }
    if (stage.visible) {
      avoid.push({
        ...CURSOR_BOX,
        left: stage.x + CURSOR_BOX.left,
        top: stage.y + CURSOR_BOX.top,
      });
    }
    const player = callPlayerBox();
    if (player) avoid.push(player);
    const size = { width: root.offsetWidth, height: root.offsetHeight };
    const next = pickCorner(corner(), size, viewport, avoid, insets());
    if (next === corner()) return;
    const span = Telemetry.span('demo.agent_window.move');
    span.setAttr('agent_window.from', corner());
    span.setAttr('agent_window.to', next);
    setCorner(next);
    span.end();
  };
  const schedulePlace = () => {
    if (!frame) frame = requestAnimationFrame(place);
  };
  createEffect(
    on(
      () => [stage.x, stage.y, stage.focus, stage.visible, view().expanded],
      schedulePlace
    )
  );
  onMount(() => {
    window.addEventListener('resize', schedulePlace);
    onCleanup(() => {
      window.removeEventListener('resize', schedulePlace);
      cancelAnimationFrame(frame);
    });
  });

  const statusText = () =>
    status() === 'takeover'
      ? t('demo.agentTakeover')
      : t('demo.agentSceneOf', {
          index: (run()?.sceneIndex ?? 0) + 1,
          count: run()?.sceneCount ?? 0,
          title: scene()?.title ?? '',
        });
  const note = () => stage.waiting || stage.note;
  const muteLabel = () =>
    voice.audible() ? t('demo.agentWindowMute') : t('demo.agentWindowUnmute');

  const controls = (
    <div class="flex items-center gap-1.5 p-2">
      <Button
        variant="secondary"
        size="icon-md"
        aria-label={t('demo.agentPrevious')}
        tooltip={t('demo.agentPrevious')}
        onClick={traced('previous', agent.previous)}
      >
        <CaretLeftIcon class="size-4" />
      </Button>
      <Show
        when={status() === 'running'}
        fallback={
          <Button
            variant="primary"
            size="icon-md"
            aria-label={t('demo.agentResume')}
            tooltip={t('demo.agentResume')}
            onClick={traced('resume', agent.resume)}
          >
            <PlayIcon class="size-4" />
          </Button>
        }
      >
        <Button
          variant="secondary"
          size="icon-md"
          aria-label={t('demo.agentPause')}
          tooltip={t('demo.agentPause')}
          onClick={traced('pause', agent.pause)}
        >
          <PauseIcon class="size-4" />
        </Button>
      </Show>
      <Button
        variant="secondary"
        size="icon-md"
        aria-label={t('demo.agentNext')}
        tooltip={t('demo.agentNext')}
        onClick={traced('next', agent.next)}
      >
        <CaretRightIcon class="size-4" />
      </Button>
      <Button
        variant={voice.audible() ? 'secondary' : 'danger'}
        size="icon-md"
        aria-label={muteLabel()}
        tooltip={muteLabel()}
        onClick={traced('mute', () => voice.setAudible(!voice.audible()))}
      >
        <Show
          when={voice.audible()}
          fallback={<SpeakerSlashIcon class="size-4" />}
        >
          <SpeakerHighIcon class="size-4" />
        </Show>
      </Button>
      <span class="flex-1" />
      <Button
        variant="danger"
        size="icon-md"
        class="min-w-11"
        aria-label={t('demo.agentStop')}
        tooltip={t('demo.agentStop')}
        onClick={traced('end', () => detach(agent.stop(), 'the agent stop'))}
      >
        <PhoneDisconnectIcon class="size-4" />
      </Button>
    </div>
  );

  return (
    <Show when={!agent.state.panelOpen}>
      <div
        ref={root}
        role="region"
        aria-label={t('demo.agentWindowLabel', { name: persona().name })}
        data-demo-agent-controls={status()}
        data-demo-agent-window={corner()}
        class={cn(
          'menu-surface pointer-events-auto fixed flex max-h-[calc(100dvh-24px)] flex-col overflow-x-hidden overflow-y-auto rounded-2xl text-ink',
          phone() ? 'w-[min(20rem,calc(100vw-16px))]' : 'w-80'
        )}
        style={cornerStyle(corner(), insets())}
      >
        <Switch>
          <Match when={phone() && !view().expanded}>
            <button
              type="button"
              data-demo-agent-window-expand
              class="flex w-full items-center gap-3 px-3 pt-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-expanded={false}
              aria-label={t('demo.agentWindowShowMore')}
              onClick={toggle('toggle-expanded')}
            >
              <PersonaAvatar
                class={cn(
                  'size-10',
                  speaking() && 'outline-2 -outline-offset-2 outline-success'
                )}
              />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate text-xs text-ink-muted">
                  {persona().name}
                </span>
                <span class="line-clamp-2 text-sm leading-5" aria-live="polite">
                  {currentSentence(
                    (() => {
                      const line = lastAgentLine();
                      return line ? spoken(line) : statusText();
                    })()
                  )}
                </span>
              </span>
            </button>
          </Match>
          <Match when={true}>
            <div class="flex items-center gap-2 px-3 py-2">
              <span class="min-w-0 flex-1 truncate text-sm font-semibold">
                {persona().name}
              </span>
              <CallLiveChip bare hideWave startedAt={startedAt} />
              <Show when={phone()}>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-expanded={true}
                  aria-label={t('demo.agentWindowShowLess')}
                  onClick={toggle('toggle-expanded')}
                >
                  <CaretDownIcon class="size-4" />
                </Button>
              </Show>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('demo.agentWindowOpenPanel')}
                tooltip={t('demo.agentWindowOpenPanel')}
                onClick={traced('open-panel', agent.openPanel)}
              >
                <CornersOutIcon class="size-4" />
              </Button>
            </div>
            <div
              class={cn(
                'relative mx-2 flex min-h-36 items-center justify-center overflow-hidden rounded-xl bg-panel',
                speaking() && 'outline-2 -outline-offset-2 outline-success'
              )}
            >
              <PersonaAvatar
                class={cn(
                  'size-16 text-2xl',
                  speaking() && 'outline-2 -outline-offset-2 outline-success'
                )}
              />
              <span class="absolute bottom-2 left-2 max-w-[calc(100%-16px)] truncate rounded bg-surface/80 px-2 py-1 text-sm">
                {persona().name}
              </span>
            </div>
            <p
              class="truncate px-3 pt-2 text-xs text-ink-muted"
              aria-live="polite"
            >
              {statusText()}
            </p>
            <Section
              id="demo-agent-window-transcript"
              title={t('demo.agentWindowTranscript')}
              open={view().transcriptOpen}
              onToggle={toggle('toggle-transcript')}
            >
              <ol
                ref={log}
                role="log"
                data-demo-agent-window-transcript
                class="flex max-h-40 flex-col gap-1.5 overflow-y-auto text-sm leading-5"
              >
                <Show when={lines().length === 0}>
                  <li class="text-xs text-ink-muted">
                    {t('demo.agentWindowEmpty')}
                  </li>
                </Show>
                <For each={lines()}>
                  {(line) => (
                    <li
                      data-demo-agent-window-line={line.from}
                      class={
                        line.from === 'visitor'
                          ? 'self-end rounded-xl bg-accent-bg px-2.5 py-1'
                          : 'self-start'
                      }
                    >
                      <span class="sr-only">
                        {line.from === 'visitor'
                          ? t('demo.agentWindowYou')
                          : persona().name}
                        :{' '}
                      </span>
                      <span class="relative block">
                        <span class="opacity-0">{line.text}</span>
                        <span aria-hidden="true" class="absolute inset-0">
                          {spoken(line)}
                        </span>
                      </span>
                    </li>
                  )}
                </For>
              </ol>
              <Show when={note()}>
                {(text) => (
                  <p class="pt-1.5 text-xs text-ink-muted">{text()}</p>
                )}
              </Show>
            </Section>
            <Show when={steps().length > 0}>
              <Section
                id="demo-agent-window-steps"
                title={t('demo.agentWindowSteps', {
                  index: currentStep(),
                  count: steps().length,
                })}
                open={view().stepsOpen}
                onToggle={toggle('toggle-steps')}
              >
                <ol
                  data-demo-agent-window-steps
                  class="flex max-h-36 flex-col gap-1 overflow-y-auto text-sm"
                >
                  <For each={steps()}>
                    {(step) => (
                      <li
                        data-demo-agent-window-step={step.state}
                        aria-current={
                          step.state === 'current' ? 'step' : undefined
                        }
                        class={cn(
                          'flex items-center gap-2 rounded-md px-1.5 py-1',
                          step.state === 'current' &&
                            'bg-accent-bg font-medium text-ink',
                          step.state === 'next' && 'text-ink-muted'
                        )}
                      >
                        <Switch>
                          <Match when={step.state === 'done'}>
                            <CheckCircleIcon
                              class="size-4 shrink-0 text-accent"
                              aria-label={t('demo.agentWindowStepDone')}
                            />
                          </Match>
                          <Match when={step.state === 'current'}>
                            <span class="flex size-4 shrink-0 items-center justify-center">
                              <span class="size-2.5 rounded-full bg-accent" />
                            </span>
                          </Match>
                          <Match when={true}>
                            <CircleIcon class="size-4 shrink-0 text-ink-extra-muted" />
                          </Match>
                        </Switch>
                        <span class="min-w-0 truncate">{step.title}</span>
                      </li>
                    )}
                  </For>
                </ol>
              </Section>
            </Show>
            <div class="flex flex-wrap items-center gap-2 border-t border-edge-muted px-3 py-2">
              <Show when={agent.state.mode === 'tour' && chapters().length > 1}>
                <ChapterSelect
                  chapters={chapters()}
                  current={currentChapter()}
                  onChange={agent.goToChapter}
                />
              </Show>
              <AgentSpeedTabs />
            </div>
          </Match>
        </Switch>
        {controls}
      </div>
    </Show>
  );
}
