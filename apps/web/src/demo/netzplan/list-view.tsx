/**
 * The Netzplan's list ("Liste"): every system as a row of the app's plain
 * tables, grouped by group in the map's order, with its group, state,
 * measure and number of connections. A narrow pane keeps the name, state and
 * measure; the group headings still say where each row belongs.
 */
import { t } from '@app/lib/i18n';
import { For } from 'solid-js';
import { mapGroups, type NetworkMap } from './model';
import { metricText, StatusLabel } from './status';

export function NetzplanList(props: {
  map: NetworkMap;
  selected: string | undefined;
  onSelect: (id: string | undefined) => void;
}) {
  const groups = () => mapGroups(props.map.nodes);
  const linkCount = (id: string) =>
    props.map.links.filter(([from, to]) => from === id || to === id).length;
  const toggle = (id: string) =>
    props.onSelect(props.selected === id ? undefined : id);

  return (
    <div data-netzplan-list class="overflow-x-auto">
      <table class="w-full border-collapse text-left text-sm">
        <thead>
          <tr class="border-b border-edge-muted text-xs text-ink-muted">
            <th scope="col" class="px-3 py-2 font-medium">
              {t('demoNetzplan.columnSystem')}
            </th>
            <th
              scope="col"
              class="hidden px-3 py-2 font-medium @2xl/netzplan:table-cell"
            >
              {t('demoNetzplan.columnGroup')}
            </th>
            <th scope="col" class="px-3 py-2 font-medium">
              {t('demoNetzplan.columnStatus')}
            </th>
            <th scope="col" class="px-3 py-2 font-medium">
              {t('demoNetzplan.columnValue')}
            </th>
            <th
              scope="col"
              class="hidden px-3 py-2 text-right font-medium @xl/netzplan:table-cell"
            >
              {t('demoNetzplan.columnLinks')}
            </th>
          </tr>
        </thead>
        <For each={groups()}>
          {(group) => (
            <tbody data-netzplan-list-group={group.name}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={5}
                  class="px-3 pt-4 pb-1 text-xs font-medium text-ink-muted"
                >
                  {group.name}
                </th>
              </tr>
              <For each={group.nodes}>
                {(node) => (
                  <tr
                    data-netzplan-row={node.id}
                    data-selected={props.selected === node.id ? '' : undefined}
                    class="border-b border-edge-muted/60 data-selected:bg-hover not-touch:hover:bg-hover"
                    onClick={() => toggle(node.id)}
                  >
                    <td class="px-3 py-2">
                      {/* The row's click target for the keyboard. */}
                      <button
                        type="button"
                        aria-pressed={props.selected === node.id}
                        class="rounded-sm text-left font-medium text-ink outline-none wrap-break-word focus-visible:ring-2 focus-visible:ring-edge-focus"
                        onClick={(event) => {
                          event.stopPropagation();
                          toggle(node.id);
                        }}
                      >
                        {node.label}
                      </button>
                    </td>
                    <td class="hidden px-3 py-2 text-ink-muted @2xl/netzplan:table-cell">
                      {node.group}
                    </td>
                    <td class="px-3 py-2">
                      <StatusLabel state={node.state} />
                    </td>
                    <td class="px-3 py-2 text-ink-muted tabular-nums">
                      {metricText(node)}
                    </td>
                    <td class="hidden px-3 py-2 text-right text-ink-muted tabular-nums @xl/netzplan:table-cell">
                      {linkCount(node.id)}
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          )}
        </For>
      </table>
    </div>
  );
}
