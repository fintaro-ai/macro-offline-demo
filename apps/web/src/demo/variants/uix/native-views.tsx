/**
 * UIX's own views: its UI over Macro's API (`createKitBackend`, the
 * endpoints the app calls, answered by the demo's handlers). A write here
 * reaches the live Macro frame over the variant bridge; a write there bumps
 * `revision`, and the view reads again, keeping what it showed meanwhile.
 *
 * Today: today's agenda and the open tasks; a task can be marked done.
 */
import { formatLocale, t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { buttonClasses } from '@ui/components/Button';
import {
  createEffect,
  createSignal,
  For,
  Match,
  on,
  Show,
  Switch,
} from 'solid-js';
import type {
  MacroAgendaItem,
  MacroBackend,
  MacroTask,
} from '../kit/data/macro-backend';

/** How many open tasks Today lists. */
export const TODAY_TASK_LIMIT = 12;

const DAY_MS = 86_400_000;

export type TodayData = { agenda: MacroAgendaItem[]; tasks: MacroTask[] };

type Load =
  | { status: 'loading' }
  | { status: 'ready'; value: TodayData }
  | { status: 'error' };

export type NativeViewProps = {
  id: string;
  backend: MacroBackend;
  /** Changes whenever Macro's data may have changed. */
  revision: () => number;
  /** Call after a write of this view, so every view reads again. */
  changed: () => void;
};

/** Today's agenda (from local midnight) and the first open tasks. */
export async function readToday(
  backend: MacroBackend,
  now: Date
): Promise<TodayData> {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = new Date(from.getTime() + DAY_MS);
  const [agenda, tasks] = await Promise.all([
    backend.listAgenda(from, to),
    backend.listTasks(),
  ]);
  return {
    agenda,
    tasks: tasks.filter((task) => !task.done).slice(0, TODAY_TASK_LIMIT),
  };
}

function TodayView(props: NativeViewProps) {
  const [load, setLoad] = createSignal<Load>({ status: 'loading' });
  let sequence = 0;
  const read = async () => {
    const mine = ++sequence;
    try {
      const value = await readToday(props.backend, new Date());
      if (mine === sequence) setLoad({ status: 'ready', value });
    } catch (error) {
      console.error('[demo] UIX Today read failed', error);
      if (mine === sequence) setLoad({ status: 'error' });
    }
  };
  // Macro's data is the outside system this view follows.
  createEffect(on(props.revision, () => fireAndForget(read(), 'uix.today')));

  // Tasks being marked done: their buttons wait, so a second press sends
  // nothing; a failed write reads the view again, which keeps the task.
  const [pending, setPending] = createSignal<readonly string[]>([]);
  const markDone = async (task: MacroTask) => {
    if (pending().includes(task.id)) return;
    setPending((ids) => [...ids, task.id]);
    try {
      await props.backend.setTaskDone(task.id, true);
      props.changed();
    } catch (error) {
      console.error('[demo] UIX could not mark a task done', error);
      await read();
    } finally {
      setPending((ids) => ids.filter((id) => id !== task.id));
    }
  };
  const time = (date: Date) =>
    new Intl.DateTimeFormat(formatLocale(), {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);

  return (
    <div class="ux-today">
      <h1 class="ux-view-title">{t('demoVariants.uixToday')}</h1>
      <Switch>
        <Match when={load().status === 'loading'}>
          <p class="ux-muted" role="status">
            {t('demoVariants.uixLoading', {
              name: t('demoVariants.uixToday'),
            })}
          </p>
        </Match>
        <Match when={load().status === 'error'}>
          <p class="ux-muted">{t('demoVariants.uixTodayError')}</p>
          <button
            type="button"
            class={buttonClasses({ variant: 'secondary', size: 'sm' })}
            onClick={() => fireAndForget(read(), 'uix.today')}
          >
            {t('demoVariants.uixRetry')}
          </button>
        </Match>
        <Match
          when={(() => {
            const current = load();
            return current.status === 'ready' ? current.value : undefined;
          })()}
        >
          {(data) => (
            <>
              <h2 class="ux-group-label">{t('demoVariants.uixTodayAgenda')}</h2>
              <Show
                when={data().agenda.length > 0}
                fallback={
                  <p class="ux-muted">{t('demoVariants.uixTodayEmpty')}</p>
                }
              >
                <ul class="ux-list">
                  <For each={data().agenda}>
                    {(item) => (
                      <li class="ux-row">
                        <span class="ux-muted">
                          {item.allDay ? '—' : time(item.start)}
                        </span>
                        <span>{item.title}</span>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
              <h2 class="ux-group-label">{t('demoVariants.uixTodayTasks')}</h2>
              <ul class="ux-list">
                <For each={data().tasks}>
                  {(task) => (
                    <li class="ux-row">
                      <button
                        type="button"
                        class="ux-check"
                        disabled={pending().includes(task.id)}
                        aria-label={t('demoVariants.uixTaskDone', {
                          name: task.name,
                        })}
                        onClick={() =>
                          fireAndForget(markDone(task), 'uix.task_done')
                        }
                      />
                      <span>{task.name}</span>
                    </li>
                  )}
                </For>
              </ul>
            </>
          )}
        </Match>
      </Switch>
    </div>
  );
}

export function NativeView(props: NativeViewProps) {
  return (
    <Show when={props.id === 'uix-today'}>
      <TodayView {...props} />
    </Show>
  );
}
