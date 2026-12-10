/**
 * What the visitor sees of live editing, as components that take props and
 * know no session: the stack of agent chips, the agents' cursors and
 * selections over the editor, and the control bar. `layer.tsx` feeds them.
 */
import { t } from '@app/lib/i18n';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import StopIcon from '@icon/system/regular/stop.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button, Tabs } from '@ui';
import { cn } from '@ui/utils/classname';
import { createMemo, For, Index, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { LIVE_SPEEDS } from './cadence';
import type { PlacedAnchor } from './overlay';
import {
  AGENT_PALETTES,
  type ChipLine,
  chipLine,
  flagSide,
} from './presence-model';
import {
  type AgentState,
  isActiveStatus,
  type SessionSnapshot,
} from './session';
import type { AgentRole, Rect } from './types';

/** Marks everything the layer draws that belongs to the live edit, so the visitor's own keys are told apart (`user-input.ts`). */
const UI_ATTRIBUTE = { 'data-demo-live-edit-ui': '' } as const;

const ROLE_KEYS: Record<AgentRole, Parameters<typeof t>[0]> = {
  writer: 'demoLiveEdit.roleWriter',
  editor: 'demoLiveEdit.roleEditor',
  analyst: 'demoLiveEdit.roleAnalyst',
  coder: 'demoLiveEdit.roleCoder',
  designer: 'demoLiveEdit.roleDesigner',
  researcher: 'demoLiveEdit.roleResearcher',
  reviewer: 'demoLiveEdit.roleReviewer',
};

/** The sentence a chip says, spoken for screen readers too. */
export function chipText(line: ChipLine, name: string): string {
  return match(line)
    .with({ kind: 'status' }, ({ status }) =>
      t('demoLiveEdit.chipStatus', { name, status })
    )
    .with({ kind: 'writing' }, () => t('demoLiveEdit.chipWriting', { name }))
    .with({ kind: 'working' }, () => t('demoLiveEdit.chipWorking', { name }))
    .with({ kind: 'waiting' }, () => t('demoLiveEdit.chipWaiting', { name }))
    .with({ kind: 'done' }, () => t('demoLiveEdit.chipDone', { name }))
    .with({ kind: 'paused' }, () => t('demoLiveEdit.chipPaused', { name }))
    .exhaustive();
}

/**
 * One chip per agent, stacked, each with its colour dot, name, role and what
 * it does. The list is a polite live region: a change of state is read out
 * without taking the reader away from what they are doing.
 */
export function AgentChips(props: {
  agents: readonly AgentState[];
  paused: boolean;
}) {
  return (
    <ul
      data-demo-live-chips
      aria-live="polite"
      aria-atomic="false"
      aria-label={t('demoLiveEdit.chipsLabel')}
      class="m-0 flex list-none flex-col gap-1 p-0"
    >
      <Index each={props.agents}>
        {(agent) => {
          const line = createMemo(() => chipLine(agent(), props.paused));
          const palette = () => AGENT_PALETTES[agent().color];
          return (
            <li
              data-demo-live-chip={agent().id}
              data-activity={agent().activity}
              class="flex min-w-0 items-center gap-2 rounded-full px-1 py-0.5 text-xs text-ink"
            >
              <span
                aria-hidden="true"
                class={cn(
                  'size-2.5 shrink-0 rounded-full',
                  agent().activity === 'writing' &&
                    !props.paused &&
                    'animate-pulse motion-reduce:animate-none'
                )}
                style={{ background: palette().solid }}
              />
              <span class="min-w-0 truncate font-medium">
                {chipText(line(), agent().name)}
              </span>
              <span class="shrink-0 text-ink-muted">
                {t(ROLE_KEYS[agent().role])}
              </span>
            </li>
          );
        }}
      </Index>
    </ul>
  );
}

/** A caret is two pixels wide; a selection takes its rects as they are. */
function CaretMark(props: {
  rect: Rect;
  name: string;
  color: string;
  ink: string;
  flag?: 'above' | 'after';
}) {
  const side = () =>
    flagSide(
      {
        left: props.rect.left,
        top: props.rect.top,
        width: props.rect.width,
        height: props.rect.height,
      },
      props.flag,
      { viewportWidth: window.innerWidth, name: props.name }
    );
  return (
    <span
      data-demo-live-caret
      class="absolute"
      style={{
        left: `${props.rect.left}px`,
        top: `${props.rect.top}px`,
        width: `${Math.max(2, props.rect.width)}px`,
        height: `${props.rect.height}px`,
        background: props.color,
        'border-radius': '1px',
      }}
    >
      <span
        data-demo-live-flag
        class="absolute left-0 whitespace-nowrap rounded-md px-1.5 py-px text-[11px] leading-4 font-medium"
        style={{
          background: props.color,
          color: props.ink,
          ...(side() === 'above'
            ? { bottom: '100%', 'margin-bottom': '2px' }
            : side() === 'below'
              ? { top: '100%', 'margin-top': '2px' }
              : {
                  left: '100%',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  'margin-left': '4px',
                }),
        }}
      >
        {props.name}
      </span>
    </span>
  );
}

/**
 * The agents' cursors, selections and boxes over the page. `tick` changes as
 * the page scrolls or the text reflows; the anchors are asked for their rects
 * again then. The overlay never takes a pointer event.
 */
export function AgentCursors(props: {
  placed: readonly PlacedAnchor[];
  agents: readonly AgentState[];
  tick: number;
}) {
  const agentOf = (id: string) => props.agents.find((each) => each.id === id);
  return (
    <div
      data-demo-live-cursors
      aria-hidden="true"
      class="pointer-events-none fixed inset-0 z-float overflow-hidden"
    >
      <For each={props.placed}>
        {(placed) => {
          const agent = () => agentOf(placed.agentId);
          const rects = createMemo(() => {
            // Reading the tick makes the anchor's rects asked for again.
            void props.tick;
            return placed.anchor.rects();
          });
          return (
            <Show when={agent()}>
              {(known) => {
                const palette = () => AGENT_PALETTES[known().color];
                return (
                  <div
                    data-demo-live-cursor={placed.agentId}
                    data-kind={placed.anchor.kind}
                    aria-label={t('demoLiveEdit.cursorLabel', {
                      name: known().name,
                    })}
                  >
                    <For each={rects()}>
                      {(rect, index) =>
                        placed.anchor.kind === 'caret' ? (
                          <CaretMark
                            rect={rect}
                            name={known().name}
                            color={palette().solid}
                            ink={palette().ink}
                            flag={placed.anchor.flag}
                          />
                        ) : (
                          <span
                            data-demo-live-selection
                            class="absolute rounded-sm"
                            style={{
                              left: `${rect.left}px`,
                              top: `${rect.top}px`,
                              width: `${rect.width}px`,
                              height: `${rect.height}px`,
                              background: palette().soft,
                              ...(placed.anchor.kind === 'box'
                                ? { outline: `2px solid ${palette().solid}` }
                                : {}),
                            }}
                          >
                            <Show when={index() === 0}>
                              <span
                                class="absolute left-0 whitespace-nowrap rounded-md px-1.5 py-px text-[11px] leading-4 font-medium"
                                style={{
                                  background: palette().solid,
                                  color: palette().ink,
                                  bottom: '100%',
                                  'margin-bottom': '2px',
                                }}
                              >
                                {known().name}
                              </span>
                            </Show>
                          </span>
                        )
                      }
                    </For>
                  </div>
                );
              }}
            </Show>
          );
        }}
      </For>
    </div>
  );
}

/** What the bar says about the run. */
export function statusText(state: SessionSnapshot): string {
  return match(state.status)
    .with('idle', () => '')
    .with('preparing', () => t('demoLiveEdit.statusPreparing'))
    .with('running', () => t('demoLiveEdit.statusRunning'))
    .with('paused', () =>
      state.pauseReason === 'input'
        ? t('demoLiveEdit.statusPausedInput')
        : t('demoLiveEdit.statusPaused')
    )
    .with('finished', () => t('demoLiveEdit.statusFinished'))
    .with('stopped', () => t('demoLiveEdit.statusStopped'))
    .with('failed', () => t('demoLiveEdit.statusFailed'))
    .exhaustive();
}

export type ControlBarProps = {
  state: SessionSnapshot;
  onPause(): void;
  onResume(): void;
  onStop(): void;
  onRestart(): void;
  onSpeed(speed: number): void;
  onClose(): void;
};

/**
 * Pause or resume, stop, the three speeds, and, once the run is over, start
 * again and close. Every button has a name; the status is a polite live
 * region so a pause the visitor caused by typing is announced.
 */
export function ControlBar(props: ControlBarProps) {
  const playing = () => props.state.status === 'running';
  const paused = () => props.state.status === 'paused';
  const active = () => isActiveStatus(props.state.status);
  const over = () =>
    props.state.status === 'finished' ||
    props.state.status === 'stopped' ||
    props.state.status === 'failed';
  return (
    <div
      data-demo-live-bar
      data-status={props.state.status}
      role="group"
      aria-label={t('demoLiveEdit.barLabel')}
      class="flex flex-wrap items-center gap-x-2 gap-y-1"
    >
      <output
        data-demo-live-status
        aria-live="polite"
        class="min-w-0 shrink px-1 text-xs text-ink-muted"
      >
        {statusText(props.state)}
      </output>
      <Show when={playing() || paused()}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={
            paused() ? t('demoLiveEdit.resume') : t('demoLiveEdit.pause')
          }
          onClick={() => (paused() ? props.onResume() : props.onPause())}
          data-demo-live-toggle={paused() ? 'resume' : 'pause'}
        >
          <Show when={paused()} fallback={<PauseIcon class="size-4" />}>
            <PlayIcon class="size-4" />
          </Show>
        </Button>
      </Show>
      <Show when={active()}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('demoLiveEdit.stop')}
          onClick={() => props.onStop()}
          data-demo-live-stop
        >
          <StopIcon class="size-4" />
        </Button>
      </Show>
      <Show when={over()}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('demoLiveEdit.restart')}
          onClick={() => props.onRestart()}
          data-demo-live-restart
        >
          <ArrowCounterClockwiseIcon class="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('demoLiveEdit.close')}
          onClick={() => props.onClose()}
          data-demo-live-close
        >
          <XIcon class="size-4" />
        </Button>
      </Show>
      <Show when={!over()}>
        <Tabs
          aria-label={t('demoLiveEdit.speedLabel')}
          options={LIVE_SPEEDS.map((speed) => ({
            value: String(speed),
            label: t('demoLiveEdit.speedValue', { speed }),
          }))}
          value={String(props.state.speed)}
          onChange={(value) => props.onSpeed(Number(value))}
          size="sm"
        />
      </Show>
    </div>
  );
}

/** The dock's content: chips above the bar. */
export function LiveDockContent(props: ControlBarProps) {
  return (
    <div class="flex min-w-0 flex-col gap-1.5" {...UI_ATTRIBUTE}>
      <AgentChips
        agents={props.state.agents}
        paused={props.state.status === 'paused'}
      />
      <ControlBar {...props} />
    </div>
  );
}
