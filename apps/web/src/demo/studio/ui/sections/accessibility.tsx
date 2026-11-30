import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { Button, RadioGroup, ToggleSwitch } from '@ui';
import { For } from 'solid-js';
import { CVD_KINDS, simulateCvd } from '../../engine';
import type { ColorHex } from '../../engine/types';
import { LabeledSlider } from '../components/labeled-slider';
import { StudioPage, StudioSection } from '../components/studio-page';
import { ColorDot } from '../components/swatch';
import { useStudioUi } from '../context';
import { COLOR_ROLES, cvdLabel } from '../labels';
import { sectionById } from '../section-list';

const NONE = 'none';

/** Color vision, motion and text size simulated over the whole app. */
export function AccessibilitySection() {
  const ui = useStudioUi();
  const section = sectionById('accessibility');
  const palette = (): ColorHex[] =>
    COLOR_ROLES.flatMap((role) => {
      const value = ui.kit().colors[role];
      return value ? [value] : [];
    });

  return (
    <StudioPage
      title={section.label}
      description={section.description}
      actions={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            ui.resetSimulations();
            toast.success(t('brandingStudio.simulationsReset'));
          }}
        >
          {t('brandingStudio.resetSimulation')}
        </Button>
      }
    >
      <StudioSection
        title={t('brandingStudio.cvd')}
        description={t('brandingStudio.cvdHint')}
      >
        <div class="rounded-xl border border-edge-muted bg-panel p-4">
          <RadioGroup
            aria-label={t('brandingStudio.cvd')}
            value={ui.simulations.cvd ?? NONE}
            onChange={(value) => {
              const kind = CVD_KINDS.find((candidate) => candidate === value);
              ui.setCvd(kind ?? null);
            }}
            class="flex flex-col gap-2"
          >
            <For each={[NONE, ...CVD_KINDS] as const}>
              {(kind) => (
                <RadioGroup.Item value={kind} class="flex items-center gap-3">
                  <RadioGroup.ItemControl />
                  <RadioGroup.ItemLabel class="min-w-0 flex-1 text-sm text-ink">
                    {cvdLabel(kind === NONE ? null : kind)}
                  </RadioGroup.ItemLabel>
                  <span class="flex gap-1" aria-hidden="true">
                    <For each={palette()}>
                      {(color) => (
                        <ColorDot
                          color={
                            kind === NONE ? color : simulateCvd(color, kind)
                          }
                        />
                      )}
                    </For>
                  </span>
                </RadioGroup.Item>
              )}
            </For>
          </RadioGroup>
        </div>
      </StudioSection>

      <StudioSection title={t('brandingStudio.reducedMotion')}>
        <div class="flex items-center justify-between gap-4 rounded-xl border border-edge-muted bg-panel p-4">
          <span class="text-sm text-ink-muted">
            {t('brandingStudio.reducedMotionHint')}
          </span>
          <ToggleSwitch
            size="md"
            label={t('brandingStudio.reducedMotion')}
            labelClass="sr-only"
            checked={ui.simulations.reducedMotion}
            onChange={(on) => ui.setReducedMotion(on)}
          />
        </div>
      </StudioSection>

      <StudioSection
        title={t('brandingStudio.largeText')}
        description={t('brandingStudio.largeTextHint')}
      >
        <div class="rounded-xl border border-edge-muted bg-panel p-4">
          <LabeledSlider
            label={t('brandingStudio.largeText')}
            value={Math.round(ui.simulations.textScale * 100)}
            min={100}
            max={150}
            step={10}
            valueText={t('brandingStudio.percent', {
              value: Math.round(ui.simulations.textScale * 100),
            })}
            onChange={(percent) => ui.setTextScale(percent / 100)}
          />
        </div>
      </StudioSection>
    </StudioPage>
  );
}
