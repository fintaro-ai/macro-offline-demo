/**
 * Zweiklang's own views, drawn on the page above the live frame: its UI over
 * Macro's API (`createKitBackend`, the endpoints the app calls, answered by
 * the demo's handlers). A write here reaches the live Macro frame over the
 * variant bridge; a write there bumps `revision`, and the view reads again,
 * keeping what it showed meanwhile.
 *
 * Today: today's agenda and the open tasks, with a task ticked off in place.
 * Notes preview: the latest notes and a quick way to start one.
 * Activity: what changed lately in tasks and notes.
 */
import { formatLocale, type TranslationKey, t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import {
  type Accessor,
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
  MacroNote,
  MacroTask,
} from '../kit/data/macro-backend';
import { ACTIVITY_VIEW, NOTES_VIEW, TODAY_VIEW } from './catalog';
import { Glyph } from './icons';

/** How many open tasks Today lists. */
export const TODAY_TASK_LIMIT = 12;
/** How many notes the preview lists. */
export const NOTES_LIMIT = 20;
/** How many rows Activity lists. */
export const ACTIVITY_LIMIT = 20;

const DAY_MS = 86_400_000;

export type TodayData = { agenda: MacroAgendaItem[]; tasks: MacroTask[] };

/** One row of Activity: what changed, to what, and when. */
export type ActivityItem = {
  id: string;
  kind: 'taskDone' | 'taskOpen' | 'note';
  name: string;
  at: string;
  /** The Macro module that shows it. */
  module: 'tasks' | 'documents';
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

/** Tasks and notes as one list, the most recently changed first. */
export function activityOf(
  tasks: readonly MacroTask[],
  notes: readonly MacroNote[]
): ActivityItem[] {
  const items: ActivityItem[] = [
    ...tasks.map(
      (task): ActivityItem => ({
        id: `task-${task.id}`,
        kind: task.done ? 'taskDone' : 'taskOpen',
        name: task.name,
        at: task.updatedAt,
        module: 'tasks',
      })
    ),
    ...notes.map(
      (note): ActivityItem => ({
        id: `note-${note.id}`,
        kind: 'note',
        name: note.name,
        at: note.updatedAt,
        module: 'documents',
      })
    ),
  ];
  return items
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, ACTIVITY_LIMIT);
}

const ACTIVITY_KEYS: Record<ActivityItem['kind'], TranslationKey> = {
  taskDone: 'demoVariants.zweiklangActivityTaskDone',
  taskOpen: 'demoVariants.zweiklangActivityTaskOpen',
  note: 'demoVariants.zweiklangActivityNote',
};

type Load<T> =
  | { status: 'loading' }
  | { status: 'ready'; value: T }
  | { status: 'error' };

/**
 * A read that runs again whenever Macro's data may have changed and keeps
 * the last answer on screen meanwhile; an older answer never overwrites a
 * newer one.
 */
function createRead<T>(
  read: () => Promise<T>,
  revision: Accessor<number>,
  span: string
) {
  const [load, setLoad] = createSignal<Load<T>>({ status: 'loading' });
  let sequence = 0;
  const run = async () => {
    const mine = ++sequence;
    try {
      const value = await read();
      if (mine === sequence) setLoad({ status: 'ready', value });
    } catch (error) {
      console.error(`[demo] Zweiklang ${span} read failed`, error);
      if (mine === sequence && load().status !== 'ready')
        setLoad({ status: 'error' });
    }
  };
  // Macro's data is the outside system this view follows.
  createEffect(on(revision, () => fireAndForget(run(), span)));
  return { load, retry: () => fireAndForget(run(), span) };
}

export type NativeViewProps = {
  id: string;
  backend: MacroBackend;
  /** Changes whenever Macro's data may have changed. */
  revision: Accessor<number>;
  /** Call after a write of this view, so every view reads again. */
  changed: () => void;
  /** Unread mail, as the frame reports it. */
  unreadMail: Accessor<number>;
  /** Opens a Macro module (and a route in it) as a tab of the pane. */
  open: (id: string, route?: string) => void;
};

function Skeleton(props: { name: string }) {
  return (
    <p class="zk-muted" role="status">
      {t('demoVariants.zweiklangLoading', { name: props.name })}
    </p>
  );
}

function Failed(props: { name: string; retry: () => void }) {
  return (
    <div class="zk-failed">
      <p class="zk-muted">
        {t('demoVariants.zweiklangViewError', { name: props.name })}
      </p>
      <button type="button" class="zk-button" onClick={() => props.retry()}>
        {t('demoVariants.zweiklangRetry')}
      </button>
    </div>
  );
}

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(formatLocale(), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function TodayView(props: NativeViewProps) {
  const { load, retry } = createRead(
    () => readToday(props.backend, new Date()),
    props.revision,
    'zweiklang.today'
  );
  const name = () => t('demoVariants.zweiklangToday');
  const markDone = async (task: MacroTask) => {
    await props.backend.setTaskDone(task.id, true);
    props.changed();
  };

  return (
    <div class="zk-today">
      <h1 class="zk-view-title">{name()}</h1>
      <p class="zk-muted">
        {t('demoVariants.zweiklangTodaySummary', { mail: props.unreadMail() })}
      </p>
      <Switch>
        <Match when={load().status === 'loading'}>
          <Skeleton name={name()} />
        </Match>
        <Match when={load().status === 'error'}>
          <Failed name={name()} retry={retry} />
        </Match>
        <Match
          when={(() => {
            const current = load();
            return current.status === 'ready' ? current.value : undefined;
          })()}
        >
          {(data) => (
            <>
              <h2 class="zk-group-label">
                {t('demoVariants.zweiklangTodayAgenda')}
              </h2>
              <Show
                when={data().agenda.length > 0}
                fallback={
                  <p class="zk-muted">
                    {t('demoVariants.zweiklangTodayEmpty')}
                  </p>
                }
              >
                <ul class="zk-list">
                  <For each={data().agenda}>
                    {(item) => (
                      <li class="zk-row">
                        <span class="zk-row-meta">
                          {item.allDay
                            ? t('demoVariants.zweiklangAllDay')
                            : formatTime(item.start)}
                        </span>
                        <span class="zk-row-text">{item.title}</span>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
              <h2 class="zk-group-label">
                {t('demoVariants.zweiklangTodayTasks')}
              </h2>
              <Show
                when={data().tasks.length > 0}
                fallback={
                  <p class="zk-muted">
                    {t('demoVariants.zweiklangTodayNoTasks')}
                  </p>
                }
              >
                <ul class="zk-list">
                  <For each={data().tasks}>
                    {(task) => (
                      <li class="zk-row">
                        <button
                          type="button"
                          class="zk-check"
                          aria-label={t('demoVariants.zweiklangTaskDone', {
                            name: task.name,
                          })}
                          onClick={() =>
                            fireAndForget(markDone(task), 'zweiklang.task_done')
                          }
                        />
                        <span class="zk-row-text">{task.name}</span>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </>
          )}
        </Match>
      </Switch>
    </div>
  );
}

function NotesView(props: NativeViewProps) {
  const { load, retry } = createRead(
    async () => (await props.backend.listNotes()).slice(0, NOTES_LIMIT),
    props.revision,
    'zweiklang.notes'
  );
  const name = () => t('demoVariants.zweiklangNotes');
  const [picked, setPicked] = createSignal<string>();
  const [title, setTitle] = createSignal('');
  const [busy, setBusy] = createSignal(false);

  const create = async () => {
    const text = title().trim();
    if (!text || busy()) return;
    setBusy(true);
    try {
      const id = await props.backend.createNote(text);
      setTitle('');
      setPicked(id);
      props.changed();
    } finally {
      setBusy(false);
    }
  };
  const notes = () => {
    const current = load();
    return current.status === 'ready' ? current.value : [];
  };
  /** The note on show: the one picked, else the newest. */
  const shown = () => {
    const list = notes();
    return list.find((note) => note.id === picked()) ?? list[0];
  };

  return (
    <div class="zk-notes">
      <h1 class="zk-view-title">{name()}</h1>
      <form
        class="zk-note-form"
        onSubmit={(event) => {
          event.preventDefault();
          fireAndForget(create(), 'zweiklang.note_create');
        }}
      >
        <input
          class="zk-input"
          type="text"
          value={title()}
          maxLength={120}
          aria-label={t('demoVariants.zweiklangNotesName')}
          placeholder={t('demoVariants.zweiklangNotesName')}
          onInput={(event) => setTitle(event.currentTarget.value)}
        />
        <button
          type="submit"
          class="zk-button zk-button-accent"
          disabled={title().trim().length === 0 || busy()}
        >
          {t('demoVariants.zweiklangNotesCreate')}
        </button>
      </form>
      <Switch>
        <Match when={load().status === 'loading'}>
          <Skeleton name={name()} />
        </Match>
        <Match when={load().status === 'error'}>
          <Failed name={name()} retry={retry} />
        </Match>
        <Match when={notes().length === 0}>
          <p class="zk-muted">{t('demoVariants.zweiklangNotesEmpty')}</p>
        </Match>
        <Match when={true}>
          <div class="zk-notes-split">
            <ul class="zk-list" aria-label={name()}>
              <For each={notes()}>
                {(note) => (
                  <li>
                    <button
                      type="button"
                      class="zk-row zk-row-button"
                      aria-pressed={shown()?.id === note.id}
                      onClick={() => setPicked(note.id)}
                    >
                      <Glyph name="notes" />
                      <span class="zk-row-text">{note.name}</span>
                    </button>
                  </li>
                )}
              </For>
            </ul>
            <Show
              when={shown()}
              fallback={
                <p class="zk-muted">{t('demoVariants.zweiklangNotesPick')}</p>
              }
            >
              {(note) => (
                <article class="zk-note-preview">
                  <h2 class="zk-note-title">{note().name}</h2>
                  <p class="zk-muted">
                    {t('demoVariants.zweiklangNotesUpdated', {
                      when: formatDay(note().updatedAt),
                    })}
                  </p>
                  <button
                    type="button"
                    class="zk-button"
                    onClick={() => props.open('documents', `/md/${note().id}`)}
                  >
                    {t('demoVariants.zweiklangNotesOpen')}
                  </button>
                </article>
              )}
            </Show>
          </div>
        </Match>
      </Switch>
    </div>
  );
}

function ActivityView(props: NativeViewProps) {
  const { load, retry } = createRead(
    async () => {
      const [tasks, notes] = await Promise.all([
        props.backend.listTasks(),
        props.backend.listNotes(),
      ]);
      return activityOf(tasks, notes);
    },
    props.revision,
    'zweiklang.activity'
  );
  const name = () => t('demoVariants.zweiklangActivity');
  const kindLabel = (kind: ActivityItem['kind']) => t(ACTIVITY_KEYS[kind]);

  return (
    <div class="zk-activity">
      <h1 class="zk-view-title">{name()}</h1>
      <Switch>
        <Match when={load().status === 'loading'}>
          <Skeleton name={name()} />
        </Match>
        <Match when={load().status === 'error'}>
          <Failed name={name()} retry={retry} />
        </Match>
        <Match
          when={(() => {
            const current = load();
            return current.status === 'ready' ? current.value : undefined;
          })()}
        >
          {(items) => (
            <Show
              when={items().length > 0}
              fallback={
                <p class="zk-muted">
                  {t('demoVariants.zweiklangActivityEmpty')}
                </p>
              }
            >
              <ol class="zk-list zk-timeline">
                <For each={items()}>
                  {(item) => (
                    <li>
                      <button
                        type="button"
                        class="zk-row zk-row-button"
                        onClick={() => props.open(item.module)}
                      >
                        <span class="zk-row-kind">{kindLabel(item.kind)}</span>
                        <span class="zk-row-text">{item.name}</span>
                        <span class="zk-row-meta">{formatDay(item.at)}</span>
                      </button>
                    </li>
                  )}
                </For>
              </ol>
            </Show>
          )}
        </Match>
      </Switch>
    </div>
  );
}

export function NativeView(props: NativeViewProps) {
  return (
    <Switch>
      <Match when={props.id === TODAY_VIEW}>
        <TodayView {...props} />
      </Match>
      <Match when={props.id === NOTES_VIEW}>
        <NotesView {...props} />
      </Match>
      <Match when={props.id === ACTIVITY_VIEW}>
        <ActivityView {...props} />
      </Match>
    </Switch>
  );
}
