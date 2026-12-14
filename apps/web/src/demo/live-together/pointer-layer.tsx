/**
 * The pointers: the peer's as a cursor with a name chip over the whole page
 * (never catching a click), and this device's sent as fractions of `#root`
 * while the switch is on, at most 15 times a second. Each device keeps its own
 * view, so a fraction lands on the same place only on a similar layout.
 */
import { t } from '@app/lib/i18n';
import CursorIcon from '@icon/system/regular/cursor.svg';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import type { LiveTogether } from './bridge';

/** The peer's cursor fades once it has not moved for this long. */
export const POINTER_FADE_MS = 2000;
const PEER_COLOR = 'var(--color-brand-accent, var(--color-accent))';
const SEND_INTERVAL_MS = 1000 / 15;

function rootRect(): DOMRect {
  return (
    document.getElementById('root') ?? document.body
  ).getBoundingClientRect();
}

export function LivePointerLayer(props: { live: LiveTogether }) {
  const live = props.live;
  const [now, setNow] = createSignal(Date.now());
  let lastSent = 0;
  let trailing: ReturnType<typeof setTimeout> | undefined;
  let pending: { x: number; y: number } | undefined;

  const flush = () => {
    trailing = undefined;
    if (!pending) return;
    lastSent = performance.now();
    live.sendPoint(pending.x, pending.y);
    pending = undefined;
  };

  const onPointer = (event: PointerEvent) => {
    if (!live.state.pointerOn || live.state.status.state !== 'connected')
      return;
    const rect = rootRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pending = {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
    const wait = SEND_INTERVAL_MS - (performance.now() - lastSent);
    if (wait <= 0) return flush();
    trailing ??= setTimeout(flush, wait);
  };

  onMount(() => {
    const options = { passive: true, capture: true } as const;
    window.addEventListener('pointermove', onPointer, options);
    window.addEventListener('pointerdown', onPointer, options);
    // The fade needs a clock; it ticks only while a peer point is on screen.
    const tick = setInterval(() => {
      if (live.state.peerPoint) setNow(Date.now());
    }, 250);
    onCleanup(() => {
      window.removeEventListener('pointermove', onPointer, options);
      window.removeEventListener('pointerdown', onPointer, options);
      clearInterval(tick);
      clearTimeout(trailing);
    });
  });

  const point = () => {
    const peer = live.state.peerPoint;
    if (!peer || live.state.status.state !== 'connected') return undefined;
    const rect = rootRect();
    return {
      left: rect.left + peer.x * rect.width,
      top: rect.top + peer.y * rect.height,
      faded: now() - peer.at > POINTER_FADE_MS,
    };
  };

  return (
    <Show when={point()}>
      {(at) => (
        <Portal>
          <div
            class="pointer-events-none fixed top-0 left-0 z-drag transition-[transform,opacity] duration-100 ease-out motion-reduce:transition-none"
            style={{
              transform: `translate(${at().left}px, ${at().top}px)`,
              opacity: at().faded ? 0 : 1,
            }}
            aria-hidden="true"
            data-demo-live-peer-pointer={at().faded ? 'faded' : 'shown'}
          >
            <CursorIcon
              class="-mt-0.5 -ml-0.5 size-5 drop-shadow-sm"
              style={{ color: PEER_COLOR }}
            />
            <span
              class="mt-0.5 ml-3 inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap shadow-sm"
              style={{ background: PEER_COLOR, color: '#fff' }}
            >
              {live.peerName() || t('demoLiveTogether.deviceB')}
            </span>
          </div>
        </Portal>
      )}
    </Show>
  );
}
