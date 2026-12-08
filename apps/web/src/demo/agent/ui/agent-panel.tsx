// The Live-Agent window: ask the agent to show or do something, pick one of
// its suggestions, or start the tour or a chapter. It is the agent's call
// window (`explain-window.tsx`) before a run: the same card as the app's call
// player (`CallMiniPlayer`), with the agent's tile, a draggable title row and
// the controls at its foot, extended by the request field, the suggestions
// and the practice sections. It is no dialog: the app stays usable beside it.
// It closes while the agent works, so the screen is free for its cursor, and
// the call window takes its place. A request can also be spoken: the
// microphone (../../voice) turns speech into text in this browser.
import { interfaceLanguage, t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { isMobileWidth } from '@core/mobile/mobileWidth';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import CornersInIcon from '@icon/system/regular/corners-in.svg';
import DotsThreeIcon from '@icon/system/regular/dots-three.svg';
import PaperPlaneIcon from '@icon/system/regular/paper-plane-right.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import { Button, cn, Dropdown, Input } from '@ui';
import { createSignal, For, onMount, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { detach } from '../../runtime/timing';
import { voiceLanguageFor } from '../../voice/core/types';
import { createVoiceInputState } from '../../voice/create-voice-input';
import { VoiceButton } from '../../voice/voice-button';
import { backendChoice, claudeModelName } from '../backend/choice';
import { usePersona } from '../persona/context';
import { PersonaAvatar } from '../persona/persona-avatar';
import { AgentBackendSection } from './backend-section';
import { useLiveAgent } from './context';
import { useExplainSession } from './explain-session';
import { cornerStyle, DESKTOP_INSETS, PHONE_INSETS } from './explain-window';
import {
  CORNER_ORDER,
  type Corner,
  PHONE_CORNERS,
} from './explain-window-model';
import { FintaroTrainingSection } from './fintaro-training';
import { KeyboardSection } from './keyboard-practice';
import { AgentSpeedTabs } from './speed-tabs';

/** The last exchanges, enough to see what the agent answered. */
const TRANSCRIPT_LENGTH = 4;
/** The window's default corner, where the call window opens too. */
const HOME_CORNER: Corner = 'bottom-right';

export function AgentPanel() {
  const agent = useLiveAgent();
  return (
    <Show when={agent.state.panelOpen}>
      <AgentPanelWindow />
    </Show>
  );
}

function AgentPanelWindow() {
  const agent = useLiveAgent();
  const persona = usePersona();
  const [request, setRequest] = createSignal('');
  const [asking, setAsking] = createSignal(false);

  const send = async (text: string) => {
    if (!text.trim() || asking()) return;
    setAsking(true);
    setRequest('');
    try {
      await agent.ask(text);
    } finally {
      setAsking(false);
    }
  };
  const ask = (text: string) => detach(send(text), 'the live agent request');

  // One spoken request at a time: its final text is sent like a typed one and
  // the microphone closes, because the panel closes while the agent works.
  const voice = createVoiceInputState({
    // Speech in the interface language (`auto` hears German and English).
    options: () => ({
      language: voiceLanguageFor(interfaceLanguage()),
      model: 'fast',
    }),
    onFinal: (final) => {
      queueMicrotask(() => voice.cancel());
      ask(final.text);
    },
  });
  /** The words being spoken show in the field until they are sent. */
  const shownRequest = () => voice.partial()?.text ?? request();

  /** The role always says it is an AI; a role that already does is not doubled. */
  const declaredRole = () => {
    const ai = t('demo.fintaroAiLabel');
    const role = t(persona().roleKey);
    return role.startsWith(ai) ? role : `${ai} · ${role}`;
  };

  const suggestions = () => {
    const offered = agent.state.lastAnswer?.suggestions ?? [];
    return offered.length > 0 ? offered : agent.suggestions();
  };
  const transcript = () => agent.state.transcript.slice(-TRANSCRIPT_LENGTH);
  /** Who is choosing: the model picked in the Model section. */
  const thinkingText = () =>
    match(backendChoice().backend)
      .with('chrome', () => t('demo.agentThinkingChrome'))
      .with('anthropic', () =>
        t('demo.agentThinkingClaude', {
          model: claudeModelName(backendChoice().claudeModel),
        })
      )
      .with('scripted', () => t('demo.agentThinking'))
      .exhaustive();

  const session = useExplainSession();
  const phone = () => isTouchDevice() && isMobileWidth();
  const corners = () => (phone() ? PHONE_CORNERS : CORNER_ORDER);
  /** The corner shown: a phone keeps above its dock, whatever the desktop picked. */
  const shownCorner = (): Corner =>
    corners().includes(session.corner())
      ? session.corner()
      : (corners()[0] ?? HOME_CORNER);

  // The window is dragged by its title row and settles in the nearest corner,
  // as the call player does.
  const [drag, setDrag] = createSignal<{ dx: number; dy: number }>();
  let dragFrom: { x: number; y: number } | undefined;
  const onDragStart = (event: PointerEvent) => {
    if ((event.target as Element).closest('button, a, [role="menu"]')) return;
    dragFrom = { x: event.clientX, y: event.clientY };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const onDragMove = (event: PointerEvent) => {
    if (!dragFrom) return;
    setDrag({ dx: event.clientX - dragFrom.x, dy: event.clientY - dragFrom.y });
  };
  const finishDrag = (event: PointerEvent, cancelled = false) => {
    if (!dragFrom) return;
    dragFrom = undefined;
    setDrag(undefined);
    if (cancelled) return;
    const vertical = event.clientY < window.innerHeight / 2 ? 'top' : 'bottom';
    const side = event.clientX < window.innerWidth / 2 ? 'left' : 'right';
    const next = `${vertical}-${side}` as Corner;
    if (corners().includes(next)) session.setCorner(next);
  };

  let field: HTMLInputElement | undefined;
  // The request field has the first focus, unless a phone would raise its keyboard.
  onMount(() => {
    if (!isTouchDevice()) field?.focus();
  });

  return (
    <div
      data-demo-agent-panel
      role="region"
      aria-label={t('demo.agentWindowLabel', { name: persona().name })}
      class={cn(
        'menu-surface pointer-events-auto fixed flex flex-col overflow-hidden rounded-2xl text-ink',
        phone() ? 'w-[min(24rem,calc(100vw-16px))]' : 'w-104'
      )}
      style={{
        ...cornerStyle(
          shownCorner(),
          phone() ? PHONE_INSETS : DESKTOP_INSETS,
          phone()
        ),
        'max-height': phone() ? '70dvh' : 'min(46rem, calc(100dvh - 32px))',
        transform: drag()
          ? `translate(${drag()?.dx}px, ${drag()?.dy}px)`
          : undefined,
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') agent.closePanel();
      }}
    >
      <div
        data-demo-agent-panel-title
        class="flex shrink-0 touch-none cursor-grab items-center gap-2 px-3 py-2"
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={(event) => finishDrag(event)}
        onPointerCancel={(event) => finishDrag(event, true)}
      >
        <span
          class="flex min-w-0 flex-1 items-center gap-2"
          data-demo-persona-title
        >
          <span class="truncate text-sm font-semibold">{persona().name}</span>
          <span
            data-demo-ai-label
            class="truncate rounded-full bg-hover px-2 py-0.5 text-xs font-medium text-ink-muted"
          >
            {declaredRole()}
          </span>
        </span>
        <Dropdown placement="bottom-end">
          <Dropdown.Trigger
            variant="ghost"
            size="icon-xs"
            aria-label={t('calls.more')}
          >
            <DotsThreeIcon class="size-4" />
          </Dropdown.Trigger>
          <Dropdown.Content>
            <Dropdown.Group>
              <Dropdown.Item
                disabled={shownCorner() === HOME_CORNER}
                onSelect={() => session.setCorner(HOME_CORNER)}
              >
                <ArrowCounterClockwiseIcon class="size-4" />
                <span>{t('demo.agentWindowResetPosition')}</span>
              </Dropdown.Item>
            </Dropdown.Group>
          </Dropdown.Content>
        </Dropdown>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t('demo.close')}
          tooltip={t('demo.close')}
          onClick={agent.closePanel}
        >
          <CornersInIcon class="size-4" />
        </Button>
      </div>

      <div
        data-demo-agent-panel-body
        class="flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        {/* The agent's tile, as a call's video tile: the picture, the name. */}
        <div
          class={cn(
            'relative mx-2 flex min-h-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-panel',
            agent.state.thinking &&
              'outline-2 -outline-offset-2 outline-success'
          )}
        >
          <PersonaAvatar class="size-16 text-2xl" />
          <span class="absolute bottom-2 left-2 max-w-[calc(100%-16px)] truncate rounded bg-surface/80 px-2 py-1 text-sm">
            {persona().name}
          </span>
        </div>
        <p class="px-3 pt-2 text-xs text-ink-muted">
          {t('demo.fintaroPanelDescription', { name: persona().name })}
        </p>

        <Show when={transcript().length > 0}>
          <ul
            data-demo-agent-transcript
            aria-live="polite"
            class="flex max-h-48 flex-col gap-1.5 overflow-y-auto px-3 pt-2 text-sm"
          >
            <For each={transcript()}>
              {(entry) => (
                <li
                  class={
                    entry.from === 'visitor'
                      ? 'self-end rounded-xl bg-accent-bg px-3 py-1.5 text-ink'
                      : 'self-start rounded-xl bg-hover px-3 py-1.5 text-ink'
                  }
                >
                  {entry.text}
                </li>
              )}
            </For>
            <Show when={agent.state.thinking}>
              <li class="self-start text-xs text-ink-muted">
                {thinkingText()}
              </li>
            </Show>
          </ul>
        </Show>

        <div class="flex flex-col gap-3 px-3 py-3">
          <form
            class="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              ask(request());
            }}
          >
            <Input
              ref={field}
              aria-label={t('demo.agentInputLabel')}
              placeholder={t('demo.agentInputPlaceholder')}
              value={shownRequest()}
              onInput={(event) => setRequest(event.currentTarget.value)}
              disabled={asking()}
            />
            <Button
              type="submit"
              variant="primary"
              size="icon-md"
              aria-label={t('demo.agentSend')}
              tooltip={t('demo.agentSend')}
              disabled={asking() || !request().trim()}
            >
              <PaperPlaneIcon class="size-4 shrink-0" />
            </Button>
          </form>

          <VoiceButton voice={voice} transcript={false} />

          <section class="flex flex-col gap-2">
            <h3 class="text-[13px] font-medium text-ink">
              {t('demo.agentSuggestions')}
            </h3>
            <div class="flex flex-wrap gap-1.5">
              <For each={suggestions()}>
                {(suggestion) => (
                  <Button
                    variant="secondary"
                    size="sm"
                    class="max-w-full"
                    disabled={asking()}
                    onClick={() => ask(suggestion)}
                  >
                    <span class="truncate">{suggestion}</span>
                  </Button>
                )}
              </For>
            </div>
          </section>
        </div>

        <div class="flex flex-col gap-4 border-t border-edge-muted px-3 py-3">
          <FintaroTrainingSection />

          <KeyboardSection />

          <AgentBackendSection />

          <section class="flex flex-col gap-2">
            <h3 class="text-[13px] font-medium text-ink">
              {t('demo.agentChapters')}
            </h3>
            <ul class="flex flex-col gap-1">
              <For each={agent.chapters()}>
                {(chapter) => (
                  <li class="flex items-center gap-3">
                    <span class="flex min-w-0 flex-1 flex-col">
                      <span class="text-sm font-medium text-ink">
                        {chapter.title}
                      </span>
                      <span class="text-xs leading-5 text-ink-muted">
                        {chapter.summary}
                      </span>
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={t('demo.agentStartChapter', {
                        chapter: chapter.title,
                      })}
                      onClick={() =>
                        detach(
                          agent.runChapter(chapter.id),
                          'the live agent chapter'
                        )
                      }
                    >
                      <PlayIcon class="size-3.5 shrink-0" />
                      {t('demo.agentStart')}
                    </Button>
                  </li>
                )}
              </For>
            </ul>
          </section>
        </div>
      </div>

      {/* The controls at the foot, where a call has its own. */}
      <div class="flex shrink-0 flex-col gap-1.5 border-t border-edge-muted p-2">
        <p class="px-1 text-xs leading-5 text-ink-muted">
          {t('demo.agentPanelHint')}
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <AgentSpeedTabs />
          <span class="flex-1" />
          <Button
            type="button"
            variant="primary"
            onClick={() => detach(agent.runTour(), 'the live agent tour')}
          >
            <PlayIcon class="size-4 shrink-0" />
            {t('demo.agentStartTour')}
          </Button>
        </div>
      </div>
    </div>
  );
}
