/**
 * The personal dashboard (the original's `DashboardAnsicht`): a command bar
 * to change it in one sentence (typed or spoken), suggestion chips, an
 * arrange mode (order, width, remove, build anew), undo, and the dashboard
 * itself, drawn from its program.
 */
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { catchToResult } from '@core/util/result';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import ArrowDownIcon from '@icon/system/regular/arrow-down.svg';
import ArrowUpIcon from '@icon/system/regular/arrow-up.svg';
import ArrowsInIcon from '@icon/system/regular/arrows-in-simple.svg';
import ArrowsOutIcon from '@icon/system/regular/arrows-out-simple.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import PaperPlaneIcon from '@icon/system/regular/paper-plane-tilt.svg';
import PencilIcon from '@icon/system/regular/pencil-simple.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import XIcon from '@icon/system/regular/x.svg';
import { cn } from '@ui/utils/classname';
import {
  createSignal,
  For,
  Index,
  type JSX,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { createStore } from 'solid-js/store';
import { HintButton } from '../../components/dashboard/hint-button';
import { tr } from '../../components/dashboard/tr';
import { VoiceButton } from '../../components/dashboard/voice-button';
import { Kugel, wordmarkName } from '../../components/kugel';
import {
  mergeStatements,
  rootInfo,
  setRoot,
} from '../../core/dashboard/program';
import { useOpenWorkspacePage } from '../../primitives/navigation';
import {
  changeDashboard,
  clearDashboard,
  type DashboardPage,
  saveDashboard,
  undoDashboard,
} from '../../queries/dashboard/dashboard';
import { ProgramView } from './program-view';

/** On a phone the field is narrow: a short placeholder instead of a cut example. */
function useNarrow() {
  const [narrow, setNarrow] = createSignal(false);
  onMount(() => {
    const mq = window.matchMedia('(max-width: 639.98px)');
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    onCleanup(() => mq.removeEventListener('change', update));
  });
  return narrow;
}

type DashboardState = {
  programm: string;
  wunsch: string;
  /** What the assistant answered to the last change. */
  antwort: string | null;
  laeuft: boolean;
  bearbeiten: boolean;
  /** "Build anew" waits for a yes. */
  fragtNeu: boolean;
  versionen: number;
};

/** How long a tile that was just added stays marked. */
const MARKIERT_MS = 1600;
const MARKIERUNG = [
  'ring-2',
  'ring-ws-accent',
  'ring-offset-2',
  'ring-offset-ws-bg',
];

export function DashboardView(props: { page: DashboardPage; neu: boolean }) {
  const openPage = useOpenWorkspacePage();
  const schmal = useNarrow();
  const [state, setState] = createStore<DashboardState>({
    programm: props.page.programm ?? '',
    wunsch: '',
    antwort: props.neu ? t('workspaceDashboard.ready') : null,
    laeuft: false,
    bearbeiten: false,
    fragtNeu: false,
    versionen: props.page.versionen,
  });
  const info = () => rootInfo(state.programm);
  let kacheln: HTMLDivElement | undefined;

  /** Scrolls to a tile and marks it briefly, so an addition is seen. */
  function anspringen(id: string) {
    requestAnimationFrame(() => {
      const kachel = kacheln?.querySelector(
        `[data-kachel="${CSS.escape(id)}"] > *`
      );
      if (!(kachel instanceof HTMLElement)) return;
      const ruhig = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
      kachel.scrollIntoView({
        behavior: ruhig ? 'auto' : 'smooth',
        block: 'center',
      });
      kachel.classList.add(...MARKIERUNG);
      setTimeout(() => kachel.classList.remove(...MARKIERUNG), MARKIERT_MS);
    });
  }

  async function speichern(programm: string, anlass: string) {
    const saved = await catchToResult(() => saveDashboard(programm, anlass));
    if (saved.isErr()) {
      setState('antwort', t('workspaceDashboard.changeRejected'));
      return false;
    }
    setState({ programm, versionen: state.versionen + 1 });
    return true;
  }

  /** `anlass` names the version; a chip sends its block id as the wish. */
  async function aendern(wunsch: string, anlass = wunsch) {
    if (!wunsch.trim() || state.laeuft) return;
    const vorher = info()?.ids ?? [];
    setState({ laeuft: true, wunsch: '', antwort: null });
    const result = await catchToResult(() =>
      changeDashboard(state.programm, wunsch)
    );
    if (result.isErr()) {
      setState({
        laeuft: false,
        antwort: t('workspaceDashboard.changeFailed'),
      });
      return;
    }
    const { programm, art, antwort } = result.value;
    const ergebnis =
      art === 'patch' ? mergeStatements(state.programm, programm) : programm;
    if (ergebnis.trim() && ergebnis !== state.programm) {
      const ok = await speichern(ergebnis, anlass);
      if (ok) {
        setState('antwort', antwort ?? t('workspaceDashboard.done'));
        const neu = info()?.ids.find((id) => !vorher.includes(id));
        if (neu) anspringen(neu);
      }
    } else {
      setState('antwort', antwort ?? t('workspaceDashboard.unchanged'));
    }
    setState('laeuft', false);
  }

  async function rueckgaengig() {
    const result = await catchToResult(() => undoDashboard());
    if (result.isErr() || !result.value.programm) return;
    setState({
      programm: result.value.programm,
      versionen: result.value.versionen.length,
      antwort: t('workspaceDashboard.undone'),
    });
  }

  /** Empties the dashboard for the welcome page; undo brings it back later. */
  async function neuBauen() {
    setState('fragtNeu', false);
    const result = await catchToResult(() => clearDashboard());
    if (result.isErr()) {
      setState('antwort', t('workspaceDashboard.changeFailed'));
      return;
    }
    openPage('welcome');
  }

  // Arrange mode: move, widen, narrow or remove tiles, right in the program
  function verschieben(id: string, richtung: -1 | 1) {
    const ids = [...(info()?.ids ?? [])];
    const i = ids.indexOf(id);
    const j = i + richtung;
    if (i === -1 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    return speichern(setRoot(state.programm, ids), 'Reihenfolge geändert');
  }

  function entfernen(id: string) {
    const ids = (info()?.ids ?? []).filter((x) => x !== id);
    const neuRoot =
      setRoot(state.programm, ids).match(/^root\s*=.*$/m)?.[0] ?? '';
    return speichern(
      mergeStatements(state.programm, neuRoot),
      'Kachel entfernt'
    );
  }

  function breite(id: string, wert: 'm' | 'xl') {
    const re = new RegExp(`^(${id} = .*)"(s|m|l|xl)"\\)$`, 'm');
    if (!re.test(state.programm)) return;
    return speichern(
      state.programm.replace(re, `$1"${wert}")`),
      'Breite geändert'
    );
  }

  function kachelTitel(id: string) {
    const zeile = state.programm.match(
      new RegExp(`^${id} = \\w+\\("([^"]*)"`, 'm')
    );
    return zeile?.[1] || props.page.labels[id] || id;
  }

  /** The suggestions with their block ids (the page names them by label). */
  const vorschlaege = () => {
    if (state.laeuft) return [];
    const ids = Object.entries(props.page.labels);
    return props.page.vorschlaege.flatMap((label) => {
      const id = ids.find(([, l]) => l === label)?.[0];
      return id ? [{ id, label }] : [];
    });
  };

  return (
    <div class="px-4 pb-10 pt-5 md:px-8 md:pt-7">
      {/* Command bar */}
      <div class="ws-card ws-sticky-unter-team sticky top-3 z-20 flex items-center gap-2 !rounded-full p-2 pl-3 md:top-[calc(var(--ws-team-unten,0px)+0.875rem)]">
        <span class="hidden sm:block">
          <Kugel
            size={32}
            zustand={state.laeuft ? 'arbeitet' : 'ruhe'}
            schein={false}
          />
        </span>
        <VoiceButton
          onText={(text) =>
            fireAndForget(aendern(text), 'workspace-dashboard.change')
          }
        />
        <form
          class="flex min-w-0 flex-1 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            fireAndForget(aendern(state.wunsch), 'workspace-dashboard.change');
          }}
        >
          <input
            class="ws-input !border-transparent !bg-transparent"
            placeholder={
              schmal()
                ? t('workspaceDashboard.changePlaceholderShort')
                : t('workspaceDashboard.changePlaceholder')
            }
            value={state.wunsch}
            onInput={(e) => setState('wunsch', e.currentTarget.value)}
            disabled={state.laeuft}
            aria-label={t('workspaceDashboard.changeLabel')}
          />
          <button
            type="submit"
            class="ws-btn ws-btn-primary !px-3"
            disabled={!state.wunsch.trim() || state.laeuft}
            aria-label={t('workspaceDashboard.send')}
          >
            <Show
              when={state.laeuft}
              fallback={<PaperPlaneIcon class="size-4" />}
            >
              <CircleNotchIcon class="size-4 animate-spin" />
            </Show>
          </button>
        </form>
        <div class="flex items-center gap-0.5 border-l border-ws-line pl-1 sm:gap-1 sm:pl-2">
          <HintButton
            label={t('workspaceDashboard.arrange')}
            pressed={state.bearbeiten}
            class={cn(state.bearbeiten && '!text-ws-accent-readable')}
            onClick={() =>
              setState({ bearbeiten: !state.bearbeiten, fragtNeu: false })
            }
          >
            <PencilIcon class="size-4" />
          </HintButton>
          <HintButton
            label={t('workspaceDashboard.undo')}
            disabled={!state.versionen || state.laeuft}
            onClick={() =>
              fireAndForget(rueckgaengig(), 'workspace-dashboard.undo')
            }
          >
            <ArrowCounterClockwiseIcon class="size-4" />
          </HintButton>
        </div>
      </div>

      <Show when={state.antwort || vorschlaege().length > 0}>
        <div class="mt-3 flex flex-wrap items-center gap-2 px-1 text-sm">
          <Show when={state.antwort}>
            <span class="ws-fade-up flex items-center gap-1.5 text-ws-muted">
              <SparkleIcon class="size-3.5 text-ws-accent" /> {state.antwort}
            </span>
          </Show>
          <For each={vorschlaege()}>
            {(v) => (
              <button
                type="button"
                class="ws-pill ws-pill-muted hover:bg-ws-accent-soft hover:text-ws-accent-readable"
                onClick={() =>
                  fireAndForget(
                    aendern(v.id, `${v.label} dazu`),
                    'workspace-dashboard.change'
                  )
                }
              >
                + {v.label}
              </button>
            )}
          </For>
        </div>
      </Show>

      <Show when={state.bearbeiten && info()}>
        {(i) => (
          <div class="ws-card ws-fade-up mt-4 p-4">
            <div class="mb-2 flex items-center justify-between">
              <span class="text-sm font-medium">
                {t('workspaceDashboard.arrange')}
              </span>
              <div class="flex gap-2">
                <button
                  type="button"
                  class="ws-btn ws-btn-ghost text-xs"
                  aria-expanded={state.fragtNeu}
                  onClick={() => setState('fragtNeu', true)}
                >
                  {t('workspaceDashboard.buildAnew')}
                </button>
                <button
                  type="button"
                  class="ws-btn text-xs"
                  onClick={() =>
                    setState({ bearbeiten: false, fragtNeu: false })
                  }
                >
                  <CheckIcon class="size-3.5" />{' '}
                  {t('workspaceDashboard.finished')}
                </button>
              </div>
            </div>
            <Show when={state.fragtNeu}>
              <div
                role="alert"
                class="ws-fade-up mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-ws-line bg-ws-bg p-3 text-sm"
              >
                <div class="min-w-0 flex-1">
                  <p class="font-medium">
                    {tr(
                      'Alle Bausteine entfernen und neu beginnen?',
                      'Remove all blocks and start over?'
                    )}
                  </p>
                  <p class="text-xs text-ws-muted">
                    {tr(
                      'Ihr jetziges Dashboard bleibt erhalten: Mit „Rückgängig“ holen Sie es zurück.',
                      'Your current dashboard is kept: “Undo” brings it back.'
                    )}
                  </p>
                </div>
                <div class="flex gap-2">
                  <button
                    type="button"
                    class="ws-btn text-xs"
                    onClick={() => setState('fragtNeu', false)}
                  >
                    {tr('Abbrechen', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    class="ws-btn ws-btn-primary text-xs"
                    onClick={() =>
                      fireAndForget(neuBauen(), 'workspace-dashboard.clear')
                    }
                  >
                    {tr('Neu beginnen', 'Start over')}
                  </button>
                </div>
              </div>
            </Show>
            <ul class="divide-y divide-ws-line">
              <Index each={i().ids}>
                {(id, index) => (
                  <li class="flex items-center gap-2 py-2 text-sm">
                    <span class="w-6 text-xs text-ws-muted">{index + 1}</span>
                    <span class="flex-1 truncate">{kachelTitel(id())}</span>
                    <TileAction
                      label={t('workspaceDashboard.moveUp')}
                      disabled={index === 0}
                      onClick={() => verschieben(id(), -1)}
                    >
                      <ArrowUpIcon class="size-[15px]" />
                    </TileAction>
                    <TileAction
                      label={t('workspaceDashboard.moveDown')}
                      disabled={index === i().ids.length - 1}
                      onClick={() => verschieben(id(), 1)}
                    >
                      <ArrowDownIcon class="size-[15px]" />
                    </TileAction>
                    <TileAction
                      label={t('workspaceDashboard.fullWidth')}
                      onClick={() => breite(id(), 'xl')}
                    >
                      <ArrowsOutIcon class="size-[15px]" />
                    </TileAction>
                    <TileAction
                      label={t('workspaceDashboard.narrower')}
                      onClick={() => breite(id(), 'm')}
                    >
                      <ArrowsInIcon class="size-[15px]" />
                    </TileAction>
                    <TileAction
                      label={t('workspaceDashboard.remove')}
                      danger
                      onClick={() => entfernen(id())}
                    >
                      <XIcon class="size-[15px]" />
                    </TileAction>
                  </li>
                )}
              </Index>
            </ul>
          </div>
        )}
      </Show>

      <div
        ref={kacheln}
        class={cn('mt-6 transition', state.laeuft && 'opacity-70')}
      >
        <ProgramView program={state.programm} />
      </div>

      <p class="mt-8 text-center text-xs text-ws-muted">
        {props.page.ki
          ? t('workspaceDashboard.builtByAi', { name: wordmarkName() })
          : t('workspaceDashboard.builtByRules')}{' '}
        · {t('workspaceDashboard.onlyYourAreas')} ·{' '}
        <button
          type="button"
          class="underline-offset-2 hover:underline"
          onClick={() => openPage('communication')}
        >
          {t('workspaceDashboard.askQuestion')}
        </button>
      </p>
    </div>
  );
}

function TileAction(props: {
  label: string;
  onClick: () => unknown;
  disabled?: boolean;
  danger?: boolean;
  children: JSX.Element;
}) {
  return (
    <button
      type="button"
      class={cn(
        'rounded p-1.5 hover:bg-ws-bg disabled:opacity-40',
        props.danger && 'text-ws-muted hover:bg-ws-warn-soft hover:text-ws-warn'
      )}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={() =>
        fireAndForget(props.onClick(), 'workspace-dashboard.arrange')
      }
    >
      {props.children}
    </button>
  );
}
