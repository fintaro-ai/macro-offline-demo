/**
 * Werkbank's menu line along the top of the desk: the kit's mark and the
 * name of the front window's module in bold, then the menus File, Edit, View
 * and Window (`menus.ts`), and on the right Search (Macro's command menu), the
 * controls flyout (appearance, language, brand) and the clock. One popup is
 * open at a time (`Popup`, kept by the shell, which also draws the scrim that
 * a press outside lands on). Menus open on a press, follow the pointer from
 * one title to the next while open, and take the arrow keys, Home, End,
 * Enter and Escape.
 */
import { t } from '@app/lib/i18n';
import { For, type JSX, Show } from 'solid-js';
import { DemoEntry } from '../kit/demo-entry';
import { Glyph, type GlyphName } from './icons';
import {
  MENU_LABELS,
  type MenuDef,
  type MenuId,
  type MenuItemId,
  stepMenu,
} from './menus';
import { THEMES, type WerkbankTheme } from './state';

/** What is open under the menu line, if anything. */
export type Popup =
  | { kind: 'menu'; id: MenuId }
  | { kind: 'flyout' }
  | { kind: 'tray' };

export type ToplineProps = {
  /** The applied brand's name, else the kit's. */
  brandName: string;
  /** The front window's module, or none. */
  appName: string | undefined;
  menus: MenuDef[];
  popup: Popup | undefined;
  onPopup: (popup: Popup | undefined) => void;
  onRun: (id: MenuItemId) => void;
  theme: WerkbankTheme;
  onTheme: (theme: WerkbankTheme) => void;
  followBrand: boolean;
  /** Whether a brand is applied that the kit could follow. */
  canFollowBrand: boolean;
  onFollowBrand: (follow: boolean) => void;
  /** The interface language's own name. */
  languageName: string;
  clock: string;
  onSearch: () => void;
  onExit: () => void;
};

const THEME_LABELS = {
  auto: 'demoVariants.werkbankThemeAuto',
  light: 'demoVariants.werkbankThemeLight',
  dark: 'demoVariants.werkbankThemeDark',
} as const;

const THEME_GLYPHS: Record<WerkbankTheme, GlyphName> = {
  auto: 'auto',
  light: 'sun',
  dark: 'moon',
};

/** Moves focus among the enabled items of the open popup. */
function walk(container: HTMLElement, step: 1 | -1 | 'first' | 'last') {
  const items = [
    ...container.querySelectorAll<HTMLElement>(
      '[role^="menuitem"]:not(:disabled)'
    ),
  ];
  if (items.length === 0) return;
  const at = items.indexOf(document.activeElement as HTMLElement);
  let next = 0;
  if (step === 'first') next = 0;
  else if (step === 'last') next = items.length - 1;
  else next = (at + step + items.length) % items.length;
  items[next]?.focus();
}

function MenuPopup(props: {
  menu: MenuDef;
  onRun: (id: MenuItemId) => void;
  onKey: (event: KeyboardEvent) => void;
}) {
  return (
    <div
      class="wb-popup wb-menu"
      role="menu"
      aria-label={t(MENU_LABELS[props.menu.id])}
      onKeyDown={props.onKey}
      ref={(element) => queueMicrotask(() => walk(element, 'first'))}
    >
      <For each={props.menu.items}>
        {(entry) => (
          <>
            <Show when={entry.kind === 'separator'}>
              <hr class="wb-menu-rule" />
            </Show>
            <Show when={entry.kind === 'heading' && entry}>
              {(heading) => (
                <div class="wb-menu-heading" role="presentation">
                  {t(heading().label)}
                </div>
              )}
            </Show>
            <Show when={entry.kind === 'item' && entry}>
              {(row) => (
                <button
                  type="button"
                  class="wb-menu-item"
                  role={
                    row().checked === undefined
                      ? 'menuitem'
                      : 'menuitemcheckbox'
                  }
                  aria-checked={row().checked}
                  data-menu-item={row().id}
                  disabled={!row().enabled}
                  onClick={() => props.onRun(row().id)}
                >
                  <span class="wb-menu-check" aria-hidden="true">
                    <Show when={row().checked}>
                      <Glyph name="check" />
                    </Show>
                  </span>
                  <span class="wb-menu-label">
                    {row().text ?? t(row().label)}
                  </span>
                  <Show when={row().shortcut}>
                    {(keys) => <kbd class="wb-menu-keys">{keys()}</kbd>}
                  </Show>
                </button>
              )}
            </Show>
          </>
        )}
      </For>
    </div>
  );
}

function Flyout(props: ToplineProps): JSX.Element {
  return (
    <div
      class="wb-popup wb-flyout"
      role="group"
      aria-label={t('demoVariants.werkbankControls')}
    >
      <div class="wb-flyout-title">{t('demoVariants.werkbankTheme')}</div>
      <div class="wb-segments" role="radiogroup">
        <For each={THEMES}>
          {(theme) => (
            <button
              type="button"
              class="wb-segment"
              role="radio"
              aria-checked={props.theme === theme}
              data-theme-choice={theme}
              onClick={() => props.onTheme(theme)}
            >
              <Glyph name={THEME_GLYPHS[theme]} />
              <span>{t(THEME_LABELS[theme])}</span>
            </button>
          )}
        </For>
      </div>
      <Show when={props.canFollowBrand}>
        <button
          type="button"
          class="wb-flyout-row"
          role="switch"
          aria-checked={props.followBrand}
          onClick={() => props.onFollowBrand(!props.followBrand)}
        >
          <span>{t('demoVariants.werkbankFollowBrand')}</span>
          <span
            class="wb-switch"
            data-on={props.followBrand ? '' : undefined}
          />
        </button>
      </Show>
      <div class="wb-flyout-row" data-static="">
        <span>{t('demoVariants.werkbankLanguage')}</span>
        <span class="wb-flyout-value">
          {t('demoVariants.werkbankLanguageFollows', {
            name: props.languageName,
          })}
        </span>
      </div>
      <button
        type="button"
        class="wb-flyout-row wb-exit"
        onClick={() => props.onExit()}
      >
        <span>{t('demoVariants.werkbankExit')}</span>
        <Glyph name="exit" />
      </button>
    </div>
  );
}

export function Topline(props: ToplineProps) {
  const openMenu = () =>
    props.popup?.kind === 'menu' ? props.popup.id : undefined;
  const onMenuKey = (event: KeyboardEvent) => {
    const id = openMenu();
    if (!id) return;
    const container = event.currentTarget as HTMLElement;
    if (event.key === 'ArrowDown') walk(container, 1);
    else if (event.key === 'ArrowUp') walk(container, -1);
    else if (event.key === 'Home') walk(container, 'first');
    else if (event.key === 'End') walk(container, 'last');
    else if (event.key === 'ArrowRight') {
      props.onPopup({ kind: 'menu', id: stepMenu(id, 1) });
    } else if (event.key === 'ArrowLeft') {
      props.onPopup({ kind: 'menu', id: stepMenu(id, -1) });
    } else return;
    event.preventDefault();
  };
  return (
    <header class="wb-topline" aria-label={t('demoVariants.werkbankMenuBar')}>
      <span class="wb-mark" aria-hidden="true">
        <Glyph name="bench" />
      </span>
      <strong class="wb-appname" data-wb-appname="">
        {props.appName ?? props.brandName}
      </strong>
      <nav class="wb-menus" role="menubar">
        <For each={props.menus}>
          {(menu) => (
            <div class="wb-menu-wrap">
              <button
                type="button"
                class="wb-menu-title"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openMenu() === menu.id}
                data-menu={menu.id}
                onClick={() =>
                  props.onPopup(
                    openMenu() === menu.id
                      ? undefined
                      : { kind: 'menu', id: menu.id }
                  )
                }
                onPointerEnter={() => {
                  if (props.popup?.kind === 'menu') {
                    props.onPopup({ kind: 'menu', id: menu.id });
                  }
                }}
              >
                {t(MENU_LABELS[menu.id])}
              </button>
              <Show when={openMenu() === menu.id}>
                <MenuPopup menu={menu} onRun={props.onRun} onKey={onMenuKey} />
              </Show>
            </div>
          )}
        </For>
      </nav>
      <div class="wb-top-right">
        <DemoEntry class="wb-top-button wb-demo" />
        <button
          type="button"
          class="wb-top-button"
          aria-label={t('demoVariants.werkbankSearch')}
          title={t('demoVariants.werkbankSearch')}
          onClick={() => props.onSearch()}
        >
          <Glyph name="search" />
        </button>
        <div class="wb-menu-wrap">
          <button
            type="button"
            class="wb-top-button"
            aria-label={t('demoVariants.werkbankControls')}
            title={t('demoVariants.werkbankControls')}
            aria-haspopup="true"
            aria-expanded={props.popup?.kind === 'flyout'}
            data-wb-flyout=""
            onClick={() =>
              props.onPopup(
                props.popup?.kind === 'flyout' ? undefined : { kind: 'flyout' }
              )
            }
          >
            <Glyph name="sliders" />
          </button>
          <Show when={props.popup?.kind === 'flyout'}>
            <Flyout {...props} />
          </Show>
        </div>
        <time
          class="wb-clock"
          aria-label={t('demoVariants.werkbankClock')}
          data-wb-clock=""
        >
          {props.clock}
        </time>
      </div>
    </header>
  );
}
