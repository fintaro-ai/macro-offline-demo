/**
 * The booking page editor's Live tab (demo builds): the real public booking
 * page as a guest sees it, in a same-origin frame of this app at a phone or
 * desktop size (`simulator/frames.ts`, the simulator's frames). The page
 * around the frame and the frame share the demo world, so a saved change
 * shows in the frame at once (`bridge.ts`); the simulator
 * (`#/booking-simulator`) has all devices at once.
 */
import { liveThemeMode } from '@app/features/theme/signals/themeSignals';
import { t } from '@app/lib/i18n';
import ReloadIcon from '@icon/system/regular/arrow-clockwise.svg';
import { useNavigate } from '@solidjs/router';
import { Button, Tabs } from '@ui';
import { createSignal, For, onMount } from 'solid-js';
import { getDemoStore } from '../store/current';
import { startBookingBridge } from './bridge';
import { DEMO_GUEST_TIME_ZONE } from './guest-defaults';
import { refreshBookingViews } from './refresh';
import { DeviceFrame, deviceLabel } from './simulator/device-frame';
import { SIMULATOR_DEVICES, simulatorFrameUrl } from './simulator/frames';
import { bookingPath } from './simulator/presets';
import { BOOKING_SIMULATOR_ROUTE } from './simulator/route-path';

type PreviewDevice = 'phone' | 'desktop';

const PREVIEW_DEVICES: readonly PreviewDevice[] = ['phone', 'desktop'];

export function LiveBookingPreview(props: { profileId: string }) {
  const navigate = useNavigate();
  const [device, setDevice] = createSignal<PreviewDevice>('desktop');
  const [ready, setReady] = createSignal(false);
  /** Bumps to load the frame again. */
  const [attempt, setAttempt] = createSignal(0);
  const [width, setWidth] = createSignal(Number.POSITIVE_INFINITY);
  let section: HTMLElement | undefined;

  onMount(() => {
    const store = getDemoStore();
    startBookingBridge(store, () => refreshBookingViews(store));
    if (!section || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(section);
    return () => observer.disconnect();
  });

  const spec = () =>
    SIMULATOR_DEVICES.find((each) => each.id === device()) ??
    SIMULATOR_DEVICES[0];
  // Re-read on a reload and on a device or colour change only.
  const src = () => {
    attempt();
    return simulatorFrameUrl(
      device(),
      bookingPath({ profileId: props.profileId }),
      {
        scheme: liveThemeMode() === 'dark' ? 'dark' : 'light',
        timeZone: DEMO_GUEST_TIME_ZONE,
      }
    );
  };
  const options = () =>
    PREVIEW_DEVICES.map((id) => ({ value: id, label: deviceLabel(id) }));

  return (
    <section
      ref={section}
      data-demo-live-preview
      aria-label={t('bookingDemo.livePreviewTab')}
      class="flex min-w-0 flex-col items-center gap-3 px-4 pt-14 pb-6"
    >
      <p class="max-w-xl text-center text-sm text-ink-muted">
        {t('bookingDemo.livePreviewHint')}
      </p>
      <div class="flex flex-wrap items-center justify-center gap-2">
        <Tabs
          aria-label={t('bookingDemo.simulatorDevices')}
          options={options()}
          value={device()}
          onChange={(next: PreviewDevice) => {
            setReady(false);
            setDevice(next);
          }}
          size="sm"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t('bookingDemo.simulatorReload')}
          onClick={() => {
            setReady(false);
            setAttempt((value) => value + 1);
          }}
        >
          <ReloadIcon class="size-4" />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => navigate(BOOKING_SIMULATOR_ROUTE)}
        >
          {t('bookingDemo.livePreviewOpen')}
        </Button>
      </div>
      <For each={[`${device()}:${attempt()}`]}>
        {() => (
          <DeviceFrame
            device={spec()}
            title={`${deviceLabel(device())} · ${t('bookingDemo.simulatorTitle')}`}
            src={src()}
            ready={ready()}
            availableWidth={width()}
            ref={() => undefined}
            onLoad={() => setReady(true)}
          />
        )}
      </For>
    </section>
  );
}
