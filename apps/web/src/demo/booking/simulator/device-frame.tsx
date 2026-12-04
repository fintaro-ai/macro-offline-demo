/**
 * One simulator device: the real booking page in a same-origin iframe at
 * the device's size, scaled to fit. The frame gets its address only when
 * its turn to load has come (`simulator-view.tsx` loads them one after the
 * other) and shows a loading note until it reports that it is ready. The
 * portal variant wraps the desktop frame in a company website's header, as
 * an embedded booking page sits.
 */
import { liveThemeMode } from '@app/features/theme/signals/themeSignals';
import { t } from '@app/lib/i18n';
import { InvertUtil } from '@ui';
import { type JSX, Show } from 'solid-js';
import type { SimulatorDevice } from './frames';

/** The device border on both sides. */
const BORDER_PX = 12;
const SMALLEST_SCALE = 0.2;

export function deviceLabel(device: SimulatorDevice['id']): string {
  if (device === 'phone') return t('bookingDemo.devicePhone');
  if (device === 'tablet') return t('bookingDemo.deviceTablet');
  return t('bookingDemo.deviceDesktop');
}

export function DeviceFrame(props: {
  device: SimulatorDevice;
  /** Missing while an earlier frame is still loading. */
  src: string | undefined;
  ready: boolean;
  /** The width the page has for one frame. */
  availableWidth: number;
  title: string;
  ref: (frame: HTMLIFrameElement) => void;
  /** The frame's document and the files it names have arrived (or failed). */
  onLoad: () => void;
  /** Website chrome above the frame (portal variant, desktop only). */
  chrome?: JSX.Element;
}) {
  const scale = () =>
    Math.max(
      SMALLEST_SCALE,
      Math.min(
        props.device.scale,
        (props.availableWidth - BORDER_PX) / props.device.width
      )
    );
  const width = () => props.device.width * scale();
  const height = () => props.device.height * scale();
  const rounded = () =>
    props.device.id === 'desktop' ? 'rounded-xl' : 'rounded-[28px]';
  return (
    <figure
      class="flex shrink-0 flex-col items-center gap-2"
      data-demo-device={props.device.id}
      data-demo-device-ready={props.ready ? '' : undefined}
    >
      <div
        class={`overflow-hidden border-[6px] border-ink/80 bg-ink/80 shadow-menu ${rounded()}`}
        style={{ width: `${width() + BORDER_PX}px` }}
      >
        <Show when={props.chrome}>{props.chrome}</Show>
        <div
          class="relative overflow-hidden bg-page"
          style={{ height: `${height()}px` }}
        >
          <Show when={props.src}>
            {(src) => (
              <iframe
                ref={(frame) => props.ref(frame)}
                title={props.title}
                src={src()}
                onLoad={() => props.onLoad()}
                class="origin-top-left border-0 bg-page"
                style={{
                  width: `${props.device.width}px`,
                  height: `${props.device.height}px`,
                  transform: `scale(${scale()})`,
                }}
              />
            )}
          </Show>
          <Show when={!props.ready}>
            <div
              role="status"
              class="absolute inset-0 flex items-center justify-center bg-page p-4 text-center text-sm text-ink-muted"
            >
              {t('bookingDemo.simulatorFrameLoading')}
            </div>
          </Show>
        </div>
      </div>
      <figcaption class="text-xs text-ink-muted">
        {`${deviceLabel(props.device.id)} · ${props.device.width} × ${props.device.height}`}
      </figcaption>
    </figure>
  );
}

/**
 * A company website's header above an embedded booking page. It sits on the
 * page around the frames but belongs to the website in the frame, so it takes
 * the frame's colour scheme: where that differs from the page's, the header
 * inverts the page's semantic tokens (`InvertUtil`).
 */
export function PortalChrome(props: {
  company: string;
  color: string;
  scheme: 'light' | 'dark';
}) {
  const header = () => (
    <div
      class="flex flex-col gap-1 bg-surface px-4 py-3"
      data-demo-portal-chrome
    >
      <div class="flex items-center justify-between gap-2">
        <span class="flex items-center gap-2 text-sm font-semibold text-ink">
          <span
            aria-hidden="true"
            class="size-4 rounded"
            style={{ background: props.color }}
          />
          {props.company}
        </span>
        <span class="text-xs text-ink-muted">
          {t('bookingDemo.simulatorPortalNav')}
        </span>
      </div>
      <span class="text-base font-semibold text-ink">
        {t('bookingDemo.simulatorPortalHeading')}
      </span>
      <span class="text-xs text-ink-muted">
        {t('bookingDemo.simulatorPortalHelp')}
      </span>
    </div>
  );
  return (
    <Show when={props.scheme !== liveThemeMode()} fallback={header()}>
      <InvertUtil>{header()}</InvertUtil>
    </Show>
  );
}
