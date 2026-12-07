import { SettingsSelect } from '@app/features/settings/components/settings-select';
import { t } from '@app/lib/i18n';
import ReloadIcon from '@icon/system/regular/arrow-clockwise.svg';
import { liveThemeMode } from '@theme/signals/themeSignals';
import { Button, Tabs } from '@ui';
import { createMemo, createSignal, For, Show } from 'solid-js';
import type { FrameKit } from '../../engine/draft';
import { type FrameDevice, frameAddress } from '../../frame';
import { StudioPage } from '../components/studio-page';
import { useStudioUi } from '../context';
import {
  PREVIEW_TARGETS,
  type PreviewTarget,
  previewLabel,
  previewPath,
} from '../preview';
import { sectionById } from '../section-list';

type Device = {
  id: FrameDevice;
  width: number;
  height: number;
  scale: number;
  label: () => string;
};

const DEVICES: readonly Device[] = [
  {
    id: 'phone',
    width: 390,
    height: 844,
    scale: 0.6,
    label: () => t('brandingStudio.devicePhone'),
  },
  {
    id: 'desktop',
    width: 1440,
    height: 900,
    scale: 0.36,
    label: () => t('brandingStudio.deviceDesktop'),
  },
  {
    id: 'tablet',
    width: 820,
    height: 1180,
    scale: 0.42,
    label: () => t('brandingStudio.deviceTablet'),
  },
];

/** What the frames compare: the draft in light and dark, or before and after. */
type Compare = 'schemes' | 'before-after';

/** One frame of a comparison: its scheme, the kit version it shows, its caption. */
type FrameSpec = {
  scheme: 'light' | 'dark';
  kit: FrameKit;
  caption: () => string;
};

/** One device: the real app in an iframe at the device's size, scaled to fit. */
function DeviceFrame(props: {
  device: Device;
  target: PreviewTarget;
  spec: FrameSpec;
}) {
  const title = () =>
    t('brandingStudio.deviceFrame', {
      device: `${props.device.label()} · ${props.spec.caption()}`,
      view: previewLabel(props.target),
    });
  return (
    <figure class="flex flex-col items-center gap-2">
      <div
        class="overflow-hidden rounded-[22px] border-[6px] border-ink/80 bg-ink/80 shadow-menu"
        style={{
          width: `${props.device.width * props.device.scale + 12}px`,
          height: `${props.device.height * props.device.scale + 12}px`,
        }}
      >
        <iframe
          title={title()}
          // The framed app takes the device's layout, the frame's scheme and
          // the kit version it names (studio/frame.ts, engine/draft.ts).
          src={frameAddress(props.device.id, previewPath(props.target), {
            scheme: props.spec.scheme,
            kit: props.spec.kit,
          })}
          data-frame-kit={props.spec.kit}
          data-frame-scheme={props.spec.scheme}
          class="origin-top-left border-0 bg-page"
          style={{
            width: `${props.device.width}px`,
            height: `${props.device.height}px`,
            transform: `scale(${props.device.scale})`,
          }}
        />
      </div>
      <figcaption class="text-xs text-ink-muted">
        {`${props.spec.caption()} · ${props.device.label()} · ${props.device.width} × ${props.device.height}`}
      </figcaption>
    </figure>
  );
}

/**
 * The real app at desktop, phone and tablet size with the studio's draft:
 * light and dark side by side, or the kit as saved beside the draft. Two
 * frames at most, since each runs the whole app.
 */
export function DevicesSection() {
  const ui = useStudioUi();
  const section = sectionById('devices');
  // Reloading remounts the frames, so each boots the app again.
  const [generation, setGeneration] = createSignal(0);
  const [deviceId, setDeviceId] = createSignal<Device['id']>('phone');
  const [compare, setCompare] = createSignal<Compare>('schemes');
  const device = () =>
    DEVICES.find((entry) => entry.id === deviceId()) ?? DEVICES[0];
  const targetOptions = createMemo(() =>
    PREVIEW_TARGETS.map((target) => ({
      id: target,
      name: previewLabel(target),
    }))
  );
  const frames = (): FrameSpec[] => {
    if (compare() === 'schemes') {
      return [
        {
          scheme: 'light',
          kit: 'draft',
          caption: () => t('brandingStudio.modeLight'),
        },
        {
          scheme: 'dark',
          kit: 'draft',
          caption: () => t('brandingStudio.modeDark'),
        },
      ];
    }
    const scheme = liveThemeMode();
    return [
      { scheme, kit: 'saved', caption: () => t('brandingStudio.frameBefore') },
      { scheme, kit: 'draft', caption: () => t('brandingStudio.frameAfter') },
    ];
  };
  const frameKey = () =>
    `${generation()}:${ui.deviceTarget()}:${deviceId()}:${frames()
      .map((spec) => `${spec.kit}-${spec.scheme}`)
      .join(',')}`;

  return (
    <StudioPage
      title={section.label}
      description={section.description}
      actions={
        <>
          <div class="w-48">
            <SettingsSelect
              label={t('brandingStudio.deviceView')}
              options={targetOptions()}
              value={ui.deviceTarget()}
              onChange={(value) => {
                const target = PREVIEW_TARGETS.find(
                  (option) => option === value
                );
                if (target && target !== ui.deviceTarget()) {
                  ui.setDeviceTarget(target);
                }
              }}
            />
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setGeneration((value) => value + 1)}
          >
            <ReloadIcon class="size-4" />
            {t('brandingStudio.deviceReload')}
          </Button>
        </>
      }
    >
      <p class="text-sm text-ink-muted">{t('brandingStudio.deviceHint')}</p>
      <div class="flex flex-wrap items-center justify-center gap-3">
        <Tabs
          aria-label={t('brandingStudio.deviceKind')}
          size="sm"
          options={DEVICES.map((entry) => ({
            value: entry.id,
            label: entry.label(),
          }))}
          value={deviceId()}
          onChange={setDeviceId}
        />
        <Tabs
          aria-label={t('brandingStudio.deviceCompare')}
          size="sm"
          options={[
            { value: 'schemes', label: t('brandingStudio.compareSchemes') },
            {
              value: 'before-after',
              label: t('brandingStudio.compareBeforeAfter'),
            },
          ]}
          value={compare()}
          onChange={setCompare}
        />
      </div>
      <Show when={compare() === 'before-after' && !ui.hasDraft()}>
        <p class="text-center text-sm text-ink-muted">
          {t('brandingStudio.compareNoDraft')}
        </p>
      </Show>
      <Show when={frameKey()} keyed>
        {(_key) => (
          <div class="flex flex-wrap items-start justify-center gap-6">
            <For each={frames()}>
              {(spec) => (
                <DeviceFrame
                  device={device()}
                  target={ui.deviceTarget()}
                  spec={spec}
                />
              )}
            </For>
          </div>
        )}
      </Show>
    </StudioPage>
  );
}
