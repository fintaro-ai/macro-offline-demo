/**
 * The right pane's header line: the tab's title and where it is, then the
 * actions: pin the tab, Macro's search and New menu, hide or show the chat
 * column (the split / maximize toggle) and the way back to Macro.
 */
import { t } from '@app/lib/i18n';
import { Show } from 'solid-js';
import { DemoEntry } from '../kit/demo-entry';
import { Glyph } from './icons';

export type PaneHeaderProps = {
  title: string;
  /** The route of a Macro module, or what an own view is. */
  detail: string;
  pinned: boolean;
  /** Whether the chat column is shown beside the pane. */
  chatShown: boolean;
  onPin: () => void;
  onSearch: () => void;
  onCreate: () => void;
  onToggleChat: () => void;
  onExit: () => void;
};

export function PaneHeader(props: PaneHeaderProps) {
  return (
    <header class="zk-pane-head">
      <div class="zk-pane-title">
        <h1 class="zk-pane-name">{props.title}</h1>
        <Show when={props.detail}>
          <p class="zk-pane-detail">{props.detail}</p>
        </Show>
      </div>
      <div class="zk-pane-actions">
        <button
          type="button"
          class="zk-icon-button"
          data-zk-pin=""
          aria-pressed={props.pinned}
          aria-label={
            props.pinned
              ? t('demoVariants.zweiklangUnpinTab', { name: props.title })
              : t('demoVariants.zweiklangPinTab', { name: props.title })
          }
          title={
            props.pinned
              ? t('demoVariants.zweiklangUnpinTab', { name: props.title })
              : t('demoVariants.zweiklangPinTab', { name: props.title })
          }
          onClick={() => props.onPin()}
        >
          <Glyph name={props.pinned ? 'pinned' : 'pin'} />
        </button>
        <button
          type="button"
          class="zk-icon-button"
          data-zk-command="search"
          aria-label={t('demoVariants.zweiklangSearch')}
          title={t('demoVariants.zweiklangSearch')}
          onClick={() => props.onSearch()}
        >
          <Glyph name="search" />
        </button>
        <button
          type="button"
          class="zk-icon-button"
          data-zk-command="create"
          aria-label={t('demoVariants.zweiklangNew')}
          title={t('demoVariants.zweiklangNew')}
          onClick={() => props.onCreate()}
        >
          <Glyph name="plus" />
        </button>
        <button
          type="button"
          class="zk-icon-button"
          data-zk-toggle-chat=""
          aria-pressed={props.chatShown}
          aria-label={
            props.chatShown
              ? t('demoVariants.zweiklangHideChat')
              : t('demoVariants.zweiklangShowChat')
          }
          title={
            props.chatShown
              ? t('demoVariants.zweiklangHideChat')
              : t('demoVariants.zweiklangShowChat')
          }
          onClick={() => props.onToggleChat()}
        >
          <Glyph name="column" />
        </button>
        <DemoEntry class="zk-button zk-demo" />
        <button
          type="button"
          class="zk-icon-button zk-exit"
          aria-label={t('demoVariants.zweiklangExit')}
          title={t('demoVariants.zweiklangExit')}
          onClick={() => props.onExit()}
        >
          <Glyph name="exit" />
        </button>
      </div>
    </header>
  );
}
