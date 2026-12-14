/**
 * The Netzplan's map ("Karte"): one column per group under a small heading,
 * each system a light bordered row with its name, state, measure and a thin
 * bar, and thin neutral lines for the links between them. Selecting a system
 * keeps it and its direct neighbours in full and fades the rest. The columns
 * share the pane's width down to a minimum and scroll sideways below it.
 */
import { cn } from '@ui';
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
} from 'solid-js';
import { type MapNode, mapGroups, type NetworkMap, neighbours } from './model';
import { FillBar, metricText, StatusLabel } from './status';

type Box = { left: number; right: number; middle: number };

type Connector = { key: string; d: string; touches: (id: string) => boolean };

/** How far a line between two systems of one column bows out to the right. */
const SAME_COLUMN_BOW = 20;

/**
 * The line between two systems: from the right edge of the one further left
 * to the left edge of the other, as a gentle S; two systems in one column are
 * joined by a bow on their right.
 */
function connectorPath(a: Box, b: Box, sameColumn: boolean): string {
  if (sameColumn) {
    const bow = Math.max(a.right, b.right) + SAME_COLUMN_BOW;
    return `M ${a.right} ${a.middle} C ${bow} ${a.middle}, ${bow} ${b.middle}, ${b.right} ${b.middle}`;
  }
  const [from, to] = a.left <= b.left ? [a, b] : [b, a];
  const bend = (from.right + to.left) / 2;
  return `M ${from.right} ${from.middle} C ${bend} ${from.middle}, ${bend} ${to.middle}, ${to.left} ${to.middle}`;
}

function SystemRow(props: {
  node: MapNode;
  selected: boolean;
  faded: boolean;
  onSelect: () => void;
  ref: (element: HTMLElement) => void;
}) {
  return (
    <button
      type="button"
      ref={props.ref}
      data-netzplan-node={props.node.id}
      aria-pressed={props.selected}
      class={cn(
        'flex w-full flex-col gap-1.5 rounded-lg border border-edge-muted bg-panel px-3 py-2.5 text-left outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-edge-focus motion-reduce:transition-none not-touch:hover:bg-hover aria-pressed:border-ink-muted',
        props.faded && 'opacity-40'
      )}
      onClick={() => props.onSelect()}
    >
      <span class="text-sm font-medium leading-5 text-ink wrap-break-word">
        {props.node.label}
      </span>
      <span class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <StatusLabel state={props.node.state} />
        <span class="text-xs text-ink-muted">{metricText(props.node)}</span>
      </span>
      <FillBar node={props.node} />
    </button>
  );
}

export function NetzplanMap(props: {
  map: NetworkMap;
  selected: string | undefined;
  onSelect: (id: string | undefined) => void;
}) {
  const groups = createMemo(() => mapGroups(props.map.nodes));
  const columnOf = createMemo(() => {
    const columns = new Map<string, number>();
    groups().forEach((group, index) => {
      for (const node of group.nodes) columns.set(node.id, index);
    });
    return columns;
  });
  const near = createMemo(() => {
    const id = props.selected;
    if (id === undefined) return undefined;
    return new Set([id, ...neighbours(props.map, id).map((node) => node.id)]);
  });

  let canvas: HTMLDivElement | undefined;
  const rows = new Map<string, HTMLElement>();
  const [connectors, setConnectors] = createSignal<Connector[]>([]);

  /**
   * Lines are drawn from where the rows really are: measured against the
   * canvas after each layout, so wrapping names and the pane's width move
   * them with the rows.
   */
  const measure = () => {
    if (!canvas) return;
    const origin = canvas.getBoundingClientRect();
    const boxes = new Map<string, Box>();
    for (const [id, element] of rows) {
      const rect = element.getBoundingClientRect();
      boxes.set(id, {
        left: rect.left - origin.left,
        right: rect.right - origin.left,
        middle: rect.top - origin.top + rect.height / 2,
      });
    }
    const next: Connector[] = [];
    props.map.links.forEach(([from, to], index) => {
      const a = boxes.get(from);
      const b = boxes.get(to);
      if (!a || !b) return;
      next.push({
        key: `${index}:${from}:${to}`,
        d: connectorPath(a, b, columnOf().get(from) === columnOf().get(to)),
        touches: (id) => id === from || id === to,
      });
    });
    setConnectors(next);
  };

  onMount(() => {
    if (!canvas) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(canvas);
    onCleanup(() => observer.disconnect());
  });

  // A new map renders new rows; measure them once they are laid out.
  createEffect(
    on(
      () => props.map,
      () => {
        const frame = requestAnimationFrame(measure);
        onCleanup(() => cancelAnimationFrame(frame));
      }
    )
  );

  const lineClass = (connector: Connector) => {
    const id = props.selected;
    if (id === undefined) return 'stroke-edge';
    return connector.touches(id)
      ? 'stroke-ink-muted'
      : 'stroke-edge opacity-30';
  };

  return (
    <div data-netzplan-map class="overflow-x-auto pb-2">
      <div
        ref={canvas}
        class="relative grid gap-x-12 gap-y-4"
        style={{
          'grid-template-columns': `repeat(${groups().length}, minmax(11rem, 16rem))`,
          'min-width': `calc(${groups().length} * 11rem + ${groups().length - 1} * 3rem)`,
        }}
      >
        <svg
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 size-full overflow-visible"
          fill="none"
        >
          <For each={connectors()}>
            {(connector) => (
              <path
                d={connector.d}
                stroke-width="1.25"
                class={cn(
                  'transition-opacity motion-reduce:transition-none',
                  lineClass(connector)
                )}
              />
            )}
          </For>
        </svg>
        <For each={groups()}>
          {(group) => (
            <section
              data-netzplan-group={group.name}
              aria-label={group.name}
              class="relative flex min-w-0 flex-col gap-2"
            >
              <h2 class="text-xs font-medium text-ink-muted">{group.name}</h2>
              <For each={group.nodes}>
                {(node) => {
                  // A new map's row of the same id may register first.
                  let row: HTMLElement | undefined;
                  onCleanup(() => {
                    if (row && rows.get(node.id) === row) rows.delete(node.id);
                  });
                  return (
                    <SystemRow
                      node={node}
                      selected={props.selected === node.id}
                      faded={near() !== undefined && !near()?.has(node.id)}
                      ref={(element) => {
                        row = element;
                        rows.set(node.id, element);
                      }}
                      onSelect={() =>
                        props.onSelect(
                          props.selected === node.id ? undefined : node.id
                        )
                      }
                    />
                  );
                }}
              </For>
            </section>
          )}
        </For>
      </div>
    </div>
  );
}
