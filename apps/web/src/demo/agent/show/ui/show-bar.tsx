// The strip above the show's window: how far the story is, which act plays,
// that it is a demo, and the show's controls (a film has none).
import { t } from '@app/lib/i18n';
import CaretRightIcon from '@icon/system/regular/caret-right.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button } from '@ui';
import { For, Show } from 'solid-js';
import { detach } from '../../../runtime/timing';
import { BrandWordmark } from '../../../studio/engine/brand-mark';
import { useLiveAgent } from '../../ui/context';
import { STAGE_POSE } from '../core/world-pose';
import { seenActs } from '../practice/progress';
import { canGoOn, turnState } from '../practice/turn';
import { RECORDING } from '../recording';
import { showState } from '../state';
import { StatusChip } from './act-card';
import { SoundButton } from './sound-button';

/** How far an iris card is when it reaches the strip, and when it has left it. */
const IRIS_THERE = 0.72;
const IRIS_GONE = 0.28;

function Controls() {
  const agent = useLiveAgent();
  const running = () => agent.state.run?.status === 'running';

  return (
    <div class="pointer-events-auto flex items-center gap-0.5">
      <Show when={turnState.overview}>
        {(overview) => (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => agent.goToScene(overview())}
          >
            {t('demo.learnOverview')}
          </Button>
        )}
      </Show>
      <Show
        when={running()}
        fallback={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('demo.agentResume')}
            tooltip={t('demo.agentResume')}
            onClick={agent.resume}
          >
            <PlayIcon class="size-4 shrink-0" />
          </Button>
        }
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('demo.agentPause')}
          tooltip={t('demo.agentPause')}
          onClick={agent.pause}
        >
          <PauseIcon class="size-4 shrink-0" />
        </Button>
      </Show>
      <Show when={canGoOn()}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('demo.agentNext')}
          tooltip={t('demo.agentNext')}
          onClick={agent.next}
        >
          <CaretRightIcon class="size-4 shrink-0" />
        </Button>
      </Show>
      <SoundButton />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('demo.agentStop')}
        tooltip={t('demo.agentStop')}
        onClick={() => detach(agent.stop(), 'the show stop')}
      >
        <XIcon class="size-4 shrink-0" />
      </Button>
    </div>
  );
}

/** What the story sets out to do, under the strip, while an act works on it. */
function Goals() {
  const shown = () => showState.goalsShown && showState.card === undefined;
  return (
    <ol class="demo-show-goals" classList={{ 'demo-show-hidden': !shown() }}>
      <For each={showState.goals}>
        {(goal) => (
          <li class="demo-show-goal" data-done={goal.done ? '' : undefined}>
            <span class="demo-show-goal-mark">
              <CheckIcon class="size-[0.72em] shrink-0" />
            </span>
            {goal.text}
          </li>
        )}
      </For>
    </ol>
  );
}

export function ShowBar() {
  const act = () => showState.act;
  const acts = () =>
    Array.from({ length: act()?.count ?? 0 }, (_, at) => at + 1);
  const stepState = (at: number) => {
    const now = act()?.index ?? 0;
    if (at === now) return 'now';
    // In a tutorial the viewer picks the acts, in any order.
    const seen = seenActs();
    return (seen ? seen.includes(at) : at < now) ? 'done' : 'next';
  };
  // Close by, the app reaches under the strip: it then needs a ground.
  const over = () => showState.world.scale > STAGE_POSE.scale + 0.02;

  // The light of an iris card reaches the strip's corner last.
  const onDark = () => {
    const { card, cardP } = showState;
    if (card?.kind !== 'iris') return false;
    return card.stage === 'in' ? cardP > IRIS_THERE : cardP < IRIS_GONE;
  };

  return (
    <div
      class="demo-show-bar"
      data-over={over() ? '' : undefined}
      data-dark={onDark() ? '' : undefined}
    >
      <span class="demo-show-brand">
        <BrandWordmark ground={onDark() ? 'dark' : undefined} />
      </span>
      <div
        class="demo-show-bar-act"
        classList={{
          'demo-show-hidden': showState.card !== undefined || !act()?.index,
        }}
      >
        <Show when={act()?.index}>
          <span class="demo-show-acts" aria-hidden="true">
            <For each={acts()}>
              {(at) => (
                <span class="demo-show-step" data-state={stepState(at)}>
                  <Show when={stepState(at) === 'done'} fallback={at}>
                    <CheckIcon class="size-[0.8em] shrink-0" />
                  </Show>
                </span>
              )}
            </For>
          </span>
          <span class="demo-show-act-title truncate font-semibold text-ink">
            {act()?.title}
          </span>
          <Show when={act()?.status}>
            {(status) => <StatusChip status={status()} />}
          </Show>
        </Show>
      </div>
      <Goals />
      <div class="demo-show-bar-side">
        <span class="demo-show-sample">{t('demo.showSampleData')}</span>
        <Show when={!RECORDING}>
          <Controls />
        </Show>
      </div>
    </div>
  );
}
