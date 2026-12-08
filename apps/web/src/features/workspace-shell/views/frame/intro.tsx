import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { queryClient } from '@queries/client';
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { match } from 'ts-pattern';
import type { InselStand } from '../../core/shell-types';
import { workspaceInselOptions } from '../../queries/shell/shell';

/**
 * The intro when the workplace opens: a point of light → the sphere with waves
 * of colour → "Good morning, <name>." word by word → the agents fly out of the
 * sphere with their state → what waits for you → the sphere flies into the
 * island and the mini desktops swing in. Once per browser session; `?intro=1`
 * replays it. Not in automated browsers, not with reduced motion.
 */
const SEEN_KEY = 'ws-intro';
const DATA_TIMEOUT_MS = 2500;

type IntroAgent = { name: string; zeile: string };
type IntroData = {
  agenten: IntroAgent[];
  erledigt: number;
  wartet: string | null;
};

function greetingKey() {
  const hour = new Date().getHours();
  if (hour < 11) return 'morning' as const;
  if (hour < 17) return 'day' as const;
  return 'evening' as const;
}

function waitingText(s: InselStand): string | null {
  const w = s.wartet[0];
  if (!w) return null;
  return match(w)
    .with({ art: 'sandbox' }, (x) => `${x.agent}: ${x.text}`)
    .with({ art: 'anfrage' }, (x) =>
      t('workspaceShell.introRequestFrom', { name: x.von })
    )
    .with({ art: 'wissen' }, (x) =>
      t('workspaceShell.waitKnowledge', { count: x.anzahl })
    )
    .with({ art: 'abnahme' }, (x) =>
      t('workspaceShell.waitAcceptance', { count: x.anzahl })
    )
    .with({ art: 'paperclip' }, (x) =>
      t('workspaceShell.waitTeam', { count: x.anzahl })
    )
    .exhaustive();
}

function prepare(s: InselStand | null): IntroData {
  if (!s) return { agenten: [], erledigt: 0, wartet: null };
  const since = Date.now() - 24 * 3600 * 1000;
  const recent = s.erledigt.filter((e) => Date.parse(e.wann) > since);
  const agenten = s.agenten.slice(0, 4).map((a) => {
    const done = s.erledigt.find((e) => e.agent === a.name);
    let zeile = t('workspaceShell.agentReady');
    if (done) zeile = `✓ ${done.titel}`;
    else if (a.arbeitet && !a.pausiert)
      zeile = a.aufgabe
        ? t('workspaceShell.agentWorkingOn', { task: a.aufgabe })
        : t('workspaceShell.agentWorking');
    else if (a.pausiert) zeile = t('workspaceShell.agentPaused');
    return { name: a.name, zeile };
  });
  return { agenten, erledigt: recent.length, wartet: waitingText(s) };
}

function shouldPlay(): boolean {
  let force = false;
  let seen = false;
  try {
    force = new URLSearchParams(location.search).get('intro') === '1';
    seen = sessionStorage.getItem(SEEN_KEY) === '1';
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    seen = true;
  }
  const automated = navigator.webdriver === true;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return force || !(seen || automated || calm);
}

/** The island's state, or nothing when the backend has none. */
async function fetchState(): Promise<InselStand | null> {
  try {
    return await queryClient.fetchQuery(workspaceInselOptions());
  } catch {
    return null;
  }
}

async function loadData(): Promise<IntroData> {
  const timeout = new Promise<null>((resolve) =>
    setTimeout(() => resolve(null), DATA_TIMEOUT_MS)
  );
  return prepare(await Promise.race([fetchState(), timeout]));
}

export function Intro(props: { name: string }) {
  const [data, setData] = createSignal<IntroData>();
  const [phase, setPhase] = createSignal(0);
  const [gone, setGone] = createSignal(false);
  let core: HTMLDivElement | undefined;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    setPhase(9);
    const html = document.documentElement;
    html.dataset.wsIntro = 'ende';
    const target = document.getElementById('ws-insel')?.getBoundingClientRect();
    if (core && target && target.width > 0) {
      const r = core.getBoundingClientRect();
      const dx =
        target.left +
        Math.min(target.height, 34) / 2 +
        6 -
        (r.left + r.width / 2);
      const dy = target.top + target.height / 2 - (r.top + r.height / 2);
      const s = 30 / r.width;
      core.animate(
        [
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
          {
            transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${s})`,
            opacity: 1,
            offset: 0.85,
          },
          {
            transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${s})`,
            opacity: 0,
          },
        ],
        { duration: 900, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' }
      );
    }
    timers = [
      setTimeout(() => setGone(true), 1000),
      setTimeout(() => delete html.dataset.wsIntro, 2400),
    ];
  };

  const start = (d: IntroData) => {
    setData(d);
    const withAgents = d.agenten.length > 0;
    const plan: [number, number][] = [
      [1, 80],
      [2, 900],
      ...(withAgents
        ? ([
            [3, 2500],
            [4, 3500],
          ] as [number, number][])
        : ([[4, 2700]] as [number, number][])),
      ...(d.wartet
        ? ([[5, withAgents ? 4400 : 3600]] as [number, number][])
        : []),
    ];
    let end = withAgents ? 5600 : 4600;
    if (d.wartet) end = withAgents ? 6400 : 5400;
    timers = plan.map(([p, at]) => setTimeout(() => setPhase(p), at));
    timers.push(setTimeout(finish, end));
  };

  onMount(() => {
    if (!shouldPlay()) return;
    let cancelled = false;
    const run = async () => {
      const d = await loadData();
      if (!cancelled) start(d);
    };
    fireAndForget(run(), 'workspace-shell.intro');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && data()) finish();
    };
    window.addEventListener('keydown', onKey);
    onCleanup(() => {
      cancelled = true;
      timers.forEach(clearTimeout);
      window.removeEventListener('keydown', onKey);
      delete document.documentElement.dataset.wsIntro;
    });
  });

  const reached = (n: number) => phase() >= n && phase() !== 0;
  const firstName = () => props.name.split(' ')[0] ?? props.name;
  const greeting = () =>
    match(greetingKey())
      .with('morning', () => t('workspaceShell.introMorning'))
      .with('day', () => t('workspaceShell.introDay'))
      .with('evening', () => t('workspaceShell.introEvening'))
      .exhaustive();
  const words = () => greeting().split(' ');

  return (
    <Show when={!gone() && data()}>
      {(d) => (
        // Into <body>: above the whole frame, whatever stacking context it sits in
        <Portal>
          <div
            data-workspace-root
            class="ws-intro"
            classList={{
              p1: reached(1),
              p2: reached(2),
              p3: reached(3),
              p4: reached(4),
              p5: reached(5),
              p9: phase() === 9,
            }}
            role="dialog"
            aria-modal="true"
            aria-label={t('workspaceShell.introWelcome', { name: firstName() })}
          >
            <div class="ws-intro-grund" aria-hidden="true" />
            <div class="ws-intro-bluete" aria-hidden="true" />
            <div class="ws-intro-welle" aria-hidden="true" />
            <div class="ws-intro-welle ws-intro-welle-2" aria-hidden="true" />
            <Show when={d().agenten.length > 0}>
              <div class="ws-intro-bahn" aria-hidden="true" />
            </Show>
            <For each={d().agenten}>
              {(a, i) => (
                <div
                  class={`ws-intro-agent ws-intro-agent-${i()}`}
                  style={{ 'transition-delay': `${i() * 0.12}s` }}
                >
                  <span class="ws-intro-agent-kugel" />
                  <span class="min-w-0">
                    <span class="block truncate font-semibold">{a.name}</span>
                    <span class="block truncate text-[rgba(255,255,255,0.7)]">
                      {a.zeile}
                    </span>
                  </span>
                </div>
              )}
            </For>
            <div class="ws-intro-schein" aria-hidden="true" />
            <div ref={core} class="ws-intro-kern" aria-hidden="true">
              <span class="ws-intro-kern-glanz" />
            </div>
            <h1 class="ws-intro-titel">
              <For each={words()}>
                {(word, i) => (
                  <>
                    <span
                      class="ws-intro-wort"
                      style={{ 'transition-delay': `${i() * 0.22}s` }}
                    >
                      {word}
                    </span>{' '}
                  </>
                )}
              </For>
              <span
                class="ws-intro-wort ws-intro-name"
                style={{ 'transition-delay': `${words().length * 0.22}s` }}
              >
                {firstName()}.
              </span>
            </h1>
            <div class="ws-intro-bilanz">
              <Show
                when={d().erledigt > 0}
                fallback={
                  <div class="ws-intro-zahl">
                    {d().agenten.length
                      ? t('workspaceShell.introTeamReady')
                      : t('workspaceShell.introWorkplaceReady')}
                  </div>
                }
              >
                <div class="text-[rgba(255,255,255,0.7)]">
                  {t('workspaceShell.introSince')}
                </div>
                <div class="ws-intro-zahl">
                  {t('workspaceShell.introDone', { count: d().erledigt })}
                </div>
              </Show>
            </div>
            <Show when={d().wartet}>
              {(w) => (
                <div class="ws-intro-wartet">
                  <span class="ws-intro-wartet-punkt" />
                  <span>
                    <b>{t('workspaceShell.introWaiting')}</b> {w()}
                  </span>
                </div>
              )}
            </Show>
            <button type="button" class="ws-intro-weiter" onClick={finish}>
              {t('workspaceShell.introSkip')}
            </button>
          </div>
        </Portal>
      )}
    </Show>
  );
}
