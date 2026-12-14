/**
 * How a system's state and measure read in the Netzplan's map, list and
 * details: a status dot in the app's semantic colours with its word, the
 * measure as text, and a thin neutral bar for how full it is.
 */
import { type TranslationKey, t } from '@app/lib/i18n';
import { cn } from '@ui';
import { Show } from 'solid-js';
import { fillFraction, type MapNode, type SystemState } from './model';

export const STATE_LABELS: Record<SystemState, TranslationKey> = {
  ok: 'demoNetzplan.stateOk',
  warn: 'demoNetzplan.stateWarn',
  off: 'demoNetzplan.stateOff',
  unknown: 'demoNetzplan.stateUnknown',
};

/** The measure as text: "16 of 20 sessions", "7 sources" or "No measurement". */
export function metricText(node: MapNode): string {
  if (node.value === null) return t('demoNetzplan.noMeasurement');
  if (node.max === null) {
    return t('demoNetzplan.metric', {
      value: node.value,
      unit: node.unit,
    }).trim();
  }
  return t('demoNetzplan.metricOf', {
    value: node.value,
    max: node.max,
    unit: node.unit,
  }).trim();
}

export function StatusLabel(props: { state: SystemState; class?: string }) {
  return (
    <span
      data-netzplan-state={props.state}
      class={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-ink-muted',
        props.class
      )}
    >
      <span
        aria-hidden="true"
        class={cn(
          'size-1.5 shrink-0 rounded-full',
          props.state === 'ok' && 'bg-success',
          props.state === 'warn' && 'bg-warning',
          props.state === 'off' && 'bg-failure',
          props.state === 'unknown' && 'bg-ink-extra-muted'
        )}
      />
      {t(STATE_LABELS[props.state])}
    </span>
  );
}

/** How full the measure is; decorative, since `metricText` says the numbers. */
export function FillBar(props: { node: MapNode }) {
  // An empty measure (0 of 4) still shows its empty bar.
  const fraction = () => fillFraction(props.node);
  return (
    <Show when={fraction() !== undefined}>
      <span
        aria-hidden="true"
        class="block h-1 w-full overflow-hidden rounded-full bg-ink/10"
      >
        <span
          class="block h-full rounded-full bg-ink-muted"
          style={{ width: `${(fraction() ?? 0) * 100}%` }}
        />
      </span>
    </Show>
  );
}
