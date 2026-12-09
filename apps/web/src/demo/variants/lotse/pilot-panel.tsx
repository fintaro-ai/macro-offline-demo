/**
 * The pilot panel: the house AI beside the work. It names the AI as an AI
 * (`assistantLabel`), says what it is doing, lists its tasks with each step
 * queued, running or done, takes a new task by suggestion or by prompt, and
 * holds the switch that takes the desk over from it. Scripted over the demo
 * world: nothing here calls a model or the network.
 */
import { t } from '@app/lib/i18n';
import { createSignal, For, Show } from 'solid-js';
import type { AgentPersona } from '../../agent/persona/persona';
import { assistantLabel, PersonaAvatar } from '../kit/assistant';
import { Glyph } from './icons';
import { type PilotTask, progressOf, runningTask } from './pilot';
import { PLANS, type Plan, planOf } from './pilot-plans';

export type PilotPanelProps = {
  persona: AgentPersona;
  tasks: readonly PilotTask[];
  watching: boolean;
  /** On a phone the panel is a sheet over the frame. */
  phone: boolean;
  onWatching: (watching: boolean) => void;
  onPlan: (plan: Plan) => void;
  /** A typed task; true when the pilot knows it. */
  onPrompt: (text: string) => boolean;
  onClose: () => void;
};

function StepMark(props: { status: 'queued' | 'running' | 'done' }) {
  return (
    <span class="lo-step-mark" data-status={props.status} aria-hidden="true">
      <Show when={props.status === 'done'}>
        <Glyph name="check" />
      </Show>
    </span>
  );
}

function statusText(status: 'queued' | 'running' | 'done'): string {
  if (status === 'running') return t('demoVariants.lotseStatusRunning');
  if (status === 'done') return t('demoVariants.lotseStatusDone');
  return t('demoVariants.lotseStatusQueued');
}

function TaskCard(props: { task: PilotTask }) {
  const plan = () => planOf(props.task.plan);
  return (
    <li
      class="lo-task"
      data-kit-task={props.task.plan}
      data-status={props.task.status}
    >
      <div class="lo-task-head">
        <span class="lo-task-title">
          {plan() ? t(plan()?.titleKey ?? 'demoVariants.lotsePlanWeek') : ''}
        </span>
        <span class="lo-task-state">{statusText(props.task.status)}</span>
      </div>
      <div class="lo-bar" aria-hidden="true">
        <span style={{ width: `${progressOf(props.task) * 100}%` }} />
      </div>
      <ol class="lo-steps">
        <For each={props.task.steps}>
          {(step, index) => {
            const def = () => plan()?.steps[index()];
            return (
              <li class="lo-step" data-status={step.status}>
                <StepMark status={step.status} />
                <span class="lo-step-text">
                  <Show when={def()}>
                    {(each) => (
                      <Show
                        when={step.status === 'done'}
                        fallback={t(each().workingKey)}
                      >
                        {t(each().resultKey, { count: step.count })}
                      </Show>
                    )}
                  </Show>
                </span>
                <span class="lo-sr">{statusText(step.status)}</span>
              </li>
            );
          }}
        </For>
      </ol>
    </li>
  );
}

export function PilotPanel(props: PilotPanelProps) {
  const [text, setText] = createSignal('');
  const [unknown, setUnknown] = createSignal(false);
  const name = () => props.persona.name;
  const running = () => runningTask(props.tasks);
  const line = () => {
    const task = running();
    if (!task) return t('demoVariants.lotseIdle', { name: name() });
    const title = t(
      planOf(task.plan)?.titleKey ?? 'demoVariants.lotsePlanWeek'
    );
    if (!props.watching)
      return t('demoVariants.lotseTakenOver', { name: name(), task: title });
    return t('demoVariants.lotseDoing', { name: name(), task: title });
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const value = text().trim();
    if (!value) return;
    const known = props.onPrompt(value);
    setUnknown(!known);
    if (known) setText('');
  };

  return (
    <aside
      class="lo-panel"
      data-kit-pilot=""
      data-watching={props.watching ? '' : undefined}
      aria-label={t('demoVariants.lotsePanel')}
    >
      <header class="lo-panel-head">
        <PersonaAvatar
          persona={props.persona}
          class="lo-avatar"
          svgClass="lo-avatar-svg"
        />
        <div class="lo-panel-who">
          <span class="lo-panel-name">{assistantLabel(props.persona)}</span>
          <span class="lo-muted">{t('demoVariants.lotsePilotRole')}</span>
        </div>
        <button
          type="button"
          class="lo-icon-button"
          aria-label={t('demoVariants.lotsePanelClose')}
          onClick={() => props.onClose()}
        >
          <Glyph name="close" />
        </button>
      </header>

      <div class="lo-mode">
        <p class="lo-mode-line" role="status" aria-live="polite">
          {line()}
        </p>
        <button
          type="button"
          class="lo-take"
          data-taken={!props.watching ? '' : undefined}
          onClick={() => props.onWatching(!props.watching)}
        >
          <Glyph name={props.watching ? 'hand' : 'eye'} />
          <span>
            {props.watching
              ? t('demoVariants.lotseTakeOver')
              : t('demoVariants.lotseHandBack')}
          </span>
        </button>
      </div>

      <h2 class="lo-panel-label">{t('demoVariants.lotseTasks')}</h2>
      <div class="lo-panel-scroll">
        <Show
          when={props.tasks.length > 0}
          fallback={
            <p class="lo-muted lo-empty">
              {t('demoVariants.lotseNoTasks', { name: name() })}
            </p>
          }
        >
          <ul class="lo-tasks">
            <For each={props.tasks}>{(task) => <TaskCard task={task} />}</For>
          </ul>
        </Show>
      </div>

      <div class="lo-compose">
        <div
          class="lo-chips"
          role="group"
          aria-label={t('demoVariants.lotseSuggest')}
        >
          <For each={PLANS}>
            {(plan) => (
              <button
                type="button"
                class="lo-chip"
                data-kit-plan={plan.id}
                onClick={() => {
                  setUnknown(false);
                  props.onPlan(plan);
                }}
              >
                {t(plan.titleKey)}
              </button>
            )}
          </For>
        </div>
        <Show when={unknown()}>
          <p class="lo-muted lo-unknown" role="status">
            {t('demoVariants.lotseUnknown', { name: name() })}
          </p>
        </Show>
        <form class="lo-prompt" onSubmit={submit}>
          <input
            class="lo-input"
            type="text"
            value={text()}
            placeholder={t('demoVariants.lotsePromptPlaceholder', {
              name: name(),
            })}
            aria-label={t('demoVariants.lotsePromptLabel', { name: name() })}
            autocomplete="off"
            onInput={(event) => setText(event.currentTarget.value)}
          />
          <button
            type="submit"
            class="lo-send"
            aria-label={t('demoVariants.lotseSend')}
            disabled={text().trim() === ''}
          >
            <Glyph name="send" />
          </button>
        </form>
      </div>
    </aside>
  );
}
