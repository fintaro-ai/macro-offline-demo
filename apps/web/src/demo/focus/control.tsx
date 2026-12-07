// "Focus mode" in "Tailor the demo" (`../settings/section.tsx`): how the demo
// presents itself, applied at once for this viewer. Shown with the demo's
// tools only, like the section around it.
import { SettingsRow } from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { Select } from '@ui';
import { createMemo } from 'solid-js';
import { DEMO_FOCUS_MODES, type DemoFocusMode } from './mode';
import { demoFocusMode, setDemoFocusMode } from './state';

export const FOCUS_MODE_LABELS = {
  classic: {
    label: 'demoFocus.modeClassic',
    hint: 'demoFocus.modeClassicHint',
  },
  reveal: { label: 'demoFocus.modeReveal', hint: 'demoFocus.modeRevealHint' },
  focus: { label: 'demoFocus.modeFocus', hint: 'demoFocus.modeFocusHint' },
  stage: { label: 'demoFocus.modeStage', hint: 'demoFocus.modeStageHint' },
  quiet: { label: 'demoFocus.modeQuiet', hint: 'demoFocus.modeQuietHint' },
} as const satisfies Record<DemoFocusMode, { label: string; hint: string }>;

type Option = { id: DemoFocusMode; label: string; description: string };

export function FocusModeRow() {
  const options = createMemo<Option[]>(() =>
    DEMO_FOCUS_MODES.map((id) => ({
      id,
      label: t(FOCUS_MODE_LABELS[id].label),
      description: t(FOCUS_MODE_LABELS[id].hint),
    }))
  );
  const selected = () =>
    options().find((option) => option.id === demoFocusMode()) ?? options()[0];
  return (
    <SettingsRow
      class="min-h-0 gap-3 px-0 py-1.5"
      label={<span class="text-[13px]">{t('demoFocus.title')}</span>}
      description={
        <span class="text-xs">
          {t(FOCUS_MODE_LABELS[demoFocusMode()].hint)}
        </span>
      }
    >
      <Select<Option>
        class="w-44 min-w-0 shrink-0"
        options={options()}
        optionValue="id"
        optionTextValue="label"
        value={selected()}
        onChange={(option) => {
          if (option && option.id !== demoFocusMode()) {
            setDemoFocusMode(option.id);
          }
        }}
        disallowEmptySelection
        itemComponent={(itemProps) => (
          <Select.Item item={itemProps.item}>
            <span class="min-w-0 flex-1">
              <Select.ItemLabel class="block truncate">
                {itemProps.item.rawValue.label}
              </Select.ItemLabel>
              <span class="block whitespace-normal text-xs text-ink-muted">
                {itemProps.item.rawValue.description}
              </span>
            </span>
            <Select.ItemIndicator />
          </Select.Item>
        )}
      >
        <Select.Trigger
          aria-label={t('demoFocus.title')}
          data-demo-focus-mode={demoFocusMode()}
          class="w-full"
        >
          <Select.Value<Option>>
            {(state) => (
              <span class="truncate">{state.selectedOption().label}</span>
            )}
          </Select.Value>
          <Select.Icon />
        </Select.Trigger>
        <Select.Content
          class="min-w-64 max-w-[calc(100vw-1rem)]"
          portalScope="local"
        >
          <Select.Listbox />
        </Select.Content>
      </Select>
    </SettingsRow>
  );
}
