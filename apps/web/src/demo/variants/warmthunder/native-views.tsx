/**
 * The kit's own views: Macro as the backend. They draw their own UI and read
 * and write Macro data only through Macro's API (`../kit/data/macro-backend.ts`),
 * the same endpoints the app uses. A write here reaches the live Macro
 * windows over the variant bridge; a write there bumps `revision` (the
 * bridge's `onApplied`), and these views read again.
 */
import { formatLocale, t } from '@app/lib/i18n';
import {
  createEffect,
  createSignal,
  For,
  type JSX,
  Match,
  on,
  Show,
  Switch,
} from 'solid-js';
import { createStore } from 'solid-js/store';
import type {
  MacroAgendaItem,
  MacroBackend,
  MacroNote,
  MacroTask,
} from '../kit/data/macro-backend';
import type { WtNativeView } from './catalog';
import { ConfigView, type ConfigViewProps } from './config-view';
import { Icon } from './icons';
import './native-views.css';

export type NativeViewProps = {
  view: WtNativeView;
  backend: MacroBackend;
  /** Changes whenever Macro's data may have changed. */
  revision: () => number;
  /** Call after a write of this view, so every native view reads again. */
  changed: () => void;
  notify: (text: string) => void;
  /** The configurator's state; only the tabs layout supplies it. */
  config?: ConfigViewProps;
};

type Load<T> =
  | { status: 'loading'; value?: T }
  | { status: 'ready'; value: T }
  | { status: 'error'; value?: T };

/**
 * Reads `load()` now and whenever `revision` changes, keeping the last value
 * on screen while it reads again. An answer that a newer read overtook is
 * dropped.
 */
function createMacroRead<T>(
  load: () => Promise<T>,
  revision: () => number
): [() => Load<T>, () => void] {
  const [state, setState] = createStore<{ load: Load<T> }>({
    load: { status: 'loading' },
  });
  let sequence = 0;
  const read = async () => {
    const mine = ++sequence;
    setState('load', (current) => ({ ...current, status: 'loading' }));
    try {
      const value = await load();
      if (mine === sequence) setState('load', { status: 'ready', value });
    } catch (error) {
      console.error('[demo] Warmthunder read failed', error);
      if (mine === sequence)
        setState('load', (current) => ({ ...current, status: 'error' }));
    }
  };
  const retry = () => {
    read().catch(() => undefined);
  };
  // Reading from Macro is the outside system this effect follows.
  createEffect(on(revision, retry));
  return [() => state.load, retry];
}

function Head(props: { title: string; children?: JSX.Element }) {
  return (
    <div class="wt-native-head">
      <h3>{props.title}</h3>
      {props.children}
      <small>
        <Icon name="shield" />
        {t('demoVariants.wtViaApi')}
      </small>
    </div>
  );
}

function Pending(props: { load: Load<unknown>; retry: () => void }) {
  return (
    <Switch>
      <Match when={props.load.status === 'error'}>
        <div class="wt-native-state" role="alert">
          <span>{t('demoVariants.wtLoadError')}</span>
          <button type="button" class="wt-button" onClick={props.retry}>
            {t('demoVariants.wtRetry')}
          </button>
        </div>
      </Match>
      <Match when={true}>
        <div aria-label={t('demoVariants.wtLoading')} role="status">
          <div class="wt-skeleton" />
        </div>
      </Match>
    </Switch>
  );
}

function TaskBoard(props: NativeViewProps) {
  const [tasks, retry] = createMacroRead(
    () => props.backend.listTasks(),
    props.revision
  );
  /** What was just clicked, shown before Macro has answered. */
  const [pending, setPending] = createSignal<Record<string, boolean>>({});
  const doneOf = (task: MacroTask) => pending()[task.id] ?? task.done;
  const list = () => tasks().value ?? [];
  const open = () => list().filter((task) => !doneOf(task));
  const done = () => list().filter((task) => doneOf(task));

  const toggle = async (task: MacroTask) => {
    const next = !doneOf(task);
    setPending((current) => ({ ...current, [task.id]: next }));
    try {
      await props.backend.setTaskDone(task.id, next);
      props.changed();
    } catch (error) {
      console.error('[demo] Warmthunder task write failed', error);
      props.notify(t('demoVariants.wtWriteFailed'));
    } finally {
      setPending(({ [task.id]: _dropped, ...rest }) => rest);
    }
  };

  const column = (title: string, items: () => MacroTask[]) => (
    <section class="wt-column" aria-label={title}>
      <h4>
        <span>{title}</span>
        <span>{items().length}</span>
      </h4>
      <For
        each={items().slice(0, 40)}
        fallback={
          <span class="wt-native-state">{t('demoVariants.wtBoardEmpty')}</span>
        }
      >
        {(task) => (
          <button
            type="button"
            class="wt-task"
            data-done={doneOf(task) ? '' : undefined}
            data-wt-task={task.id}
            aria-label={
              doneOf(task)
                ? t('demoVariants.wtBoardReopen', { name: task.name })
                : t('demoVariants.wtBoardMarkDone', { name: task.name })
            }
            aria-pressed={doneOf(task)}
            onClick={() => {
              toggle(task).catch(() => undefined);
            }}
          >
            <i class="wt-check">
              <Show when={doneOf(task)}>
                <Icon name="check" />
              </Show>
            </i>
            <span>{task.name}</span>
          </button>
        )}
      </For>
    </section>
  );

  return (
    <div class="wt-native" data-wt-native="board">
      <Head title={t('demoVariants.wtWindowBoard')} />
      <Show
        when={tasks().value}
        fallback={<Pending load={tasks()} retry={retry} />}
      >
        <div class="wt-board">
          {column(t('demoVariants.wtBoardOpen'), open)}
          {column(t('demoVariants.wtBoardDone'), done)}
        </div>
      </Show>
    </div>
  );
}

function Notes(props: NativeViewProps) {
  const [notes, retry] = createMacroRead(
    () => props.backend.listNotes(),
    props.revision
  );
  const [draft, setDraft] = createStore({ title: '', body: '', saving: false });

  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    const name = draft.title.trim() || t('demoVariants.wtNotesUntitled');
    setDraft('saving', true);
    try {
      await props.backend.createNote(name, draft.body);
      setDraft({ title: '', body: '' });
      props.notify(t('demoVariants.wtNotesCreated'));
      props.changed();
    } catch (error) {
      console.error('[demo] Warmthunder note write failed', error);
      props.notify(t('demoVariants.wtWriteFailed'));
    } finally {
      setDraft('saving', false);
    }
  };

  return (
    <div class="wt-native" data-wt-native="notes">
      <Head title={t('demoVariants.wtWindowNotes')} />
      <form
        class="wt-note-form"
        aria-label={t('demoVariants.wtNotesNew')}
        onSubmit={(event) => {
          save(event).catch(() => undefined);
        }}
      >
        <input
          name="title"
          aria-label={t('demoVariants.wtNotesTitle')}
          placeholder={t('demoVariants.wtNotesTitle')}
          value={draft.title}
          onInput={(event) => setDraft('title', event.currentTarget.value)}
        />
        <textarea
          name="body"
          rows={3}
          aria-label={t('demoVariants.wtNotesBody')}
          placeholder={t('demoVariants.wtNotesBody')}
          value={draft.body}
          onInput={(event) => setDraft('body', event.currentTarget.value)}
        />
        <button
          type="submit"
          class="wt-button wt-primary"
          disabled={draft.saving}
        >
          <Icon name="check" />
          {t('demoVariants.wtNotesCreate')}
        </button>
      </form>
      <Show
        when={notes().value}
        fallback={<Pending load={notes()} retry={retry} />}
      >
        {(list) => (
          <ul class="wt-list">
            <For
              each={list().slice(0, 30)}
              fallback={<li>{t('demoVariants.wtNotesEmpty')}</li>}
            >
              {(note: MacroNote) => (
                <li data-wt-note={note.id}>
                  <Icon name="note" />
                  <span>{note.name}</span>
                </li>
              )}
            </For>
          </ul>
        )}
      </Show>
    </div>
  );
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function groupByDay(
  items: readonly MacroAgendaItem[]
): { day: Date; items: MacroAgendaItem[] }[] {
  const groups: { day: Date; items: MacroAgendaItem[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && dayKey(last.day) === dayKey(item.start)) last.items.push(item);
    else groups.push({ day: item.start, items: [item] });
  }
  return groups;
}

function Agenda(props: NativeViewProps) {
  const [agenda, retry] = createMacroRead(() => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    return props.backend.listAgenda(from, new Date(from.getTime() + WEEK_MS));
  }, props.revision);
  const dayLabel = (day: Date) =>
    dayKey(day) === dayKey(new Date())
      ? t('demoVariants.wtAgendaToday')
      : new Intl.DateTimeFormat(formatLocale(), {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }).format(day);
  const time = (item: MacroAgendaItem) =>
    item.allDay
      ? t('demoVariants.wtAgendaAllDay')
      : new Intl.DateTimeFormat(formatLocale(), {
          hour: '2-digit',
          minute: '2-digit',
        }).format(item.start);

  return (
    <div class="wt-native" data-wt-native="agenda">
      <Head title={t('demoVariants.wtWindowAgenda')} />
      <Show
        when={agenda().value}
        fallback={<Pending load={agenda()} retry={retry} />}
      >
        {(items) => (
          <For
            each={groupByDay(items())}
            fallback={
              <span class="wt-native-state">
                {t('demoVariants.wtAgendaEmpty')}
              </span>
            }
          >
            {(group) => (
              <section>
                <div class="wt-day">{dayLabel(group.day)}</div>
                <ul class="wt-list">
                  <For each={group.items}>
                    {(item) => (
                      <li>
                        <time datetime={item.start.toISOString()}>
                          {time(item)}
                        </time>
                        <span>{item.title}</span>
                      </li>
                    )}
                  </For>
                </ul>
              </section>
            )}
          </For>
        )}
      </Show>
    </div>
  );
}

export function NativeView(props: NativeViewProps) {
  return (
    <Switch>
      <Match when={props.view === 'board'}>
        <TaskBoard {...props} />
      </Match>
      <Match when={props.view === 'notes'}>
        <Notes {...props} />
      </Match>
      <Match when={props.view === 'agenda'}>
        <Agenda {...props} />
      </Match>
      <Match when={props.view === 'config' && props.config}>
        {(config) => <ConfigView {...config()} />}
      </Match>
    </Switch>
  );
}
