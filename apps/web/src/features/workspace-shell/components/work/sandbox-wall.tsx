/**
 * The screen wall: up to seven agents at once; a click opens the large view
 * with the controls (pause, take over, approve). The browser keeps the
 * scene's clock running between the backend's answers, aligned to its clock.
 */

import { useOpenWorkspacePage } from '@app/features/workspace-shell/primitives/navigation';
import { t } from '@app/lib/i18n';
import ArrowUUpLeftIcon from '@icon/system/regular/arrow-u-up-left.svg';
import ArrowsOutIcon from '@icon/system/regular/arrows-out.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import DesktopIcon from '@icon/system/regular/desktop.svg';
import EyeIcon from '@icon/system/regular/eye.svg';
import HandIcon from '@icon/system/regular/hand.svg';
import HardDrivesIcon from '@icon/system/regular/hard-drives.svg';
import LaptopIcon from '@icon/system/regular/laptop.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import XIcon from '@icon/system/regular/x.svg';
import { cn } from '@ui/utils/classname';
import {
  createSignal,
  For,
  type JSX,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { match } from 'ts-pattern';
import { Kugel } from '../kugel';
import {
  type SandboxAction,
  type SandboxSession,
  type SandboxState,
  sceneProgress,
  sessionTone,
} from './model/sandbox';
import { WorkAlert } from './parts';
import type { MonitorSource } from './sandbox-monitor';
import { Monitor } from './sandbox-monitor';
import { clockText } from './time';

export type SandboxWallProps = {
  state: SandboxState;
  /** When the state arrived (ms, browser clock): aligns the two clocks. */
  receivedAt: number;
  /** Whether the screens move (not in a miniature). */
  animate: boolean;
  /** The signed-in person's name (who controls a taken-over session). */
  me: string;
  /** The action running, if any (`<id><action>`). */
  running: string | null;
  /** How the last action on a session ended; its large view shows it too, as it covers the island. */
  outcome: SandboxOutcome | null;
  /** Forgets the outcome (a large view closed). */
  dismissOutcome: () => void;
  act: (id: string, action: SandboxAction) => void;
};

export type SandboxOutcome = { id: string; ok: boolean; text: string };

function statusLabel(session: SandboxSession, me: string): string {
  if (session.status === 'uebernommen' && session.uebernommen?.wer !== me) {
    return t('workspaceWork.sandboxControlledBy', {
      name: session.uebernommen?.wer ?? '',
    });
  }
  return match(session.status)
    .with('laeuft', () => t('workspaceWork.sandboxStatusRunning'))
    .with('wartet', () => t('workspaceWork.sandboxStatusWaiting'))
    .with('pausiert', () => t('workspaceWork.sandboxStatusPaused'))
    .with('uebernommen', () => t('workspaceWork.sandboxStatusYouControl'))
    .with('fertig', () => t('workspaceWork.sandboxStatusDone'))
    .with('fehler', () => t('workspaceWork.sandboxStatusError'))
    .exhaustive();
}

function toneClass(session: SandboxSession): string {
  return match(sessionTone(session.status))
    .with('ok', () => 'ws-pill-ok')
    .with('warn', () => 'ws-pill-warn')
    .with('info', () => 'ws-pill-info')
    .with('muted', () => 'ws-pill-muted')
    .exhaustive();
}

export function SandboxWall(props: SandboxWallProps) {
  // The clock runs only in the browser (animation); refreshed four times a second.
  const [clock, setClock] = createSignal(Date.now());
  const [large, setLarge] = createSignal<string | null>(null);
  onMount(() => {
    if (!props.animate) return;
    const timer = setInterval(() => setClock(Date.now()), 250);
    onCleanup(() => clearInterval(timer));
  });
  const offset = () => props.state.jetzt - props.receivedAt;
  const now = () => clock() + offset();
  const sessions = () => props.state.sitzungen;
  const waiting = () => sessions().filter((s) => s.status === 'wartet').length;

  const source = (session: SandboxSession): MonitorSource =>
    match(session.ansicht)
      .with({ typ: 'demo' }, (view) => ({
        typ: 'demo' as const,
        szene: view.szene,
        stand: sceneProgress(view.zeit, view.szene, now()),
      }))
      .with({ typ: 'live' }, (view) => ({
        typ: 'live' as const,
        url: view.url,
      }))
      .with({ typ: 'bild' }, (view) => ({
        typ: 'bild' as const,
        url: view.url,
        takt: Math.floor(now() / 2000),
      }))
      .exhaustive();

  const stepText = (session: SandboxSession) => {
    const view = session.ansicht;
    if (view.typ !== 'demo') return session.aufgabe;
    const progress = sceneProgress(view.zeit, view.szene, now());
    return view.szene.schritte[progress.schritt]?.text ?? session.aufgabe;
  };

  const selected = () => sessions().find((s) => s.id === large());

  return (
    <Show when={sessions().length} fallback={<EmptyWall />}>
      <div>
        <div class="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span class="ws-pill ws-pill-muted !text-[11px]">
            <EyeIcon class="size-3" />
            {t('workspaceWork.sandboxScreensLive', {
              count: sessions().length,
            })}
          </span>
          <Show when={waiting()}>
            <span class="ws-pill ws-pill-warn !text-[11px]">
              {t('workspaceWork.sandboxWaitingCount', { count: waiting() })}
            </span>
          </Show>
          <Show when={props.state.modus !== 'echt'}>
            <span class="text-ws-muted text-xs">
              {t('workspaceWork.sandboxDemoNote')}
            </span>
          </Show>
        </div>
        <Show when={props.outcome?.ok === false && props.outcome}>
          {(failed) => <WorkAlert message={failed().text} class="mb-3" />}
        </Show>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
          <For each={sessions()}>
            {(session) => (
              <section
                class={cn(
                  'ws-card p-3',
                  session.status === 'wartet' && 'ring-2 ring-ws-warn/50'
                )}
                aria-label={t('workspaceWork.sandboxScreenOf', {
                  name: session.agent.name,
                })}
              >
                <div class="mb-2 flex items-center gap-2">
                  <Kugel
                    size={26}
                    zustand={session.status === 'laeuft' ? 'arbeitet' : 'ruhe'}
                    schein={false}
                  />
                  <div class="min-w-0 flex-1">
                    <div class="truncate font-semibold text-sm">
                      {session.agent.name}
                    </div>
                    <div class="flex items-center gap-1 truncate text-[11px] text-ws-muted">
                      <PlaceLine session={session} />
                    </div>
                  </div>
                  <span
                    class={cn(
                      'ws-pill shrink-0 !text-[10.5px]',
                      toneClass(session)
                    )}
                  >
                    {statusLabel(session, props.me)}
                  </span>
                </div>
                <button
                  type="button"
                  class="group relative block w-full text-left"
                  onClick={() => setLarge(session.id)}
                  aria-label={t('workspaceWork.sandboxOpenLarge', {
                    name: session.agent.name,
                  })}
                >
                  <Monitor
                    source={source(session)}
                    title={t('workspaceWork.sandboxScreenOf', {
                      name: session.agent.name,
                    })}
                    hint={<Hint session={session} />}
                  />
                  <span class="absolute top-2 right-2 rounded-full bg-[rgba(0,0,0,.45)] p-1.5 text-[#fff] opacity-0 transition group-hover:opacity-100">
                    <ArrowsOutIcon class="size-3.5" />
                  </span>
                </button>
                <p
                  class="mt-2 line-clamp-1 text-ws-muted text-xs"
                  title={stepText(session)}
                >
                  {stepText(session)}
                </p>
              </section>
            )}
          </For>
        </div>
        <Show when={selected()}>
          {(session) => (
            <LargeView
              session={session()}
              source={source(session())}
              now={now()}
              canApprove={props.state.darfFreigeben}
              me={props.me}
              running={props.running}
              outcome={
                props.outcome?.id === session().id ? props.outcome : null
              }
              act={props.act}
              close={() => {
                setLarge(null);
                props.dismissOutcome();
              }}
            />
          )}
        </Show>
      </div>
    </Show>
  );
}

function EmptyWall() {
  return (
    <div class="ws-card grid min-h-[280px] place-items-center p-8 text-center">
      <div>
        <DesktopIcon class="mx-auto size-8 text-ws-muted" />
        <p class="mt-3 font-medium">{t('workspaceWork.sandboxEmptyTitle')}</p>
        <p class="mt-1 text-sm text-ws-muted">
          {t('workspaceWork.sandboxEmptyText')}
        </p>
      </div>
    </div>
  );
}

function PlaceLine(props: { session: SandboxSession }) {
  const kind = () =>
    props.session.art === 'desktop'
      ? t('workspaceWork.sandboxKindWindows')
      : t('workspaceWork.sandboxKindBrowser');
  return (
    <Show
      when={props.session.modus === 'lokal'}
      fallback={
        <>
          <HardDrivesIcon class="size-[11px] shrink-0" />
          {t('workspaceWork.sandboxPlaceServer', { kind: kind() })}
        </>
      }
    >
      <LaptopIcon class="size-[11px] shrink-0" />
      {t('workspaceWork.sandboxPlaceLocal', {
        name: props.session.lokalBei ?? t('workspaceWork.sandboxYou'),
        kind: kind(),
      })}
    </Show>
  );
}

function Hint(props: { session: SandboxSession }) {
  const text = () =>
    match(props.session.status)
      .with('laeuft', 'fertig', () => null)
      .with('wartet', () =>
        t('workspaceWork.sandboxHintWaiting', {
          approval: props.session.freigabe ?? '',
        })
      )
      .with('pausiert', () => t('workspaceWork.sandboxStatusPausedTitle'))
      .with('uebernommen', () =>
        t('workspaceWork.sandboxHintControlled', {
          name:
            props.session.uebernommen?.wer ?? t('workspaceWork.sandboxSomeone'),
        })
      )
      .with('fehler', () => t('workspaceWork.sandboxStatusError'))
      .exhaustive();
  return (
    <Show when={text()}>
      {(label) => (
        <div
          class={cn(
            'absolute inset-x-0 bottom-0 px-3 py-1.5 font-medium text-[12px] text-[#fff]',
            props.session.status === 'wartet'
              ? 'bg-[#c2410c]/90'
              : 'bg-[rgba(0,0,0,.60)]'
          )}
        >
          {label()}
        </div>
      )}
    </Show>
  );
}

function ActionButton(props: {
  session: SandboxSession;
  action: SandboxAction;
  primary?: boolean;
  running: string | null;
  act: (id: string, action: SandboxAction) => void;
  children: JSX.Element;
}) {
  return (
    <button
      type="button"
      class={cn('ws-btn', props.primary && 'ws-btn-primary')}
      disabled={Boolean(props.running)}
      onClick={() => props.act(props.session.id, props.action)}
    >
      {props.children}
    </button>
  );
}

function LargeView(props: {
  session: SandboxSession;
  source: MonitorSource;
  now: number;
  canApprove: boolean;
  me: string;
  running: string | null;
  outcome: SandboxOutcome | null;
  act: (id: string, action: SandboxAction) => void;
  close: () => void;
}) {
  const openPage = useOpenWorkspacePage();
  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') props.close();
    };
    document.addEventListener('keydown', onKey);
    onCleanup(() => document.removeEventListener('keydown', onKey));
  });
  const progress = () => {
    const view = props.session.ansicht;
    return view.typ === 'demo'
      ? { view, progress: sceneProgress(view.zeit, view.szene, props.now) }
      : null;
  };
  const iControl = () =>
    props.session.status === 'uebernommen' &&
    props.session.uebernommen?.wer === props.me;
  const button = (
    action: SandboxAction,
    content: () => JSX.Element,
    primary = false
  ) => (
    <ActionButton
      session={props.session}
      action={action}
      primary={primary}
      running={props.running}
      act={props.act}
    >
      {content()}
    </ActionButton>
  );
  const place = () =>
    props.session.modus === 'lokal'
      ? t('workspaceWork.sandboxLargeLocal', {
          name: props.session.lokalBei ?? t('workspaceWork.sandboxYou'),
        })
      : t('workspaceWork.sandboxLargeServer');
  const kind = () =>
    props.session.art === 'desktop'
      ? t('workspaceWork.sandboxKindWindows11')
      : t('workspaceWork.sandboxKindBrowser');
  return (
    <Portal>
      <div
        class="fixed inset-0 z-50 grid place-items-center bg-[rgba(0,0,0,.40)] p-3 backdrop-blur-sm"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) props.close();
        }}
      >
        <div
          class="ws-card ws-fade-up grid max-h-[94dvh] w-full max-w-6xl gap-4 overflow-auto !bg-ws-card-solid p-4 lg:grid-cols-[minmax(0,1fr)_300px]"
          role="dialog"
          aria-modal="true"
          aria-label={t('workspaceWork.sandboxScreenOf', {
            name: props.session.agent.name,
          })}
        >
          <div class="min-w-0">
            <div class="mb-2 flex items-center gap-2">
              <Kugel
                size={30}
                zustand={
                  props.session.status === 'laeuft' ? 'arbeitet' : 'ruhe'
                }
                schein={false}
              />
              <div class="min-w-0 flex-1">
                <div class="font-semibold">{props.session.agent.name}</div>
                <div class="text-ws-muted text-xs">
                  {place()} · {kind()}
                </div>
              </div>
              <button
                type="button"
                class="rounded-full p-1.5 text-ws-muted hover:text-ws-ink lg:hidden"
                onClick={() => props.close()}
                aria-label={t('workspaceWork.close')}
              >
                <XIcon class="size-[18px]" />
              </button>
            </div>
            <Monitor
              source={props.source}
              title={t('workspaceWork.sandboxScreenOf', {
                name: props.session.agent.name,
              })}
              hint={<Hint session={props.session} />}
            />
          </div>
          <aside class="min-w-0 space-y-4 text-sm">
            <div class="hidden justify-end lg:flex">
              <button
                type="button"
                class="rounded-full p-1.5 text-ws-muted hover:text-ws-ink"
                onClick={() => props.close()}
                aria-label={t('workspaceWork.close')}
              >
                <XIcon class="size-[18px]" />
              </button>
            </div>
            <div>
              <div class="ws-eyebrow !text-[10px]">
                {t('workspaceWork.sandboxTask')}
              </div>
              <p class="mt-0.5">{props.session.aufgabe}</p>
            </div>
            {/* The dialog dims the island, so its answer shows here too */}
            <Show when={props.outcome}>
              {(outcome) => (
                <Show
                  when={outcome().ok}
                  fallback={<WorkAlert message={outcome().text} />}
                >
                  <p
                    class="flex items-center gap-2 rounded-xl bg-ws-ok-soft px-3 py-2 text-ws-ok"
                    role="status"
                  >
                    <CheckIcon class="size-[15px] shrink-0" />
                    {outcome().text}
                  </p>
                </Show>
              )}
            </Show>
            <Show when={props.session.status === 'wartet'}>
              <div class="rounded-xl bg-ws-warn-soft p-3">
                <div class="font-medium text-ws-warn">
                  {t('workspaceWork.sandboxStatusWaitingTitle')}
                </div>
                <p class="mt-0.5">{props.session.freigabe}</p>
                <Show
                  when={props.canApprove}
                  fallback={
                    <p class="mt-1 text-ws-muted text-xs">
                      {t('workspaceWork.sandboxApproveByLead')}
                    </p>
                  }
                >
                  <div class="mt-2 flex flex-wrap gap-2">
                    {button(
                      'freigeben',
                      () => (
                        <>
                          <ShieldCheckIcon class="size-[15px]" />
                          {t('workspaceWork.approve')}
                        </>
                      ),
                      true
                    )}
                    {button('ablehnen', () => (
                      <>
                        <XIcon class="size-[15px]" />
                        {t('workspaceWork.reject')}
                      </>
                    ))}
                  </div>
                </Show>
              </div>
            </Show>
            <div class="flex flex-wrap gap-2">
              <Show when={props.session.status === 'laeuft'}>
                {button('pausieren', () => (
                  <>
                    <PauseIcon class="size-[15px]" />
                    {t('workspaceWork.sandboxPause')}
                  </>
                ))}
              </Show>
              <Show when={props.session.status === 'pausiert'}>
                {button(
                  'fortsetzen',
                  () => (
                    <>
                      <PlayIcon class="size-[15px]" />
                      {t('workspaceWork.sandboxResume')}
                    </>
                  ),
                  true
                )}
              </Show>
              <Show
                when={
                  props.session.status === 'laeuft' ||
                  props.session.status === 'pausiert'
                }
              >
                {button('uebernehmen', () => (
                  <>
                    <HandIcon class="size-[15px]" />
                    {t('workspaceWork.sandboxTakeOver')}
                  </>
                ))}
              </Show>
              <Show when={iControl()}>
                {button(
                  'zurueckgeben',
                  () => (
                    <>
                      <ArrowUUpLeftIcon class="size-[15px]" />
                      {t('workspaceWork.sandboxHandBack')}
                    </>
                  ),
                  true
                )}
              </Show>
            </div>
            <Show when={iControl()}>
              <p class="text-ws-muted text-xs">
                {t('workspaceWork.sandboxControlNote')}
              </p>
            </Show>
            <Show when={progress()}>
              {(current) => (
                <div>
                  <div class="ws-eyebrow !text-[10px]">
                    {t('workspaceWork.sandboxSteps')}
                  </div>
                  <ol class="mt-1 space-y-1">
                    <For each={current().view.szene.schritte}>
                      {(step, index) => (
                        <li
                          class={cn(
                            'flex gap-2',
                            index() === current().progress.schritt
                              ? 'font-medium'
                              : index() < current().progress.schritt
                                ? 'text-ws-muted'
                                : 'text-ws-muted/70'
                          )}
                        >
                          <span class="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-ws-line text-[10px]">
                            <Switch fallback={index() + 1}>
                              <Match
                                when={index() < current().progress.schritt}
                              >
                                <CheckIcon class="size-2.5" />
                              </Match>
                            </Switch>
                          </span>
                          {step.text}
                        </li>
                      )}
                    </For>
                  </ol>
                </div>
              )}
            </Show>
            <div>
              <div class="ws-eyebrow !text-[10px]">
                {t('workspaceWork.sandboxLog')}
              </div>
              <ul class="mt-1 max-h-40 space-y-1 overflow-auto text-xs">
                <For each={props.session.protokoll}>
                  {(line) => (
                    <li>
                      <span class="text-ws-muted">{clockText(line.wann)}</span>{' '}
                      <b class="font-medium">{line.wer}</b> {line.text}
                    </li>
                  )}
                </For>
              </ul>
            </div>
            <button
              type="button"
              class="inline-block font-medium text-ws-accent-readable text-xs"
              onClick={() => openPage('communication')}
            >
              {t('workspaceWork.sandboxWriteAgent')}
            </button>
          </aside>
        </div>
      </div>
    </Portal>
  );
}
