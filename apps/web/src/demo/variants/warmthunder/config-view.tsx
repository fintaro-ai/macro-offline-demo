/**
 * The configurator tab: which tabs the Warmthunder rail shows. One switch per
 * tab (Macro's modules, Drive's Canvas and Database, the kit's own views);
 * the choice is kit state (`hiddenTabs`), so it is undoable, logged and
 * saved with the rest of the arrangement. The configurator itself stays on.
 */
import { t } from '@app/lib/i18n';
import { For } from 'solid-js';
import { tabMeta } from './tabs';
import './native-views.css';

export type ConfigTab = { id: string; shown: boolean };

export type ConfigViewProps = {
  /** Every tab the configurator can switch, in rail order. */
  tabs: () => readonly ConfigTab[];
  /** Switches one tab on or off. */
  toggle: (id: string, shown: boolean) => void;
  /** Puts the kit's default set of tabs back. */
  reset: () => void;
};

export function ConfigView(props: ConfigViewProps) {
  return (
    <div class="wt-native" data-wt-native="config">
      <div class="wt-native-head">
        <h3>{t('demoVariants.wtWindowConfig')}</h3>
        <button type="button" class="wt-button" onClick={props.reset}>
          {t('demoVariants.wtConfigReset')}
        </button>
      </div>
      <p class="wt-native-state">{t('demoVariants.wtConfigHint')}</p>
      <div
        class="wt-config"
        role="group"
        aria-label={t('demoVariants.wtConfigTabs')}
      >
        <For each={props.tabs()}>
          {(tab) => {
            const meta = tabMeta(tab.id);
            return (
              <div class="wt-row" data-wt-config-tab={tab.id}>
                <div>
                  <strong>{meta.label()}</strong>
                  <small>
                    {meta.mood() ?? t('demoVariants.wtConfigNoMood')}
                  </small>
                </div>
                <button
                  type="button"
                  class="wt-switch"
                  role="switch"
                  aria-label={meta.label()}
                  aria-checked={tab.shown}
                  onClick={() => props.toggle(tab.id, !tab.shown)}
                />
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
}
