// "Du bist dran": the bar that asks for one shortcut after the other while the
// person practises, and the panel's section that starts the show or the
// practice. The keys are drawn with the app's own `Hotkey`. Nothing leaves the
// page: the progress stays in this browser (`../keys/practice.ts`).
import { t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import ArrowClockwiseIcon from '@icon/system/regular/arrow-clockwise.svg';
import ArrowRightIcon from '@icon/system/regular/arrow-right.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import KeyboardIcon from '@icon/system/regular/keyboard.svg';
import LightbulbIcon from '@icon/system/regular/lightbulb.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button, cn, Hotkey } from '@ui';
import { createSignal, For, type JSX, Show } from 'solid-js';
import { detach } from '../../runtime/timing';
import {
  currentLesson,
  forgetProgress,
  hintVisible,
  practiceState,
  restartPractice,
  skipLesson,
  startPractice,
  stopPractice,
  toggleHint,
} from '../keys/practice';
import { PRACTICE_UI_ATTRIBUTE } from '../keys/screen';
import { progressOf } from '../keys/session';
import { findLesson, practiceLessons } from '../keys/shortcuts';
import { useLiveAgent } from './context';

/** A shortcut as the app draws it: each press of a sequence, "then" between. */
function Keys(props: {
  hotkeys: readonly string[];
  large?: boolean;
  pressed?: number;
}) {
  return (
    <span class="inline-flex flex-wrap items-center gap-1.5">
      <For each={props.hotkeys}>
        {(hotkey, index) => (
          <>
            <Show when={index() > 0}>
              <span class="text-xs text-ink-muted">{t('demo.keysThen')}</span>
            </Show>
            <Hotkey
              shortcut={hotkey}
              theme={(props.pressed ?? -1) > index() ? 'accent' : 'base'}
              showPlus
              data-demo-keys-key={hotkey}
              class={cn(
                'rounded-md',
                props.large ? 'px-2.5 py-1 text-lg font-semibold' : 'px-1.5'
              )}
            />
          </>
        )}
      </For>
    </span>
  );
}

function Summary() {
  const summary = () => practiceState.summary;
  const retry = () =>
    (summary()?.retry ?? []).flatMap((id) => {
      const lesson = findLesson(id);
      return lesson ? [lesson] : [];
    });

  return (
    <Show when={summary()}>
      {(shown) => (
        <div data-demo-keys-summary class="flex flex-col gap-2">
          <span class="flex items-center gap-1.5 text-[13px] font-medium">
            <CheckIcon class="size-4 shrink-0 text-accent" />
            {t('demo.keysPracticeSummaryTitle')}
          </span>
          <span class="text-sm" data-demo-keys-summary-text>
            {t('demo.keysPracticeSummary', {
              correct: shown().correct,
              total: shown().total,
              firstTry: shown().firstTry,
            })}
          </span>
          <Show when={shown().skipped > 0}>
            <span class="text-xs text-ink-muted">
              {t('demo.keysPracticeSummarySkipped', {
                count: shown().skipped,
              })}
            </span>
          </Show>
          <Show when={retry().length > 0}>
            <div class="flex flex-col gap-1">
              <span class="text-xs text-ink-muted">
                {t('demo.keysPracticeSummaryRetry')}
              </span>
              <ul class="flex flex-col gap-1">
                <For each={retry()}>
                  {(lesson) => (
                    <li class="flex items-center gap-2 text-xs">
                      <Keys hotkeys={lesson.keys} />
                      <span class="min-w-0 truncate text-ink-muted">
                        {t(lesson.promptKey)}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </Show>
          <div class="flex items-center gap-1 pt-1">
            <Button
              variant="primary"
              size="sm"
              data-demo-keys-again
              onClick={() => detach(restartPractice(), 'the keyboard practice')}
            >
              <ArrowClockwiseIcon class="size-3.5 shrink-0" />
              {t('demo.keysPracticeAgain')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              data-demo-keys-close
              onClick={stopPractice}
            >
              {t('demo.keysPracticeClose')}
            </Button>
          </div>
        </div>
      )}
    </Show>
  );
}

function Asking() {
  const session = () => practiceState.session;
  const progress = () => {
    const current = session();
    return current ? progressOf(current) : { done: 0, total: 0 };
  };
  const answered = () => session()?.phase === 'answered';

  return (
    <Show when={currentLesson()} keyed>
      {(lesson) => (
        <div class="flex flex-col gap-1.5">
          <span class="flex items-center justify-between gap-3">
            <span class="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
              <KeyboardIcon class="size-3.5 shrink-0" />
              {t('demo.keysPracticeYourTurn')}
            </span>
            <span
              data-demo-keys-progress
              class="text-xs tabular-nums text-ink-muted"
            >
              {t('demo.keysPracticeProgress', {
                done: progress().done,
                total: progress().total,
              })}
            </span>
          </span>
          <span
            data-demo-keys-prompt={lesson.id}
            class="text-base font-semibold text-ink"
          >
            {t(lesson.promptKey)}
          </span>

          <span
            class="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted"
            aria-live="polite"
          >
            <Show when={answered()}>
              <span
                data-demo-keys-feedback="right"
                class="flex items-center gap-1 text-[13px] font-medium text-ink"
              >
                <CheckIcon class="size-4 shrink-0 text-accent" />
                {t('demo.keysPracticeRight')}
              </span>
            </Show>
            <Show
              when={
                !answered() &&
                practiceState.wrongShown &&
                session()?.lastWrong !== undefined
              }
            >
              <span
                data-demo-keys-feedback="wrong"
                class="flex items-center gap-1.5 text-ink"
              >
                {t('demo.keysPracticeWrong')}
                <Keys hotkeys={[session()?.lastWrong ?? '']} />
              </span>
            </Show>
            <Show when={!answered() && practiceState.matched > 0}>
              <span data-demo-keys-feedback="partial">
                {t('demo.keysPracticeWaitingNext')}
              </span>
            </Show>
            <Show when={!answered() && hintVisible()}>
              <span data-demo-keys-hint class="flex items-center gap-1.5">
                {t('demo.keysPracticeHintIs')}
                <Keys
                  hotkeys={lesson.keys}
                  large
                  pressed={practiceState.matched}
                />
              </span>
            </Show>
          </span>

          <div class="flex items-center gap-1 pt-0.5">
            <Button
              variant="secondary"
              size="sm"
              data-demo-keys-hint-button
              disabled={answered()}
              onClick={toggleHint}
            >
              <LightbulbIcon class="size-3.5 shrink-0" />
              {t('demo.keysPracticeHint')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              data-demo-keys-skip
              disabled={answered()}
              onClick={skipLesson}
            >
              <ArrowRightIcon class="size-3.5 shrink-0" />
              {t('demo.keysPracticeSkip')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              class="ml-auto"
              data-demo-keys-stop
              onClick={stopPractice}
            >
              <XIcon class="size-3.5 shrink-0" />
              {t('demo.keysPracticeStop')}
            </Button>
          </div>
        </div>
      )}
    </Show>
  );
}

/** Stays on screen while the person practises; says what to press next. */
export function KeyboardPracticeBar() {
  const marker = { [PRACTICE_UI_ATTRIBUTE]: '' };
  const finished = () => practiceState.session?.phase === 'finished';

  return (
    <Show when={practiceState.active && practiceState.session}>
      <div
        {...marker}
        data-phase={practiceState.session?.phase}
        role="region"
        aria-label={t('demo.keysPracticeLabel')}
        class={cn(
          // Centred by its margins, as the recorder bar: it never cuts off.
          'menu-surface pointer-events-auto fixed inset-x-2 mx-auto flex w-fit min-w-72 max-w-[min(32rem,calc(100vw-1rem))] flex-col gap-2 rounded-2xl px-4 py-3 text-sm text-ink',
          // Above the agent's controls, which stay at the lower edge after a request.
          'bottom-[calc(84px+var(--safe-bottom,0px))]'
        )}
      >
        <Show when={!finished()} fallback={<Summary />}>
          <Asking />
        </Show>
      </div>
    </Show>
  );
}

/** What a button of the panel's section needs from the page. */
function Entry(props: {
  title: string;
  description: string;
  children: JSX.Element;
}) {
  return (
    <li class="flex items-center gap-3">
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="text-sm font-medium text-ink">{props.title}</span>
        <span class="text-xs leading-5 text-ink-muted">
          {props.description}
        </span>
      </span>
      {props.children}
    </li>
  );
}

/** The panel's section: show the shortcuts, or practise them. */
export function KeyboardSection() {
  const agent = useLiveAgent();
  const [note, setNote] = createSignal<string | undefined>();
  const total = () => practiceLessons().length;
  const known = () => practiceState.progress.known.length;
  const touch = isTouchDevice();

  const show = () => {
    agent.closePanel();
    detach(agent.runChapter('tastatur'), 'the keyboard chapter');
  };
  const practise = () => {
    setNote(undefined);
    agent.closePanel();
    detach(
      (async () => {
        const started = await startPractice();
        if (started === 'empty') setNote(t('demo.agentReplyPracticeEmpty'));
      })(),
      'the keyboard practice'
    );
  };

  return (
    <section data-demo-keyboard-section class="flex flex-col gap-2">
      <h3 class="text-[13px] font-medium text-ink">
        {t('demo.keysPanelTitle')}
      </h3>
      <p class="text-xs leading-5 text-ink-muted">
        {t('demo.keysPanelDescription')}
      </p>
      <ul class="flex flex-col gap-1.5">
        <Entry
          title={t('demo.keysPanelShow')}
          description={t(
            touch ? 'demo.keysPanelShowTouchHint' : 'demo.keysPanelShowHint'
          )}
        >
          <Button
            variant="secondary"
            size="sm"
            data-demo-keys-show
            onClick={show}
          >
            <KeyboardIcon class="size-3.5 shrink-0" />
            {t('demo.agentStart')}
          </Button>
        </Entry>
        <Entry
          title={t('demo.keysPanelPractice')}
          description={t(
            touch
              ? 'demo.keysPanelPracticeTouchHint'
              : 'demo.keysPanelPracticeHint'
          )}
        >
          <Button
            variant="secondary"
            size="sm"
            data-demo-keys-practice
            disabled={touch}
            onClick={practise}
          >
            <KeyboardIcon class="size-3.5 shrink-0" />
            {t('demo.agentStart')}
          </Button>
        </Entry>
      </ul>
      <Show when={note()}>
        <p class="text-xs text-ink-muted">{note()}</p>
      </Show>
      <Show when={!touch}>
        <p
          data-demo-keys-known
          class="flex items-center gap-2 text-xs text-ink-muted"
        >
          {t('demo.keysPanelKnown', { count: known(), total: total() })}
          <Show when={known() > 0}>
            <Button
              variant="ghost"
              size="sm"
              data-demo-keys-forget
              onClick={forgetProgress}
            >
              {t('demo.keysPanelForget')}
            </Button>
          </Show>
        </p>
      </Show>
    </section>
  );
}
