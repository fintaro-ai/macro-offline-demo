/**
 * The one thin line along the top of the desk, with no clock: the name of
 * the kit (or the applied brand), what is on the stage, and the few controls
 * the stage needs: separate a pair, the stage switch, the dock's auto-hide
 * and the way back to Macro.
 */
import { t } from '@app/lib/i18n';
import { Show } from 'solid-js';
import { DemoEntry } from '../kit/demo-entry';
import { Glyph } from './icons';

export type ToplineProps = {
  brandName: string;
  /** The titles of the windows on the stage, left to right. */
  titles: string[];
  /** Whether the stage shows two windows side by side. */
  pair: boolean;
  stage: boolean;
  hideDock: boolean;
  onSplit: () => void;
  onToggleStage: () => void;
  onToggleDock: () => void;
  onExit: () => void;
};

export function Topline(props: ToplineProps) {
  return (
    <header class="ku-topline" aria-label={t('demoVariants.kulisseBar')}>
      <span class="ku-brand">{props.brandName}</span>
      <span class="ku-now" aria-live="polite">
        <Show when={props.stage}>{props.titles.join('  ·  ')}</Show>
      </span>
      <div class="ku-top-controls">
        <Show when={props.stage && props.pair}>
          <button type="button" class="ku-top-button" onClick={props.onSplit}>
            <Glyph name="split" />
            <span>{t('demoVariants.kulisseSplit')}</span>
          </button>
        </Show>
        <button
          type="button"
          class="ku-top-button"
          role="switch"
          aria-checked={props.stage}
          title={t('demoVariants.kulisseStageHint')}
          onClick={props.onToggleStage}
        >
          <Glyph name="stage" />
          <span>{t('demoVariants.kulisseStage')}</span>
        </button>
        <button
          type="button"
          class="ku-top-button ku-top-icon"
          aria-pressed={props.hideDock}
          aria-label={t('demoVariants.kulisseDockAuto')}
          title={t('demoVariants.kulisseDockAuto')}
          onClick={props.onToggleDock}
        >
          <Glyph name="dock" />
        </button>
        <DemoEntry class="ku-top-button ku-demo" />
        <button
          type="button"
          class="ku-top-button ku-exit"
          onClick={props.onExit}
        >
          <Glyph name="exit" />
          <span>{t('demoVariants.kulisseExit')}</span>
        </button>
      </div>
    </header>
  );
}
