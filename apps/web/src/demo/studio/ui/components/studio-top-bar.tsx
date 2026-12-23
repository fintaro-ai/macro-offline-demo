import { ViewShell } from '@app/components/view-shell';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import CaretDownIcon from '@icon/system/regular/caret-down.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import SplitIcon from '@icon/system/regular/square-split-horizontal.svg';
import { setThemeMode, themeMode } from '@theme/signals/themeSignals';
import { applyTheme, resolveActiveThemeId } from '@theme/utils/themeUtils';
import { Button, Dropdown, Tabs } from '@ui';
import { For, Show } from 'solid-js';
import { demoKitOffered } from '../../../settings/access';
import {
  demoWorkspaceThemeCovers,
  leaveDemoWorkspaceThemeFor,
} from '../../../workspace-theme/state';
import { isOriginalKit } from '../../engine';
import type { BrandKit } from '../../engine/types';
import { PRESET_GROUPS } from '../../presets';
import { useStudioUi } from '../context';
import { localized } from '../kit-text';
import { PREVIEW_TARGETS, type PreviewTarget, previewLabel } from '../preview';
import type { SectionId } from '../section-list';
import { KitMark } from './kit-logo';

/** The applied kit, switchable from any section. */
export function KitSwitcher() {
  const ui = useStudioUi();
  const kits = () => ui.studio.kits();
  const groups = (): { id: string; kits: BrandKit[] }[] => {
    const presetIds = new Set(Object.values(PRESET_GROUPS).flat());
    const byIds = (ids: readonly string[]) =>
      ids
        .filter(demoKitOffered)
        .map((id) => ui.studio.kit(id))
        .filter((kit): kit is BrandKit => kit !== undefined);
    return [
      { id: 'kira', kits: byIds(PRESET_GROUPS.kira) },
      { id: 'original', kits: kits().filter(isOriginalKit) },
      { id: 'brands', kits: byIds(PRESET_GROUPS.brands) },
      { id: 'companies', kits: byIds(PRESET_GROUPS.demoCompanies) },
      { id: 'examples', kits: byIds(PRESET_GROUPS.examples) },
      {
        id: 'custom',
        kits: kits().filter(
          (kit) => !presetIds.has(kit.id) && !isOriginalKit(kit)
        ),
      },
    ].filter((group) => group.kits.length > 0);
  };
  const note = () => localized(ui.kit().statusNote);

  return (
    <Dropdown>
      <Dropdown.Trigger
        variant="secondary"
        size="sm"
        aria-label={t('brandingStudio.activeBrand')}
        tooltip={ui.kit().name}
        class="max-w-72 min-w-0"
      >
        <span class="flex size-4 shrink-0 text-accent" data-brand-keep>
          <KitMark kit={ui.kit()} class="size-4" />
        </span>
        <span class="min-w-0 truncate" data-brand-keep>
          {ui.kit().name}
        </span>
        <CaretDownIcon class="size-3 shrink-0" />
      </Dropdown.Trigger>
      <Dropdown.Content class="max-h-[min(70vh,32rem)] min-w-64 max-w-80 overflow-y-auto">
        <Show when={note()}>
          <p class="px-3 pt-2 pb-1 text-xs text-ink-muted">{note()}</p>
        </Show>
        <Dropdown.RadioGroup
          // A radio group reports only a new value: under the theme Original
          // Macro is not marked, so picking it counts.
          value={demoWorkspaceThemeCovers(ui.kit().id) ? '' : ui.kit().id}
          onChange={(id) => {
            ui.studio.activate(id);
            leaveDemoWorkspaceThemeFor(id, false);
          }}
        >
          <For each={groups()}>
            {(group) => (
              <Dropdown.Group>
                <For each={group.kits}>
                  {(kit) => (
                    <Dropdown.RadioItem
                      value={kit.id}
                      closeOnSelect
                      data-brand-keep
                    >
                      <span class="flex size-4 shrink-0 text-accent">
                        <KitMark kit={kit} class="size-4" />
                      </span>
                      <span class="min-w-0 flex-1 truncate" title={kit.name}>
                        {kit.name}
                      </span>
                      <Dropdown.ItemIndicator>
                        <CheckIcon class="size-4" />
                      </Dropdown.ItemIndicator>
                    </Dropdown.RadioItem>
                  )}
                </For>
              </Dropdown.Group>
            )}
          </For>
        </Dropdown.RadioGroup>
      </Dropdown.Content>
    </Dropdown>
  );
}

/** Light, dark or the system's choice, for the whole app. */
export function ModeSwitch() {
  return (
    <Tabs
      aria-label={t('brandingStudio.appearanceMode')}
      size="sm"
      options={[
        { value: 'light', label: t('brandingStudio.modeLight') },
        { value: 'dark', label: t('brandingStudio.modeDark') },
        { value: 'system', label: t('brandingStudio.modeSystem') },
      ]}
      value={themeMode()}
      onChange={(mode) => {
        setThemeMode(mode);
        applyTheme(resolveActiveThemeId());
      }}
    />
  );
}

/**
 * While the applied kit has unapplied edits: hold "Before" to see the kit as
 * saved, discard the draft, or apply it for every tab and the next visit.
 */
export function DraftActions() {
  const ui = useStudioUi();
  return (
    <Show when={ui.hasDraft()}>
      <span class="text-xs text-ink-muted" data-ui="studio-draft-status">
        {t('brandingStudio.draftStatus')}
      </span>
      <Button
        size="sm"
        variant="secondary"
        aria-pressed={ui.showingBefore()}
        tooltip={{ content: t('brandingStudio.draftBeforeHint') }}
        onClick={() => ui.setShowingBefore(!ui.showingBefore())}
      >
        {t('brandingStudio.draftBefore')}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => ui.discardDraft()}>
        {t('brandingStudio.draftDiscard')}
      </Button>
      <Button
        size="sm"
        variant="primary"
        tooltip={{ content: t('brandingStudio.draftApplyHint') }}
        onClick={() => ui.applyDraft()}
      >
        {t('brandingStudio.draftApply')}
      </Button>
    </Show>
  );
}

/** Opens a real view beside the studio; Onboarding opens in the device frames. */
export function PreviewMenu(props: { onShowDevices: () => void }) {
  const ui = useStudioUi();
  const open = (target: PreviewTarget) => {
    if (target === 'onboarding') {
      ui.setDeviceTarget('onboarding');
      props.onShowDevices();
      return;
    }
    const { result, missing } = ui.openPreview(target);
    if (result === 'unavailable') {
      toast.alert(t('brandingStudio.previewUnavailable'));
      return;
    }
    if (missing) {
      toast.alert(
        t('brandingStudio.previewNoItem', { view: previewLabel(target) })
      );
    }
  };

  return (
    <Dropdown>
      <Dropdown.Trigger
        variant="secondary"
        size="sm"
        aria-label={t('brandingStudio.previewMenu')}
      >
        <SplitIcon class="size-4" />
        {t('brandingStudio.preview')}
        <CaretDownIcon class="size-3" />
      </Dropdown.Trigger>
      <Dropdown.Content class="min-w-52 max-w-72">
        <Dropdown.Group>
          <For each={PREVIEW_TARGETS}>
            {(target) => (
              <Dropdown.Item onSelect={() => open(target)}>
                {previewLabel(target)}
              </Dropdown.Item>
            )}
          </For>
        </Dropdown.Group>
      </Dropdown.Content>
    </Dropdown>
  );
}

/** The studio's bar: the applied kit, its draft, the app's appearance and the Preview menu. */
export function StudioTopBar(props: {
  onSelectSection: (section: SectionId) => void;
}) {
  return (
    <ViewShell.TopBar class="touch:flex">
      <ViewShell.TopBarTitle>
        <KitSwitcher />
      </ViewShell.TopBarTitle>
      <ViewShell.TopBarActions>
        <DraftActions />
        <ModeSwitch />
        <PreviewMenu onShowDevices={() => props.onSelectSection('devices')} />
      </ViewShell.TopBarActions>
    </ViewShell.TopBar>
  );
}
