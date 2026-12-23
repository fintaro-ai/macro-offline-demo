import { interfaceLanguage } from '@app/lib/i18n';
import { lazy } from '@core/util/lazy';
import ArrowLeftIcon from '@icon/system/regular/arrow-left.svg';
import LockIcon from '@icon/system/regular/lock-simple.svg';
import MicIcon from '@icon/system/regular/microphone.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import StopIcon from '@icon/system/regular/stop.svg';
import WaveformIcon from '@icon/system/regular/waveform.svg';
import { Badge, Button, Card, Checkbox, cn, Input, Tabs } from '@ui';
import {
  batch,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
  Suspense,
} from 'solid-js';
import { type DemoLocale, demoLocaleFor, isDemoLocale } from '../store/types';
import { meetingAiName } from './ai-name';
import {
  createMeetingEngine,
  type MeetingEvent,
  type MeetingStatus,
} from './meeting-engine.mjs';
import { Playback } from './playback';
import { INTERVAL_MS, pilotMeeting } from './scenario';

const VoiceTest = lazy(() => import('./voice-test'));
type Line = Extract<MeetingEvent, { type: 'line' }>;
type Insight = Extract<MeetingEvent, { type: 'insight' }>;
type Turn = Line | { type: 'draft'; text: string };

function timestamp(index: number) {
  const seconds = (index * INTERVAL_MS) / 1000;
  return [Math.floor(seconds / 60), seconds % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

export default function MeetingLive() {
  const requested = new URLSearchParams(location.search).get('meeting-live');
  const [locale, setLocale] = createSignal<DemoLocale>(
    isDemoLocale(requested) ? requested : demoLocaleFor(interfaceLanguage())
  );
  const say = (de: string, en: string) => (locale() === 'de' ? de : en);
  const aiName = meetingAiName();
  const script = createMemo(() => pilotMeeting(locale()));
  const [source, setSource] = createSignal(locale());
  const [status, setStatus] = createSignal<MeetingStatus | 'idle'>('idle');
  const [turns, setTurns] = createSignal<Turn[]>([]);
  const [insights, setInsights] = createSignal<Insight[]>([]);
  const [draft, setDraft] = createSignal('');
  const [voice, setVoice] = createSignal(false);
  const [error, setError] = createSignal(false);
  const [following, setFollowing] = createSignal(true);
  // Remount audio controls on pause, exit or a language change to stop playback.
  const playback = createMemo(() => ({ language: locale(), status: status() }));
  const running = () => status() === 'running';
  const active = () => running() || status() === 'paused';
  const current = createMemo(() =>
    turns()
      .filter((turn): turn is Line => turn.type === 'line')
      .at(-1)
  );
  const count = () => (current()?.index ?? -1) + 1;
  const tasks = createMemo(() => insights().filter((item) => item.task));
  const decisions = createMemo(() =>
    insights().filter((item) => item.decision)
  );
  const prompt = createMemo(() =>
    insights()
      .filter((item) => item.suggestion)
      .at(-1)
  );
  const localize = (item: Insight) =>
    source() === locale() ? item : script()[item.index].insight;
  const suggestion = () => {
    const latest = prompt();
    return latest && localize(latest).suggestion;
  };
  let transcript: HTMLDivElement | undefined;
  let input: HTMLInputElement | undefined;

  const label = () =>
    ({
      idle: say('Bereit', 'Ready'),
      running: say('Läuft', 'Playing'),
      paused: say('Pausiert', 'Paused'),
      ended: say('Abgeschlossen', 'Complete'),
      stopped: say('Beendet', 'Stopped'),
      revoked: say('Verworfen', 'Cleared'),
    })[status()];

  function jumpToLatest() {
    setFollowing(true);
    queueMicrotask(() => {
      if (transcript) transcript.scrollTop = transcript.scrollHeight;
    });
  }

  function append(turn: Turn) {
    setTurns((list) => [...list, turn]);
    if (following() || turn.type === 'draft') jumpToLatest();
  }

  function clear() {
    setTurns([]);
    setInsights([]);
    setDraft('');
    setVoice(false);
    setError(false);
    setFollowing(true);
  }

  function onEvent(event: MeetingEvent) {
    switch (event.type) {
      case 'line':
        append(event);
        break;
      case 'insight':
        setInsights((items) => [...items, event]);
        break;
      case 'status':
        setStatus(event.status);
        if (event.status !== 'running') setVoice(false);
        if (event.status === 'revoked') clear();
        break;
      case 'error':
        setError(true);
        break;
    }
  }

  // No live adapters. Only scripted turns go through the shared engine.
  const engine = createMeetingEngine({ onEvent });
  function start() {
    if (active()) return;
    batch(() => {
      clear();
      setSource(locale());
      engine.start({
        id: 'demo',
        mode: 'demo',
        consent: true,
        lines: script(),
        intervalMs: INTERVAL_MS,
      });
    });
  }

  function discard() {
    batch(() => {
      if (!engine.revoke()) {
        clear();
        setStatus('revoked');
      }
    });
  }

  function leave() {
    discard();
    const url = new URL(location.href);
    url.searchParams.delete('meeting-live');
    location.assign(url.href);
  }

  function edit(text: string) {
    setDraft(text.slice(0, 500));
    queueMicrotask(() => input?.focus());
  }

  function add() {
    const text = draft().trim();
    if (!active() || !text || voice()) return;
    append({ type: 'draft', text });
    edit('');
  }

  onMount(() => {
    const title = document.title;
    document.title = `Meeting Live · ${aiName}`;
    const hide = () => {
      if (document.hidden && running()) engine.pause();
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', discard);
    onCleanup(() => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', discard);
      document.title = title;
      engine.stop();
    });
  });

  return (
    <main
      data-testid="meeting-live"
      data-meeting-live
      data-status={status()}
      lang={locale()}
      class="fixed inset-0 overflow-y-auto bg-panel text-sm text-ink"
    >
      <div class="mx-auto flex min-h-full max-w-6xl flex-col gap-4 px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sm:gap-6 sm:px-7">
        <header class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-md"
              data-testid="meeting-exit"
              aria-label={say('Zurück zur Demo', 'Back to demo')}
              onClick={leave}
            >
              <ArrowLeftIcon class="size-4" />
            </Button>
            <h1 class="text-lg font-semibold">Meeting Live</h1>
            <Badge variant="secondary" size="xs">
              Demo
            </Badge>
          </div>
          <Tabs<DemoLocale>
            aria-label={say('Sprache', 'Language')}
            options={[
              { value: 'de', label: 'DE' },
              { value: 'en', label: 'EN' },
            ]}
            value={locale()}
            onChange={(next) => {
              setVoice(false);
              setLocale(next);
            }}
            size="sm"
          />
        </header>

        <section class="flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="space-y-1">
              <h2 class="text-2xl font-semibold tracking-tight">
                {say('Kalender · Pilotstart', 'Calendar · Pilot launch')}
              </h2>
              <p class="text-ink-muted">
                {say('Simuliertes Gespräch', 'Simulated conversation')}
                {' · '}
                {timestamp(script().length)}
                {' · '}
                {say(
                  'Kein Mitschnitt, kein Versand',
                  'No recording or sending'
                )}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span
                role="status"
                data-testid="meeting-status"
                class="inline-flex items-center gap-2 px-2"
              >
                <span
                  class={cn(
                    'size-2 rounded-full',
                    running() ? 'bg-accent' : 'bg-ink/30'
                  )}
                />
                {label()}
              </span>
              <Show
                when={active()}
                fallback={
                  <Button
                    data-testid="meeting-start"
                    variant="accent"
                    onClick={start}
                  >
                    <PlayIcon class="size-4" />
                    {count()
                      ? say('Erneut abspielen', 'Replay')
                      : say(`${aiName} einladen`, `Invite ${aiName}`)}
                  </Button>
                }
              >
                <Show
                  when={running()}
                  fallback={
                    <Button
                      data-testid="meeting-resume"
                      onClick={() => engine.resume()}
                    >
                      <PlayIcon class="size-4" /> {say('Fortsetzen', 'Resume')}
                    </Button>
                  }
                >
                  <Button
                    data-testid="meeting-pause"
                    variant="secondary"
                    onClick={() => engine.pause()}
                  >
                    <PauseIcon class="size-4" /> Pause
                  </Button>
                </Show>
                <Button
                  data-testid="meeting-stop"
                  variant="outline"
                  onClick={() => engine.stop()}
                >
                  <StopIcon class="size-4" /> {say('Beenden', 'End')}
                </Button>
              </Show>
            </div>
          </div>
          <div
            role="progressbar"
            aria-label={say('Gesprächsfortschritt', 'Meeting progress')}
            aria-valuenow={count()}
            aria-valuemax={script().length}
            class="flex gap-1"
          >
            <For each={script()}>
              {(_, index) => (
                <span
                  class={cn(
                    'h-1 flex-1 rounded-full',
                    index() < count() ? 'bg-accent' : 'bg-ink/10'
                  )}
                />
              )}
            </For>
          </div>
          <Show when={error()}>
            <p role="alert">
              {say(
                'Demo konnte nicht starten. Bitte erneut versuchen.',
                'Could not start the demo. Try again.'
              )}
            </p>
          </Show>
        </section>

        <div class="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-6">
          <Card variant="raised" class="overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-edge-muted px-4 py-3">
              <h2 class="flex items-center gap-2 font-semibold">
                <WaveformIcon class="size-5 text-accent" />
                {say('Gespräch', 'Conversation')}
              </h2>
              <span class="text-xs tabular-nums text-ink-muted">
                {count()} / {script().length}
              </span>
            </div>

            <div
              ref={transcript}
              role="log"
              aria-label={say('Gesprächsverlauf', 'Transcript')}
              data-testid="meeting-transcript"
              class="h-[clamp(13rem,38dvh,26rem)] space-y-4 overflow-y-auto overscroll-contain px-4 py-4 [overflow-anchor:none] lg:h-[clamp(20rem,49dvh,36rem)]"
              onScroll={(event) => {
                const node = event.currentTarget;
                setFollowing(
                  node.scrollHeight - node.clientHeight - node.scrollTop < 36
                );
              }}
            >
              <For
                each={turns()}
                fallback={
                  <div class="flex h-full flex-col items-center justify-center gap-3 text-center">
                    <div class="flex -space-x-1.5" aria-hidden="true">
                      <For each={['M', 'N', 'A']}>
                        {(initial) => (
                          <span class="grid size-10 place-items-center rounded-full border-2 border-surface bg-panel font-medium">
                            {initial}
                          </span>
                        )}
                      </For>
                    </div>
                    <p class="font-medium">Mila · Noah · Ari</p>
                    <p class="max-w-xs text-sm leading-6 text-ink-muted">
                      {say(
                        `Wer testet den neuen Kalender zuerst? Laden Sie ${aiName} ein, um die Demo zu starten. Das Mikrofon bleibt aus.`,
                        `Who should try the new calendar first? Invite ${aiName} to start the demo. Your microphone stays off.`
                      )}
                    </p>
                  </div>
                }
              >
                {(turn) => (
                  <article
                    data-testid="meeting-line"
                    data-source={turn.type}
                    class="flex items-start gap-3"
                  >
                    <span
                      aria-hidden="true"
                      class={cn(
                        'grid size-8 shrink-0 place-items-center rounded-full text-xs font-medium',
                        turn.type === 'line' ? 'bg-ink/5' : 'bg-accent/15'
                      )}
                    >
                      {turn.type === 'line'
                        ? turn.speaker.charAt(0)
                        : say('Sie', 'You')}
                    </span>
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-2 text-xs">
                        <strong class="font-semibold">
                          {turn.type === 'line'
                            ? turn.speaker
                            : say('Sie · nur hier', 'You · local only')}
                        </strong>
                        {turn.type === 'line' && (
                          <span class="tabular-nums text-ink-muted">
                            {timestamp(turn.index)}
                          </span>
                        )}
                      </div>
                      <p class="mt-1 leading-6 [overflow-wrap:anywhere]">
                        {turn.type === 'line' && locale() !== source()
                          ? script()[turn.index].text
                          : turn.text}
                      </p>
                    </div>
                  </article>
                )}
              </For>
            </div>

            <Show when={!following()}>
              <Button variant="link" size="sm" onClick={jumpToLatest}>
                {say('Zum neuesten Beitrag', 'Jump to latest')}
              </Button>
            </Show>
            <div class="flex flex-col gap-2 border-t border-edge-muted p-3">
              <div class="flex flex-wrap items-center justify-between gap-1">
                <Button
                  data-testid="meeting-voice"
                  variant="secondary"
                  size="sm"
                  aria-expanded={voice()}
                  disabled={!running()}
                  onClick={() => setVoice(!voice())}
                >
                  <MicIcon class="size-4" />{' '}
                  {say('Stimme testen', 'Test voice')}
                </Button>
                <Show when={count() > 0 && !voice() && playback()} keyed>
                  {(mode) => (
                    <Playback locale={mode.language} index={count() - 1} />
                  )}
                </Show>
              </div>
              <Show when={voice()}>
                <Suspense fallback={<p>{say('Mikrofon …', 'Microphone …')}</p>}>
                  <VoiceTest
                    locale={locale()}
                    onDraft={(text) =>
                      edit([draft(), text].filter(Boolean).join(' '))
                    }
                    onClose={() => setVoice(false)}
                  />
                </Suspense>
              </Show>
              <div class="flex min-w-0 items-center gap-2">
                <Input
                  ref={input}
                  class="min-w-0 flex-1"
                  data-testid="meeting-input"
                  value={draft()}
                  disabled={!active() || voice()}
                  autocomplete="off"
                  spellcheck={false}
                  maxlength={500}
                  aria-label={say(
                    'Eigener Demobeitrag',
                    'Your demo contribution'
                  )}
                  placeholder={say(
                    'Demobeitrag eingeben …',
                    'Type a demo contribution…'
                  )}
                  onInput={(event) => setDraft(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.isComposing) {
                      event.preventDefault();
                      add();
                    }
                  }}
                />
                <Button
                  data-testid="meeting-add"
                  variant="secondary"
                  disabled={!active() || voice() || !draft().trim()}
                  onClick={add}
                >
                  {say('Einfügen', 'Add')}
                </Button>
              </div>
              <p class="text-xs leading-5 text-ink-muted">
                {say(
                  'Nur Beispieldaten verwenden. Eigene Beiträge bleiben in dieser Ansicht.',
                  'Use sample data only. Your entries stay in this view.'
                )}
              </p>
            </div>
          </Card>

          <aside
            class="contents min-w-0 flex-col gap-4 lg:flex"
            aria-label={aiName}
          >
            <Card
              variant="raised"
              data-testid="meeting-assistant"
              class="order-first gap-3 p-4"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="flex items-center gap-2 font-semibold">
                  <span class="grid size-8 place-items-center rounded-full bg-accent/15">
                    <SparkleIcon class="size-5 text-accent" />
                  </span>
                  {aiName}
                </h2>
                <Badge variant="accent" size="xs">
                  Astra Low · Demo
                </Badge>
              </div>
              <div class="rounded-xl bg-accent/5 p-3">
                <p class="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                  <LockIcon class="size-3.5" />{' '}
                  {say('Vorschlag nur für Sie', 'Private suggestion')}
                </p>
                <p
                  data-testid="meeting-suggestion"
                  aria-live="polite"
                  class="mt-2 text-base font-medium leading-6"
                >
                  {suggestion() ??
                    say(
                      'Die Rückfragen folgen dem vorbereiteten Demogespräch.',
                      'Suggestions follow the scripted conversation.'
                    )}
                </p>
              </div>
              <Show when={active() && prompt()}>
                {(item) => (
                  <Button
                    data-testid="meeting-use-suggestion"
                    variant="secondary"
                    disabled={voice() || Boolean(draft())}
                    onClick={() => edit(localize(item()).suggestion ?? '')}
                  >
                    {say('Als Entwurf übernehmen', 'Use as draft')}
                  </Button>
                )}
              </Show>
            </Card>

            <Card variant="raised" class="divide-y divide-edge-muted">
              <section class="space-y-3 p-4" data-testid="meeting-tasks">
                <h2 class="flex items-center gap-2 font-semibold">
                  {say('Aufgaben', 'Tasks')}{' '}
                  <Badge variant="secondary" size="xs">
                    {tasks().length}
                  </Badge>
                </h2>
                <div class="flex flex-col gap-3" aria-live="polite">
                  <For
                    each={tasks()}
                    fallback={
                      <p class="text-ink-muted">
                        {say(
                          'Noch keine Aufgaben vereinbart.',
                          'No tasks agreed yet.'
                        )}
                      </p>
                    }
                  >
                    {(item) => (
                      <Checkbox data-testid="meeting-task" class="items-start">
                        <Checkbox.Control class="mt-0.5" />
                        <Checkbox.Label class="cursor-pointer leading-5 data-checked:text-ink-muted data-checked:line-through">
                          {localize(item).task}
                        </Checkbox.Label>
                      </Checkbox>
                    )}
                  </For>
                </div>
              </section>
              <section class="space-y-3 p-4" data-testid="meeting-decisions">
                <h2 class="flex items-center gap-2 font-semibold">
                  {say('Entscheidungen', 'Decisions')}{' '}
                  <Badge variant="secondary" size="xs">
                    {decisions().length}
                  </Badge>
                </h2>
                <div class="space-y-3" aria-live="polite">
                  <For
                    each={decisions()}
                    fallback={
                      <p class="text-ink-muted">
                        {say(
                          'Noch keine Entscheidung getroffen.',
                          'No decisions yet.'
                        )}
                      </p>
                    }
                  >
                    {(item) => (
                      <p
                        class="flex items-baseline gap-3 leading-5"
                        data-testid="meeting-decision"
                      >
                        <span class="text-xs tabular-nums text-ink-muted">
                          {timestamp(item.index)}
                        </span>
                        {localize(item).decision}
                      </p>
                    )}
                  </For>
                </div>
              </section>
            </Card>
            <Show when={count()}>
              <Button
                data-testid="meeting-revoke"
                variant="danger-ghost"
                aria-label={say(
                  'Freigabe widerrufen und Verlauf löschen',
                  'Revoke consent and clear history'
                )}
                onClick={discard}
              >
                {say('Widerrufen und löschen', 'Revoke and clear')}
              </Button>
            </Show>
          </aside>
        </div>
      </div>
    </main>
  );
}
