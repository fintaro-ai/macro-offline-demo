import { t } from '@app/lib/i18n';
import { Badge, Button, Input, Tabs, ToggleSwitch } from '@ui';
import type { BrandKit } from '../../engine/types';
import { EditNotice } from '../components/edit-notice';
import { LabeledSlider } from '../components/labeled-slider';
import { StudioPage, StudioSection } from '../components/studio-page';
import { useStudioUi } from '../context';
import { sectionById } from '../section-list';

type Shape = BrandKit['shape'];

function ChoiceRow<T extends string>(props: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3">
      <span class="text-sm text-ink">{props.label}</span>
      <Tabs
        aria-label={props.label}
        size="sm"
        wrap
        disabled={props.disabled}
        options={props.options}
        value={props.value}
        onChange={props.onChange}
      />
    </div>
  );
}

/** Corners, density, lines, shadows and button style of the applied kit. */
export function ShapesSection() {
  const ui = useStudioUi();
  const section = sectionById('shapes');
  const shape = () => ui.kit().shape;
  const disabled = () => !ui.editable();
  const setShape = (patch: Partial<Shape>) =>
    ui.edit((kit) => ({ ...kit, shape: { ...kit.shape, ...patch } }));

  return (
    <StudioPage title={section.label} description={section.description}>
      <EditNotice />
      <StudioSection title={t('brandingStudio.shapeSettings')}>
        <div class="flex flex-col gap-5 rounded-xl border border-edge-muted bg-panel p-4">
          <LabeledSlider
            label={t('brandingStudio.radius')}
            value={shape().radius}
            min={0}
            max={24}
            step={1}
            valueText={t('brandingStudio.pixels', { value: shape().radius })}
            disabled={disabled()}
            onChange={(radius) => setShape({ radius })}
          />
          <ChoiceRow
            label={t('brandingStudio.density')}
            disabled={disabled()}
            options={[
              { value: 'compact', label: t('brandingStudio.densityCompact') },
              { value: 'default', label: t('brandingStudio.densityDefault') },
              {
                value: 'comfortable',
                label: t('brandingStudio.densityComfortable'),
              },
            ]}
            value={shape().density}
            onChange={(density) => setShape({ density })}
          />
          <ChoiceRow
            label={t('brandingStudio.borderWidth')}
            disabled={disabled()}
            options={[
              { value: '0', label: t('brandingStudio.pixels', { value: 0 }) },
              { value: '1', label: t('brandingStudio.pixels', { value: 1 }) },
              { value: '2', label: t('brandingStudio.pixels', { value: 2 }) },
            ]}
            value={String(shape().borderWidth ?? 1) as '0' | '1' | '2'}
            onChange={(width) => setShape({ borderWidth: Number(width) })}
          />
          <ChoiceRow
            label={t('brandingStudio.shadow')}
            disabled={disabled()}
            options={[
              { value: 'none', label: t('brandingStudio.shadowNone') },
              { value: 'soft', label: t('brandingStudio.shadowSoft') },
              { value: 'default', label: t('brandingStudio.shadowDefault') },
              { value: 'strong', label: t('brandingStudio.shadowStrong') },
            ]}
            value={shape().shadow ?? 'default'}
            onChange={(shadow) => setShape({ shadow })}
          />
          <ChoiceRow
            label={t('brandingStudio.controlShape')}
            disabled={disabled()}
            options={[
              { value: 'pill', label: t('brandingStudio.controlPill') },
              { value: 'rounded', label: t('brandingStudio.controlRounded') },
              { value: 'square', label: t('brandingStudio.controlSquare') },
            ]}
            value={shape().controls ?? 'pill'}
            onChange={(controls) => setShape({ controls })}
          />
          <ChoiceRow
            label={t('brandingStudio.primaryButton')}
            disabled={disabled()}
            options={[
              { value: 'neutral', label: t('brandingStudio.primaryNeutral') },
              { value: 'brand', label: t('brandingStudio.primaryBrand') },
              { value: 'accent', label: t('brandingStudio.primaryAccent') },
            ]}
            value={shape().primaryButton ?? 'neutral'}
            onChange={(primaryButton) => setShape({ primaryButton })}
          />
        </div>
      </StudioSection>

      <StudioSection title={t('brandingStudio.shapeSample')}>
        <div
          // A specimen, not a form: its controls show the look and do nothing.
          inert
          class="flex flex-col gap-4 rounded-xl border border-edge-muted bg-panel p-5 shadow-menu"
        >
          <div class="flex flex-wrap items-center gap-2">
            <Button variant="primary">{t('brandingStudio.sampleSave')}</Button>
            <Button variant="accent">{t('brandingStudio.sampleSend')}</Button>
            <Button variant="secondary">
              {t('brandingStudio.sampleCancel')}
            </Button>
            <Button variant="ghost">{t('brandingStudio.sampleMore')}</Button>
            <Badge variant="accent">{t('brandingStudio.sampleBadgeNew')}</Badge>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <Input
              class="max-w-xs"
              aria-label={t('brandingStudio.sampleEmail')}
              placeholder={t('brandingStudio.sampleEmail')}
            />
            <ToggleSwitch
              label={t('brandingStudio.sampleNotifications')}
              labelClass="text-sm text-ink"
              checked
            />
          </div>
          <div class="rounded-lg border border-edge-muted bg-surface p-3 text-sm text-ink">
            <p class="font-medium">{t('brandingStudio.sampleCardTitle')}</p>
            <p class="text-ink-muted">{t('brandingStudio.sampleCardBody')}</p>
          </div>
        </div>
      </StudioSection>
    </StudioPage>
  );
}
