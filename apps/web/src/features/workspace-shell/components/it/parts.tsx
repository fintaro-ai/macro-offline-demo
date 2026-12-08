/**
 * Small presentational parts the IT pages share: status dot, budget bar,
 * stat tile and the agent's icon tile.
 */
import { cn } from '@ui/utils/classname';
import type { JSX } from 'solid-js';
import { AgentIcon } from './agent-icon';
import { statusText } from './format';

function dotClass(status: string) {
  if (status === 'running') return 'bg-ws-ok ws-pulse';
  if (status === 'error') return 'bg-ws-warn';
  if (status === 'paused') return 'bg-ws-line';
  return 'bg-ws-info';
}

/** A coloured dot for an agent's state, pulsing while it works. */
export function StatusDot(props: { status: string }) {
  return (
    <i
      class={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotClass(props.status))}
    />
  );
}

/** The dot and the state's name, small and muted. */
export function StatusLabel(props: { status: string }) {
  return (
    <span class="flex items-center gap-1 text-[11px] font-normal text-ws-muted">
      <StatusDot status={props.status} />
      {statusText(props.status)}
    </span>
  );
}

/** How much of a budget is spent; warns above 85 %. */
export function BudgetBar(props: { percent: number; class?: string }) {
  return (
    <div
      class={cn('h-1.5 overflow-hidden rounded-full bg-ws-line', props.class)}
    >
      <div
        class={cn(
          'h-full rounded-full',
          props.percent > 85 ? 'bg-ws-warn' : 'bg-ws-accent'
        )}
        style={{ width: `${Math.min(100, props.percent)}%` }}
      />
    </div>
  );
}

/** A number with its label and a line below. */
export function StatTile(props: { label: string; value: string; sub: string }) {
  return (
    <div class="ws-card p-5">
      <div class="text-sm text-ws-muted">{props.label}</div>
      <div class="mt-1 text-2xl font-semibold">{props.value}</div>
      <div class="mt-1.5 text-xs text-ws-muted">{props.sub}</div>
    </div>
  );
}

/** An agent's icon on its tile; the CEO's tile is orange. */
export function AgentTile(props: {
  icon?: string | null;
  ceo: boolean;
  size: number;
  iconSize?: number;
  radius: number;
}) {
  return (
    <span
      class={cn(
        'flex shrink-0 items-center justify-center',
        props.ceo ? 'bg-ws-accent text-[#1f2530]' : 'bg-ws-bg text-ws-muted'
      )}
      style={{
        width: `${props.size}px`,
        height: `${props.size}px`,
        'border-radius': `${props.radius}px`,
      }}
    >
      <AgentIcon icon={props.icon} size={props.iconSize} />
    </span>
  );
}

/** A section card's heading row. */
export function CardTitle(props: { children: JSX.Element }) {
  return <h2 class="font-semibold">{props.children}</h2>;
}
