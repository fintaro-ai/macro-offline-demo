/**
 * The selected system in the Netzplan: its group, name, state and measure,
 * and the systems it connects to, each of which selects that one. Shown in a
 * side panel beside the map or list, and in a sheet on a phone.
 */
import { t } from '@app/lib/i18n';
import XIcon from '@icon/system/regular/x.svg';
import { Button, NavRow } from '@ui';
import { For, Show } from 'solid-js';
import { type MapNode, type NetworkMap, neighbours } from './model';
import { FillBar, metricText, StatusLabel } from './status';

export function SystemDetails(props: {
  map: NetworkMap;
  node: MapNode;
  onSelect: (id: string) => void;
  onClose: () => void;
  /** In a sheet, which closes by itself: no close button. */
  sheet?: boolean;
}) {
  const peers = () => neighbours(props.map, props.node.id);
  return (
    <div data-netzplan-details={props.node.id} class="flex flex-col gap-4">
      <div class="flex items-start justify-between gap-2">
        <div class="flex min-w-0 flex-col gap-0.5">
          <span class="text-xs text-ink-muted">{props.node.group}</span>
          <h2 class="text-base font-semibold leading-6 text-ink wrap-break-word">
            {props.node.label}
          </h2>
        </div>
        <Show when={!props.sheet}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('demoNetzplan.closeDetails')}
            tooltip={t('demoNetzplan.closeDetails')}
            onClick={() => props.onClose()}
          >
            <XIcon class="size-4" />
          </Button>
        </Show>
      </div>
      <div class="flex flex-col gap-2">
        <StatusLabel state={props.node.state} />
        <span class="text-sm text-ink">{metricText(props.node)}</span>
        <FillBar node={props.node} />
      </div>
      <div class="flex flex-col gap-1">
        <h3 class="text-xs font-medium text-ink-muted">
          {t('demoNetzplan.connections')}
        </h3>
        <Show
          when={peers().length > 0}
          fallback={
            <p class="text-sm text-ink-muted">
              {t('demoNetzplan.noConnections')}
            </p>
          }
        >
          <ul class="-mx-2 flex flex-col">
            <For each={peers()}>
              {(peer) => (
                <li>
                  <NavRow
                    data-netzplan-peer={peer.id}
                    onClick={() => props.onSelect(peer.id)}
                  >
                    <span class="min-w-0 flex-1 text-left text-ink wrap-break-word">
                      {peer.label}
                    </span>
                    <StatusLabel state={peer.state} />
                  </NavRow>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </div>
    </div>
  );
}
