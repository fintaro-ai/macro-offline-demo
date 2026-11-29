import { SettingsSelect } from '@app/features/settings/components/settings-select';
import { t } from '@app/lib/i18n';
import ReloadIcon from '@icon/system/regular/arrow-clockwise.svg';
import { Button, Tabs } from '@ui';
import { createMemo, createSignal, Show } from 'solid-js';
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
    scale: 0.72,
    label: () => t('brandingStudio.devicePhone'),
  },
  {
    id: 'tablet',
    width: 820,
    height: 1180,
    scale: 0.5,
    label: () => t('brandingStudio.deviceTablet'),
  },
];

/** One device: the real app in an iframe at the device's size, scaled to fit. */
function DeviceFrame(props: { device: Device; target: PreviewTarget }) {
  const title = () =>
    t('brandingStudio.deviceFrame', {
      device: props.device.label(),
      view: previewLabel(props.target),
    });
  return (
    <figure class="flex flex-col items-center gap-2">
      <div
        class="overflow-hidden rounded-[28px] border-[6px] border-ink/80 bg-ink/80 shadow-menu"
        style={{
          width: `${props.device.width * props.device.scale + 12}px`,
          height: `${props.device.height * props.device.scale + 12}px`,
        }}
      >
        <iframe
          title={title()}
          // The framed app takes the touch layout of the device (studio/frame.ts).
          src={frameAddress(props.device.id, previewPath(props.target))}
          class="origin-top-left border-0 bg-page"
          style={{
            width: `${props.device.width}px`,
            height: `${props.device.height}px`,
            transform: `scale(${props.device.scale})`,
          }}
        />
      </div>
      <figcaption class="text-xs text-ink-muted">
        {`${props.device.label()} · ${props.device.width} × ${props.device.height}`}
      </figcaption>
    </figure>
  );
}

/** The real app at phone and tablet size, following the applied kit. */
export function DevicesSection() {
  const ui = useStudioUi();
  const section = sectionById('devices');
  // Reloading remounts the frames, so each boots the app again.
  const [generation, setGeneration] = createSignal(0);
  // One frame at a time: each runs the whole app.
  const [deviceId, setDeviceId] = createSignal<Device['id']>('phone');
  const device = () =>
    DEVICES.find((entry) => entry.id === deviceId()) ?? DEVICES[0];
  const targetOptions = createMemo(() =>
    PREVIEW_TARGETS.map((target) => ({
      id: target,
      name: previewLabel(target),
    }))
  );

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
      <Tabs
        aria-label={t('brandingStudio.deviceKind')}
        size="sm"
        options={DEVICES.map((entry) => ({
          value: entry.id,
          label: entry.label(),
        }))}
        value={deviceId()}
        onChange={setDeviceId}
        class="self-center"
      />
      <Show when={`${generation()}:${ui.deviceTarget()}:${deviceId()}`} keyed>
        {(_key) => (
          <div class="flex justify-center">
            <Show when={device()}>
              {(current) => (
                <DeviceFrame device={current()} target={ui.deviceTarget()} />
              )}
            </Show>
          </div>
        )}
      </Show>
    </StudioPage>
  );
}
