import { SettingsSelect } from '@app/features/settings/components/settings-select';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import PlusIcon from '@icon/system/regular/plus.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button, Dropdown, Tabs } from '@ui';
import { createMemo, createSignal, For, Show } from 'solid-js';
import {
  type BrandColorRole,
  type DeriveOptions,
  deriveScale,
  HARMONY_KINDS,
  harmony,
  rederiveKit,
  SCALE_STEPS,
  semanticColors,
  shades,
  tints,
} from '../../engine';
import type {
  BrandKit,
  ColorHex,
  ThemeColors,
  ThemeMode,
} from '../../engine/types';
import { ColorPopover } from '../components/color-popover';
import { EditNotice } from '../components/edit-notice';
import { StudioPage, StudioSection } from '../components/studio-page';
import { ColorDot } from '../components/swatch';
import { useStudioUi } from '../context';
import {
  COLOR_ROLES,
  type ColorRole,
  colorRoleLabel,
  harmonyLabel,
  modeLabel,
  THEME_TOKENS,
  tokenLabel,
} from '../labels';
import { sectionById } from '../section-list';

/** Roles a kit can do without; the primary color is always there. */
const OPTIONAL_ROLES: readonly ColorRole[] = COLOR_ROLES.filter(
  (role) => role !== 'primary'
);

type DarkLead = 'auto' | BrandColorRole;

/** The kit's own colors, as quick picks in every color popover. */
function kitSwatches(kit: BrandKit): ColorHex[] {
  const colors = COLOR_ROLES.flatMap((role) => {
    const value = kit.colors[role];
    return value ? [value] : [];
  });
  const scale = Object.values(deriveScale(kit.colors.primary));
  return [...new Set([...colors, ...scale])];
}

/** One brand color: its swatch, value and (for optional roles) remove. */
function BrandColorRow(props: {
  role: ColorRole;
  kit: BrandKit;
  disabled: boolean;
  onChange: (role: ColorRole, value: ColorHex | undefined) => void;
}) {
  const value = () => props.kit.colors[props.role];
  const label = () => colorRoleLabel(props.role);
  return (
    <div class="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
      <span class="text-sm text-ink">{label()}</span>
      <span class="flex items-center gap-1">
        <Show
          when={value()}
          fallback={
            <Button
              size="sm"
              variant="ghost"
              disabled={props.disabled}
              aria-label={t('brandingStudio.setColor', { role: label() })}
              onClick={() =>
                props.onChange(props.role, props.kit.themes.light.accent)
              }
            >
              <PlusIcon class="size-4" />
              {t('brandingStudio.colorNotSet')}
            </Button>
          }
        >
          {(color) => (
            <>
              <ColorPopover
                value={color()}
                label={t('brandingStudio.editColor', { role: label() })}
                showValue
                disabled={props.disabled}
                swatches={kitSwatches(props.kit)}
                onChange={(next) => props.onChange(props.role, next)}
              />
              <Show when={props.role !== 'primary'}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={props.disabled}
                  aria-label={t('brandingStudio.clearColor', { role: label() })}
                  tooltip={t('brandingStudio.clearColor', { role: label() })}
                  onClick={() => props.onChange(props.role, undefined)}
                >
                  <XIcon class="size-4" />
                </Button>
              </Show>
            </>
          )}
        </Show>
      </span>
    </div>
  );
}

/** A generated color with what can be done with it. */
function PaletteSwatch(props: {
  color: ColorHex;
  disabled: boolean;
  onUse: (role: ColorRole, color: ColorHex) => void;
}) {
  const copy = async () => {
    await navigator.clipboard.writeText(props.color);
    toast.success(t('brandingStudio.copied', { value: props.color }));
  };
  return (
    <Dropdown>
      <Dropdown.Trigger
        variant="ghost"
        size="icon-md"
        aria-label={t('brandingStudio.useAs', { color: props.color })}
        tooltip={props.color}
      >
        <ColorDot color={props.color} size="md" />
      </Dropdown.Trigger>
      <Dropdown.Content class="min-w-48 max-w-72">
        <Dropdown.Group>
          <For each={['primary', 'secondary', 'accent', 'neutral'] as const}>
            {(role) => (
              <Dropdown.Item
                disabled={props.disabled}
                onSelect={() => props.onUse(role, props.color)}
              >
                <ColorDot color={props.color} size="xs" />
                {colorRoleLabel(role)}
              </Dropdown.Item>
            )}
          </For>
          <Dropdown.Item
            onSelect={() => fireAndForget(copy(), 'branding-copy-color')}
          >
            {t('brandingStudio.copyHex', { color: props.color })}
          </Dropdown.Item>
        </Dropdown.Group>
      </Dropdown.Content>
    </Dropdown>
  );
}

function SwatchRow(props: {
  label: string;
  colors: readonly ColorHex[];
  disabled: boolean;
  onUse: (role: ColorRole, color: ColorHex) => void;
}) {
  return (
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span class="w-40 shrink-0 text-xs text-ink-muted">{props.label}</span>
      <div class="flex flex-wrap gap-0.5">
        <For each={props.colors}>
          {(color) => (
            <PaletteSwatch
              color={color}
              disabled={props.disabled}
              onUse={props.onUse}
            />
          )}
        </For>
      </div>
    </div>
  );
}

/** One appearance's theme colors, each editable on its own. */
function ThemeTokens(props: {
  mode: ThemeMode;
  kit: BrandKit;
  disabled: boolean;
  onChange: (
    mode: ThemeMode,
    token: keyof ThemeColors,
    value: ColorHex
  ) => void;
}) {
  return (
    <div class="flex min-w-0 flex-col rounded-xl border border-edge-muted bg-panel">
      <h3 class="border-b border-edge-muted px-4 py-2.5 text-sm font-medium text-ink">
        {modeLabel(props.mode)}
      </h3>
      <For each={THEME_TOKENS}>
        {(token) => (
          <div class="flex items-center justify-between gap-3 px-4 py-1.5">
            <span class="truncate text-sm text-ink-muted">
              {tokenLabel(token)}
            </span>
            <ColorPopover
              value={props.kit.themes[props.mode][token]}
              label={t('brandingStudio.editToken', {
                token: tokenLabel(token),
                mode: modeLabel(props.mode),
              })}
              showValue
              disabled={props.disabled}
              swatches={kitSwatches(props.kit)}
              onChange={(value) => props.onChange(props.mode, token, value)}
            />
          </div>
        )}
      </For>
    </div>
  );
}

/** Brand colors, palette ideas, status colors and the derived themes. */
export function ColorsSection() {
  const ui = useStudioUi();
  const section = sectionById('colors');
  const kit = () => ui.kit();
  const disabled = () => !ui.editable();

  const [contrast, setContrast] = createSignal<'standard' | 'high'>('standard');
  const [darkLead, setDarkLead] = createSignal<DarkLead>('auto');
  // The lead options change only when a brand color is added or removed;
  // stable arrays keep the select from reporting its value again.
  const leadRoles = createMemo(
    () =>
      (['primary', 'secondary', 'accent'] as const).filter(
        (role) => kit().colors[role] !== undefined
      ),
    undefined,
    { equals: (a, b) => a.join() === b.join() }
  );
  const leadOptions = createMemo(() => [
    { id: 'auto', name: t('brandingStudio.leadAuto') },
    ...leadRoles().map((role) => ({ id: role, name: colorRoleLabel(role) })),
  ]);
  const deriveOptions = (): DeriveOptions => ({
    contrast: contrast(),
    lead: { dark: darkLead() },
  });

  const setRole = (role: ColorRole, value: ColorHex | undefined) => {
    ui.edit((current) =>
      rederiveKit(
        { ...current, colors: { ...current.colors, [role]: value } },
        deriveOptions()
      )
    );
  };

  const [baseRole, setBaseRole] = createSignal<BrandColorRole>('primary');
  const base = createMemo(
    () => kit().colors[baseRole()] ?? kit().colors.primary
  );
  const scale = createMemo(() =>
    SCALE_STEPS.map((step) => deriveScale(base())[step])
  );
  const semantic = createMemo(() => semanticColors(kit().colors.primary));

  const baseOptions = createMemo(() =>
    leadRoles().map((role) => ({ value: role, label: colorRoleLabel(role) }))
  );

  const rederive = () => {
    ui.edit((current) => rederiveKit(current, deriveOptions()));
    toast.success(t('brandingStudio.themesDerived'));
  };

  return (
    <StudioPage title={section.label} description={section.description}>
      <EditNotice />

      <StudioSection
        title={t('brandingStudio.brandColors')}
        description={t('brandingStudio.brandColorsHint')}
      >
        <div class="flex flex-col divide-y divide-edge-muted rounded-xl border border-edge-muted bg-panel">
          <BrandColorRow
            role="primary"
            kit={kit()}
            disabled={disabled()}
            onChange={setRole}
          />
          <For each={OPTIONAL_ROLES}>
            {(role) => (
              <BrandColorRow
                role={role}
                kit={kit()}
                disabled={disabled()}
                onChange={setRole}
              />
            )}
          </For>
        </div>
      </StudioSection>

      <StudioSection
        title={t('brandingStudio.paletteGenerator')}
        actions={
          <Tabs
            aria-label={t('brandingStudio.paletteBase')}
            size="sm"
            options={baseOptions()}
            value={baseRole()}
            onChange={setBaseRole}
          />
        }
      >
        <div class="flex flex-col gap-2 rounded-xl border border-edge-muted bg-panel p-4">
          <SwatchRow
            label={t('brandingStudio.scale')}
            colors={scale()}
            disabled={disabled()}
            onUse={setRole}
          />
          <SwatchRow
            label={t('brandingStudio.tints')}
            colors={tints(base(), 6)}
            disabled={disabled()}
            onUse={setRole}
          />
          <SwatchRow
            label={t('brandingStudio.shades')}
            colors={shades(base(), 6)}
            disabled={disabled()}
            onUse={setRole}
          />
          <For each={HARMONY_KINDS}>
            {(kind) => (
              <SwatchRow
                label={harmonyLabel(kind)}
                colors={harmony(base(), kind)}
                disabled={disabled()}
                onUse={setRole}
              />
            )}
          </For>
        </div>
      </StudioSection>

      <StudioSection
        title={t('brandingStudio.semanticColors')}
        description={t('brandingStudio.semanticColorsHint')}
        actions={
          <Button
            size="sm"
            variant="secondary"
            disabled={disabled()}
            onClick={() =>
              ui.edit((current) =>
                rederiveKit(
                  {
                    ...current,
                    colors: { ...current.colors, ...semantic() },
                  },
                  deriveOptions()
                )
              )
            }
          >
            {t('brandingStudio.applySemantic')}
          </Button>
        }
      >
        <div class="flex flex-wrap gap-4 rounded-xl border border-edge-muted bg-panel p-4">
          <For each={['success', 'warning', 'danger', 'info'] as const}>
            {(role) => (
              <span class="flex items-center gap-2 text-sm text-ink">
                <ColorDot color={semantic()[role]} size="md" />
                {colorRoleLabel(role)}
                <span class="font-mono text-xs uppercase text-ink-muted">
                  {semantic()[role]}
                </span>
              </span>
            )}
          </For>
        </div>
      </StudioSection>

      <StudioSection
        title={t('brandingStudio.autoDark')}
        description={t('brandingStudio.autoDarkHint')}
        actions={
          <Button
            size="sm"
            variant="primary"
            disabled={disabled()}
            onClick={rederive}
          >
            {t('brandingStudio.deriveThemes')}
          </Button>
        }
      >
        <div class="flex flex-wrap items-end gap-6 rounded-xl border border-edge-muted bg-panel p-4">
          <Tabs
            aria-label={t('brandingStudio.autoDark')}
            size="sm"
            options={[
              {
                value: 'standard',
                label: t('brandingStudio.contrastLevelStandard'),
              },
              { value: 'high', label: t('brandingStudio.contrastLevelHigh') },
            ]}
            value={contrast()}
            onChange={setContrast}
          />
          <div class="flex min-w-48 flex-col gap-1.5">
            <span class="text-xs text-ink-muted">
              {t('brandingStudio.darkLead')}
            </span>
            <SettingsSelect
              label={t('brandingStudio.darkLead')}
              options={leadOptions()}
              value={darkLead()}
              onChange={(value) => {
                const lead = (
                  ['auto', 'primary', 'secondary', 'accent'] as const
                ).find((option) => option === value);
                if (lead && lead !== darkLead()) setDarkLead(lead);
              }}
            />
          </div>
        </div>
      </StudioSection>

      <StudioSection
        title={t('brandingStudio.themeColors')}
        description={t('brandingStudio.themeColorsHint')}
      >
        <div class="grid gap-4 @[720px]/studio:grid-cols-2">
          <For each={['light', 'dark'] as const}>
            {(mode) => (
              <ThemeTokens
                mode={mode}
                kit={kit()}
                disabled={disabled()}
                onChange={(themeMode, token, value) =>
                  ui.edit((current) => ({
                    ...current,
                    themes: {
                      ...current.themes,
                      [themeMode]: {
                        ...current.themes[themeMode],
                        [token]: value,
                      },
                    },
                  }))
                }
              />
            )}
          </For>
        </div>
      </StudioSection>
    </StudioPage>
  );
}
