/**
 * The agent team's board: one row per agent with its state, its file and an
 * Open button, a Pause button per agent, and, when the run is over, the
 * summary card. It only draws what `team-model.ts` decided; `board-mount.tsx`
 * puts it on the page and wires it to the run.
 *
 * The board is docked at the left edge, collapsible, and carries
 * `data-demo-fx-card` so the live dock keeps clear of it. On a phone it starts
 * collapsed to one line below the header.
 */
import { t } from '@app/lib/i18n';
import ArrowSquareOutIcon from '@icon/system/regular/arrow-square-out.svg';
import CaretDownIcon from '@icon/system/regular/caret-down.svg';
import CaretUpIcon from '@icon/system/regular/caret-up.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import { Button } from '@ui';
import { cn } from '@ui/utils/classname';
import { createSignal, For, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { AGENT_PALETTES } from '../../presence-model';
import type { SessionSnapshot } from '../../session';
import type { AgentRole, LiveLocale } from '../../types';
import { LIVE_EDIT_UI_ATTRIBUTE } from '../../user-input';
import type { PartStatus } from './team-control';
import {
  type BoardRow,
  boardRows,
  formatElapsed,
  progress,
  type RowState,
  summarize,
} from './team-model';
import type { TeamPartId, TeamPartKind } from './team-parts';

export type TeamBoardProps = {
  state: SessionSnapshot;
  locale: LiveLocale;
  statusOf(id: TeamPartId): PartStatus;
  /** How long the run took, for the summary; read when the run is over. */
  elapsedMs(): number;
  touch: boolean;
  onOpen(id: TeamPartId): void;
  onHold(agentId: string): void;
  onRelease(agentId: string): void;
  onRunAgain(): void;
  onClose(): void;
};

const ROLE_KEYS: Record<AgentRole, Parameters<typeof t>[0]> = {
  writer: 'demoLiveEdit.roleWriter',
  editor: 'demoLiveEdit.roleEditor',
  analyst: 'demoLiveEdit.roleAnalyst',
  coder: 'demoLiveEdit.roleCoder',
  designer: 'demoLiveEdit.roleDesigner',
  researcher: 'demoLiveEdit.roleResearcher',
  reviewer: 'demoLiveEdit.roleReviewer',
};

/** What a row says about its agent's state. */
export function stateText(state: RowState): string {
  return match(state)
    .with('writing', () => t('demoLiveTeam.stateWriting'))
    .with('waiting', () => t('demoLiveTeam.stateWaiting'))
    .with('done', () => t('demoLiveTeam.stateDone'))
    .with('paused', () => t('demoLiveTeam.statePaused'))
    .with('unavailable', () => t('demoLiveTeam.stateUnavailable'))
    .exhaustive();
}

/** What kind of file a part is, in words. */
export function kindText(kind: TeamPartKind): string {
  return match(kind)
    .with('markdown', () => t('demoLiveTeam.kindNote'))
    .with('sheet', () => t('demoLiveTeam.kindSheet'))
    .with('html', () => t('demoLiveTeam.kindHtml'))
    .with('mail', () => t('demoLiveTeam.kindMail'))
    .exhaustive();
}

function Row(props: {
  row: BoardRow;
  onOpen(id: TeamPartId): void;
  onHold(agentId: string): void;
  onRelease(agentId: string): void;
}) {
  const palette = () => AGENT_PALETTES[props.row.color];
  return (
    <li
      data-demo-team-row={props.row.agentId}
      data-state={props.row.state}
      class="flex min-w-0 flex-col gap-0.5 rounded-xl px-2 py-1.5"
    >
      <div class="flex min-w-0 items-center gap-2 text-xs">
        <span
          aria-hidden="true"
          class={cn(
            'size-2.5 shrink-0 rounded-full',
            props.row.state === 'writing' &&
              'animate-pulse motion-reduce:animate-none',
            (props.row.state === 'unavailable' || props.row.state === 'done') &&
              'opacity-60'
          )}
          style={{ background: palette().solid }}
        />
        <span class="min-w-0 truncate font-medium text-ink">
          {props.row.name}
        </span>
        <span class="shrink-0 text-ink-muted">
          {t(ROLE_KEYS[props.row.role])}
        </span>
        <span
          data-demo-team-state
          class={cn(
            'ml-auto shrink-0 rounded-full px-2 py-0.5 text-[11px]',
            props.row.state === 'done' && 'bg-ink/5 text-ink-muted',
            props.row.state === 'writing' && 'text-ink',
            props.row.state === 'waiting' && 'text-ink-muted',
            props.row.state === 'paused' && 'text-ink-muted',
            props.row.state === 'unavailable' && 'text-ink-muted'
          )}
        >
          {stateText(props.row.state)}
        </span>
      </div>
      <div class="flex min-w-0 items-center gap-1 pl-[18px]">
        <div class="min-w-0 flex-1">
          <div data-demo-team-file class="truncate text-xs text-ink">
            {props.row.fileName}
          </div>
          <div class="truncate text-[11px] text-ink-muted">
            <Show when={props.row.status} fallback={kindText(props.row.kind)}>
              {props.row.status}
            </Show>
          </div>
        </div>
        <Show when={props.row.canHold}>
          <Button
            variant="ghost"
            size="icon-sm"
            data-demo-team-hold={props.row.held ? 'resume' : 'pause'}
            aria-label={
              props.row.held
                ? t('demoLiveTeam.resumeLabel', { name: props.row.name })
                : t('demoLiveTeam.pauseLabel', { name: props.row.name })
            }
            onClick={() =>
              props.row.held
                ? props.onRelease(props.row.agentId)
                : props.onHold(props.row.agentId)
            }
          >
            <Show when={props.row.held} fallback={<PauseIcon class="size-4" />}>
              <PlayIcon class="size-4" />
            </Show>
          </Button>
        </Show>
        <Button
          variant="ghost"
          size="sm"
          disabled={!props.row.canOpen}
          data-demo-team-open={props.row.partId}
          aria-label={t('demoLiveTeam.openLabel', {
            file: props.row.fileName,
          })}
          onClick={() => props.onOpen(props.row.partId)}
        >
          <ArrowSquareOutIcon class="size-4" />
          {t('demoLiveTeam.open')}
        </Button>
      </div>
    </li>
  );
}

export function TeamBoard(props: TeamBoardProps) {
  const [collapsed, setCollapsed] = createSignal(props.touch);
  const rows = () =>
    boardRows(
      props.state.agents,
      props.state.status,
      props.statusOf,
      props.locale
    );
  const over = () =>
    props.state.status === 'finished' || props.state.status === 'stopped';
  const summary = () =>
    over() ? summarize(rows(), props.elapsedMs()) : undefined;
  const counts = () => progress(rows());
  return (
    <section
      {...{ [LIVE_EDIT_UI_ATTRIBUTE]: '' }}
      data-demo-team-board
      data-demo-fx-card
      data-status={props.state.status}
      data-collapsed={collapsed() ? '' : undefined}
      aria-label={t('demoLiveTeam.boardLabel')}
      class={cn(
        'menu-surface fixed z-float flex flex-col rounded-2xl px-2 py-2',
        props.touch
          ? 'top-[calc(env(safe-area-inset-top)+3.5rem)] left-3 w-[min(22rem,calc(100vw-24px))]'
          : 'bottom-3 left-3 w-[19rem] max-w-[calc(100vw-24px)]'
      )}
    >
      <div class="flex min-w-0 items-center gap-2 px-2">
        <h2 class="m-0 min-w-0 flex-1 truncate text-sm font-semibold text-ink">
          {t('demoLiveTeam.boardTitle')}
        </h2>
        <span
          data-demo-team-progress
          class="shrink-0 text-xs text-ink-muted"
          aria-live="polite"
        >
          {t('demoLiveTeam.progress', {
            done: counts().done,
            count: counts().count,
          })}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          data-demo-team-toggle
          aria-expanded={!collapsed()}
          aria-label={
            collapsed() ? t('demoLiveTeam.expand') : t('demoLiveTeam.collapse')
          }
          onClick={() => setCollapsed(!collapsed())}
        >
          <Show when={collapsed()} fallback={<CaretDownIcon class="size-4" />}>
            <CaretUpIcon class="size-4" />
          </Show>
        </Button>
      </div>
      <Show when={!collapsed()}>
        <ul
          aria-live="polite"
          aria-atomic="false"
          class="m-0 mt-1 flex list-none flex-col p-0"
        >
          <For each={rows()}>
            {(row) => (
              <Row
                row={row}
                onOpen={props.onOpen}
                onHold={props.onHold}
                onRelease={props.onRelease}
              />
            )}
          </For>
        </ul>
        <Show when={summary()}>
          {(sum) => (
            <div
              data-demo-team-summary
              data-complete={sum().complete ? '' : undefined}
              class="mx-1 mt-2 flex flex-col gap-2 rounded-xl bg-ink/5 px-3 py-2"
            >
              <div class="text-sm font-semibold text-ink">
                {sum().complete
                  ? t('demoLiveTeam.summaryTitle')
                  : t('demoLiveTeam.summaryStoppedTitle')}
              </div>
              <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink">
                <span data-demo-team-stat="files">
                  {t('demoLiveTeam.summaryFiles', { count: sum().files })}
                </span>
                <span data-demo-team-stat="edits">
                  {t('demoLiveTeam.summaryEdits', { count: sum().edits })}
                </span>
                <span data-demo-team-stat="time">
                  {t('demoLiveTeam.summaryTime', {
                    time: formatElapsed(sum().elapsedMs),
                  })}
                </span>
              </div>
              <p class="m-0 text-xs text-ink-muted">
                {t('demoLiveTeam.summaryMailNote')}
              </p>
              <div class="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  data-demo-team-run-again
                  onClick={() => props.onRunAgain()}
                >
                  {t('demoLiveTeam.runAgain')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  data-demo-team-close
                  onClick={() => props.onClose()}
                >
                  {t('demoLiveTeam.close')}
                </Button>
              </div>
            </div>
          )}
        </Show>
      </Show>
    </section>
  );
}
