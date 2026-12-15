import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { onElementConnect } from '@core/util/onElementConnect';
import CaretRightIcon from '@icon/system/regular/caret-right.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import PaperPlaneTiltIcon from '@icon/system/regular/paper-plane-tilt.svg';
import XIcon from '@icon/system/regular/x.svg';
import { queryReadyGate } from '@queries/gate';
import { createResizeObserver } from '@solid-primitives/resize-observer';
import { useQuery } from '@tanstack/solid-query';
import {
  createEffect,
  createSignal,
  createUniqueId,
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
import { Kugel, wordmarkName } from '../../components/kugel';
import type { InselStand, Wartet } from '../../core/shell-types';
import { INSEL_EVENT, type InselMeldung } from '../../primitives/insel-bus';
import {
  type InselAktion,
  inselAction,
  workspaceInselOptions,
} from '../../queries/shell/shell';

/**
 * The island: black, always visible, in the middle of the team bar. It opens
 * only below the bar, so the team stays free. Rest (a small capsule) → active
 * (progress, what is running) → message (a short confirmation, or an
 * approval that stays until decided).
 */
type NewMessage =
  | { art: 'ok' | 'info' | 'fehler' | 'erledigt'; titel: string; text?: string }
  | { art: 'freigabe'; titel: string; text: string; sitzung: string };
type Message = NewMessage & { id: string };
type Approval = Extract<Message, { art: 'freigabe' }>;

const SHORT_MS = 2800;
const ERROR_MS = 5000;
/** Reading time per character, so a two-line message stays long enough to read. */
const MS_PER_CHAR = 50;

function messageMs(m: { art: string; titel: string }): number {
  const base = m.art === 'fehler' ? ERROR_MS : SHORT_MS;
  return Math.max(base, m.titel.length * MS_PER_CHAR);
}

/** What the island has announced this session, per person (`<prefix><persona id>`). */
const SEEN_KEY_PREFIX = 'ws-insel-gesehen:';

/** Gap a panel dropped below the island keeps to the window edge (half of the CSS 1.5rem). */
const WINDOW_GAP = 12;

/**
 * A panel drops centred below the island. On a phone the island sits off
 * centre in the team bar, so the centred panel would run past the window:
 * shift it back inside through `--ws-insel-shift`.
 */
function stayInWindow(panel: HTMLElement) {
  const place = () => {
    const anchor = panel.parentElement;
    if (!anchor) return;
    const box = anchor.getBoundingClientRect();
    const width = panel.offsetWidth;
    const centred = box.left + box.width / 2 - width / 2;
    const furthest = Math.max(
      WINDOW_GAP,
      window.innerWidth - WINDOW_GAP - width
    );
    const left = Math.min(Math.max(centred, WINDOW_GAP), furthest);
    panel.style.setProperty(
      '--ws-insel-shift',
      `${Math.round(left - centred)}px`
    );
  };
  onElementConnect(panel, () => {
    // Again whenever the window or the island's width changes (its badge, its transition)
    const anchor = panel.parentElement;
    createResizeObserver(
      anchor ? [anchor, document.documentElement] : [document.documentElement],
      place
    );
  });
}

type Seen = { erledigt: string[]; sandbox: string[]; anfragen: string[] };

function readSeen(personaId: string): Seen | null {
  try {
    const raw = sessionStorage.getItem(SEEN_KEY_PREFIX + personaId);
    return raw ? (JSON.parse(raw) as Seen) : null;
  } catch {
    return null;
  }
}

function writeSeen(personaId: string, seen: Seen) {
  try {
    sessionStorage.setItem(SEEN_KEY_PREFIX + personaId, JSON.stringify(seen));
  } catch {
    // Storage is optional: without it, nothing is announced twice per load.
  }
}

function waitingCount(list: Wartet[]) {
  return list.reduce((n, w) => n + ('anzahl' in w ? w.anzahl : 1), 0);
}

function waitingLine(w: Wartet): { titel: string; link?: string } {
  return match(w)
    .with({ art: 'sandbox' }, (x) => ({ titel: `${x.agent}: ${x.text}` }))
    .with({ art: 'wissen' }, (x) => ({
      titel: t('workspaceShell.waitKnowledge', { count: x.anzahl }),
      link: x.link,
    }))
    .with({ art: 'abnahme' }, (x) => ({
      titel: t('workspaceShell.waitAcceptance', { count: x.anzahl }),
      link: x.link,
    }))
    .with({ art: 'paperclip' }, (x) => ({
      titel: t('workspaceShell.waitTeam', { count: x.anzahl }),
      link: x.link,
    }))
    .with({ art: 'anfrage' }, (x) => ({ titel: `${x.von}: ${x.text}` }))
    .exhaustive();
}

function statusLine(s: InselStand | undefined) {
  if (s?.laufend)
    return `${s.laufend.agent}: ${s.laufend.schritt ?? s.laufend.aufgabe}`;
  if (!s) return t('workspaceShell.digitalTeam');
  if (!s.firma) return t('workspaceShell.notSetUp');
  return s.agenten.length
    ? t('workspaceShell.allDone')
    : t('workspaceShell.noAgentsYet');
}

export function Insel(props: {
  personaId: string;
  canSandbox: boolean;
  onOpen: (page: string) => void;
}) {
  const query = useQuery(() => workspaceInselOptions());
  const state = () => (queryReadyGate(query) ? query.data : undefined);
  const [open, setOpen] = createSignal(false);
  const [messages, setMessages] = createSignal<Message[]>([]);
  const panelId = createUniqueId();
  let capsule: HTMLButtonElement | undefined;
  let area: HTMLDivElement | undefined;
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  const announce = (m: NewMessage) =>
    setMessages((list) =>
      [...list, { ...m, id: crypto.randomUUID() } as Message].slice(-6)
    );
  const drop = (id: string) =>
    setMessages((list) => list.filter((m) => m.id !== id));

  // New events since the last look: done tasks, new approvals, answers of the IT
  createEffect(
    on(state, (s) => {
      if (!s) return;
      const sandbox = s.wartet.filter(
        (w): w is Extract<Wartet, { art: 'sandbox' }> => w.art === 'sandbox'
      );
      const answered = s.meineAnfragen.filter((a) => a.status === 'erledigt');
      const seen = readSeen(props.personaId);
      // On the very first load nothing is announced, only remembered
      if (seen) {
        for (const e of s.erledigt
          .filter((e) => !seen.erledigt.includes(e.id))
          .slice(0, 2))
          announce({
            art: 'erledigt',
            titel: e.titel,
            text: t('workspaceShell.agentFinished', { name: e.agent }),
          });
        for (const w of sandbox.filter((w) => !seen.sandbox.includes(w.id)))
          announce({
            art: 'freigabe',
            titel: w.text,
            text: w.agent,
            sitzung: w.id,
          });
        for (const a of answered.filter((a) => !seen.anfragen.includes(a.id)))
          announce({
            art: 'ok',
            titel: t('workspaceShell.itDidRequest'),
            text: a.text,
          });
      }
      writeSeen(props.personaId, {
        erledigt: [
          ...new Set([
            ...(seen?.erledigt ?? []),
            ...s.erledigt.map((e) => e.id),
          ]),
        ].slice(-60),
        sandbox: sandbox.map((w) => w.id),
        anfragen: [
          ...new Set([...(seen?.anfragen ?? []), ...answered.map((a) => a.id)]),
        ].slice(-60),
      });
    })
  );

  onMount(() => {
    const onMessage = (e: Event) => {
      const m = (e as CustomEvent<InselMeldung>).detail;
      if (m?.titel) announce(m);
    };
    window.addEventListener(INSEL_EVENT, onMessage);
    onCleanup(() => {
      window.removeEventListener(INSEL_EVENT, onMessage);
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
    });
  });

  // Short messages go by themselves; approvals stay until decided
  const front = () => messages()[0];
  createEffect(
    on(front, (m) => {
      if (!m || m.art === 'freigabe') return;
      const timer = setTimeout(() => drop(m.id), messageMs(m));
      onCleanup(() => clearTimeout(timer));
    })
  );

  // Closes with Esc and a click beside it
  createEffect(
    on(open, (isOpen) => {
      if (!isOpen) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return;
        setOpen(false);
        capsule?.focus();
      };
      const beside = (e: PointerEvent) => {
        if (area && !area.contains(e.target as Node)) setOpen(false);
      };
      document.addEventListener('keydown', onKey);
      document.addEventListener('pointerdown', beside);
      onCleanup(() => {
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('pointerdown', beside);
      });
    })
  );

  // Opens on hover (with a short delay) or a click/tap
  const pointerIn = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(closeTimer);
    if (!open()) openTimer = setTimeout(() => setOpen(true), 280);
  };
  const pointerOut = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(openTimer);
    // Stays open while one types in it
    if (
      area?.contains(document.activeElement) &&
      document.activeElement?.tagName === 'INPUT'
    )
      return;
    closeTimer = setTimeout(() => setOpen(false), 380);
  };

  const waiting = () => {
    const s = state();
    return s ? waitingCount(s.wartet) : 0;
  };
  const working = () =>
    state()?.agenten.filter((a) => a.arbeitet && !a.pausiert).length ?? 0;
  const short = () => {
    const m = front();
    return m && m.art !== 'freigabe' ? m : undefined;
  };
  const approval = () =>
    messages().find((m): m is Approval => m.art === 'freigabe');
  const mode = () => {
    if (short()) return 'kurz';
    return state()?.laufend ? 'aktiv' : 'ruhe';
  };

  const decide = async (sitzung: string, was: 'freigeben' | 'ablehnen') => {
    const result = await inselAction({ aktion: was, sitzung });
    setMessages((list) =>
      list.filter((m) => !(m.art === 'freigabe' && m.sitzung === sitzung))
    );
    announce(
      result.isOk()
        ? { art: 'ok', titel: result.value.meldung ?? t('workspaceShell.done') }
        : { art: 'fehler', titel: t('workspaceShell.failed') }
    );
  };
  const decideLater = (sitzung: string, was: 'freigeben' | 'ablehnen') =>
    fireAndForget(decide(sitzung, was), 'workspace-shell.insel-decide');

  return (
    <div
      ref={area}
      class="ws-insel-bereich relative flex shrink-0 items-center"
      onPointerEnter={pointerIn}
      onPointerLeave={pointerOut}
    >
      <button
        ref={capsule}
        type="button"
        id="ws-insel"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open()}
        aria-controls={panelId}
        aria-label={
          waiting()
            ? t('workspaceShell.islandLabelWaiting', {
                line: short()?.titel ?? statusLine(state()),
                count: waiting(),
              })
            : t('workspaceShell.islandLabel', {
                line: short()?.titel ?? statusLine(state()),
              })
        }
        class={`ws-insel-kapsel ws-insel-${mode()}`}
      >
        <Switch fallback={<Kugel size={28} zustand="ruhe" schein={false} />}>
          <Match when={short()}>
            {(m) => (
              <span
                class="grid h-8 w-8 shrink-0 place-items-center rounded-full"
                classList={{
                  'bg-[#ff6a5c]': m().art === 'fehler',
                  'bg-[#30d158]': m().art !== 'fehler',
                }}
              >
                <Show
                  when={m().art === 'fehler'}
                  fallback={
                    <CheckIcon
                      class="size-[15px] text-[#0b0b0f]"
                      aria-hidden="true"
                    />
                  }
                >
                  <XIcon
                    class="size-[15px] text-[#0b0b0f]"
                    aria-hidden="true"
                  />
                </Show>
              </span>
            )}
          </Match>
          <Match when={state()?.laufend}>
            {(running) => (
              <Ring value={running().fortschritt} label={working() || 1} />
            )}
          </Match>
        </Switch>
        <span class="ws-insel-text min-w-0 text-left leading-tight">
          <Show
            when={short()}
            fallback={
              <>
                <span class="block truncate text-[11px] text-[rgba(255,255,255,0.6)]">
                  {working()
                    ? t('workspaceShell.digitalTeamWorking', {
                        count: working(),
                      })
                    : t('workspaceShell.digitalTeam')}
                </span>
                <span class="block truncate text-[13px] font-semibold">
                  {statusLine(state())}
                </span>
              </>
            }
          >
            {(m) => (
              <span class="line-clamp-2 text-[13px] leading-[1.25] font-semibold">
                {m().titel}
              </span>
            )}
          </Show>
        </span>
        <Show when={!short() && waiting() > 0}>
          <span class="ws-insel-wartet">
            {waiting()}
            <span class="hidden sm:inline">
              {' '}
              {t('workspaceShell.waitingWord', { count: waiting() })}
            </span>
          </span>
        </Show>
      </button>

      <span class="sr-only" role="status" aria-live="polite">
        {short()?.titel ?? ''}
      </span>

      {/* An approval as a message: drops below the bar and stays until decided */}
      <Show when={!open() && approval()}>
        {(a) => (
          <div
            ref={stayInWindow}
            class="ws-insel-fallen"
            role="alertdialog"
            aria-label={t('workspaceShell.approvalNeeded')}
          >
            <div class="flex items-center gap-2 text-[12px] font-semibold text-[#ffb340]">
              <span class="h-2 w-2 rounded-full bg-[#ff9f0a] shadow-[0_0_0_4px_rgba(255,159,10,.25)]" />{' '}
              {t('workspaceShell.approvalNeeded')}
              <span class="ml-auto font-normal text-[rgba(255,255,255,0.6)]">
                {a().text}
              </span>
              <button
                type="button"
                onClick={() => drop(a().id)}
                class="grid h-8 w-8 place-items-center rounded-full text-[rgba(255,255,255,0.6)] hover:bg-[rgba(255,255,255,0.1)] hover:text-[#fff]"
                aria-label={t('workspaceShell.decideLater')}
              >
                <XIcon class="size-[15px]" aria-hidden="true" />
              </button>
            </div>
            <div class="mt-1 text-[17px] leading-snug font-semibold">
              {a().titel}
            </div>
            <div class="mt-3 flex flex-wrap gap-2">
              <Show when={props.canSandbox}>
                <button
                  type="button"
                  class="ws-insel-knopf ws-insel-knopf-weich"
                  onClick={() => props.onOpen('sandbox')}
                >
                  {t('workspaceShell.look')}
                </button>
              </Show>
              <button
                type="button"
                class="ws-insel-knopf ws-insel-knopf-weich ml-auto"
                onClick={() => decideLater(a().sitzung, 'ablehnen')}
              >
                {t('workspaceShell.reject')}
              </button>
              <button
                type="button"
                class="ws-insel-knopf bg-[#ff9f0a] text-[#0b0b0f]"
                onClick={() => decideLater(a().sitzung, 'freigeben')}
              >
                {t('workspaceShell.approve')}
              </button>
            </div>
          </div>
        )}
      </Show>

      <Show when={open()}>
        <div
          ref={stayInWindow}
          id={panelId}
          class="ws-insel-fallen ws-insel-panel"
          role="dialog"
          aria-label={t('workspaceShell.digitalTeam')}
        >
          <Panel
            state={state()}
            canSandbox={props.canSandbox}
            decide={decideLater}
            announce={announce}
            onOpen={(page) => {
              setOpen(false);
              props.onOpen(page);
            }}
          />
        </div>
      </Show>
    </div>
  );
}

function Ring(props: { value?: number; label: JSX.Element; large?: boolean }) {
  const r = () => (props.large ? 26 : 13);
  const size = () => (props.large ? 64 : 34);
  const stroke = () => (props.large ? 5 : 3.5);
  const u = () => 2 * Math.PI * r();
  return (
    <svg
      width={size()}
      height={size()}
      viewBox={`0 0 ${size()} ${size()}`}
      class="shrink-0"
      aria-hidden="true"
    >
      <circle
        cx={size() / 2}
        cy={size() / 2}
        r={r()}
        fill="none"
        stroke="rgba(255,255,255,.16)"
        stroke-width={stroke()}
      />
      {/* Only the arc turns (without known progress); the number stands */}
      <g
        class={props.value === undefined ? 'ws-insel-dreht' : undefined}
        style={{ 'transform-origin': 'center', 'transform-box': 'fill-box' }}
      >
        <circle
          cx={size() / 2}
          cy={size() / 2}
          r={r()}
          fill="none"
          stroke="#ff9f0a"
          stroke-width={stroke()}
          stroke-linecap="round"
          stroke-dasharray={String(u())}
          stroke-dashoffset={u() * (1 - (props.value ?? 0.28))}
          transform={`rotate(-90 ${size() / 2} ${size() / 2})`}
          style={{ transition: 'stroke-dashoffset .8s ease' }}
        />
      </g>
      <text
        x={size() / 2}
        y={size() / 2 + (props.large ? 5 : 4)}
        style={{
          'text-anchor': 'middle',
          'font-size': props.large ? '14px' : '11px',
          'font-weight': 600,
          fill: '#fff',
        }}
      >
        {props.label}
      </text>
    </svg>
  );
}

function Panel(props: {
  state: InselStand | undefined;
  canSandbox: boolean;
  decide: (sitzung: string, was: 'freigeben' | 'ablehnen') => void;
  announce: (m: NewMessage) => void;
  onOpen: (page: string) => void;
}) {
  const [text, setText] = createSignal('');
  const [target, setTarget] = createSignal('assistent');
  const [busy, setBusy] = createSignal(false);

  const send = async (ziel: string) => {
    setBusy(true);
    const result = await inselAction({
      aktion: 'delegieren',
      ziel,
      text: text(),
    } satisfies InselAktion);
    setBusy(false);
    if (result.isErr()) {
      props.announce({ art: 'fehler', titel: t('workspaceShell.failed') });
      return;
    }
    setText('');
    props.announce({
      art: 'ok',
      titel: result.value.meldung ?? t('workspaceShell.sent'),
    });
  };

  const requestDone = async (id: string) => {
    const result = await inselAction({ aktion: 'anfrage-erledigt', id });
    props.announce(
      result.isOk()
        ? { art: 'ok', titel: result.value.meldung ?? t('workspaceShell.done') }
        : { art: 'fehler', titel: t('workspaceShell.failed') }
    );
  };

  return (
    <Show
      when={props.state}
      fallback={
        <p class="text-sm text-[rgba(255,255,255,0.6)]">
          {t('workspaceShell.loading')}
        </p>
      }
    >
      {(s) => {
        const targets = () =>
          s().agenten.filter((a) => !/ceo/i.test(a.name) || s().istIT);
        // "The assistant distributes" picks among the specialist agents (not the CEO agent)
        const distributable = () => targets().some((a) => !/ceo/i.test(a.name));
        // Without fitting agents only the IT remains (for the IT itself, its first agent)
        const effective = () => {
          if (target() !== 'assistent' || distributable()) return target();
          return s().istIT ? (targets()[0]?.id ?? '') : 'it';
        };
        const working = () =>
          s().agenten.filter((a) => a.arbeitet && !a.pausiert).length;
        return (
          <>
            <div class="flex items-center gap-2.5">
              <Kugel
                size={22}
                zustand={working() ? 'arbeitet' : 'ruhe'}
                schein={false}
              />
              <span class="text-[13px] font-semibold">
                {t('workspaceShell.digitalTeam')}
              </span>
              <span class="truncate text-[12px] text-[rgba(255,255,255,0.6)]">
                {t('workspaceShell.panelCounts', {
                  agents: t('workspaceShell.agentCount', {
                    count: s().agenten.length,
                  }),
                  working: t('workspaceShell.workingCount', {
                    count: working(),
                  }),
                })}
              </span>
            </div>

            <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
              <div class="rounded-[20px] bg-[rgba(255,255,255,.08)] p-4">
                <Show
                  when={s().laufend}
                  fallback={
                    <>
                      <Kugel size={44} zustand="ruhe" schein={false} />
                      <div class="mt-2 text-[15px] font-semibold">
                        {statusLine(s())}
                      </div>
                      <div class="text-[12px] text-[rgba(255,255,255,0.6)]">
                        {!s().firma
                          ? t('workspaceShell.setUpByIt')
                          : s().agenten.length
                            ? t('workspaceShell.giveNextTask')
                            : t('workspaceShell.sendToIt')}
                      </div>
                    </>
                  }
                >
                  {(running) => (
                    <>
                      <Ring
                        value={running().fortschritt}
                        label={
                          running().fortschritt !== undefined
                            ? `${Math.round((running().fortschritt ?? 0) * 100)} %`
                            : '…'
                        }
                        large
                      />
                      <div class="mt-2 text-[12px] text-[rgba(255,255,255,0.6)]">
                        {running().agent}
                      </div>
                      <div class="text-[15px] leading-snug font-semibold">
                        {running().schritt ?? running().aufgabe}
                      </div>
                      <Show when={props.canSandbox}>
                        <button
                          type="button"
                          class="ws-insel-knopf ws-insel-knopf-weich mt-3 inline-flex"
                          onClick={() => props.onOpen('sandbox')}
                        >
                          {t('workspaceShell.watch')}
                        </button>
                      </Show>
                    </>
                  )}
                </Show>
              </div>

              <div class="min-w-0">
                <Show when={s().wartet.length > 0}>
                  <div class="text-[12px] font-semibold text-[#ffb340]">
                    {t('workspaceShell.waitingForYou')}
                  </div>
                  <ul class="mt-1 mb-2">
                    <For each={s().wartet}>
                      {(w) => {
                        const line = () => waitingLine(w);
                        return (
                          <li class="flex items-center gap-2 border-b border-[rgba(255,255,255,.08)] py-2 text-[13px]">
                            <span
                              class="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#ff9f0a]"
                              aria-hidden="true"
                            />
                            <span class="min-w-0 flex-1 truncate">
                              {line().titel}
                            </span>
                            <Show when={w.art === 'sandbox' ? w : undefined}>
                              {(x) => (
                                <>
                                  <button
                                    type="button"
                                    class="ws-insel-knopf ws-insel-knopf-weich !h-8"
                                    onClick={() =>
                                      props.decide(x().id, 'ablehnen')
                                    }
                                  >
                                    {t('workspaceShell.reject')}
                                  </button>
                                  <button
                                    type="button"
                                    class="ws-insel-knopf !h-8 bg-[#ff9f0a] text-[#0b0b0f]"
                                    onClick={() =>
                                      props.decide(x().id, 'freigeben')
                                    }
                                  >
                                    {t('workspaceShell.approve')}
                                  </button>
                                </>
                              )}
                            </Show>
                            <Show when={w.art === 'anfrage' ? w : undefined}>
                              {(x) => (
                                <button
                                  type="button"
                                  class="ws-insel-knopf ws-insel-knopf-weich !h-8"
                                  onClick={() =>
                                    fireAndForget(
                                      requestDone(x().id),
                                      'workspace-shell.insel-request'
                                    )
                                  }
                                >
                                  {t('workspaceShell.markDone')}
                                </button>
                              )}
                            </Show>
                            <Show when={line().link}>
                              {(link) => (
                                <button
                                  type="button"
                                  class="ws-insel-knopf ws-insel-knopf-weich !h-8"
                                  onClick={() => props.onOpen(link())}
                                >
                                  {t('workspaceShell.open')}{' '}
                                  <CaretRightIcon
                                    class="size-[14px]"
                                    aria-hidden="true"
                                  />
                                </button>
                              )}
                            </Show>
                          </li>
                        );
                      }}
                    </For>
                  </ul>
                </Show>
                <div class="flex items-baseline justify-between gap-3 text-[12px]">
                  <span class="shrink-0 font-semibold whitespace-nowrap text-[#fff]">
                    {t('workspaceShell.next')}
                  </span>
                  <span
                    class="min-w-0 truncate text-right text-[rgba(255,255,255,0.6)]"
                    title={s().erledigt[0]?.titel}
                  >
                    <Show when={s().erledigt[0]}>
                      {(last) =>
                        t('workspaceShell.lastDone', { title: last().titel })
                      }
                    </Show>
                  </span>
                </div>
                <Show
                  when={s().naechste.length}
                  fallback={
                    <p class="mt-1 text-[13px] text-[rgba(255,255,255,0.6)]">
                      {t('workspaceShell.noOpenTasks')}
                    </p>
                  }
                >
                  <ul class="mt-1">
                    <For each={s().naechste}>
                      {(task) => (
                        <li class="flex items-center gap-2 border-b border-[rgba(255,255,255,.08)] py-2 text-[13px] last:border-0">
                          <span
                            class="h-3.5 w-3.5 shrink-0 rounded-full border-2"
                            classList={{
                              'border-[#64d2ff]': task.status === 'in_progress',
                              'border-[#9a7bff]': task.status !== 'in_progress',
                            }}
                            aria-hidden="true"
                          />
                          <span class="min-w-0 flex-1 truncate">
                            {task.titel}
                          </span>
                          <span class="shrink-0 text-[12px] text-[rgba(255,255,255,0.6)]">
                            {task.status === 'in_progress'
                              ? t('workspaceShell.running')
                              : task.agent}
                          </span>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </div>
            </div>

            {/* Give a task, also without workshop rights */}
            <form
              class="mt-3 rounded-[18px] bg-[rgba(255,255,255,.08)] p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!text().trim() || busy() || !effective()) return;
                fireAndForget(
                  send(effective()),
                  'workspace-shell.insel-delegate'
                );
              }}
            >
              <label
                for="ws-insel-aufgabe"
                class="text-[11px] text-[rgba(255,255,255,0.6)]"
              >
                {t('workspaceShell.giveTask')}
              </label>
              <div class="mt-1 flex items-center gap-2">
                <input
                  id="ws-insel-aufgabe"
                  value={text()}
                  onInput={(e) => setText(e.currentTarget.value)}
                  maxLength={300}
                  placeholder={t('workspaceShell.taskPlaceholder')}
                  class="min-w-0 flex-1 bg-transparent text-[14px] text-[#fff] placeholder:text-[rgba(255,255,255,0.4)] focus:outline-none"
                />
                <button
                  type="submit"
                  class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#fff] text-[#0b0b0f] disabled:opacity-40"
                  disabled={!text().trim() || busy() || !effective()}
                  aria-label={t('workspaceShell.sendTask')}
                >
                  <PaperPlaneTiltIcon class="size-[15px]" aria-hidden="true" />
                </button>
              </div>
              <div
                class="mt-2 flex flex-wrap items-center gap-1.5"
                role="radiogroup"
                aria-label={t('workspaceShell.toWhom')}
              >
                <span class="text-[12px] text-[rgba(255,255,255,0.6)]">
                  {t('workspaceShell.to')}
                </span>
                <Show when={s().firma && distributable()}>
                  <Target
                    on={effective() === 'assistent'}
                    onClick={() => setTarget('assistent')}
                    sphere
                  >
                    {t('workspaceShell.assistantDistributes', {
                      name: wordmarkName(),
                    })}
                  </Target>
                </Show>
                <For each={targets()}>
                  {(a) => (
                    <Target
                      on={effective() === a.id}
                      onClick={() => setTarget(a.id)}
                    >
                      {a.name}
                    </Target>
                  )}
                </For>
                <Show when={!s().istIT}>
                  <Target
                    on={effective() === 'it'}
                    onClick={() => setTarget('it')}
                  >
                    {t('workspaceShell.itAdmin')}
                  </Target>
                </Show>
              </div>
            </form>
          </>
        );
      }}
    </Show>
  );
}

function Target(props: {
  on: boolean;
  onClick: () => void;
  sphere?: boolean;
  children: JSX.Element;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={props.on}
      onClick={props.onClick}
      class="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition"
      classList={{
        'bg-[#fff] text-[#0b0b0f]': props.on,
        'bg-[rgba(255,255,255,.12)] text-[#fff] hover:bg-[rgba(255,255,255,.2)]':
          !props.on,
      }}
    >
      <Show when={props.sphere}>
        <Kugel size={12} zustand="ruhe" schein={false} />
      </Show>
      {props.children}
    </button>
  );
}
