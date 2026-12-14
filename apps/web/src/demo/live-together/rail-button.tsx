/**
 * The desktop rail's live mark, after the call button (`sidebar-rail.tsx`):
 * a spinner while connecting, green while connected (its popover holds the
 * session controls), "Getrennt" for a few seconds after an end. Nothing at
 * all on phones or without a session.
 */

import { t } from '@app/lib/i18n';
import { dockPopoverPlacement } from '@components/app/dock-prefs';
import { isMobile } from '@core/mobile/isMobile';
import ShareNetworkIcon from '@icon/system/regular/share-network.svg';
import { Popover } from '@kobalte/core/popover';
import { Button, Spinner } from '@ui';
import { Match, Show, Switch } from 'solid-js';
import { liveTogether } from './bridge';
import { focusRequestedNote, LiveSessionControls } from './session-controls';

export function LiveTogetherRailButton() {
  const live = liveTogether;
  let content: HTMLDivElement | undefined;
  const state = () => live.state.status.state;
  const connected = () => state() === 'connected';
  const pending = () =>
    (state() === 'connecting' || state() === 'waiting') &&
    (live.state.status.route === 'host' || live.state.code !== null);
  const shown = () =>
    !isMobile() && (connected() || pending() || live.state.lingering);
  const label = () => {
    if (connected())
      return t('demoLiveTogether.liveWith', { device: live.peerName() });
    if (live.state.lingering) return t('demoLiveTogether.disconnected');
    return t('demoLiveTogether.connecting');
  };

  return (
    <Show when={shown()}>
      <Popover
        open={connected() && live.state.controlsOpen}
        onOpenChange={(open) => {
          if (connected()) live.setControlsOpen(open);
          else if (open) live.openDialog();
        }}
        placement={dockPopoverPlacement('end')}
        gutter={8}
      >
        <Popover.Trigger
          as={Button}
          variant={connected() ? 'success' : 'secondary'}
          size="icon-md"
          class="relative size-[var(--rail-button-size,2.25rem)] cursor-default rounded-xl"
          aria-label={label()}
          tooltip={{ content: label(), placement: dockPopoverPlacement() }}
          draggable={false}
          data-sidebar-next-item="live-together"
          data-demo-live-rail={connected() ? 'connected' : state()}
        >
          <Switch>
            <Match when={pending()}>
              <Spinner size="sm" decorative />
            </Match>
            <Match when={true}>
              <ShareNetworkIcon class="size-[var(--rail-icon-size,1.125rem)]" />
            </Match>
          </Switch>
          <Show when={live.state.unread > 0}>
            <span
              class="absolute top-1 right-1 size-2 rounded-full bg-accent ring-2 ring-surface"
              data-demo-live-unread
            />
          </Show>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            ref={(element: HTMLDivElement) => (content = element)}
            class="menu-surface z-modal w-75 max-w-[calc(100vw-1rem)] overflow-hidden p-3 outline-none animate-menu-open"
            onOpenAutoFocus={(event: Event) =>
              focusRequestedNote(live, event, content)
            }
          >
            <LiveSessionControls live={live} compact ownsNoteFocus />
          </Popover.Content>
        </Popover.Portal>
      </Popover>
    </Show>
  );
}
