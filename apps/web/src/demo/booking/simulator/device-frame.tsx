/**
 * One simulator device: the real booking page in a same-origin iframe at
 * the device's size, scaled to fit. The portal variant wraps the desktop
 * frame in a company website's header, as an embedded booking page sits.
 */
import { t } from '@app/lib/i18n';
import { type JSX, Show } from 'solid-js';
import type { SimulatorDevice } from './frames';

export function deviceLabel(device: SimulatorDevice['id']): string {
  if (device === 'phone') return t('bookingDemo.devicePhone');
  if (device === 'tablet') return t('bookingDemo.deviceTablet');
  return t('bookingDemo.deviceDesktop');
}

export function DeviceFrame(props: {
  device: SimulatorDevice;
  src: string;
  title: string;
  ref: (frame: HTMLIFrameElement) => void;
  /** Website chrome above the frame (portal variant, desktop only). */
  chrome?: JSX.Element;
}) {
  const width = () => props.device.width * props.device.scale;
  const height = () => props.device.height * props.device.scale;
  const rounded = () =>
    props.device.id === 'desktop' ? 'rounded-xl' : 'rounded-[28px]';
  return (
    <figure
      class="flex shrink-0 flex-col items-center gap-2"
      data-demo-device={props.device.id}
    >
      <div
        class={`overflow-hidden border-[6px] border-ink/80 bg-ink/80 shadow-menu ${rounded()}`}
        style={{ width: `${width() + 12}px` }}
      >
        <Show when={props.chrome}>{props.chrome}</Show>
        <div class="overflow-hidden" style={{ height: `${height()}px` }}>
          <iframe
            ref={(frame) => props.ref(frame)}
            title={props.title}
            src={props.src}
            class="origin-top-left border-0 bg-page"
            style={{
              width: `${props.device.width}px`,
              height: `${props.device.height}px`,
              transform: `scale(${props.device.scale})`,
            }}
          />
        </div>
      </div>
      <figcaption class="text-xs text-ink-muted">
        {`${deviceLabel(props.device.id)} · ${props.device.width} × ${props.device.height}`}
      </figcaption>
    </figure>
  );
}

/** A company website's header above an embedded booking page. */
export function PortalChrome(props: { company: string; color: string }) {
  return (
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
}
