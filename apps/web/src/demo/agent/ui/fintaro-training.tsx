// "Train Fintaro": the panel's section where the visitor starts showing a
// task and sees what the agent has learned, and the bar that stays on screen
// while the agent watches. The agent is always named as an AI here.
import { t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import ArrowClockwiseIcon from '@icon/system/regular/arrow-clockwise.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import TrashIcon from '@icon/system/regular/trash.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button, cn, Input } from '@ui';
import { createSignal, For, Show } from 'solid-js';
import { detach } from '../../runtime/timing';
import { getDemoStore } from '../../store/current';
import { useTraining } from '../lessons/context';
import type { Lesson } from '../lessons/lesson';
import { lessonScript } from '../lessons/replay';
import { usePersona } from '../persona/context';
import { type PersonaPhraseId, personaPhrase } from '../persona/persona';
import { PersonaAvatar } from '../persona/persona-avatar';
import { useLiveAgent } from './context';

/**
 * Where the recorder bar sits: at the window's lower edge, and on a phone
 * above the dock and its New button, which the visitor needs to show a task.
 */
const RECORDER_PLACEMENT = {
  mouse: 'bottom-[calc(16px+var(--safe-bottom,0px))]',
  touch: 'bottom-[calc(132px+var(--safe-bottom,0px))]',
};

/** One of the persona's own lines, in the interface language. */
function usePhrase() {
  const persona = usePersona();
  return (id: PersonaPhraseId) =>
    personaPhrase(persona(), id, getDemoStore().locale, t);
}

/** Starts a replay of `lesson` with the agent's cursor. */
function useReplay() {
  const agent = useLiveAgent();
  const training = useTraining();
  const play = async (lesson: Lesson) => {
    const result = await agent.runScript(
      lessonScript(lesson, agent.catalogue().context)
    );
    // The panel then says at which lesson the agent needs another showing.
    if (result.status === 'failed') training.setStuck(lesson.id);
  };
  return (lesson: Lesson) => {
    agent.closePanel();
    training.setStuck(undefined);
    detach(play(lesson), 'the lesson replay');
  };
}

export function FintaroTrainingSection() {
  const agent = useLiveAgent();
  const training = useTraining();
  const persona = usePersona();
  const replay = useReplay();
  const phrase = usePhrase();
  const [name, setName] = createSignal('');

  /** What the agent says about a lesson: just learned, or stuck at its last repeat. */
  const noteFor = (lesson: Lesson): string | undefined => {
    if (training.state.stuckId === lesson.id) return phrase('stuck');
    if (training.state.lastSavedId === lesson.id) return phrase('learned');
    return undefined;
  };

  const start = () => {
    agent.closePanel();
    training.start(name());
    setName('');
  };

  return (
    <section data-demo-fintaro-training class="flex flex-col gap-2">
      <h3 class="text-[13px] font-medium text-ink">
        {t('demo.fintaroTrainTitle', { name: persona().name })}
      </h3>
      <p class="text-xs leading-5 text-ink-muted">
        {t('demo.fintaroTrainDescription', { name: persona().name })}
      </p>
      <form
        class="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          start();
        }}
      >
        <Input
          aria-label={t('demo.fintaroTrainNameLabel')}
          placeholder={t('demo.fintaroTrainNamePlaceholder')}
          value={name()}
          maxLength={80}
          onInput={(event) => setName(event.currentTarget.value)}
        />
        <Button type="submit" variant="secondary">
          {t('demo.fintaroTrainStart')}
        </Button>
      </form>

      <Show when={training.state.lastSkipped > 0}>
        <p class="text-xs text-ink-muted">
          {t('demo.fintaroTrainSkipped', { count: training.state.lastSkipped })}
        </p>
      </Show>

      <h4 class="pt-1 text-xs font-medium text-ink-muted">
        {t('demo.fintaroTrainLessons', { name: persona().name })}
      </h4>
      <Show
        when={training.state.lessons.length > 0}
        fallback={
          <p data-demo-fintaro-empty class="text-xs text-ink-muted">
            {t('demo.fintaroTrainNone')}
          </p>
        }
      >
        <ul class="flex flex-col gap-1">
          <For each={training.state.lessons}>
            {(lesson) => (
              <li
                data-demo-fintaro-lesson={lesson.id}
                class="flex items-center gap-2"
              >
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate text-sm font-medium text-ink">
                    {lesson.title}
                  </span>
                  <span class="text-xs text-ink-muted">
                    {t('demo.fintaroTrainSteps', {
                      count: lesson.steps.length,
                    })}
                  </span>
                  <Show when={noteFor(lesson)}>
                    {(note) => (
                      <span
                        data-demo-fintaro-lesson-note={
                          training.state.stuckId === lesson.id
                            ? 'stuck'
                            : 'learned'
                        }
                        class="text-xs leading-5 text-ink"
                      >
                        {note()}
                      </span>
                    )}
                  </Show>
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={t('demo.fintaroTrainReplayLabel', {
                    name: persona().name,
                    lesson: lesson.title,
                  })}
                  onClick={() => replay(lesson)}
                >
                  <ArrowClockwiseIcon class="size-3.5 shrink-0" />
                  {t('demo.fintaroTrainReplay')}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('demo.fintaroTrainForgetLabel', {
                    name: persona().name,
                    lesson: lesson.title,
                  })}
                  tooltip={t('demo.fintaroTrainForget')}
                  onClick={() => training.forget(lesson.id)}
                >
                  <TrashIcon class="size-4 shrink-0" />
                </Button>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  );
}

/** Stays on screen while the agent watches; Done saves, Cancel forgets. */
export function RecorderBar() {
  const agent = useLiveAgent();
  const training = useTraining();
  const persona = usePersona();
  const phrase = usePhrase();

  const finish = () => {
    const lesson = training.finish(
      t('demo.fintaroTrainDefaultName', {
        number: training.state.lessons.length + 1,
      })
    );
    // The panel then shows what was learned, with Repeat beside it.
    agent.openPanel();
    return lesson;
  };

  return (
    <Show when={training.state.recording}>
      <div
        data-demo-fintaro-recorder
        role="toolbar"
        aria-label={t('demo.fintaroRecorderLabel', { name: persona().name })}
        class={cn(
          // Centred by its margins: centring by `left-1/2` would cap the
          // width at half the window and cut the label off on a phone.
          'menu-surface pointer-events-auto fixed inset-x-2 mx-auto flex w-fit flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2 text-sm text-ink',
          isTouchDevice() ? RECORDER_PLACEMENT.touch : RECORDER_PLACEMENT.mouse
        )}
      >
        <PersonaAvatar />
        <div class="flex max-w-72 min-w-52 flex-1 flex-col">
          <span class="flex items-center gap-1.5 text-[13px] font-medium">
            <span class="truncate">
              {t('demo.fintaroRecorderLabel', { name: persona().name })}
            </span>
            <span
              data-demo-ai-label
              class="shrink-0 rounded-full bg-hover px-1.5 py-px text-[11px] font-medium text-ink-muted"
            >
              {t('demo.fintaroAiLabel')}
            </span>
          </span>
          {/* Until the first step is seen the agent says what it is waiting for. */}
          <span class="text-xs leading-4 text-ink-muted" aria-live="polite">
            <Show
              when={training.state.stepCount > 0}
              fallback={phrase('learning')}
            >
              {t('demo.fintaroRecorderSteps', {
                count: training.state.stepCount,
              })}
            </Show>
          </span>
        </div>
        <div class="flex items-center gap-1">
          <Button variant="primary" size="sm" onClick={finish}>
            <CheckIcon class="size-3.5 shrink-0" />
            {t('demo.fintaroRecorderDone')}
          </Button>
          <Button variant="ghost" size="sm" onClick={training.cancel}>
            <XIcon class="size-3.5 shrink-0" />
            {t('demo.fintaroRecorderCancel')}
          </Button>
        </div>
      </div>
    </Show>
  );
}
