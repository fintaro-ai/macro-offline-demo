/**
 * Fensterbank's two tray flyouts: the quick settings (the kit's colour mode,
 * the language, which follows Macro and is shown, not set, here, whether the
 * applied brand's colours are used, and all windows) and the notifications
 * (the modules with something unread, each opening its module). The quick
 * settings are also drawn inside the phone's start sheet (`embedded`).
 */
import { interfaceLanguage, nativeLanguageName, t } from '@app/lib/i18n';
import { For, Show } from 'solid-js';
import { moduleMeta } from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';
import { Glyph, type GlyphName } from './icons';
import { THEME_CHOICES, type ThemeChoice } from './state';

const THEME_GLYPH: Record<ThemeChoice, GlyphName> = {
  system: 'system',
  light: 'sun',
  dark: 'moon',
};

function themeLabel(choice: ThemeChoice): string {
  if (choice === 'light') return t('demoVariants.fensterbankThemeLight');
  if (choice === 'dark') return t('demoVariants.fensterbankThemeDark');
  return t('demoVariants.fensterbankThemeSystem');
}

type QuickSettingsProps = {
  theme: ThemeChoice;
  onTheme: (choice: ThemeChoice) => void;
  /** The applied brand's name; none under Original Macro. */
  brandName: string | undefined;
  followBrand: boolean;
  onFollowBrand: (follow: boolean) => void;
  /** The window desk's all-windows view; a phone has none. */
  onOverview?: () => void;
  embedded?: boolean;
};

export function QuickSettings(props: QuickSettingsProps) {
  return (
    <div
      class="fb-quick"
      classList={{ 'fb-popover': !props.embedded }}
      data-embedded={props.embedded ? '' : undefined}
      role={props.embedded ? 'group' : 'dialog'}
      aria-label={t('demoVariants.fensterbankQuickSettings')}
    >
      <Show when={!props.embedded}>
        <h2 class="fb-popover-title">
          {t('demoVariants.fensterbankQuickSettings')}
        </h2>
      </Show>
      <div class="fb-field">
        <span class="fb-field-label" id="fb-theme-label">
          {t('demoVariants.fensterbankTheme')}
        </span>
        <div
          class="fb-segments"
          role="radiogroup"
          aria-labelledby="fb-theme-label"
        >
          <For each={THEME_CHOICES}>
            {(choice) => (
              <button
                type="button"
                class="fb-segment"
                role="radio"
                data-fb-theme={choice}
                aria-checked={props.theme === choice}
                onClick={() => props.onTheme(choice)}
              >
                <Glyph name={THEME_GLYPH[choice]} />
                <span>{themeLabel(choice)}</span>
              </button>
            )}
          </For>
        </div>
      </div>
      <div class="fb-field fb-field-row">
        <Glyph name="globe" />
        <span class="fb-field-label">
          {t('demoVariants.fensterbankLanguage')}
        </span>
        <span class="fb-field-value" data-fb-language>
          {t('demoVariants.fensterbankLanguageFollows', {
            language: nativeLanguageName(interfaceLanguage()),
          })}
        </span>
      </div>
      <Show when={props.brandName}>
        {(name) => (
          <label class="fb-field fb-field-row">
            <span class="fb-field-label">
              {t('demoVariants.fensterbankFollowBrand', { name: name() })}
            </span>
            <input
              type="checkbox"
              class="fb-switch"
              role="switch"
              checked={props.followBrand}
              onChange={(event) =>
                props.onFollowBrand(event.currentTarget.checked)
              }
            />
          </label>
        )}
      </Show>
      <Show when={props.onOverview}>
        {(overview) => (
          <button
            type="button"
            class="fb-foot-button fb-wide"
            data-fb-overview
            onClick={() => overview()()}
          >
            <Glyph name="windows" />
            <span>{t('demoVariants.kitWindowOverview')}</span>
          </button>
        )}
      </Show>
    </div>
  );
}

type NotificationsProps = {
  entries: Array<{ id: string; count: number }>;
  onOpen: (id: string) => void;
};

export function Notifications(props: NotificationsProps) {
  return (
    <div
      class="fb-notify fb-popover"
      role="dialog"
      aria-label={t('demoVariants.fensterbankNotifications')}
    >
      <h2 class="fb-popover-title">
        {t('demoVariants.fensterbankNotifications')}
      </h2>
      <For
        each={props.entries}
        fallback={
          <p class="fb-empty">
            {t('demoVariants.fensterbankNotificationsEmpty')}
          </p>
        }
      >
        {(entry) => (
          <button
            type="button"
            class="fb-entry"
            data-look="row"
            data-fb-notify={entry.id}
            onClick={() => props.onOpen(entry.id)}
          >
            <span class="fb-entry-icon" aria-hidden="true">
              <MacroIcon id={entry.id} class="fb-glyph" />
            </span>
            <span class="fb-entry-label">{moduleMeta(entry.id).label()}</span>
            <Show when={entry.count > 0}>
              <span class="fb-count">{entry.count}</span>
            </Show>
          </button>
        )}
      </For>
    </div>
  );
}
