/**
 * A small marker naming the demo lane and what it was built from („Lane
 * <lane> · main abc1234 + #12, #13“), in the demo overview and the start
 * dialog. Nothing on the root build.
 */
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { cn } from '@ui';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { DEMO_LANE, type LaneSummary, laneSummary, loadLaneInfo } from './lane';

function markerText(lane: string, summary: LaneSummary | undefined): string {
  if (!summary) return t('demo.laneMarkerName', { lane });
  if (!summary.pulls)
    return t('demo.laneMarker', { lane, sha: summary.mainSha });
  return t('demo.laneMarkerWithPulls', {
    lane,
    sha: summary.mainSha,
    pulls: summary.pulls,
  });
}

function LaneBadge(props: { lane: string; class?: string }) {
  const [summary, setSummary] = createSignal<LaneSummary>();
  onMount(() => {
    let live = true;
    onCleanup(() => {
      live = false;
    });
    const read = async () => {
      const info = await loadLaneInfo(props.lane);
      if (live && info) setSummary(laneSummary(info));
    };
    fireAndForget(read(), 'demo-lane-marker');
  });

  const skippedHint = () => {
    const current = summary();
    if (!current?.skippedCount) return undefined;
    return t('demo.laneSkipped', {
      count: current.skippedCount,
      pulls: current.skipped,
    });
  };

  return (
    <p
      data-demo-lane-marker
      class={cn(
        'flex min-w-0 items-center gap-1.5 text-xs leading-5 text-ink-muted',
        props.class
      )}
      title={skippedHint()}
    >
      <span
        aria-hidden="true"
        class="size-1.5 shrink-0 rounded-full bg-accent"
      />
      <span class="truncate tabular-nums">
        {markerText(props.lane, summary())}
      </span>
    </p>
  );
}

export function LaneMarker(props: { class?: string }) {
  return (
    <Show when={DEMO_LANE}>
      {(lane) => <LaneBadge lane={lane()} class={props.class} />}
    </Show>
  );
}
