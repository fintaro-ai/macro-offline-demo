/**
 * The way into the demo gallery from a UI kit's own chrome. A kit hides the
 * demo's corner button (`data-demo-trigger-hidden`) because its chrome fills
 * the corners, so it draws this button where it has room (the top line, the
 * rail, the taskbar tray, the phone bar) and keeps the button visible. It
 * opens the same large demo window as the corner button and Alt+Shift+D
 * (`requestDemoShell('panel')`), and shows only where the demo's controls
 * exist (`demoShellVisible`: with `?demo-tools`, never in a frame).
 */
import { t } from '@app/lib/i18n';
import { Show } from 'solid-js';
import { demoShellVisible, requestDemoShell } from '../../ui/visibility';

/**
 * Opens (or, when it is open, closes) the demo gallery for Alt+Shift+D that
 * reached the page from a frame: the focus stays in the frame while the
 * gallery is open, so the next press comes the same way.
 */
export function openDemoGallery(): void {
  if (demoShellVisible()) {
    requestDemoShell('panel-toggle');
    return;
  }
  // Without the controls the page turns the tools on and loads again.
  void import('../../ui/launcher-hotkey').then((hotkey) =>
    hotkey.openDemoToolsPage()
  );
}

/** Whether a kit's own Demo button shows: only where the controls exist. */
export function demoEntryShown(): boolean {
  return demoShellVisible();
}

/**
 * The kit's Demo button. The kit styles it through `class` (one rule per
 * kit, with its own tokens); `data-kit-demo-entry` is what tests and the
 * kit checks find it by. The label is "Demo", the accessible name the
 * controls' own.
 */
export function DemoEntry(props: {
  class?: string;
  /** Hide the text and keep the glyph, for a narrow bar. */
  compact?: boolean;
}) {
  return (
    <Show when={demoEntryShown()}>
      <button
        type="button"
        class={props.class}
        data-kit-demo-entry=""
        aria-label={t('demo.shellMenuItem')}
        title={t('demo.shellMenuItem')}
        onClick={() => requestDemoShell('panel')}
      >
        <svg
          viewBox="0 0 16 16"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          data-kit-demo-glyph=""
        >
          <rect x="2" y="2" width="5" height="5" rx="1.2" />
          <rect x="9" y="2" width="5" height="5" rx="1.2" />
          <rect x="2" y="9" width="5" height="5" rx="1.2" />
          <rect x="9" y="9" width="5" height="5" rx="1.2" />
        </svg>
        <Show when={!props.compact}>
          <span data-kit-demo-label="">{t('demoVariants.kitDemoEntry')}</span>
        </Show>
      </button>
    </Show>
  );
}
