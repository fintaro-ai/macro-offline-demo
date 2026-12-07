// The demo controls' Simulation section (with `?demo-tools`): where the
// round stands, pause and resume, the next step now, the speed, and a reset
// that takes the round back and plays it again.
import { t } from '@app/lib/i18n';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import ArrowRightIcon from '@icon/system/regular/arrow-right.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import { NavRow, Select } from '@ui';
import { type Component, createSignal, Show } from 'solid-js';
import { detach } from '../runtime/timing';
import { registerDemoPanelSection } from '../ui/extensions';
import { SIM_SPEEDS, type SimSpeed } from './clock';
import { simulationApi } from './index';
import { simulationEngine, simulationStatus } from './instance';

type SpeedOption = { value: SimSpeed };

function Row(props: {
  icon: Component<{ class?: string }>;
  label: string;
  description?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <NavRow
      class="min-h-8 items-start py-1.5 text-ink touch:min-h-11"
      disabled={props.disabled}
      onClick={() => props.onClick()}
    >
      <props.icon class="mt-0.5 size-4 shrink-0" />
      <span class="flex min-w-0 flex-1 flex-col items-start text-left">
        <span class="whitespace-normal">{props.label}</span>
        <Show when={props.description}>
          {(description) => (
            <span class="whitespace-normal text-xs font-normal text-ink-muted">
              {description()}
            </span>
          )}
        </Show>
      </span>
    </NavRow>
  );
}

function SimulationSection() {
  const [resetting, setResetting] = createSignal(false);
  const api = () => {
    const engine = simulationEngine();
    return engine ? simulationApi(engine) : undefined;
  };
  const statusText = () => {
    const status = simulationStatus();
    if (!status) return '';
    if (status.done) {
      return t('demo.simStatusDone', { count: status.total });
    }
    const values = {
      step: status.cursor + 1,
      total: status.total,
      next: status.next ? t(status.next.labelKey) : '',
    };
    if (status.paused) return t('demo.simStatusPaused', values);
    if (status.busy) return t('demo.simStatusPlaying', values);
    return t('demo.simStatusNext', values);
  };
  const options = SIM_SPEEDS.map((value): SpeedOption => ({ value }));
  const reset = () => {
    const current = api();
    if (!current || resetting()) return;
    setResetting(true);
    detach(
      (async () => {
        try {
          await current.reset();
        } finally {
          setResetting(false);
        }
      })(),
      'simulation reset'
    );
  };

  return (
    <section
      data-demo-simulation-section
      data-cursor={simulationStatus()?.cursor ?? 0}
      data-paused={String(simulationStatus()?.paused ?? false)}
      aria-labelledby="demo-simulation-title"
      class="flex flex-col gap-1"
    >
      <div class="flex flex-col gap-1 px-2 py-1.5">
        <h3 id="demo-simulation-title" class="text-sm font-medium text-ink">
          {t('demo.simTitle')}
        </h3>
        <p
          data-demo-simulation-status
          aria-live="polite"
          class="text-xs leading-5 text-ink-muted"
        >
          {statusText()}
        </p>
      </div>
      <Show
        when={simulationStatus()?.paused}
        fallback={
          <Row
            icon={PauseIcon}
            label={t('demo.simPause')}
            description={t('demo.simPauseDescription')}
            disabled={simulationStatus()?.done}
            onClick={() => api()?.pause()}
          />
        }
      >
        <Row
          icon={PlayIcon}
          label={t('demo.simResume')}
          onClick={() => api()?.resume()}
        />
      </Show>
      <Row
        icon={ArrowRightIcon}
        label={t('demo.simNextStep')}
        disabled={
          simulationStatus()?.done ||
          simulationStatus()?.busy ||
          simulationStatus()?.paused
        }
        onClick={() => api()?.step()}
      />
      <div class="flex min-h-8 items-center justify-between gap-2 px-2 py-1 touch:min-h-11">
        <span class="text-sm text-ink">{t('demo.simSpeed')}</span>
        <div role="group" aria-label={t('demo.simSpeed')} class="min-w-0">
          <Select<SpeedOption>
            class="min-w-24 max-w-32"
            options={options}
            optionValue="value"
            optionTextValue={(option) =>
              t('demo.simSpeedValue', { speed: option.value })
            }
            value={
              options.find(
                (option) => option.value === simulationStatus()?.speed
              ) ?? null
            }
            onChange={(option) => option && api()?.setSpeed(option.value)}
            disallowEmptySelection
          >
            <Select.Trigger
              aria-label={t('demo.simSpeed')}
              class="settings-input w-full"
            >
              <Select.Value<SpeedOption>>
                {(state) =>
                  t('demo.simSpeedValue', {
                    speed: state.selectedOption().value,
                  })
                }
              </Select.Value>
              <Select.Icon />
            </Select.Trigger>
            <Select.Content
              class="max-w-[calc(100vw-1rem)]"
              portalScope="local"
            >
              <Select.Listbox />
            </Select.Content>
          </Select>
        </div>
      </div>
      <Row
        icon={ArrowCounterClockwiseIcon}
        label={t('demo.simReset')}
        description={t('demo.simResetDescription')}
        disabled={resetting()}
        onClick={reset}
      />
    </section>
  );
}

/** Puts the section into the demo controls; returns the function that removes it. */
export function registerSimulationPanelSection(): () => void {
  return registerDemoPanelSection({
    id: 'simulation',
    order: 350,
    shown: () => simulationEngine() !== undefined,
    render: () => <SimulationSection />,
  });
}
