// The Live-Agent panel: ask the agent to show or do something, pick one of
// its suggestions, or start the tour or a chapter. It closes while the agent
// works, so the screen is free for its cursor. A request can also be spoken:
// the microphone (../../voice) turns speech into text in this browser.
import { interfaceLanguage, t } from '@app/lib/i18n';
import PaperPlaneIcon from '@icon/system/regular/paper-plane-right.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import XIcon from '@icon/system/regular/x.svg';
import { ActionDialogShell, Button, Dialog, Input } from '@ui';
import { createSignal, For, Show } from 'solid-js';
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
import { FintaroTrainingSection } from './fintaro-training';
import { KeyboardSection } from './keyboard-practice';
import { AgentSpeedTabs } from './speed-tabs';

/** The last exchanges, enough to see what the agent answered. */
const TRANSCRIPT_LENGTH = 4;

export function AgentPanel() {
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

  return (
    <Dialog
      open={agent.state.panelOpen}
      onOpenChange={(open) => (open ? agent.openPanel() : agent.closePanel())}
      position="center"
      class="w-140"
    >
      <ActionDialogShell data-demo-agent-panel class="relative">
        <ActionDialogShell.Body class="space-y-5">
          <ActionDialogShell.Header class="pr-10">
            <ActionDialogShell.Title>
              <span class="flex items-center gap-2" data-demo-persona-title>
                <PersonaAvatar />
                {persona().name}
                <span
                  data-demo-ai-label
                  class="rounded-full bg-hover px-2 py-0.5 text-xs font-medium text-ink-muted"
                >
                  {declaredRole()}
                </span>
              </span>
            </ActionDialogShell.Title>
            <ActionDialogShell.Description>
              {t('demo.fintaroPanelDescription', { name: persona().name })}
            </ActionDialogShell.Description>
          </ActionDialogShell.Header>

          <Show when={transcript().length > 0}>
            <ul
              data-demo-agent-transcript
              aria-live="polite"
              class="flex flex-col gap-1.5 text-sm"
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

          <form
            class="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              ask(request());
            }}
          >
            <Input
              size="lg"
              aria-label={t('demo.agentInputLabel')}
              placeholder={t('demo.agentInputPlaceholder')}
              value={shownRequest()}
              onInput={(event) => setRequest(event.currentTarget.value)}
              disabled={asking()}
            />
            <Button
              type="submit"
              variant="primary"
              disabled={asking() || !request().trim()}
            >
              <PaperPlaneIcon class="size-4 shrink-0" />
              {t('demo.agentSend')}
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
        </ActionDialogShell.Body>
        <ActionDialogShell.Footer>
          <p class="mr-auto min-w-0 flex-1 text-xs leading-5 text-ink-muted max-sm:basis-full">
            {t('demo.agentPanelHint')}
          </p>
          <AgentSpeedTabs />
          <Button
            type="button"
            variant="primary"
            onClick={() => detach(agent.runTour(), 'the live agent tour')}
          >
            <PlayIcon class="size-4 shrink-0" />
            {t('demo.agentStartTour')}
          </Button>
        </ActionDialogShell.Footer>
        {/* Last in the tab order, so the request field keeps the first focus. */}
        <Dialog.CloseButton
          as={Button}
          variant="ghost"
          size="icon-sm"
          class="absolute top-4 right-4"
          aria-label={t('demo.close')}
        >
          <XIcon class="size-4" />
        </Dialog.CloseButton>
      </ActionDialogShell>
    </Dialog>
  );
}
