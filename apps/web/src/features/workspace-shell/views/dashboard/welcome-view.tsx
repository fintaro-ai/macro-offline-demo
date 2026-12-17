/**
 * Setting up the workplace (the original's `Onboarding2`): department and way
 * of working, then the wishes for the dashboard (chips and free text, typed
 * or spoken), then the dashboard built from them, to take over or build
 * again.
 */
import { t } from '@app/lib/i18n';
import { useNavigate } from '@app/lib/split-router';
import { workspacePageRoute } from '@app/routes/routes';
import { fireAndForget } from '@core/util/fireAndForget';
import { catchToResult } from '@core/util/result';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import ArrowRightIcon from '@icon/system/regular/arrow-right.svg';
import ChatIcon from '@icon/system/regular/chat.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import ColumnsIcon from '@icon/system/regular/columns.svg';
import MagicWandIcon from '@icon/system/regular/magic-wand.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import SquaresFourIcon from '@icon/system/regular/squares-four.svg';
import { cn } from '@ui/utils/classname';
import { For, type JSX, Match, onCleanup, Show, Switch } from 'solid-js';
import { createStore } from 'solid-js/store';
import { VoiceButton } from '../../components/dashboard/voice-button';
import { Kugel, wordmarkName } from '../../components/kugel';
import { setWorkspaceLayout } from '../../primitives/workplace';
import {
  type Arbeitsweise,
  buildDashboard,
  saveDashboard,
  saveWorkplace,
  type WelcomePage,
} from '../../queries/dashboard/dashboard';
import type { DashboardEntryProps } from '../pages/dashboard';
import { ProgramView } from './program-view';

type Phase = 'start' | 'fragen' | 'baut' | 'fertig';

type WelcomeState = {
  abteilung: string;
  weise: Arbeitsweise;
  gewaehlt: string[];
  freitext: string;
  phase: Phase;
  programm: string;
  speichert: boolean;
  /** Shown when a step failed, instead of nothing happening. */
  fehler: string | null;
};

/** How the original's demo stream arrives: 22 characters every 14 ms. */
const CHUNK = 22;
const CHUNK_MS = 14;

/** Stands in for the department while the sentence around it is split. */
const MARK = '\u2063';

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export function WelcomeView(props: { page: WelcomePage }) {
  const navigate = useNavigate();
  const vorlage = (id: string) =>
    (props.page.abteilungen.find((a) => a.id === id)?.bloecke ?? []).filter(
      (b) => props.page.chips.some((c) => c.id === b)
    );
  const startWahl = () => {
    const v = vorlage(props.page.abteilungStart);
    return v.length
      ? v
      : props.page.chips.filter((c) => c.vorgeschlagen).map((c) => c.id);
  };
  const [state, setState] = createStore<WelcomeState>({
    abteilung: props.page.abteilungStart,
    // Who chose "chat only" before and comes here wants a dashboard beside it
    weise:
      props.page.weiseStart === 'chat'
        ? 'beides'
        : (props.page.weiseStart ?? 'dashboard'),
    gewaehlt: startWahl(),
    freitext: '',
    phase: 'start',
    programm: '',
    speichert: false,
    fehler: null,
  });
  let lauf = 0;
  // Leaving the page ends a running reveal: its loop checks `lauf`.
  onCleanup(() => {
    lauf += 1;
  });

  function open(page: string, entry?: DashboardEntryProps) {
    fireAndForget(
      navigate(
        { route: workspacePageRoute, params: { page } },
        entry ? { props: entry } : {}
      ),
      'workspace-dashboard.open'
    );
  }

  function abteilungWaehlen(id: string) {
    const v = vorlage(id);
    setState({ abteilung: id, ...(v.length ? { gewaehlt: v } : {}) });
  }

  function umschalten(id: string) {
    setState('gewaehlt', (g) =>
      g.includes(id) ? g.filter((x) => x !== id) : [...g, id]
    );
  }

  async function weiter() {
    setState('fehler', null);
    const saved = await catchToResult(() =>
      saveWorkplace({ abteilung: state.abteilung, arbeitsweise: state.weise })
    );
    if (saved.isErr()) {
      setState('fehler', t('workspaceDashboard.changeFailed'));
      return;
    }
    if (state.weise === 'chat') {
      open('communication');
      return;
    }
    setState('phase', 'fragen');
  }

  async function bauen() {
    const mein = ++lauf;
    setState({ phase: 'baut', programm: '', fehler: null });
    const result = await catchToResult(() =>
      buildDashboard([...state.gewaehlt], state.freitext)
    );
    if (result.isErr()) {
      if (mein === lauf) {
        setState({
          phase: 'fragen',
          fehler: t('workspaceDashboard.changeFailed'),
        });
      }
      return;
    }
    const fertig = result.value.programm;
    for (let i = CHUNK; i < fertig.length && mein === lauf; i += CHUNK) {
      setState('programm', fertig.slice(0, i));
      await sleep(CHUNK_MS);
    }
    if (mein === lauf) setState({ programm: fertig, phase: 'fertig' });
  }

  async function uebernehmen() {
    setState({ speichert: true, fehler: null });
    const saved = await catchToResult(() =>
      saveDashboard(state.programm, 'Onboarding')
    );
    if (saved.isErr()) {
      setState({
        speichert: false,
        fehler: t('workspaceDashboard.changeFailed'),
      });
      return;
    }
    if (state.weise === 'beides') setWorkspaceLayout('duo', 'chat');
    open('dashboard', { neu: true });
  }

  const titel = () => {
    if (state.phase === 'start') {
      return t('workspaceDashboard.welcomeStart', {
        name: props.page.vorname,
      });
    }
    if (state.phase === 'fragen') {
      return t('workspaceDashboard.welcomeWishes', {
        name: props.page.vorname,
      });
    }
    return state.phase === 'baut'
      ? t('workspaceDashboard.welcomeBuilding')
      : t('workspaceDashboard.welcomeDone');
  };

  /** The sentence around the department, which is shown in bold. */
  const wishesIntro = () =>
    t('workspaceDashboard.wishesIntro', { department: MARK }).split(MARK);

  const abteilungLabel = () =>
    props.page.abteilungen.find((a) => a.id === state.abteilung)?.label ??
    props.page.titel;

  return (
    <div class="px-4 py-6 md:px-8 md:py-8">
      <div
        class={cn(
          'mx-auto transition-all',
          state.phase === 'fragen' || state.phase === 'start'
            ? 'max-w-2xl'
            : 'max-w-6xl'
        )}
      >
        <div class="flex items-center gap-4">
          <Kugel
            size={52}
            zustand={state.phase === 'baut' ? 'arbeitet' : 'ruhe'}
            schein={false}
          />
          <div>
            <div class="ws-eyebrow">
              {t('workspaceDashboard.yourWorkplace')}
            </div>
            <h1 class="text-2xl font-semibold tracking-tight">{titel()}</h1>
          </div>
        </div>

        <Show when={state.fehler}>
          {(fehler) => (
            <p
              role="alert"
              class="ws-fade-up mt-4 rounded-xl bg-ws-warn-soft px-4 py-2.5 text-sm text-ws-warn"
            >
              {fehler()}
            </p>
          )}
        </Show>

        <Switch>
          <Match when={state.phase === 'start'}>
            <div class="ws-card ws-fade-up mt-6 p-5 md:p-7">
              <h2 class="font-semibold">
                {t('workspaceDashboard.departmentQuestion')}
              </h2>
              <p class="mt-0.5 text-sm text-ws-muted">
                {t('workspaceDashboard.departmentHint')}
              </p>
              <div
                class="mt-4 grid grid-cols-2 gap-2 @xl:grid-cols-3"
                role="radiogroup"
                aria-label={t('workspaceDashboard.department')}
              >
                <For each={props.page.abteilungen}>
                  {(a) => (
                    <Choice
                      checked={state.abteilung === a.id}
                      onSelect={() => abteilungWaehlen(a.id)}
                    >
                      <span class="block text-sm font-semibold">{a.label}</span>
                      <span class="block text-xs text-ws-muted">
                        {a.beschreibung}
                      </span>
                    </Choice>
                  )}
                </For>
              </div>
              <h2 class="mt-7 font-semibold">
                {t('workspaceDashboard.wayQuestion')}
              </h2>
              <div
                class="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 @xl:grid-cols-3"
                role="radiogroup"
                aria-label={t('workspaceDashboard.wayOfWorking')}
              >
                <Show when={props.page.chat}>
                  <WayChoice
                    checked={state.weise === 'chat'}
                    onSelect={() => setState('weise', 'chat')}
                    icon={<ChatIcon class="size-[18px]" />}
                    label={t('workspaceDashboard.wayChat')}
                    text={t('workspaceDashboard.wayChatText')}
                  />
                </Show>
                <WayChoice
                  checked={state.weise === 'dashboard'}
                  onSelect={() => setState('weise', 'dashboard')}
                  icon={<SquaresFourIcon class="size-[18px]" />}
                  label={t('workspaceDashboard.wayDashboard')}
                  text={t('workspaceDashboard.wayDashboardText')}
                />
                <Show when={props.page.chat}>
                  <WayChoice
                    checked={state.weise === 'beides'}
                    onSelect={() => setState('weise', 'beides')}
                    icon={<ColumnsIcon class="size-[18px]" />}
                    label={t('workspaceDashboard.wayBoth')}
                    text={t('workspaceDashboard.wayBothText')}
                  />
                </Show>
              </div>
              <div class="mt-6 flex justify-end border-t border-ws-line pt-5">
                <button
                  type="button"
                  class="ws-btn ws-btn-primary"
                  onClick={() =>
                    fireAndForget(weiter(), 'workspace-dashboard.welcome')
                  }
                >
                  {state.weise === 'chat'
                    ? t('workspaceDashboard.toChat')
                    : t('workspaceDashboard.next')}{' '}
                  <ArrowRightIcon class="size-4" />
                </button>
              </div>
            </div>
          </Match>

          <Match when={state.phase === 'fragen'}>
            <div class="ws-card ws-fade-up mt-6 p-5 md:p-7">
              <p class="text-sm text-ws-muted">
                {wishesIntro()[0]}
                <b class="text-ws-ink">{abteilungLabel()}</b>
                {wishesIntro()[1]}
              </p>
              <div class="mt-5 flex flex-wrap gap-2">
                <For each={props.page.chips}>
                  {(c) => {
                    const an = () => state.gewaehlt.includes(c.id);
                    return (
                      <button
                        type="button"
                        aria-pressed={an()}
                        onClick={() => umschalten(c.id)}
                        class={cn(
                          'flex items-center gap-1.5 rounded-full border-[1.5px] px-3.5 py-1.5 text-sm transition',
                          an()
                            ? 'border-ws-accent bg-ws-accent-soft font-medium text-ws-accent-readable'
                            : 'border-ws-line hover:border-ws-accent/60'
                        )}
                      >
                        <Show when={an()}>
                          <CheckIcon class="size-3.5" />
                        </Show>{' '}
                        {c.label}
                      </button>
                    );
                  }}
                </For>
              </div>
              <label class="mt-6 block text-sm font-medium" for="ws-freitext">
                {t('workspaceDashboard.wishesMore')}
              </label>
              <div class="mt-2 flex gap-2">
                <VoiceButton
                  onText={(text) =>
                    setState('freitext', (f) => (f ? `${f} ${text}` : text))
                  }
                />
                <input
                  id="ws-freitext"
                  class="ws-input"
                  value={state.freitext}
                  onInput={(e) => setState('freitext', e.currentTarget.value)}
                  placeholder={t('workspaceDashboard.wishesPlaceholder')}
                />
              </div>
              <div class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-ws-line pt-5">
                <span class="text-xs text-ws-muted">
                  {props.page.ki
                    ? t('workspaceDashboard.buildHintAi', {
                        name: wordmarkName(),
                      })
                    : t('workspaceDashboard.buildHintRules', {
                        name: wordmarkName(),
                      })}
                </span>
                <button
                  type="button"
                  class="ws-btn ws-btn-primary"
                  onClick={() =>
                    fireAndForget(bauen(), 'workspace-dashboard.build')
                  }
                  disabled={!state.gewaehlt.length && !state.freitext.trim()}
                >
                  <MagicWandIcon class="size-4" />{' '}
                  {t('workspaceDashboard.build')}
                </button>
              </div>
            </div>
          </Match>

          <Match when={state.phase === 'baut' || state.phase === 'fertig'}>
            <div class="mt-6">
              <div class="rounded-[18px] border-2 border-dashed border-ws-accent/50 bg-ws-bg p-4 md:p-6">
                <Show
                  when={state.programm}
                  fallback={
                    <div class="flex h-40 items-center justify-center gap-2 text-sm text-ws-muted">
                      <CircleNotchIcon class="size-4 animate-spin" />{' '}
                      {t('workspaceDashboard.choosingBlocks')}
                    </div>
                  }
                >
                  <ProgramView program={state.programm} />
                </Show>
              </div>
              <div class="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  class="ws-btn ws-btn-ghost"
                  onClick={() => setState('phase', 'fragen')}
                  disabled={state.phase === 'baut'}
                >
                  <ArrowCounterClockwiseIcon class="size-[15px]" />{' '}
                  {t('workspaceDashboard.changeWishes')}
                </button>
                <div class="flex gap-2">
                  <button
                    type="button"
                    class="ws-btn"
                    onClick={() =>
                      fireAndForget(bauen(), 'workspace-dashboard.build')
                    }
                    disabled={state.phase === 'baut'}
                  >
                    <SparkleIcon class="size-[15px]" />{' '}
                    {t('workspaceDashboard.buildAgain')}
                  </button>
                  <button
                    type="button"
                    class="ws-btn ws-btn-primary"
                    onClick={() =>
                      fireAndForget(uebernehmen(), 'workspace-dashboard.take')
                    }
                    disabled={state.phase !== 'fertig' || state.speichert}
                  >
                    <Show
                      when={state.speichert}
                      fallback={<CheckIcon class="size-[15px]" />}
                    >
                      <CircleNotchIcon class="size-[15px] animate-spin" />
                    </Show>{' '}
                    {t('workspaceDashboard.takeOver')}
                  </button>
                </div>
              </div>
            </div>
          </Match>
        </Switch>
      </div>
    </div>
  );
}

function Choice(props: {
  checked: boolean;
  onSelect: () => void;
  children: JSX.Element;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={props.checked}
      onClick={() => props.onSelect()}
      class={cn(
        'rounded-2xl border-[1.5px] p-3 text-left transition',
        props.checked
          ? 'border-ws-accent bg-ws-accent-soft'
          : 'border-ws-line hover:border-ws-accent/60'
      )}
    >
      {props.children}
    </button>
  );
}

function WayChoice(props: {
  checked: boolean;
  onSelect: () => void;
  icon: JSX.Element;
  label: string;
  text: string;
}) {
  return (
    <Choice checked={props.checked} onSelect={props.onSelect}>
      {props.icon}
      <span class="mt-1.5 block text-sm font-semibold">{props.label}</span>
      <span class="block text-xs text-ws-muted">{props.text}</span>
    </Choice>
  );
}
