/**
 * The introduction's caption card (`intro.ts` drives it): what the current
 * window is, how far the introduction has come, and Next / Skip. On the calm
 * first step it sits in the middle of the empty desktop; after that it rests
 * at the bottom, clear of the window in front.
 */
import { type TranslationKey, t } from '@app/lib/i18n';
import { For, Match, Show, Switch } from 'solid-js';
import { windowDef } from './catalog';
import { Icon } from './icons';
import type { IntroStep } from './intro';
import type { WtSpaceId } from './state';

const WINDOW_TEXT: Record<string, TranslationKey> = {
  mail: 'demoVariants.wtIntroMail',
  documents: 'demoVariants.wtIntroDocuments',
  channels: 'demoVariants.wtIntroChannels',
  tasks: 'demoVariants.wtIntroTasks',
  calendar: 'demoVariants.wtIntroCalendar',
  board: 'demoVariants.wtIntroBoard',
  notes: 'demoVariants.wtIntroNotes',
  agenda: 'demoVariants.wtIntroAgenda',
};

export type IntroCardProps = {
  step: IntroStep;
  index: number;
  total: number;
  space: WtSpaceId;
  onNext: () => void;
  onSkip: () => void;
  /** Ends the introduction in the other space. */
  onOtherSpace: () => void;
};

export function IntroCard(props: IntroCardProps) {
  const windowStep = () => {
    const step = props.step;
    if (step.kind !== 'window') return undefined;
    return windowDef(step.id);
  };
  const last = () => props.index >= props.total - 1;
  return (
    <section
      class="wt-intro"
      data-step={props.step.kind}
      data-wt-intro={props.index}
      aria-label={t('demoVariants.wtIntroLabel')}
      aria-live="polite"
    >
      <Switch>
        <Match when={props.step.kind === 'calm'}>
          <p class="wt-intro-kicker">{t('demoVariants.wtIntroKicker')}</p>
          <h2 class="wt-intro-title">{t('demoVariants.wtIntroCalmTitle')}</h2>
          <p class="wt-intro-body">{t('demoVariants.wtIntroCalmBody')}</p>
        </Match>
        <Match when={windowStep()}>
          {(def) => (
            <>
              <div class="wt-intro-head">
                <span
                  class="wt-intro-swatch"
                  style={{ '--swatch': def().color }}
                >
                  <Icon name={def().icon} />
                </span>
                <h2 class="wt-intro-title">{t(def().nameKey)}</h2>
                <span class="wt-tag">
                  {def().kind === 'live'
                    ? t('demoVariants.wtKindLive')
                    : t('demoVariants.wtKindNative')}
                </span>
              </div>
              <p class="wt-intro-body">
                {t(WINDOW_TEXT[def().id] ?? def().moodKey)}
              </p>
            </>
          )}
        </Match>
        <Match when={props.step.kind === 'spaces'}>
          <p class="wt-intro-kicker">{t('demoVariants.wtIntroSpacesKicker')}</p>
          <h2 class="wt-intro-title">{t('demoVariants.wtIntroSpacesTitle')}</h2>
          <p class="wt-intro-body">
            {props.space === 'macro'
              ? t('demoVariants.wtIntroSpacesBodyMacro')
              : t('demoVariants.wtIntroSpacesBodyBackend')}
          </p>
        </Match>
      </Switch>
      <div class="wt-intro-foot">
        <span class="wt-intro-dots" aria-hidden="true">
          <For each={Array.from({ length: props.total }, (_, i) => i)}>
            {(i) => (
              <i
                data-done={i < props.index ? '' : undefined}
                data-current={i === props.index ? '' : undefined}
              />
            )}
          </For>
        </span>
        <span class="wt-intro-progress">
          {t('demoVariants.wtIntroProgress', {
            step: props.index + 1,
            total: props.total,
          })}
        </span>
        <Show
          when={last()}
          fallback={
            <>
              <button
                type="button"
                class="wt-button wt-intro-skip"
                onClick={() => props.onSkip()}
              >
                {t('demoVariants.wtIntroSkip')}
              </button>
              <button
                type="button"
                class="wt-button wt-primary"
                data-wt-intro-next
                onClick={() => props.onNext()}
              >
                {t('demoVariants.wtIntroNext')}
                <Icon name="chevron" />
              </button>
            </>
          }
        >
          <button
            type="button"
            class="wt-button wt-intro-skip"
            onClick={() => props.onOtherSpace()}
          >
            {props.space === 'macro'
              ? t('demoVariants.wtInfoSwitchBackend')
              : t('demoVariants.wtInfoSwitchMacro')}
          </button>
          <button
            type="button"
            class="wt-button wt-primary"
            data-wt-intro-next
            onClick={() => props.onNext()}
          >
            {t('demoVariants.wtIntroDone')}
          </button>
        </Show>
      </div>
    </section>
  );
}
