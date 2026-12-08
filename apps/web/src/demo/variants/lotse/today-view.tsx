/**
 * Lotse's own view, the Today board: what the pilot sees of the day, drawn
 * by the page over Macro's API (`createKitBackend`, answered by the demo's
 * handlers). It reads again whenever `revision` moves (a write the live frame
 * made reaches the page over the variant bridge), keeping what it showed
 * meanwhile; ticking a task off here is a write the frame shows at once.
 */
import { formatLocale, t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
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
import type { PilotWorld } from './pilot-world';

/** How many open tasks the board lists. */
export const TODAY_TASK_LIMIT = 12;

const DAY_MS = 86_400_000;

export type TodayData = { agenda: MacroAgendaItem[]; tasks: MacroTask[] };

type Load =
  | { status: 'loading' }
  | { status: 'ready'; value: TodayData }
  | { status: 'error' };

export type TodayViewProps = {
  backend: MacroBackend;
  /** Changes whenever Macro's data may have changed. */
  revision: () => number;
  /** Call after a write of this view, so every reader reads again. */
  changed: () => void;
  /** The figures the pilot reports; the board shows them too. */
  world: () => PilotWorld;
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

export function TodayView(props: TodayViewProps) {
  const [load, setLoad] = createSignal<Load>({ status: 'loading' });
  let sequence = 0;
  const read = async () => {
    const mine = ++sequence;
    try {
      const value = await readToday(props.backend, new Date());
      if (mine === sequence) setLoad({ status: 'ready', value });
    } catch (error) {
      console.error('[demo] Lotse Today read failed', error);
      if (mine === sequence) setLoad({ status: 'error' });
    }
  };
  // Macro's data is the outside system this view follows.
  createEffect(on(props.revision, () => fireAndForget(read(), 'lotse.today')));

  const markDone = async (task: MacroTask) => {
    await props.backend.setTaskDone(task.id, true);
    props.changed();
  };
  const time = (date: Date) =>
    new Intl.DateTimeFormat(formatLocale(), {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);

  return (
    <div class="lo-today">
      <h1 class="lo-view-title">{t('demoVariants.lotseToday')}</h1>
      <dl class="lo-figures">
        <div class="lo-figure">
          <dt>{t('demoVariants.lotseFigureEvents')}</dt>
          <dd>{props.world().eventsToday}</dd>
        </div>
        <div class="lo-figure">
          <dt>{t('demoVariants.lotseFigureTasks')}</dt>
          <dd>{props.world().openTasks}</dd>
        </div>
        <div class="lo-figure">
          <dt>{t('demoVariants.lotseFigureMail')}</dt>
          <dd>{props.world().unreadMail}</dd>
        </div>
      </dl>
      <Switch>
        <Match when={load().status === 'loading'}>
          <p class="lo-muted" role="status">
            {t('demoVariants.lotseLoading', {
              name: t('demoVariants.lotseToday'),
            })}
          </p>
        </Match>
        <Match when={load().status === 'error'}>
          <p class="lo-muted">{t('demoVariants.lotseTodayError')}</p>
          <button
            type="button"
            class="lo-command lo-retry"
            onClick={() => fireAndForget(read(), 'lotse.today')}
          >
            {t('demoVariants.lotseRetry')}
          </button>
        </Match>
        <Match
          when={(() => {
            const current = load();
            return current.status === 'ready' ? current.value : undefined;
          })()}
        >
          {(data) => (
            <div class="lo-board">
              <section class="lo-board-col">
                <h2 class="lo-group-label">
                  {t('demoVariants.lotseTodayAgenda')}
                </h2>
                <Show
                  when={data().agenda.length > 0}
                  fallback={
                    <p class="lo-muted">{t('demoVariants.lotseTodayEmpty')}</p>
                  }
                >
                  <ul class="lo-list">
                    <For each={data().agenda}>
                      {(item) => (
                        <li class="lo-row">
                          <span class="lo-muted lo-row-time">
                            {item.allDay ? '—' : time(item.start)}
                          </span>
                          <span>{item.title}</span>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </section>
              <section class="lo-board-col">
                <h2 class="lo-group-label">
                  {t('demoVariants.lotseTodayTasks')}
                </h2>
                <ul class="lo-list">
                  <For each={data().tasks}>
                    {(task) => (
                      <li class="lo-row">
                        <button
                          type="button"
                          class="lo-check"
                          aria-label={t('demoVariants.lotseTaskDone', {
                            name: task.name,
                          })}
                          onClick={() =>
                            fireAndForget(markDone(task), 'lotse.task_done')
                          }
                        />
                        <span>{task.name}</span>
                      </li>
                    )}
                  </For>
                </ul>
              </section>
            </div>
          )}
        </Match>
      </Switch>
    </div>
  );
}
