import { DEMO_MODE } from '@app/demo/mode';
import { demoShows } from '@app/demo/settings/access';
import {
  isBrandThemeId,
  ORIGINAL_THEME_IDS,
} from '@app/demo/studio/engine/app-theme';
import { BrandingStudioSettingsLink } from '@app/demo/studio/settings-link';
import { DEMO_TOOLS } from '@app/demo/tools';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import ClipboardIcon from '@icon/system/regular/clipboard.svg';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import PencilIcon from '@icon/system/regular/pencil-simple.svg';
import PlusIcon from '@icon/system/regular/plus.svg';
import TrashIcon from '@icon/system/regular/trash.svg';
import { DropdownMenu as KobalteDropdownMenu } from '@kobalte/core/dropdown-menu';
import { ThemeChipPill } from '@theme/components/ThemeChipPill';
import { ThemeChips } from '@theme/components/ThemeChips';
import { ThemeEditor } from '@theme/components/ThemeEditor';
import { DEFAULT_THEMES } from '@theme/constants';
import {
  currentThemeId,
  darkModeTheme,
  lightModeTheme,
  setDarkModeTheme,
  setIsThemeSaved,
  setLightModeTheme,
  setThemeMode,
  themeMode,
  themes,
  userThemes,
} from '@theme/signals/themeSignals';
import type { ThemeV3 } from '@theme/types/themeTypes';
import {
  applyTheme,
  clearThemePreview,
  deleteTheme,
  exportTheme,
  getLiveTheme,
  importThemeFromClipboard,
  previewTheme,
  resolveActiveThemeId,
  saveTheme,
  updateTheme,
} from '@theme/utils/themeUtils';
import { Button, cn, Dropdown, Layer, ToggleSwitch } from '@ui';
import {
  monochromeIcons,
  setMonochromeIcons,
  setTooltipsEnabled,
  tooltipsEnabled,
} from '@ui/signals/signals';
import { createSignal, For, Show } from 'solid-js';
import { AppearanceModePicker } from './components/appearance-mode-picker';
import { LanguageSettings } from './LanguageSettings';
import {
  SettingsCard,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './primitives';

// Mode suffixes on generated demo themes belong to the UI. Keep the saved
// theme name and custom names intact when switching interface languages.
function displayThemeName(theme: ThemeV3): string {
  if (!DEMO_MODE) return theme.name;
  const suffix = theme.mode === 'light' ? 'Light' : 'Dark';
  const mode = t(
    theme.mode === 'light'
      ? 'settingsAppearance.modeLight'
      : 'settingsAppearance.modeDark'
  );
  if (isBrandThemeId(theme.id) && theme.name.endsWith(' · ' + suffix)) {
    return theme.name.slice(0, -suffix.length) + mode;
  }
  if (
    theme.id === ORIGINAL_THEME_IDS[theme.mode] &&
    theme.name === 'Macro ' + suffix
  ) {
    return 'Macro ' + mode;
  }
  return theme.name;
}

/** Copies a theme's JSON to the clipboard (for sharing / importing elsewhere). */
function CopyThemeButton(props: {
  themeId: string;
  name: string;
  size: 'icon-xs' | 'icon-md';
}) {
  return (
    <Button
      aria-label={t('settingsAppearance.copyNamed', { name: props.name })}
      variant="ghost"
      size={props.size}
      tooltip={t('settingsAppearance.copyTheme')}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        fireAndForget(exportTheme(props.themeId), 'theme-export');
      }}
    >
      <ClipboardIcon
        class={cn(
          props.size === 'icon-xs' ? 'size-3' : 'size-4',
          'touch:size-4'
        )}
      />
    </Button>
  );
}

/** Edits a theme in the inline editor (custom → in place, default → forked). */
function EditThemeButton(props: { name: string; onEdit: () => void }) {
  return (
    <Button
      aria-label={t('settingsAppearance.editNamed', { name: props.name })}
      variant="ghost"
      size="icon-md"
      tooltip={t('settingsAppearance.editTheme')}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        props.onEdit();
      }}
    >
      <PencilIcon class="size-4" />
    </Button>
  );
}

/**
 * The copy + edit affordances surfaced beside a theme pill, so the common theme
 * actions aren't buried inside the picker dropdown. Always visible (unlike the
 * hover-gated per-row actions inside the dropdown).
 */
function ThemePillActions(props: {
  themeId: string;
  name: string;
  onEdit: () => void;
}) {
  return (
    <span class="flex shrink-0 items-center">
      <EditThemeButton name={props.name} onEdit={props.onEdit} />
      <CopyThemeButton
        themeId={props.themeId}
        name={props.name}
        size="icon-md"
      />
    </span>
  );
}

/**
 * One per-mode theme picker row (Light or Dark): a full theme picker prioritizing
 * this mode's themes, with copy/edit/delete affordances and a "New theme"
 * action, plus its own inline theme editor that opens beneath the row. Picking a
 * theme sets this mode's stored theme; if the mode is currently active, the
 * change applies live via systemThemeEffect.
 */
/**
 * The inline-theme-editor state shared by every theme picker (per-mode rows and
 * the Active theme row): tracking the open editor, the theme being edited, and
 * the handlers to edit/save/delete/discard. `onSelect(id)` points the caller's
 * target (a per-mode theme, or the active theme) at a chosen or newly-saved
 * theme.
 */
function createThemeEditorController(onSelect: (id: string) => void) {
  const [editorOpen, setEditorOpen] = createSignal(false);
  // The custom theme being edited (saving writes back to it); undefined for a
  // brand-new theme.
  const [editingThemeId, setEditingThemeId] = createSignal<string | undefined>(
    undefined
  );
  // The editable name of the theme being edited.
  const [themeName, setThemeName] = createSignal('New Theme');

  const closeEditor = () => {
    setEditorOpen(false);
    setEditingThemeId(undefined);
  };

  // Abandon any in-progress edits: resync the live tokens with the active theme
  // (via resolveActiveThemeId) so a draft/preview doesn't linger, then close.
  // Shared by every edit-abandoning exit — the pill's edit toggle, the editor's
  // close button, and picking a different theme.
  const discardAndCloseEditor = () => {
    applyTheme(resolveActiveThemeId());
    closeEditor();
  };

  const chooseTheme = (id: string) => {
    onSelect(id);
    // Resync with the (now possibly newly-selected) active theme rather than
    // leaving the dropdown's draft/preview tokens applied, then close.
    discardAndCloseEditor();
  };

  const startNewTheme = () => {
    // Seed the new theme from the current live tokens (already shown in the
    // editor); mark it unsaved so the editor treats it as a new, nameable theme.
    // Revert any hover preview first so it doesn't become the starting point.
    clearThemePreview();
    setEditingThemeId(undefined);
    setIsThemeSaved(false);
    setThemeName('New Theme');
    setEditorOpen(true);
  };

  // Edit a theme: apply it (so the editor shows it live), then open the editor.
  // Custom themes bind to their id so saving updates them in place; default
  // themes can't be edited in place, so the editor opens as a new (forked) theme
  // seeded from the default's now-live tokens.
  const editTheme = (id: string) => {
    applyTheme(id);
    const source = themes().find((t) => t.id === id);
    const isCustom = userThemes().some((t) => t.id === id);
    if (isCustom) {
      setEditingThemeId(id);
      setThemeName(source?.name ?? 'Theme');
    } else {
      setEditingThemeId(undefined);
      setIsThemeSaved(false);
      setThemeName(`${source?.name ?? 'Theme'} copy`);
    }
    setEditorOpen(true);
  };

  // Save the live theme: update the bound custom theme in place, or create a new
  // one, point the target at it, and keep editing it.
  const saveCurrentTheme = () => {
    const name = themeName().trim() || 'New Theme';
    const editing = editingThemeId();
    if (editing) {
      updateTheme(editing, name);
    } else {
      saveTheme(name);
      const newId = currentThemeId();
      setEditingThemeId(newId);
      onSelect(newId);
    }
    toast.success(t('settingsAppearance.themeSaved'));
  };

  const deleteThemeById = (theme: ThemeV3) => {
    // The delete button sits inside the theme's (hovered, so previewed) row and
    // closes the dropdown programmatically, which skips onOpenChange — revert
    // the preview here so the deleted theme's colors don't linger.
    clearThemePreview();
    deleteTheme(theme.id);
    // If the editor was open on the deleted theme, close it.
    if (editingThemeId() === theme.id) closeEditor();
  };

  return {
    editorOpen,
    themeName,
    setThemeName,
    discardAndCloseEditor,
    chooseTheme,
    startNewTheme,
    editTheme,
    saveCurrentTheme,
    deleteThemeById,
  };
}

function ThemeSelectorRow(props: {
  label: string;
  description?: string;
  value: () => string;
  onSelect: (id: string) => void;
  preferredMode: ThemeV3['mode'];
}) {
  const editor = createThemeEditorController(props.onSelect);

  return (
    <>
      <SettingsRow
        label={props.label}
        description={props.description}
        stackOnNarrow
      >
        <InterfaceThemeSelect
          value={props.value}
          preferredMode={props.preferredMode}
          onPick={editor.chooseTheme}
          onEdit={editor.editTheme}
          onDelete={editor.deleteThemeById}
          onNewTheme={editor.startNewTheme}
          editorOpen={editor.editorOpen}
          onCloseEditor={editor.discardAndCloseEditor}
        />
      </SettingsRow>

      {/* The theme editor opens inline beneath its selector; it mounts fresh
          each time (resetting to the Basic tab). */}
      <Show when={editor.editorOpen()}>
        <ThemeEditor
          name={editor.themeName()}
          onNameChange={editor.setThemeName}
          onClose={editor.discardAndCloseEditor}
          onSave={editor.saveCurrentTheme}
        />
      </Show>
    </>
  );
}

/**
 * The "Interface theme" picker: a swatch-chip trigger opening a filterable,
 * scrollable dropdown of Default then Custom themes, plus a "New theme" action.
 */
function InterfaceThemeSelect(props: {
  value: () => string;
  onPick: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (theme: ThemeV3) => void;
  onNewTheme: () => void;
  // Matching themes come first; the opposite mode stays available below.
  preferredMode?: ThemeV3['mode'];
  // Whether this selector's inline editor is open — makes the pill's edit button
  // a toggle that scraps edits and closes via onCloseEditor.
  editorOpen?: () => boolean;
  onCloseEditor?: () => void;
}) {
  const [filter, setFilter] = createSignal('');
  const [open, setOpen] = createSignal(false);
  let inputRef: HTMLInputElement | undefined;

  const current = () => themes().find((theme) => theme.id === props.value());
  const currentName = () => {
    const theme = current();
    return theme && displayThemeName(theme);
  };
  const matches = (theme: ThemeV3) =>
    displayThemeName(theme)
      .toLowerCase()
      .includes(filter().trim().toLowerCase());
  const preferred = (theme: ThemeV3) =>
    !props.preferredMode || theme.mode === props.preferredMode;
  const defaults = () =>
    DEFAULT_THEMES.filter((theme) => matches(theme) && preferred(theme));
  const customs = () =>
    userThemes().filter((theme) => matches(theme) && preferred(theme));
  const otherThemes = () =>
    [...DEFAULT_THEMES, ...userThemes()].filter(
      (theme) => matches(theme) && !preferred(theme)
    );

  // `editable` custom themes get an inline edit affordance that opens the
  // editor for that theme (saving writes back to it).
  const themeItem = (theme: ThemeV3, editable?: boolean) => (
    <Dropdown.Item
      class="group touch:min-h-10"
      onSelect={() => props.onPick(theme.id)}
      onFocus={() => previewTheme(theme.id)}
    >
      <span class="flex min-w-0 flex-1 items-center gap-2">
        <ThemeChips theme={theme} size="sm" />
        <span class="truncate" title={displayThemeName(theme)}>
          {displayThemeName(theme)}
        </span>
      </span>
      <span class="ml-2 flex shrink-0 items-center gap-0.5 text-ink-extra-muted opacity-0 group-hover:opacity-100 touch:opacity-100">
        <CopyThemeButton
          themeId={theme.id}
          name={displayThemeName(theme)}
          size="icon-xs"
        />
        <Show when={editable}>
          <Button
            aria-label={t('settingsAppearance.editNamed', {
              name: displayThemeName(theme),
            })}
            tooltip={t('settingsAppearance.editNamed', {
              name: displayThemeName(theme),
            })}
            variant="ghost"
            size="icon-xs"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              props.onEdit(theme.id);
            }}
          >
            <PencilIcon class="size-3 touch:size-3.5" />
          </Button>
          <Button
            aria-label={t('settingsAppearance.deleteNamed', {
              name: displayThemeName(theme),
            })}
            tooltip={t('settingsAppearance.deleteNamed', {
              name: displayThemeName(theme),
            })}
            variant="ghost"
            size="icon-xs"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              props.onDelete(theme);
            }}
          >
            <TrashIcon class="size-3 touch:size-3.5" />
          </Button>
        </Show>
      </span>
    </Dropdown.Item>
  );

  return (
    <div class="flex items-center gap-2">
      <Dropdown
        open={open()}
        onOpenChange={(isOpen) => {
          setOpen(isOpen);
          // Closing without picking reverts the preview; a pick commits via
          // applyTheme first, which makes this a no-op.
          if (!isOpen) clearThemePreview();
        }}
      >
        <KobalteDropdownMenu.Trigger
          as={ThemeChipPill}
          class={cn(
            'h-9 gap-2 text-sm rounded-lg border-1 border-ink/8 bg-transparent px-1.5 hover:bg-ink/4 focus-visible:outline-2 focus-visible:outline-accent',
            // Branding Studio kits name their themes after the brand.
            DEMO_MODE && DEMO_TOOLS ? 'w-80 max-w-full' : 'w-52'
          )}
          caret
          maxLabelWidth="flex-1 text-left"
          // With no stored theme selected (e.g. the active theme was just
          // deleted), fall back to the live tokens so the swatch still reflects
          // the current colors and the label reads "Unsaved Theme".
          theme={current() ?? getLiveTheme()}
          name={currentName() ?? t('settingsAppearance.unsavedTheme')}
        />
        <Dropdown.Content
          // Render as a plain div (not Surface) so the edge is a faint ink
          // hairline like the settings cards, rather than the heavier b4 border.
          as="div"
          class="w-60 overflow-hidden"
          onMouseLeave={clearThemePreview}
          onOpenAutoFocus={(e: Event) => {
            // Focus the filter input instead of the first item.
            e.preventDefault();
            inputRef?.focus();
          }}
          onCloseAutoFocus={() => setFilter('')}
        >
          {/* Elevate the menu's fill a level so it reads distinct from the
            settings cards, while the outer Surface keeps its subtle edges. */}
          <Layer depth={3}>
            <div class="bg-surface p-1.5">
              <input
                ref={inputRef}
                type="text"
                value={filter()}
                onInput={(e) => setFilter(e.currentTarget.value)}
                // Keep typing in the box rather than triggering menu typeahead.
                // Arrow into the results explicitly; item focus then drives
                // both Kobalte's keyboard navigation and the theme preview.
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                  e.preventDefault();
                  const items = Array.from(
                    e.currentTarget
                      .closest('[role="menu"]')
                      ?.querySelectorAll<HTMLElement>(
                        '[role="menuitem"]:not([data-disabled])'
                      ) ?? []
                  );
                  const item = e.key === 'ArrowDown' ? items[0] : items.at(-1);
                  item?.focus();
                }}
                placeholder={t('settingsAppearance.filterThemes')}
                spellcheck={false}
                class="h-8 w-full rounded-md border border-edge-muted bg-transparent px-2.5 text-sm text-ink outline-none placeholder:text-ink-placeholder focus:border-accent"
              />
            </div>

            <div class="max-h-64 overflow-y-auto bg-surface">
              <Show when={defaults().length > 0}>
                <Dropdown.Group>
                  <Dropdown.GroupLabel>
                    {t('settingsAppearance.groupDefault')}
                  </Dropdown.GroupLabel>
                  <For each={defaults()}>{(theme) => themeItem(theme)}</For>
                </Dropdown.Group>
              </Show>
              <Show when={customs().length > 0}>
                <Dropdown.Group>
                  <Dropdown.GroupLabel>
                    {t('settingsAppearance.groupCustom')}
                  </Dropdown.GroupLabel>
                  <For each={customs()}>
                    {(theme) => themeItem(theme, true)}
                  </For>
                </Dropdown.Group>
              </Show>
              <Show when={otherThemes().length > 0}>
                <Dropdown.Group>
                  <Dropdown.GroupLabel>
                    {t('settingsAppearance.groupOther')}
                  </Dropdown.GroupLabel>
                  <For each={otherThemes()}>
                    {(theme) =>
                      themeItem(
                        theme,
                        userThemes().some((t) => t.id === theme.id)
                      )
                    }
                  </For>
                </Dropdown.Group>
              </Show>
              <Show
                when={
                  defaults().length === 0 &&
                  customs().length === 0 &&
                  otherThemes().length === 0
                }
              >
                <div class="px-3 py-4 text-center text-xs text-ink-muted">
                  {t('settingsAppearance.noThemesMatch', { filter: filter() })}
                </div>
              </Show>
            </div>

            <Dropdown.Group>
              <Dropdown.Item
                class="touch:min-h-10"
                onSelect={props.onNewTheme}
                onFocus={clearThemePreview}
              >
                <span class="flex items-center gap-2 text-ink-muted">
                  <PlusIcon class="size-4" />
                  {t('settingsAppearance.newTheme')}
                </span>
              </Dropdown.Item>
              <Dropdown.Item
                class="touch:min-h-10"
                onSelect={() => importThemeFromClipboard()}
                onFocus={clearThemePreview}
              >
                <span class="flex items-center gap-2 text-ink-muted">
                  <DownloadIcon class="size-4" />
                  {t('settingsAppearance.importFromClipboard')}
                </span>
              </Dropdown.Item>
            </Dropdown.Group>
          </Layer>
        </Dropdown.Content>
      </Dropdown>
      <Show when={current()}>
        <ThemePillActions
          themeId={props.value()}
          name={currentName() ?? t('settingsAppearance.theme')}
          onEdit={() =>
            props.editorOpen?.()
              ? props.onCloseEditor?.()
              : props.onEdit(props.value())
          }
        />
      </Show>
    </div>
  );
}

export function Appearance() {
  const modeTheme = (mode: 'light' | 'dark') =>
    themes().find(
      (theme) =>
        theme.id === (mode === 'light' ? lightModeTheme() : darkModeTheme())
    ) ?? DEFAULT_THEMES.find((theme) => theme.mode === mode)!;
  return (
    <div class="h-full">
      <SettingsPage title={t('settingsAppearance.title')}>
        <SettingsSection
          title={t('settingsAppearance.colorTheme')}
          target="Color Theme"
          description={t('settingsAppearance.colorThemeBody')}
        >
          <div
            class="mx-auto w-full max-w-lg py-2"
            data-settings-target="active-theme"
          >
            <AppearanceModePicker
              value={themeMode()}
              lightTheme={modeTheme('light')}
              darkTheme={modeTheme('dark')}
              onChange={(mode) => {
                setThemeMode(mode);
                applyTheme(resolveActiveThemeId());
              }}
            />
            <p class="mt-3 text-center text-sm text-ink-muted">
              {themeMode() === 'system'
                ? t('settingsAppearance.systemHint')
                : themeMode() === 'dark'
                  ? t('settingsAppearance.alwaysDark')
                  : t('settingsAppearance.alwaysLight')}
            </p>
          </div>
          <SettingsCard class="@container">
            <Show when={themeMode()} keyed>
              {(mode) => (
                <>
                  <Show when={mode !== 'dark'}>
                    <ThemeSelectorRow
                      label={t('settingsAppearance.lightTheme')}
                      description={t('settingsAppearance.lightThemeBody')}
                      value={lightModeTheme}
                      onSelect={setLightModeTheme}
                      preferredMode="light"
                    />
                  </Show>
                  <Show when={mode !== 'light'}>
                    <ThemeSelectorRow
                      label={t('settingsAppearance.darkTheme')}
                      description={t('settingsAppearance.darkThemeBody')}
                      value={darkModeTheme}
                      onSelect={setDarkModeTheme}
                      preferredMode="dark"
                    />
                  </Show>
                </>
              )}
            </Show>
          </SettingsCard>
        </SettingsSection>

        <SettingsSection
          title={t('settingsAppearance.interface')}
          target="Interface"
        >
          <SettingsCard>
            <SettingsRow
              label={t('settingsAppearance.monochromeIcons')}
              target="Monochrome icons"
              description={t('settingsAppearance.monochromeIconsBody')}
            >
              <ToggleSwitch
                size="md"
                aria-label={t('settingsAppearance.monochromeIcons')}
                onChange={setMonochromeIcons}
                checked={monochromeIcons()}
              />
            </SettingsRow>
            <SettingsRow
              label={t('settingsAppearance.showTooltips')}
              target="Show tooltips"
              description={t('settingsAppearance.showTooltipsBody')}
            >
              <ToggleSwitch
                size="md"
                aria-label={t('settingsAppearance.showTooltips')}
                onChange={setTooltipsEnabled}
                checked={tooltipsEnabled()}
              />
            </SettingsRow>
          </SettingsCard>
        </SettingsSection>

        {/* Demo builds only: the way into the Branding Studio (src/demo/studio). */}
        {DEMO_MODE && DEMO_TOOLS && demoShows('demo-studio') && (
          <BrandingStudioSettingsLink />
        )}

        <LanguageSettings />
      </SettingsPage>
    </div>
  );
}
