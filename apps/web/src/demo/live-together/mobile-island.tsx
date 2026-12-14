/**
 * The phone's live island, in the call float region like the call's own
 * (`MobileCallIsland`), one step behind it: who is live, then Zeiger, Notiz
 * and Beenden. Notiz opens the session controls as a sheet.
 */
import { t } from '@app/lib/i18n';
import { FloatRegion } from '@components/app/mobile/float-regions/FloatRegion';
import { isMobile } from '@core/mobile/isMobile';
import { virtualKeyboardVisible } from '@core/mobile/virtualKeyboard';
import CursorIcon from '@icon/system/regular/cursor.svg';
import NoteIcon from '@icon/system/regular/note.svg';
import SignOutIcon from '@icon/system/regular/sign-out.svg';
import { Button, Dialog, Panel, Spinner } from '@ui';
import { Match, Show, Switch } from 'solid-js';
import { type LiveTogether, routeLabel, shortRouteLabel } from './bridge';
import {
  focusRequestedNote,
  LivePair,
  LiveSessionControls,
} from './session-controls';

function islandTitle(live: LiveTogether): string {
  if (live.state.status.state === 'connected')
    return t('demoLiveTogether.liveWith', { device: live.peerName() });
  if (live.state.lingering) return t('demoLiveTogether.disconnected');
  return t('demoLiveTogether.waiting', { device: live.peerName() });
}

export function LiveTogetherIsland(props: { live: LiveTogether }) {
  const live = props.live;
  let sheet: HTMLDivElement | undefined;
  const connected = () => live.state.status.state === 'connected';
  const hostWaiting = () =>
    live.state.status.route === 'host' &&
    ['connecting', 'waiting'].includes(live.state.status.state);
  const session = () => connected() || hostWaiting() || live.state.lingering;
  const visible = () => isMobile() && session() && !virtualKeyboardVisible();

  return (
    <>
      <FloatRegion region="call" priority={-1} active={visible}>
        <Show when={visible()}>
          <div class="px-(--mobile-chrome-gutter) pointer-events-auto">
            <div
              class="island flex items-center gap-1 rounded-full p-1.5"
              data-demo-live-island={connected() ? 'connected' : 'idle'}
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-1.5 rounded-full px-1.5 py-1 text-left"
                onClick={() =>
                  connected() ? live.openControls() : live.openDialog()
                }
              >
                <Switch>
                  <Match when={connected()}>
                    <LivePair />
                  </Match>
                  <Match when={!live.state.lingering}>
                    <Spinner size="md" decorative />
                  </Match>
                </Switch>
                <span class="min-w-0">
                  <span
                    class="block truncate text-sm text-ink"
                    data-demo-live-island-title
                  >
                    {islandTitle(live)}
                  </span>
                  <Show
                    when={connected() && shortRouteLabel(live.state.status)}
                  >
                    {(label) => (
                      <span
                        class="block truncate text-xs text-ink-muted"
                        title={routeLabel(live.state.status) ?? undefined}
                        data-demo-live-island-route
                      >
                        {label()}
                      </span>
                    )}
                  </Show>
                </span>
              </button>
              <Show when={connected()}>
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label={t('demoLiveTogether.pointer')}
                  aria-pressed={live.state.pointerOn}
                  onClick={() => live.setPointer(!live.state.pointerOn)}
                  data-demo-live-island-pointer
                >
                  <CursorIcon class="size-5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-lg"
                  class="relative"
                  aria-label={t('demoLiveTogether.notes')}
                  onClick={() => live.openControls(true)}
                  data-demo-live-island-notes
                >
                  <NoteIcon class="size-5" />
                  <Show when={live.state.unread > 0}>
                    <span
                      class="absolute top-1.5 right-1.5 size-2 rounded-full bg-accent"
                      data-demo-live-unread
                    />
                  </Show>
                </Button>
                <Button
                  variant="danger"
                  size="icon-lg"
                  aria-label={t('demoLiveTogether.end')}
                  onClick={() => live.end()}
                  data-demo-live-island-end
                >
                  <SignOutIcon class="size-5" />
                </Button>
              </Show>
            </div>
          </div>
        </Show>
      </FloatRegion>
      <Show when={isMobile()}>
        <Dialog
          open={connected() && live.state.controlsOpen}
          onOpenChange={(open) => live.setControlsOpen(open)}
          onOpenAutoFocus={(event: Event) =>
            focusRequestedNote(live, event, sheet)
          }
          aria-label={t('demoLiveTogether.title')}
        >
          <Panel depth={2} ref={(element: HTMLDivElement) => (sheet = element)}>
            <Panel.Body class="p-5">
              <LiveSessionControls live={live} ownsNoteFocus />
            </Panel.Body>
          </Panel>
        </Dialog>
      </Show>
    </>
  );
}
