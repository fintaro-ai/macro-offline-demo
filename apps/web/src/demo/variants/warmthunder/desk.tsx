/**
 * The parts of Warmthunder's window desktop the page draws around the one
 * floating frame (`shell.tsx`, layout `windows`): the empty-desktop card,
 * the panel the introduction shows a kit view in, the soft cap's question
 * and the strip of windows Alt+` steps through. The windows themselves,
 * kit views included, are Macro's panes inside the frame (`../kit/float/`);
 * nothing here is drawn over a window except the strip, the cap's question
 * and the introduction's panel, which stand above the whole frame.
 */
import { t } from '@app/lib/i18n';
import { For, type JSX, onCleanup, onMount, Show } from 'solid-js';
import { WINDOW_SOFT_CAP } from '../kit/desk-layout';
import { Icon } from './icons';
import { TabGlyph } from './launcher';
import type { WtTabMeta } from './tabs';

/** One of the empty desktop's starts. */
export type DeskStart = {
  id: string;
  meta: WtTabMeta;
  label: () => string;
  run: () => void;
};

/**
 * No window shows (none open, or all minimized): a quiet card on the
 * wallpaper with the assistant, a greeting, three starts and a hint.
 */
export function DeskEmpty(props: {
  assistant: JSX.Element;
  starts: readonly DeskStart[];
}) {
  return (
    <section
      class="wt-desk-empty"
      aria-label={t('demoVariants.wtDeskEmptyLabel')}
      data-wt-desk-empty
    >
      <div class="wt-desk-empty-head">
        {props.assistant}
        <h2>{t('demoVariants.wtDeskGreeting')}</h2>
      </div>
      <div class="wt-desk-starts">
        <For each={props.starts}>
          {(start) => (
            <button
              type="button"
              class="wt-desk-start"
              data-wt-desk-start={start.id}
              onClick={() => start.run()}
            >
              <TabGlyph meta={start.meta} />
              <span>{start.label()}</span>
            </button>
          )}
        </For>
      </div>
      <p class="wt-desk-hint">{t('demoVariants.wtDeskHint')}</p>
    </section>
  );
}

/** While the frame starts: a poster on the desk, never over a window. */
export function DeskPoster(props: { shown: boolean; name: string }) {
  return (
    <div
      class="wt-desk-poster"
      style={{ opacity: props.shown ? 0 : 1 }}
      aria-hidden={props.shown ? 'true' : undefined}
    >
      <div class="wt-poster-inner">
        <Icon name="window" />
        <span>{t('demoVariants.wtWindowOpening', { name: props.name })}</span>
      </div>
    </div>
  );
}

/**
 * A kit view on the desk: a panel the page draws above the frame, with its
 * name and a close button. (Kit views become windows inside the frame in
 * a later step.)
 */
export function DeskNative(props: {
  meta: WtTabMeta;
  onClose: () => void;
  children: JSX.Element;
}) {
  return (
    <section
      class="wt-desk-native"
      aria-label={props.meta.label()}
      data-wt-desk-native={props.meta.id}
    >
      <header class="wt-desk-native-bar">
        <TabGlyph meta={props.meta} />
        <span class="wt-pane-label">{props.meta.label()}</span>
        <span class="wt-tag" data-kind="native">
          {t('demoVariants.wtKindNative')}
        </span>
        <span class="wt-pane-spacer" />
        <button
          type="button"
          class="wt-icon-button"
          aria-label={t('demoVariants.kitWindowClose')}
          title={t('demoVariants.kitWindowClose')}
          onClick={() => props.onClose()}
        >
          <Icon name="close" />
        </button>
      </header>
      <div class="wt-desk-native-body">{props.children}</div>
    </section>
  );
}

/** What the soft cap's question answers. */
export type CapAnswer = 'close' | 'open' | 'cancel';

/**
 * One more window at the soft cap (`WINDOW_SOFT_CAP`): close the least
 * recently used minimized window first, open anyway, or not at all. It takes
 * focus on its first answer as it opens and hands it back to what had it
 * (the launcher entry pressed) as it goes.
 */
export function DeskCapPrompt(props: {
  title: string;
  onAnswer: (answer: CapAnswer) => void;
}) {
  let closeButton: HTMLButtonElement | undefined;
  onMount(() => {
    const opener = document.activeElement;
    closeButton?.focus();
    onCleanup(() => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    });
  });
  return (
    <section
      class="wt-desk-cap"
      role="alertdialog"
      aria-labelledby="wt-desk-cap-title"
      aria-describedby="wt-desk-cap-text"
      data-wt-desk-cap
    >
      <strong id="wt-desk-cap-title">
        {t('demoVariants.wtCapTitle', { count: WINDOW_SOFT_CAP })}
      </strong>
      <p id="wt-desk-cap-text">
        {t('demoVariants.wtCapText', { name: props.title })}
      </p>
      <div class="wt-desk-cap-actions">
        <button
          type="button"
          class="wt-button"
          onClick={() => props.onAnswer('cancel')}
        >
          {t('demoVariants.wtCapCancel')}
        </button>
        <button
          type="button"
          class="wt-button"
          onClick={() => props.onAnswer('open')}
        >
          {t('demoVariants.wtCapOpenAnyway')}
        </button>
        <button
          type="button"
          ref={closeButton}
          class="wt-button wt-primary"
          data-wt-desk-cap-close
          onClick={() => props.onAnswer('close')}
        >
          {t('demoVariants.wtCapClose')}
        </button>
      </div>
    </section>
  );
}

/** One card of the window strip. */
export type CycleItem = { pane: string; title: string; meta?: WtTabMeta };

/**
 * The windows Alt+` steps through, most recently used first, the one it
 * reached marked. It stays while the presses come and goes after a pause.
 */
export function CycleStrip(props: {
  items: readonly CycleItem[];
  index: number;
}) {
  return (
    <div
      class="wt-cycle"
      role="listbox"
      aria-label={t('demoVariants.wtCycleLabel')}
      data-wt-cycle
    >
      <For each={props.items}>
        {(item, index) => (
          <div
            class="wt-cycle-card"
            role="option"
            aria-selected={index() === props.index}
            data-wt-cycle-pane={item.pane}
          >
            <Show when={item.meta} fallback={<Icon name="window" />}>
              {(meta) => <TabGlyph meta={meta()} />}
            </Show>
            <span>{item.title}</span>
          </div>
        )}
      </For>
    </div>
  );
}
