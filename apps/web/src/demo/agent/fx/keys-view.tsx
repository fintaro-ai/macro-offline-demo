// The shortcut the agent presses, drawn large in the app's own hotkey style
// (`Hotkey`, the keys of the shortcut dialog and the menus), with what it
// does underneath. A sequence ("g", then "h") shows each press in turn; the
// one pressed now is lit. Only reads the cue (`cues.ts`); takes no pointer
// events.
import { t } from '@app/lib/i18n';
import { cn, Hotkey } from '@ui';
import { For, Show } from 'solid-js';
import type { KeysCue } from './cues';

export function KeysView(props: { cue: KeysCue | undefined }) {
  return (
    <Show when={props.cue} keyed>
      {(cue) => (
        <div
          data-demo-fx-keys
          data-demo-fx-keys-pressed={cue.pressed}
          class="demo-fx-rise absolute inset-x-4 bottom-[calc(168px+var(--safe-bottom,0px))] flex justify-center"
        >
          <div class="menu-surface flex max-w-full flex-col items-center gap-3 rounded-2xl px-6 py-4 text-ink">
            <ol
              class="flex flex-wrap items-center justify-center gap-3"
              aria-label={t('demo.keysAgentKeysLabel')}
            >
              <For each={cue.hotkeys}>
                {(hotkey, index) => (
                  <>
                    <Show when={index() > 0}>
                      <li
                        aria-hidden="true"
                        class="text-sm font-medium text-ink-muted"
                      >
                        {t('demo.keysThen')}
                      </li>
                    </Show>
                    <li>
                      <Hotkey
                        shortcut={hotkey}
                        theme={cue.pressed === index() ? 'accent' : 'base'}
                        showPlus
                        data-demo-fx-key={hotkey}
                        data-pressed={cue.pressed === index() ? '' : undefined}
                        class={cn(
                          'rounded-lg px-4 py-2 text-3xl font-semibold transition-transform duration-100',
                          cue.pressed === index() && 'translate-y-0.5 scale-95'
                        )}
                      />
                    </li>
                  </>
                )}
              </For>
            </ol>
            <span class="text-sm font-medium text-ink-muted">{cue.title}</span>
          </div>
        </div>
      )}
    </Show>
  );
}
