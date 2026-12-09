/**
 * Fensterbank's taskbar along the foot of the desk: the start button, the
 * pinned modules (launcher entries), one button per open window (the one in
 * front marked; a press on it minimizes), then the tray (notifications,
 * quick settings, the clock) and the show-desktop strip at the far right.
 * On a phone the same place holds a bottom bar: four modules, Search and
 * Start (which opens the start sheet).
 */
import { formatLocale, t } from '@app/lib/i18n';
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import type { VariantNavMessage } from '../frame-messages';
import { DemoEntry } from '../kit/demo-entry';
import {
  type KitModuleGroup,
  moduleMeta,
  numberOf,
  type WindowMark,
} from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';
import { Glyph } from './icons';
import { LaunchButton } from './launcher';
import type { TaskItem } from './taskbar-model';

export type TrayPanel = 'quick' | 'notify';

type TaskbarProps = {
  groups: KitModuleGroup[];
  pinned: string[];
  /** The entry in front. */
  current: string | undefined;
  nav: VariantNavMessage | undefined;
  marks: Record<string, WindowMark>;
  tasks: TaskItem[];
  /** "Show desktop" has every window put away. */
  desktop: boolean;
  startOpen: boolean;
  tray: TrayPanel | undefined;
  /** The tray's unread total. */
  unread: number;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
  onStart: () => void;
  onTask: (item: TaskItem, button: HTMLElement) => void;
  onTray: (panel: TrayPanel) => void;
  onShowDesktop: () => void;
};

/** The clock re-reads the time this often. */
const CLOCK_TICK_MS = 15_000;

function Clock() {
  const [now, setNow] = createSignal(new Date());
  onMount(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    onCleanup(() => clearInterval(timer));
  });
  const time = () =>
    new Intl.DateTimeFormat(formatLocale(), {
      hour: '2-digit',
      minute: '2-digit',
    }).format(now());
  const date = () =>
    new Intl.DateTimeFormat(formatLocale(), {
      day: 'numeric',
      month: 'short',
    }).format(now());
  return (
    <time
      class="fb-clock"
      datetime={now().toISOString()}
      aria-label={t('demoVariants.fensterbankClock')}
    >
      <span class="fb-clock-time">{time()}</span>
      <span class="fb-clock-date">{date()}</span>
    </time>
  );
}

function TaskButton(props: {
  item: TaskItem;
  onTask: (item: TaskItem, button: HTMLElement) => void;
}) {
  const label = () =>
    props.item.title ||
    (props.item.id ? moduleMeta(props.item.id).label() : '');
  return (
    <button
      type="button"
      class="fb-task"
      data-fb-task={props.item.pane}
      data-state={props.item.state}
      aria-pressed={props.item.state === 'front'}
      aria-label={
        props.item.state === 'front'
          ? t('demoVariants.fensterbankTaskMinimize', { title: label() })
          : t('demoVariants.fensterbankTaskShow', { title: label() })
      }
      onClick={(event) => props.onTask(props.item, event.currentTarget)}
    >
      <Show when={props.item.id}>
        {(id) => (
          <span class="fb-entry-icon" aria-hidden="true">
            <MacroIcon id={id()} class="fb-glyph" />
          </span>
        )}
      </Show>
      <span class="fb-task-label">{label()}</span>
    </button>
  );
}

export function Taskbar(props: TaskbarProps) {
  return (
    <nav class="fb-taskbar" aria-label={t('demoVariants.fensterbankTaskbar')}>
      <button
        type="button"
        class="fb-start"
        data-fb-start
        aria-haspopup="dialog"
        aria-expanded={props.startOpen}
        aria-controls="fb-start-menu"
        aria-keyshortcuts="Alt+S"
        onClick={() => props.onStart()}
      >
        <Glyph name="start" />
        <span class="fb-start-label">{t('demoVariants.fensterbankStart')}</span>
      </button>
      <div
        class="fb-pinned"
        role="group"
        aria-label={t('demoVariants.fensterbankLauncher')}
      >
        <For each={props.pinned}>
          {(id) => (
            <LaunchButton
              id={id}
              look="pinned"
              number={numberOf(id, props.groups)}
              current={props.current === id}
              count={props.nav?.unread[id]?.count}
              mark={props.marks[id]}
              onOpen={props.onOpen}
              onPreload={props.onPreload}
            />
          )}
        </For>
      </div>
      <div
        class="fb-tasks"
        role="group"
        aria-label={t('demoVariants.fensterbankWindows')}
      >
        <For each={props.tasks}>
          {(item) => <TaskButton item={item} onTask={props.onTask} />}
        </For>
      </div>
      <div
        class="fb-tray"
        role="group"
        aria-label={t('demoVariants.fensterbankTray')}
      >
        <button
          type="button"
          class="fb-tray-button"
          data-fb-tray="notify"
          aria-haspopup="dialog"
          aria-expanded={props.tray === 'notify'}
          aria-label={t('demoVariants.fensterbankNotifications')}
          onClick={() => props.onTray('notify')}
        >
          <Glyph name="bell" />
          <Show when={props.unread > 0}>
            <span class="fb-badge" aria-hidden="true">
              {props.unread > 99 ? '99+' : props.unread}
            </span>
          </Show>
        </button>
        <button
          type="button"
          class="fb-tray-button"
          data-fb-tray="quick"
          aria-haspopup="dialog"
          aria-expanded={props.tray === 'quick'}
          aria-label={t('demoVariants.fensterbankQuickSettings')}
          onClick={() => props.onTray('quick')}
        >
          <Glyph name="sliders" />
        </button>
        <DemoEntry class="fb-tray-button fb-demo" />
        <Clock />
      </div>
      <button
        type="button"
        class="fb-show-desktop"
        data-fb-show-desktop
        aria-pressed={props.desktop}
        aria-label={
          props.desktop
            ? t('demoVariants.fensterbankRestoreWindows')
            : t('demoVariants.fensterbankShowDesktop')
        }
        onClick={() => props.onShowDesktop()}
      />
    </nav>
  );
}

type PhoneBarProps = {
  groups: KitModuleGroup[];
  ids: string[];
  current: string | undefined;
  nav: VariantNavMessage | undefined;
  startOpen: boolean;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
  onSearch: () => void;
  onStart: () => void;
};

/** A phone's bottom bar: the first modules, Search and Start. */
export function PhoneBar(props: PhoneBarProps) {
  return (
    <nav
      class="fb-taskbar"
      data-phone=""
      aria-label={t('demoVariants.fensterbankTaskbar')}
    >
      <For each={props.ids}>
        {(id) => (
          <LaunchButton
            id={id}
            look="phone"
            number={numberOf(id, props.groups)}
            current={props.current === id}
            count={props.nav?.unread[id]?.count}
            onOpen={props.onOpen}
            onPreload={props.onPreload}
          />
        )}
      </For>
      <button
        type="button"
        class="fb-phone-button"
        aria-label={t('demoVariants.fensterbankSearch')}
        onClick={() => props.onSearch()}
      >
        <Glyph name="search" />
      </button>
      <DemoEntry compact class="fb-phone-button fb-demo" />
      <button
        type="button"
        class="fb-phone-button fb-start"
        data-fb-start
        aria-haspopup="dialog"
        aria-expanded={props.startOpen}
        aria-controls="fb-start-menu"
        aria-label={t('demoVariants.fensterbankStart')}
        onClick={() => props.onStart()}
      >
        <Glyph name="start" />
      </button>
    </nav>
  );
}
