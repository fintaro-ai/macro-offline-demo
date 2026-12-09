/**
 * The strip along the foot of the desk: what the pilot is doing and has
 * done, newest first, each task with the time it began. A finished task that
 * arranged windows can take that arrangement back (the frame's window undo)
 * and put it again. Earlier sessions' tasks follow as a plain log.
 */
import { formatLocale, t } from '@app/lib/i18n';
import { For, Show } from 'solid-js';
import { Glyph } from './icons';
import {
  canRedo,
  canUndo,
  type LogEntry,
  type PilotTask,
  progressOf,
} from './pilot';
import { planOf } from './pilot-plans';

export type TimelineProps = {
  /** The id the toolbar's activity switch points at. */
  id?: string;
  tasks: readonly PilotTask[];
  /** Finished tasks of earlier sessions. */
  earlier: readonly LogEntry[];
  onUndo: (id: number) => void;
  onRedo: (id: number) => void;
};

function clock(at: number): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(at));
}

function title(plan: string): string {
  const known = planOf(plan);
  return known ? t(known.titleKey) : '';
}

export function Timeline(props: TimelineProps) {
  return (
    <section
      id={props.id}
      class="lo-strip"
      aria-label={t('demoVariants.lotseTimeline')}
    >
      <h2 class="lo-strip-label">{t('demoVariants.lotseTimeline')}</h2>
      <Show
        when={props.tasks.length + props.earlier.length > 0}
        fallback={
          <p class="lo-muted lo-strip-empty">
            {t('demoVariants.lotseTimelineEmpty')}
          </p>
        }
      >
        <ol class="lo-events">
          <For each={props.tasks}>
            {(task) => (
              <li
                class="lo-event"
                data-status={task.status}
                data-undone={task.undone ? '' : undefined}
              >
                <span class="lo-event-dot" aria-hidden="true" />
                <span class="lo-event-title">{title(task.plan)}</span>
                <span class="lo-muted lo-event-time">
                  {task.status === 'queued'
                    ? t('demoVariants.lotseStatusQueued')
                    : clock(task.startedAt)}
                </span>
                <Show when={task.status === 'running'}>
                  <span class="lo-muted lo-event-time">
                    {t('demoVariants.lotseProgress', {
                      percent: Math.round(progressOf(task) * 100),
                    })}
                  </span>
                </Show>
                <Show when={canUndo(props.tasks, task)}>
                  <button
                    type="button"
                    class="lo-event-action"
                    data-kit-undo={task.id}
                    onClick={() => props.onUndo(task.id)}
                  >
                    <Glyph name="undo" />
                    <span>{t('demoVariants.lotseUndo')}</span>
                  </button>
                </Show>
                <Show when={canRedo(props.tasks, task)}>
                  <button
                    type="button"
                    class="lo-event-action"
                    data-kit-redo={task.id}
                    onClick={() => props.onRedo(task.id)}
                  >
                    <Glyph name="redo" />
                    <span>{t('demoVariants.lotseRedo')}</span>
                  </button>
                </Show>
              </li>
            )}
          </For>
          <For each={props.earlier}>
            {(entry) => (
              <li class="lo-event" data-status="done" data-earlier="">
                <span class="lo-event-dot" aria-hidden="true" />
                <span class="lo-event-title">{title(entry.plan)}</span>
                <span class="lo-muted lo-event-time">{clock(entry.at)}</span>
              </li>
            )}
          </For>
        </ol>
      </Show>
    </section>
  );
}
