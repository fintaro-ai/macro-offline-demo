/**
 * The introduction's caption card (`intro.ts` drives it): the calm start,
 * the rail, each tab as it opens, and the split at the end, with how far
 * the introduction has come and Next / Skip. On the window desktop (`desk`)
 * it captions the launcher's groups, each window as it flies in, the two
 * windows side by side, the overview, and ends on "Keep these windows" or
 * "Start empty". On the calm first step it sits in the middle of the stage;
 * after that it rests at the bottom, clear of the tab or window in front.
 */
import { type TranslationKey, t } from '@app/lib/i18n';
import { For, Match, Show, Switch } from 'solid-js';
import { Icon } from './icons';
import type { IntroStep } from './intro';
import { TabGlyph } from './launcher';
import { tabMeta } from './tabs';

const TAB_TEXT: Record<string, TranslationKey> = {
  home: 'demoVariants.wtIntroHome',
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
  onNext: () => void;
  onSkip: () => void;
  /** Ends the introduction with a live tab and a native one side by side. */
  onShowSplit: () => void;
  /** The window desktop's introduction (its own texts for calm and rail). */
  desk?: boolean;
  /** The window desktop's last card: minimizes the windows, then ends. */
  onStartEmpty?: () => void;
};

export function IntroCard(props: IntroCardProps) {
  const tabStep = () => {
    const step = props.step;
    if (step.kind !== 'tab' && step.kind !== 'native' && step.kind !== 'window')
      return undefined;
    return tabMeta(step.id);
  };
  const besideStep = () => {
    const step = props.step;
    return step.kind === 'beside' ? step : undefined;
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
          <p class="wt-intro-body">
            {props.desk
              ? t('demoVariants.wtIntroDeskCalmBody')
              : t('demoVariants.wtIntroCalmBody')}
          </p>
        </Match>
        <Match when={props.step.kind === 'rail' && props.desk}>
          <p class="wt-intro-kicker">
            {t('demoVariants.wtIntroDeskRailKicker')}
          </p>
          <h2 class="wt-intro-title">
            {t('demoVariants.wtIntroDeskRailTitle')}
          </h2>
          <p class="wt-intro-body">{t('demoVariants.wtIntroDeskRailBody')}</p>
        </Match>
        <Match when={props.step.kind === 'rail'}>
          <p class="wt-intro-kicker">{t('demoVariants.wtIntroRailKicker')}</p>
          <h2 class="wt-intro-title">{t('demoVariants.wtIntroRailTitle')}</h2>
          <p class="wt-intro-body">{t('demoVariants.wtIntroRailBody')}</p>
        </Match>
        <Match when={besideStep()}>
          {(step) => (
            <>
              <p class="wt-intro-kicker">
                {t('demoVariants.wtIntroBesideKicker')}
              </p>
              <h2 class="wt-intro-title">
                {t('demoVariants.wtIntroBesideTitle', {
                  name: tabMeta(step().id).label(),
                  other: tabMeta(step().with).label(),
                })}
              </h2>
              <p class="wt-intro-body">{t('demoVariants.wtIntroBesideBody')}</p>
            </>
          )}
        </Match>
        <Match when={props.step.kind === 'overview'}>
          <p class="wt-intro-kicker">
            {t('demoVariants.wtIntroOverviewKicker')}
          </p>
          <h2 class="wt-intro-title">
            {t('demoVariants.wtIntroOverviewTitle')}
          </h2>
          <p class="wt-intro-body">{t('demoVariants.wtIntroOverviewBody')}</p>
        </Match>
        <Match when={props.step.kind === 'done'}>
          <p class="wt-intro-kicker">{t('demoVariants.wtIntroDoneKicker')}</p>
          <h2 class="wt-intro-title">{t('demoVariants.wtIntroDoneTitle')}</h2>
          <p class="wt-intro-body">{t('demoVariants.wtIntroDoneBody')}</p>
        </Match>
        <Match when={tabStep()}>
          {(meta) => (
            <>
              <div class="wt-intro-head">
                <TabGlyph meta={meta()} class="wt-intro-swatch" />
                <h2 class="wt-intro-title">{meta().label()}</h2>
                <span class="wt-tag">
                  {meta().kind === 'live'
                    ? t('demoVariants.wtKindLive')
                    : t('demoVariants.wtKindNative')}
                </span>
              </div>
              <p class="wt-intro-body">
                <Show
                  when={TAB_TEXT[meta().id]}
                  fallback={t('demoVariants.wtIntroTab', {
                    name: meta().label(),
                  })}
                >
                  {(key) => t(key())}
                </Show>
              </p>
            </>
          )}
        </Match>
        <Match when={props.step.kind === 'split'}>
          <p class="wt-intro-kicker">{t('demoVariants.wtIntroSplitKicker')}</p>
          <h2 class="wt-intro-title">{t('demoVariants.wtIntroSplitTitle')}</h2>
          <p class="wt-intro-body">{t('demoVariants.wtIntroSplitBody')}</p>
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
          when={!(last() && props.step.kind === 'done')}
          fallback={
            <>
              <button
                type="button"
                class="wt-button wt-intro-skip"
                data-wt-intro-empty
                onClick={() => props.onStartEmpty?.()}
              >
                {t('demoVariants.wtIntroStartEmpty')}
              </button>
              <button
                type="button"
                class="wt-button wt-primary"
                data-wt-intro-next
                onClick={() => props.onNext()}
              >
                {t('demoVariants.wtIntroKeep')}
              </button>
            </>
          }
        >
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
              data-wt-intro-split
              onClick={() => props.onShowSplit()}
            >
              <Icon name="split" />
              {t('demoVariants.wtIntroShowSplit')}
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
        </Show>
      </div>
    </section>
  );
}
