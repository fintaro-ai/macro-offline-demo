import { t } from '@app/lib/i18n';
import { UserIcon } from '@core/component/UserIcon';
import { fireAndForget } from '@core/util/fireAndForget';
import ChatIcon from '@icon/system/regular/chat.svg';
import ClipboardTextIcon from '@icon/system/regular/clipboard-text.svg';
import PaperPlaneTiltIcon from '@icon/system/regular/paper-plane-tilt.svg';
import XIcon from '@icon/system/regular/x.svg';
import { queryReadyGate } from '@queries/gate';
import { useQuery } from '@tanstack/solid-query';
import {
  createEffect,
  createSignal,
  For,
  type JSX,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { match } from 'ts-pattern';
import { Kugel } from '../../components/kugel';
import { initials } from '../../core/nav';
import type {
  AgentKurz,
  Anwesenheit,
  Kollege,
  TeamDaten,
} from '../../core/shell-types';
import { inselMelden } from '../../primitives/insel-bus';
import { teamTask, workspaceTeamOptions } from '../../queries/shell/shell';

const DOT: Record<Anwesenheit, string> = {
  da: '#30a46c',
  besprechung: '#e8890c',
  fokus: '#7c5cff',
  weg: '#a1a1aa',
};

function presence(k: Kollege) {
  return (
    k.statusText ??
    match(k.status)
      .with('da', () => t('workspaceShell.presenceHere'))
      .with('besprechung', () => t('workspaceShell.presenceMeeting'))
      .with('fokus', () => t('workspaceShell.presenceFocus'))
      .with('weg', () => t('workspaceShell.presenceAway'))
      .exhaustive(() => '')
  );
}

/** A colleague's face: their Macro picture (or photo, or initials) and a presence dot. */
export function Face(props: { k: Kollege; size?: number }) {
  const size = () => props.size ?? 40;
  return (
    <span
      class="relative inline-flex shrink-0"
      style={{ width: `${size()}px`, height: `${size()}px` }}
    >
      <Switch
        fallback={
          <span
            class="grid h-full w-full place-items-center rounded-full font-semibold text-[#fff] ring-2 ring-ws-card-solid"
            style={{
              background: props.k.farbe,
              'font-size': `${size() * 0.36}px`,
            }}
          >
            {initials(props.k.name)}
          </span>
        }
      >
        <Match when={props.k.userId}>
          {(id) => (
            <span class="block h-full w-full overflow-hidden rounded-full shadow-[0_2px_8px_rgba(31,38,60,.18)] ring-2 ring-ws-card-solid">
              <UserIcon
                id={id()}
                size="fill"
                name={props.k.name}
                suppressClick
                showTooltip={false}
              />
            </span>
          )}
        </Match>
        <Match when={props.k.foto}>
          {(src) => (
            <img
              src={src()}
              alt=""
              class="h-full w-full rounded-full object-cover shadow-[0_2px_8px_rgba(31,38,60,.18)] ring-2 ring-ws-card-solid"
            />
          )}
        </Match>
      </Switch>
      <span
        class="absolute -right-0.5 -bottom-0.5 rounded-full ring-2 ring-ws-card-solid"
        style={{
          width: `${size() * 0.3}px`,
          height: `${size() * 0.3}px`,
          background: DOT[props.k.status],
        }}
        aria-hidden="true"
      />
    </span>
  );
}

function markOverflow(el: HTMLElement) {
  el.dataset.mehr =
    el.scrollLeft + el.clientWidth < el.scrollWidth - 2 ? '1' : '';
}

/**
 * Next to the island the strip is one row of whole faces: what does not fit
 * wraps into a second row that is clipped away, and a "+N" chip lists those
 * colleagues. Returns their ids. The chip's room is reserved first
 * (`data-plus`) so no face is cut in half.
 */
function fitFaces(strip: HTMLElement): string[] {
  const faces = [...strip.querySelectorAll<HTMLElement>('[data-kollege]')];
  const find = () => {
    const top = faces[0]?.offsetTop ?? 0;
    return faces.filter((face) => face.offsetTop > top + 4);
  };
  delete strip.dataset.plus;
  for (const face of faces) face.removeAttribute('data-ausgeblendet');
  let out = find();
  if (out.length > 0) {
    strip.dataset.plus = '';
    out = find();
  }
  for (const face of out) face.setAttribute('data-ausgeblendet', '');
  return out.map((face) => face.dataset.kollege ?? '');
}

/**
 * The own team: always in the workplace, on every screen. With the island
 * (from tablets on) three columns of equal sides, so the island stands exactly
 * in the bar's middle; the digital team lives in the island then.
 */
export function TeamLeiste(props: {
  right?: JSX.Element;
  switcher?: JSX.Element;
  insel?: JSX.Element;
  /** Whether `insel` is given: read from here, as reading `insel` builds the island again. */
  withIsland: boolean;
  touch: boolean;
  onOpen: (page: string) => void;
}) {
  const query = useQuery(() => workspaceTeamOptions());
  const team = () => (queryReadyGate(query) ? query.data : undefined);
  const [open, setOpen] = createSignal<string | null>(null);
  const [clipped, setClipped] = createSignal<string[]>([]);
  const [listOpen, setListOpen] = createSignal(false);
  // Beside the island the team's name gives way when it would cost faces
  const [titleFits, setTitleFits] = createSignal(true);
  let box: HTMLDivElement | undefined;
  let strip: HTMLDivElement | undefined;
  const withIsland = () => props.withIsland;
  const wide = () => withIsland() && !props.touch;
  const refit = () => {
    if (!strip) return;
    if (wide()) {
      strip.dataset.mehr = '';
      setTitleFits(true);
      let out = fitFaces(strip);
      if (out.length > 0) {
        setTitleFits(false);
        out = fitFaces(strip);
      }
      setClipped(out);
    } else {
      delete strip.dataset.plus;
      setClipped([]);
      markOverflow(strip);
    }
  };

  onMount(() => {
    const away = (e: MouseEvent) => {
      if (box && !box.contains(e.target as Node)) {
        setOpen(null);
        setListOpen(false);
      }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(null);
        setListOpen(false);
      }
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    const observer = new ResizeObserver(refit);
    if (strip) observer.observe(strip);
    onCleanup(() => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
      observer.disconnect();
    });
  });

  const others = () =>
    team()?.mitglieder.filter((m) => m.id !== team()?.ich) ?? [];
  const here = () => others().filter((m) => m.status === 'da').length;
  // New people, a new layout: fit the faces again once they are drawn
  createEffect(on(others, () => queueMicrotask(refit)));
  const clippedPeople = () => others().filter((m) => clipped().includes(m.id));

  return (
    <div
      ref={box}
      class="ws-glass relative z-30 flex items-center gap-3 overflow-visible px-3 py-2"
      classList={{
        'mx-2 mt-2': props.touch,
        'mx-3 mt-3 mr-4': !props.touch,
        'grid grid-cols-[minmax(0,1fr)_auto_auto] xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]':
          wide(),
      }}
      role="group"
      aria-label={t('workspaceShell.yourTeam')}
    >
      <div class="flex min-w-0 flex-1 items-center gap-3">
        <div
          class="shrink-0"
          classList={{
            'hidden 2xl:block': wide() && titleFits(),
            hidden: wide() && !titleFits(),
            'hidden sm:block': !wide(),
          }}
        >
          <div class="ws-eyebrow !text-[10px]">
            {t('workspaceShell.yourTeam')}
          </div>
          <div class="text-sm leading-tight font-semibold">{team()?.name}</div>
          <div class="text-[11px] text-ws-muted">
            {t('workspaceShell.available', {
              here: here(),
              count: others().length,
            })}
          </div>
        </div>
        <div
          ref={strip}
          onScroll={(e) => !wide() && markOverflow(e.currentTarget)}
          class="ws-team-streifen relative flex min-w-0 flex-1 items-center py-1"
          classList={{
            'h-[50px] flex-wrap content-start overflow-hidden gap-0 [&>*+*]:-ml-2':
              wide(),
            '2xl:border-l 2xl:border-ws-line 2xl:pl-3': wide() && titleFits(),
            'overflow-x-auto': !wide(),
            'gap-1.5 sm:border-l sm:border-ws-line sm:pl-3': !wide(),
          }}
          style={{ 'scrollbar-width': 'none' }}
        >
          <For each={others()}>
            {(k) => (
              <div class="relative" data-kollege={k.id}>
                <button
                  type="button"
                  onClick={() => setOpen(open() === k.id ? null : k.id)}
                  class="rounded-full p-0.5 transition hover:scale-105"
                  classList={{ 'ring-2 ring-ws-accent': open() === k.id }}
                  aria-label={t('workspaceShell.colleagueLabel', {
                    name: k.name,
                    title: k.titel,
                    presence: presence(k),
                  })}
                  aria-expanded={open() === k.id}
                >
                  <Face k={k} size={38} />
                </button>
              </div>
            )}
          </For>
          <Show when={wide() && clipped().length > 0}>
            <button
              type="button"
              class="ws-team-plus"
              data-team-plus
              aria-haspopup="true"
              aria-expanded={listOpen()}
              aria-label={t('workspaceShell.teamMore', {
                count: clipped().length,
              })}
              onClick={() => setListOpen(!listOpen())}
            >
              +{clipped().length}
            </button>
          </Show>
          {/* Without the island the digital team sits here, after a line */}
          <Show when={!withIsland() && (team()?.agenten.length ?? 0) > 0}>
            <span
              class="mx-1 h-7 w-px shrink-0 bg-ws-line"
              aria-hidden="true"
            />
            <For each={team()?.agenten ?? []}>
              {(a) => (
                <button
                  type="button"
                  onClick={() => setOpen(open() === a.id ? null : a.id)}
                  class="flex shrink-0 items-center gap-2 rounded-full py-1 pr-3 pl-1 transition hover:bg-ws-glass-hi"
                  classList={{ 'bg-ws-glass-strong': open() === a.id }}
                  aria-expanded={open() === a.id}
                >
                  <Kugel
                    size={30}
                    zustand={a.arbeitet ? 'arbeitet' : 'ruhe'}
                    schein={false}
                  />
                  <span class="block max-w-[7.5rem] text-left lg:max-w-none">
                    <span class="block truncate text-xs leading-tight font-semibold">
                      {a.name}
                    </span>
                    <span class="hidden text-[10.5px] leading-tight text-ws-muted lg:block">
                      {agentState(a)}
                    </span>
                  </span>
                </button>
              )}
            </For>
          </Show>
        </div>
      </div>
      {props.insel}
      <div class="flex min-w-0 shrink-0 items-center justify-end gap-3">
        <Show when={props.right}>
          <div class="shrink-0">{props.right}</div>
        </Show>
        {props.switcher}
      </div>

      <Show when={listOpen() && clippedPeople().length > 0}>
        {/* Opaque, like the colleague card: inside the bar's glass a second blur sees only the bar */}
        <div
          class="ws-team-liste ws-card !bg-ws-card-solid shadow-[0_24px_60px_-20px_rgba(31,38,60,.45)]"
          role="group"
        >
          <For each={clippedPeople()}>
            {(k) => (
              <button
                type="button"
                class="ws-team-liste-zeile"
                onClick={() => {
                  setListOpen(false);
                  setOpen(k.id);
                }}
              >
                <Face k={k} size={30} />
                <span class="min-w-0 text-left">
                  <span class="block truncate text-sm leading-tight font-medium">
                    {k.name}
                  </span>
                  <span class="block truncate text-[11px] leading-tight text-ws-muted">
                    {k.titel}
                  </span>
                </span>
              </button>
            )}
          </For>
        </div>
      </Show>

      <Show when={team() && open()} keyed>
        {(id) => (
          <TeamCard
            team={team() as TeamDaten}
            id={id}
            close={() => setOpen(null)}
            onOpen={props.onOpen}
          />
        )}
      </Show>
    </div>
  );
}

function agentState(a: AgentKurz) {
  if (a.arbeitet) return t('workspaceShell.agentWorking');
  return a.pausiert
    ? t('workspaceShell.agentPaused')
    : t('workspaceShell.agentReady');
}

function TeamCard(props: {
  team: TeamDaten;
  id: string;
  close: () => void;
  onOpen: (page: string) => void;
}) {
  const colleague = () => props.team.mitglieder.find((m) => m.id === props.id);
  const agent = () => props.team.agenten.find((a) => a.id === props.id);
  const [text, setText] = createSignal('');
  const [mode, setMode] = createSignal<'view' | 'task'>(
    agent() ? 'task' : 'view'
  );
  const [notice, setNotice] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);

  const send = async () => {
    if (!text().trim()) return;
    setBusy(true);
    const a = agent();
    const result = await teamTask(
      a ? { agentId: a.id, text: text() } : { an: props.id, text: text() }
    );
    setBusy(false);
    if (result.isErr()) {
      setNotice(t('workspaceShell.failed'));
      return;
    }
    setText('');
    const line = result.value.meldung ?? t('workspaceShell.done');
    setNotice(line);
    inselMelden({ art: 'ok', titel: line });
  };

  return (
    <div
      class="ws-card ws-fade-up absolute top-[calc(100%+8px)] right-2 left-2 z-40 max-w-sm !bg-ws-card-solid p-4 shadow-[0_24px_60px_-20px_rgba(31,38,60,.45)] sm:right-auto sm:left-auto sm:ml-28"
      role="dialog"
      aria-label={colleague()?.name ?? agent()?.name}
    >
      <button
        type="button"
        onClick={props.close}
        class="absolute top-2 right-2 rounded-full p-1 text-ws-muted hover:text-ws-ink"
        aria-label={t('workspaceShell.close')}
      >
        <XIcon class="size-4" aria-hidden="true" />
      </button>
      <Show when={colleague()}>
        {(k) => (
          <div class="flex items-center gap-3">
            <Face k={k()} size={52} />
            <div class="min-w-0">
              <div class="font-semibold">{k().name}</div>
              <div class="text-sm text-ws-muted">{k().titel}</div>
              <div class="text-xs text-ws-muted">{presence(k())}</div>
            </div>
          </div>
        )}
      </Show>
      <Show when={agent()}>
        {(a) => (
          <div class="flex items-center gap-3">
            <Kugel
              size={46}
              zustand={a().arbeitet ? 'arbeitet' : 'ruhe'}
              schein={false}
            />
            <div class="min-w-0">
              <div class="font-semibold">{a().name}</div>
              <div class="text-sm text-ws-muted">{a().titel}</div>
              <div class="text-xs text-ws-muted">
                {a().arbeitet
                  ? t('workspaceShell.agentWorkingOn', {
                      task: a().aufgabe ?? t('workspaceShell.aTask'),
                    })
                  : a().pausiert
                    ? t('workspaceShell.agentPausedLong')
                    : t('workspaceShell.agentReadyLong')}
              </div>
            </div>
          </div>
        )}
      </Show>
      <Show when={notice()}>
        <p
          class="mt-3 rounded-xl bg-ws-ok-soft px-3 py-2 text-sm text-ws-ok"
          role="status"
        >
          {notice()}
        </p>
      </Show>
      <Show when={colleague() && mode() === 'view' && props.team.chat}>
        <div class="mt-4 flex gap-2">
          <button
            type="button"
            class="ws-btn ws-btn-primary flex-1 justify-center"
            onClick={() => {
              props.close();
              props.onOpen('communication');
            }}
          >
            <ChatIcon class="size-[15px]" aria-hidden="true" />{' '}
            {t('workspaceShell.message')}
          </button>
          <button
            type="button"
            class="ws-btn flex-1 justify-center"
            onClick={() => setMode('task')}
          >
            <ClipboardTextIcon class="size-[15px]" aria-hidden="true" />{' '}
            {t('workspaceShell.giveTask')}
          </button>
        </div>
      </Show>
      <Show when={!props.team.chat}>
        <p class="mt-3 text-sm text-ws-muted">{t('workspaceShell.noChat')}</p>
      </Show>
      <Show
        when={
          props.team.chat &&
          mode() === 'task' &&
          (agent() ? props.team.firmaEingerichtet : true)
        }
      >
        <form
          class="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            fireAndForget(send(), 'workspace-shell.team-task');
          }}
        >
          <input
            class="ws-input flex-1"
            ref={(el) => queueMicrotask(() => el.focus())}
            value={text()}
            onInput={(e) => setText(e.currentTarget.value)}
            placeholder={
              agent()
                ? t('workspaceShell.agentTaskPlaceholder')
                : t('workspaceShell.colleagueTaskPlaceholder', {
                    name: colleague()?.name.split(' ')[0] ?? '',
                  })
            }
            aria-label={t('workspaceShell.task')}
            maxLength={300}
          />
          <button
            type="submit"
            class="ws-btn ws-btn-primary !px-3"
            disabled={busy() || !text().trim()}
            aria-label={t('workspaceShell.sendTask')}
          >
            <PaperPlaneTiltIcon class="size-[15px]" aria-hidden="true" />
          </button>
        </form>
      </Show>
      <Show when={agent() && !props.team.firmaEingerichtet}>
        <p class="mt-3 text-sm text-ws-muted">
          {t('workspaceShell.teamNotSetUp')}
        </p>
      </Show>
    </div>
  );
}
