/**
 * Warmthunder's system panels: settings, history and the command palette.
 * Native `<dialog>`s inside the kit's root, so they take the kit's tokens,
 * trap focus, close on Escape and return focus to their opener.
 */
import { formatLocale, type TranslationKey, t } from '@app/lib/i18n';
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  type JSX,
  onCleanup,
  Show,
} from 'solid-js';
import type { LogEntry } from '../kit/history';
import {
  ACCENTS,
  MOTIONS,
  SETTING_RANGES,
  WALLPAPER_IDS,
  WALLPAPERS,
  type WtMotionId,
  type WtSettings,
  type WtTheme,
  type WtWallpaperId,
} from './catalog';
import { matchCommands, type WtCommand } from './commands';
import { Icon, type IconName } from './icons';
import { Landscape } from './landscape';

type DialogProps = {
  open: boolean;
  onClose: () => void;
  class: string;
  label?: string;
  labelledBy?: string;
  /** Inline style, e.g. a sheet's offset while it is dragged. */
  style?: JSX.CSSProperties;
  children: JSX.Element;
};

export function WtDialog(props: DialogProps) {
  let dialog: HTMLDialogElement | undefined;
  // The dialog element is the outside system: it opens modally only by call.
  createEffect(() => {
    if (!dialog) return;
    if (props.open && !dialog.open) dialog.showModal();
    if (!props.open && dialog.open) dialog.close();
  });
  onCleanup(() => {
    if (dialog?.open) dialog.close();
  });
  return (
    <dialog
      ref={dialog}
      class={props.class}
      style={props.style}
      aria-label={props.label}
      aria-labelledby={props.labelledBy}
      onClose={() => props.onClose()}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === dialog) props.onClose();
      }}
    >
      <Show when={props.open}>{props.children}</Show>
    </dialog>
  );
}

function DialogTop(props: {
  id: string;
  icon: IconName;
  title: string;
  tag: string;
  closeLabel: string;
  onClose: () => void;
}) {
  return (
    <header class="wt-dialog-top">
      <Icon name={props.icon} />
      <span class="wt-dialog-title" id={props.id}>
        {props.title}
      </span>
      <span class="wt-tag">{props.tag}</span>
      <button
        type="button"
        class="wt-icon-button wt-close"
        aria-label={props.closeLabel}
        onClick={() => props.onClose()}
      >
        <Icon name="close" />
      </button>
    </header>
  );
}

type SettingsSection = 'appearance' | 'motion' | 'focus' | 'windows' | 'about';

const SECTIONS: { id: SettingsSection; icon: IconName }[] = [
  { id: 'appearance', icon: 'sun' },
  { id: 'motion', icon: 'motion' },
  { id: 'focus', icon: 'layers' },
  { id: 'windows', icon: 'window' },
  { id: 'about', icon: 'info' },
];

function sectionLabel(id: SettingsSection): string {
  if (id === 'appearance') return t('demoVariants.wtSectionAppearance');
  if (id === 'motion') return t('demoVariants.wtSectionMotion');
  if (id === 'focus') return t('demoVariants.wtSectionFocus');
  if (id === 'windows') return t('demoVariants.wtSectionWindows');
  return t('demoVariants.wtSectionAbout');
}

function Toggle(props: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div class="wt-row">
      <div>
        <strong>{props.label}</strong>
        <small>{props.hint}</small>
      </div>
      <button
        type="button"
        class="wt-switch"
        role="switch"
        aria-label={props.label}
        aria-checked={props.checked}
        onClick={() => props.onChange(!props.checked)}
      />
    </div>
  );
}

function Range(props: {
  label: string;
  hint: string;
  value: number;
  range: readonly [number, number];
  onChange: (value: number) => void;
}) {
  return (
    <div class="wt-row">
      <div>
        <strong>{props.label}</strong>
        <small>{props.hint}</small>
      </div>
      <div class="wt-range">
        <input
          type="range"
          aria-label={props.label}
          min={props.range[0]}
          max={props.range[1]}
          value={props.value}
          onInput={(event) => props.onChange(Number(event.currentTarget.value))}
        />
        <output>{props.value}px</output>
      </div>
    </div>
  );
}

const THEMES: { id: WtTheme; key: TranslationKey }[] = [
  { id: 'light', key: 'demoVariants.wtThemeLight' },
  { id: 'dark', key: 'demoVariants.wtThemeDark' },
  { id: 'auto', key: 'demoVariants.wtThemeAuto' },
];

const MOTION_HINTS: Record<WtMotionId, TranslationKey> = {
  silk: 'demoVariants.wtMotionSilkHint',
  spring: 'demoVariants.wtMotionSpringHint',
  precise: 'demoVariants.wtMotionPreciseHint',
};

export type SettingsDialogProps = {
  open: boolean;
  onClose: () => void;
  settings: WtSettings;
  wallpaper: WtWallpaperId;
  onSettings: (patch: Partial<WtSettings>) => void;
  onWallpaper: (id: WtWallpaperId) => void;
  onReset: () => void;
  /** Closes the settings and runs the introduction again. */
  onIntro: () => void;
  /** The applied kit's product name, when a kit other than Macro is applied. */
  brandName?: string;
  /** The window desktop: its window keys join the shortcuts. */
  windows?: boolean;
};

export function SettingsDialog(props: SettingsDialogProps) {
  const [section, setSection] = createSignal<SettingsSection>('appearance');
  return (
    <WtDialog
      open={props.open}
      onClose={props.onClose}
      class="wt-settings-dialog"
      labelledBy="wt-settings-title"
    >
      <DialogTop
        id="wt-settings-title"
        icon="settings"
        title={t('demoVariants.wtSettings')}
        tag={t('demoVariants.wtSettingsTag')}
        closeLabel={t('demoVariants.wtSettingsClose')}
        onClose={props.onClose}
      />
      <div class="wt-settings-body">
        <nav
          class="wt-settings-nav"
          aria-label={t('demoVariants.wtSettingsSections')}
        >
          <For each={SECTIONS}>
            {(entry) => (
              <button
                type="button"
                aria-current={section() === entry.id}
                onClick={() => setSection(entry.id)}
              >
                <Icon name={entry.icon} />
                {sectionLabel(entry.id)}
              </button>
            )}
          </For>
        </nav>
        <section class="wt-settings-content" data-wt-section={section()}>
          <Show when={section() === 'appearance'}>
            <p class="wt-kicker">{t('demoVariants.wtAppearanceKicker')}</p>
            <h2>{t('demoVariants.wtAppearanceTitle')}</h2>
            <p class="wt-description">{t('demoVariants.wtAppearanceBody')}</p>
            <div class="wt-choices">
              <For each={THEMES}>
                {(theme) => (
                  <button
                    type="button"
                    class="wt-choice"
                    aria-pressed={props.settings.theme === theme.id}
                    onClick={() => props.onSettings({ theme: theme.id })}
                  >
                    <div class="wt-choice-preview" data-theme={theme.id} />
                    <span>{t(theme.key)}</span>
                  </button>
                )}
              </For>
            </div>
            <Show when={props.brandName}>
              {(name) => (
                <div class="wt-group">
                  <Toggle
                    label={t('demoVariants.wtFollowBrand', { name: name() })}
                    hint={t('demoVariants.wtFollowBrandHint', {
                      name: name(),
                    })}
                    checked={props.settings.followBrand}
                    onChange={(followBrand) =>
                      props.onSettings({ followBrand })
                    }
                  />
                </div>
              )}
            </Show>
            <div class="wt-section-title">{t('demoVariants.wtAccent')}</div>
            <div class="wt-accents">
              <For each={ACCENTS}>
                {(color, index) => (
                  <button
                    type="button"
                    class="wt-accent"
                    style={{ '--color': color }}
                    aria-label={t('demoVariants.wtAccentChoice', {
                      index: index() + 1,
                    })}
                    aria-pressed={props.settings.accent === color}
                    onClick={() => props.onSettings({ accent: color })}
                  />
                )}
              </For>
            </div>
            <div class="wt-section-title">{t('demoVariants.wtWallpaper')}</div>
            <div class="wt-choices">
              <For each={WALLPAPER_IDS}>
                {(id) => (
                  <button
                    type="button"
                    class="wt-choice"
                    aria-pressed={props.wallpaper === id}
                    onClick={() => props.onWallpaper(id)}
                  >
                    <div class="wt-choice-preview">
                      <Landscape wallpaper={id} />
                    </div>
                    <span>{t(WALLPAPERS[id].nameKey)}</span>
                  </button>
                )}
              </For>
            </div>
            <div class="wt-group">
              <Range
                label={t('demoVariants.wtWallpaperBlur')}
                hint={t('demoVariants.wtWallpaperBlurHint')}
                value={props.settings.wallpaperBlur}
                range={SETTING_RANGES.wallpaperBlur}
                onChange={(wallpaperBlur) =>
                  props.onSettings({ wallpaperBlur })
                }
              />
            </div>
          </Show>
          <Show when={section() === 'motion'}>
            <p class="wt-kicker">{t('demoVariants.wtMotionKicker')}</p>
            <h2>{t('demoVariants.wtMotionTitle')}</h2>
            <p class="wt-description">{t('demoVariants.wtMotionBody')}</p>
            <div class="wt-choices">
              <For each={Object.keys(MOTIONS) as WtMotionId[]}>
                {(id) => (
                  <button
                    type="button"
                    class="wt-preset"
                    aria-pressed={props.settings.motion === id}
                    onClick={() => props.onSettings({ motion: id })}
                  >
                    <svg
                      class="wt-curve"
                      viewBox="0 0 86 38"
                      aria-hidden="true"
                    >
                      <path d={MOTIONS[id].path} />
                    </svg>
                    <strong>{t(MOTIONS[id].nameKey)}</strong>
                    <small>{t(MOTION_HINTS[id])}</small>
                  </button>
                )}
              </For>
            </div>
            <div class="wt-group">
              <Toggle
                label={t('demoVariants.wtReducedMotion')}
                hint={t('demoVariants.wtReducedMotionHint')}
                checked={props.settings.reducedMotion}
                onChange={(reducedMotion) =>
                  props.onSettings({ reducedMotion })
                }
              />
            </div>
          </Show>
          <Show when={section() === 'focus'}>
            <p class="wt-kicker">{t('demoVariants.wtFocusKicker')}</p>
            <h2>{t('demoVariants.wtFocusTitle')}</h2>
            <p class="wt-description">{t('demoVariants.wtFocusBody')}</p>
            <div class="wt-group">
              <Toggle
                label={t('demoVariants.wtFocusBlur')}
                hint={t('demoVariants.wtFocusBlurHint')}
                checked={props.settings.focusBlur}
                onChange={(focusBlur) => props.onSettings({ focusBlur })}
              />
              <Toggle
                label={t('demoVariants.wtIntroReveal')}
                hint={t('demoVariants.wtIntroRevealHint')}
                checked={props.settings.introReveal}
                onChange={(introReveal) => props.onSettings({ introReveal })}
              />
            </div>
            <div class="wt-section-title" />
            <button
              type="button"
              class="wt-button"
              data-wt-intro-replay
              onClick={() => props.onIntro()}
            >
              <Icon name="info" />
              {t('demoVariants.wtIntroReplay')}
            </button>
          </Show>
          <Show when={section() === 'windows'}>
            <p class="wt-kicker">{t('demoVariants.wtWindowsKicker')}</p>
            <h2>{t('demoVariants.wtWindowsTitle')}</h2>
            <p class="wt-description">{t('demoVariants.wtWindowsBody')}</p>
            <div class="wt-group">
              <Range
                label={t('demoVariants.wtGap')}
                hint={t('demoVariants.wtGapHint')}
                value={props.settings.gap}
                range={SETTING_RANGES.gap}
                onChange={(gap) => props.onSettings({ gap })}
              />
              <Range
                label={t('demoVariants.wtRadius')}
                hint={t('demoVariants.wtRadiusHint')}
                value={props.settings.radius}
                range={SETTING_RANGES.radius}
                onChange={(radius) => props.onSettings({ radius })}
              />
            </div>
            <div class="wt-section-title" />
            <button
              type="button"
              class="wt-button wt-danger"
              onClick={() => props.onReset()}
            >
              <Icon name="undo" />
              {t('demoVariants.wtReset')}
            </button>
          </Show>
          <Show when={section() === 'about'}>
            <p class="wt-kicker">{t('demoVariants.wtAboutKicker')}</p>
            <h2>{t('demoVariants.wtAboutTitle')}</h2>
            <p class="wt-about-text">{t('demoVariants.wtAboutBody')}</p>
            <p class="wt-about-text">{t('demoVariants.wtAboutOffline')}</p>
            <div class="wt-section-title">{t('demoVariants.wtShortcuts')}</div>
            <div class="wt-shortcuts">
              <span>{t('demoVariants.wtShortcutPalette')}</span>
              <kbd>⌘/Ctrl K</kbd>
              <span>{t('demoVariants.wtShortcutTab')}</span>
              <kbd>Alt 1–9</kbd>
              <Show
                when={props.windows}
                fallback={
                  <>
                    <span>{t('demoVariants.wtShortcutSplit')}</span>
                    <kbd>{t('demoVariants.wtKeyShiftClick')}</kbd>
                  </>
                }
              >
                <span>{t('demoVariants.wtShortcutNewWindow')}</span>
                <kbd>{t('demoVariants.wtKeyShiftClick')}</kbd>
                <span>{t('demoVariants.wtCmdWindowNext')}</span>
                <kbd>Alt `</kbd>
                <span>{t('demoVariants.wtShortcutPrevWindow')}</span>
                <kbd>Alt ⇧ `</kbd>
                <span>{t('demoVariants.wtShortcutSnap')}</span>
                <kbd>Alt ← →</kbd>
                <span>{t('demoVariants.wtCmdWindowMaximize')}</span>
                <kbd>Alt ↑</kbd>
                <span>{t('demoVariants.wtShortcutRestoreMinimize')}</span>
                <kbd>Alt ↓</kbd>
                <span>{t('demoVariants.wtCmdWindowMinimize')}</span>
                <kbd>Alt M</kbd>
                <span>{t('demoVariants.wtCmdWindowClose')}</span>
                <kbd>Alt W</kbd>
                <span>{t('demoVariants.wtCmdWindowOverview')}</span>
                <kbd>Alt O</kbd>
                <span>{t('demoVariants.wtCmdWindowDesktop')}</span>
                <kbd>Alt D</kbd>
              </Show>
              <span>{t('demoVariants.wtShortcutFocus')}</span>
              <kbd>Alt F</kbd>
              <span>{t('demoVariants.wtShortcutUndo')}</span>
              <kbd>⌘/Ctrl Z</kbd>
              <span>{t('demoVariants.wtShortcutRedo')}</span>
              <kbd>⇧ ⌘/Ctrl Z</kbd>
              <span>{t('demoVariants.wtShortcutEscape')}</span>
              <kbd>esc</kbd>
            </div>
          </Show>
        </section>
      </div>
    </WtDialog>
  );
}

export type HistoryDialogProps = {
  open: boolean;
  onClose: () => void;
  log: readonly LogEntry[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
};

export function HistoryDialog(props: HistoryDialogProps) {
  const time = (at: Date) =>
    new Intl.DateTimeFormat(formatLocale(), {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(at);
  return (
    <WtDialog
      open={props.open}
      onClose={props.onClose}
      class="wt-history-dialog"
      labelledBy="wt-history-title"
    >
      <DialogTop
        id="wt-history-title"
        icon="history"
        title={t('demoVariants.wtHistoryTitle')}
        tag={t('demoVariants.wtHistoryTag')}
        closeLabel={t('demoVariants.wtHistoryClose')}
        onClose={props.onClose}
      />
      <div class="wt-history-toolbar">
        <button
          type="button"
          class="wt-button"
          disabled={!props.canUndo}
          onClick={() => props.onUndo()}
        >
          <Icon name="undo" />
          {t('demoVariants.wtUndo')}
        </button>
        <button
          type="button"
          class="wt-button"
          disabled={!props.canRedo}
          onClick={() => props.onRedo()}
        >
          <Icon name="redo" />
          {t('demoVariants.wtRedo')}
        </button>
      </div>
      <div class="wt-history-content">
        <For
          each={props.log}
          fallback={
            <p class="wt-description">{t('demoVariants.wtHistoryEmpty')}</p>
          }
        >
          {(entry) => (
            <div class="wt-history-item">
              <Icon name="check" />
              <div>
                <strong>{entry.title}</strong>
                <Show when={entry.detail}>
                  <p>{entry.detail}</p>
                </Show>
              </div>
              <time datetime={entry.at.toISOString()}>{time(entry.at)}</time>
            </div>
          )}
        </For>
      </div>
    </WtDialog>
  );
}

export type PaletteGroup = { label: string; commands: readonly WtCommand[] };

export type PaletteDialogProps = {
  open: boolean;
  onClose: () => void;
  tabs: readonly WtCommand[];
  commands: readonly WtCommand[];
};

function PaletteBody(props: Omit<PaletteDialogProps, 'open'>) {
  const [query, setQuery] = createSignal('');
  const [selected, setSelected] = createSignal(0);
  // One memo, so the rows and the keyboard selection share their command
  // objects: the shell builds fresh ones on every read of its props.
  const groups = createMemo((): PaletteGroup[] =>
    [
      {
        label: t('demoVariants.wtPaletteTabs'),
        commands: matchCommands(props.tabs, query()),
      },
      {
        label: t('demoVariants.wtPaletteCommands'),
        commands: matchCommands(props.commands, query()),
      },
    ].filter((group) => group.commands.length > 0)
  );
  const flat = createMemo(() => groups().flatMap((group) => group.commands));
  const setQueryAndReset = (value: string) => {
    setQuery(value);
    setSelected(0);
  };
  const run = (command: WtCommand | undefined) => {
    if (!command) return;
    props.onClose();
    command.run();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const count = flat().length;
    if (event.key === 'ArrowDown' && count > 0) {
      event.preventDefault();
      setSelected((index) => (index + 1) % count);
    } else if (event.key === 'ArrowUp' && count > 0) {
      event.preventDefault();
      setSelected((index) => (index - 1 + count) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(flat()[selected()]);
    }
  };
  return (
    <>
      <div class="wt-palette-search">
        <Icon name="search" />
        <input
          autofocus
          autocomplete="off"
          spellcheck={false}
          role="combobox"
          aria-expanded="true"
          aria-controls="wt-palette-results"
          aria-label={t('demoVariants.wtPaletteSearch')}
          placeholder={t('demoVariants.wtPaletteSearch')}
          value={query()}
          onInput={(event) => setQueryAndReset(event.currentTarget.value)}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          aria-label={t('demoVariants.wtPaletteClose')}
          onClick={() => props.onClose()}
        >
          <kbd>esc</kbd>
        </button>
      </div>
      <div
        class="wt-palette-results"
        id="wt-palette-results"
        role="listbox"
        aria-label={t('demoVariants.wtPaletteLabel')}
      >
        <For
          each={groups()}
          fallback={
            <div class="wt-palette-empty">
              {t('demoVariants.wtPaletteEmpty')}
            </div>
          }
        >
          {(group) => (
            <>
              <div class="wt-palette-label">{group.label}</div>
              <For each={group.commands}>
                {(command) => (
                  <button
                    type="button"
                    class="wt-palette-result"
                    role="option"
                    aria-selected={flat()[selected()]?.id === command.id}
                    onMouseEnter={() =>
                      setSelected(
                        flat().findIndex((entry) => entry.id === command.id)
                      )
                    }
                    onClick={() => run(command)}
                  >
                    <Icon name={command.icon ?? 'arrow'} />
                    <div>
                      <strong>{command.label()}</strong>
                      <Show when={command.hint}>
                        {(hint) => <small>{hint()()}</small>}
                      </Show>
                    </div>
                    <Show when={command.shortcut}>
                      <kbd>{command.shortcut}</kbd>
                    </Show>
                  </button>
                )}
              </For>
            </>
          )}
        </For>
      </div>
      <footer class="wt-palette-footer">
        <kbd>↑ ↓</kbd> {t('demoVariants.wtPaletteChoose')} <kbd>↵</kbd>{' '}
        {t('demoVariants.wtPaletteRun')}
        <span class="wt-tag">{t('demoVariants.wtPaletteLocal')}</span>
      </footer>
    </>
  );
}

export function PaletteDialog(props: PaletteDialogProps) {
  return (
    <WtDialog
      open={props.open}
      onClose={props.onClose}
      class="wt-palette-dialog"
      label={t('demoVariants.wtPaletteLabel')}
    >
      <PaletteBody
        onClose={props.onClose}
        tabs={props.tabs}
        commands={props.commands}
      />
    </WtDialog>
  );
}
