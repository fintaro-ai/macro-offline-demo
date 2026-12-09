/**
 * Zweiklang's phone parts (700 px and narrower): the bottom navigation with
 * Chats, Views and Macro, and the sheet that lists every view (the tabs as a
 * sheet) with Search, New and the way back to Macro. Every target is at
 * least 44 px.
 */
import { t } from '@app/lib/i18n';
import { onCleanup, onMount } from 'solid-js';
import { DemoEntry } from '../kit/demo-entry';
import { Glyph } from './icons';
import { ViewsList, type ViewsListProps } from './launcher';
import type { PhonePanel } from './state';

export type PhoneNavProps = {
  panel: PhonePanel;
  /** Whether a Macro module is the tab in front. */
  macroInFront: boolean;
  /** How many tabs are open. */
  tabCount: number;
  onChats: () => void;
  onViews: () => void;
  onMacro: () => void;
};

export function PhoneNav(props: PhoneNavProps) {
  return (
    <nav class="zk-phone-nav" aria-label={t('demoVariants.zweiklangPhoneNav')}>
      <button
        type="button"
        class="zk-phone-button"
        data-zk-phone="chats"
        aria-current={props.panel === 'chat' ? 'page' : undefined}
        onClick={() => props.onChats()}
      >
        <Glyph name="bubble" />
        <span>{t('demoVariants.zweiklangPhoneChats')}</span>
      </button>
      <button
        type="button"
        class="zk-phone-button"
        data-zk-phone="views"
        aria-current={props.panel === 'views' ? 'page' : undefined}
        onClick={() => props.onViews()}
      >
        <Glyph name="views" />
        <span>{t('demoVariants.zweiklangViews')}</span>
        <span class="zk-count">{props.tabCount}</span>
      </button>
      <button
        type="button"
        class="zk-phone-button"
        data-zk-phone="macro"
        aria-current={
          props.panel === 'views' && props.macroInFront ? 'page' : undefined
        }
        onClick={() => props.onMacro()}
      >
        <Glyph name="frame" />
        <span>{t('demoVariants.zweiklangPhoneMacro')}</span>
      </button>
      <DemoEntry class="zk-phone-button zk-demo" />
    </nav>
  );
}

export type ViewsSheetProps = ViewsListProps & {
  onClose: () => void;
  onSearch: () => void;
  onCreate: () => void;
  onExit: () => void;
};

/** The sheet of views: a modal panel over the page; Escape and the scrim close it. */
export function ViewsSheet(props: ViewsSheetProps) {
  let panel: HTMLDivElement | undefined;
  let opener: Element | null = null;

  onMount(() => {
    opener = document.activeElement;
    panel?.querySelector<HTMLElement>('[data-zk-sheet-close]')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      props.onClose();
    };
    document.addEventListener('keydown', onKey);
    onCleanup(() => {
      document.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement) opener.focus();
    });
  });

  return (
    <div class="zk-sheet-layer">
      <button
        type="button"
        class="zk-scrim"
        tabIndex={-1}
        aria-label={t('demoVariants.zweiklangSheetClose')}
        onClick={() => props.onClose()}
      />
      <div
        ref={panel}
        class="zk-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t('demoVariants.zweiklangTabs')}
      >
        <div class="zk-sheet-head">
          <h2 class="zk-sheet-title">{t('demoVariants.zweiklangTabs')}</h2>
          <button
            type="button"
            class="zk-icon-button"
            data-zk-sheet-close=""
            aria-label={t('demoVariants.zweiklangSheetClose')}
            onClick={() => props.onClose()}
          >
            <Glyph name="close" />
          </button>
        </div>
        <div class="zk-sheet-commands">
          <button
            type="button"
            class="zk-button"
            onClick={() => {
              props.onClose();
              props.onSearch();
            }}
          >
            <Glyph name="search" />
            <span>{t('demoVariants.zweiklangSearch')}</span>
          </button>
          <button
            type="button"
            class="zk-button"
            onClick={() => {
              props.onClose();
              props.onCreate();
            }}
          >
            <Glyph name="plus" />
            <span>{t('demoVariants.zweiklangNew')}</span>
          </button>
          <DemoEntry class="zk-button zk-demo" />
          <button
            type="button"
            class="zk-button"
            onClick={() => props.onExit()}
          >
            <Glyph name="exit" />
            <span>{t('demoVariants.zweiklangExit')}</span>
          </button>
        </div>
        <div class="zk-sheet-body" role="menu">
          <ViewsList {...props} />
        </div>
      </div>
    </div>
  );
}
