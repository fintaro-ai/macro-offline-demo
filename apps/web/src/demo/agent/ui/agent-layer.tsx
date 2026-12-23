// The live agent in the demo shell: its provider, and the layer that draws
// the cursor, the controls and the panel above everything else. The agent is
// one of the demo's tools: without `?demo-tools` (`../../tools`) the page has
// no agent, no test hook and none of its UI.
import {
  createEffect,
  createMemo,
  on,
  onCleanup,
  onMount,
  type ParentComponent,
  type ParentProps,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { detach } from '../../runtime/timing';
import {
  demoAgentOffered,
  demoKitOffered,
  setDemoLessonOffered,
} from '../../settings/access';
import { isOriginalKit, useBrandStudio } from '../../studio/engine';
import { DEMO_TOOLS } from '../../tools';
import { onDemoShellRequest } from '../../ui/visibility';
import { connectLiveAgent } from '../../webmcp/agent-bridge';
import { connectAgentCalls } from '../call/agent-call';
import { liveAgentCallDeps } from '../call/call-deps';
import type { BrandsSnapshot } from '../core/script';
import { AgentFx } from '../fx/agent-fx';
import { exposeKeyboardApi } from '../keys/test-hook';
import { TrainingContext } from '../lessons/context';
import { exposeFintaroApi } from '../lessons/test-hook';
import { createTraining } from '../lessons/training';
import { PersonaContext } from '../persona/context';
import { offerPersonaHandOver } from '../persona/hand-over';
import { personaForKit } from '../persona/persona';
import { createLiveAgent, exposeAgentApi } from '../runtime/agent';
import { AGENT_UI_ATTRIBUTE } from '../runtime/targets';
import { turnState } from '../show/practice/turn';
import { showState } from '../show/state';
import { ShowLayer } from '../show/ui/show-layer';
import { AgentPanel } from './agent-panel';
import { LiveAgentContext, useLiveAgent } from './context';
import { AgentControls } from './controls';
import { AgentCursor } from './cursor';
import { createExplainSession, ExplainSessionContext } from './explain-session';
import { createExplainVoice, ExplainVoiceContext } from './explain-voice';
import { RecorderBar } from './fintaro-training';
import { KeyboardPracticeBar } from './keyboard-practice';

/** Creates the page's agent and offers it to the shell and to tests. */
function OfferedLiveAgent(props: ParentProps) {
  const studio = useBrandStudio();
  const brands = (): BrandsSnapshot => ({
    activeId: studio.activeKit().id,
    kits: studio
      .kits()
      .filter((kit) => demoKitOffered(kit.id))
      .map((kit) => ({
        id: kit.id,
        name: kit.name,
        featured: kit.status === 'proposal' || isOriginalKit(kit),
      })),
  });

  // Who the agent is follows the applied brand: Fintaro unless the kit has its own.
  const persona = createMemo(() => personaForKit(studio.activeKit().id));
  const training = createTraining();
  const agent = createLiveAgent({ brands, persona });
  // Whether its lines are read aloud: the call window's Mute and a call share it.
  const voice = createExplainVoice();
  // What the call window shows, kept while it unmounts (`explain-session.ts`).
  const explain = createExplainSession(agent, voice);
  // The house AI's chat hands requests it can show to this agent. In a show it
  // answers in words: taking a request over would end the show.
  createEffect(
    on(
      () => showState.on,
      (inShow) => {
        if (inShow) return;
        onCleanup(offerPersonaHandOver((request) => agent.ask(request)));
      }
    )
  );
  // The app's help menu offers the tutorial while there is one.
  createEffect(() => setDemoLessonOffered(agent.lesson() !== undefined));
  onCleanup(() => setDemoLessonOffered(false));

  const openLesson = async () => {
    const chapterId = agent.lesson();
    if (chapterId) await agent.runChapter(chapterId, { learn: true });
  };
  onMount(() => {
    onCleanup(exposeAgentApi(agent));
    onCleanup(exposeFintaroApi(agent, training, persona));
    onCleanup(exposeKeyboardApi());
    // The WebMCP tools play the catalogue's commands through this agent.
    onCleanup(connectLiveAgent(agent));
    // Calling the agent from its conversation (`../call/`).
    const callDeps = liveAgentCallDeps(voice, () => studio.activeKit().appName);
    onCleanup(callDeps.dispose);
    onCleanup(connectAgentCalls(agent, callDeps));
    onCleanup(
      onDemoShellRequest((surface) => {
        if (surface === 'agent') agent.openPanel();
        if (surface === 'lesson') detach(openLesson(), 'the tutorial');
      })
    );
  });

  return (
    <LiveAgentContext.Provider value={agent}>
      <PersonaContext.Provider value={persona}>
        <TrainingContext.Provider value={training}>
          <ExplainVoiceContext.Provider value={voice}>
            <ExplainSessionContext.Provider value={explain}>
              {props.children}
            </ExplainSessionContext.Provider>
          </ExplainVoiceContext.Provider>
        </TrainingContext.Provider>
      </PersonaContext.Provider>
    </LiveAgentContext.Provider>
  );
}

/** The shell without an agent: what it shows when the demo's tools are off. */
function NoLiveAgent(props: ParentProps) {
  return <>{props.children}</>;
}

/**
 * Whether this page has the agent: with the demo's tools, unless the demo's
 * settings hide it (decided per page load, `../../settings`).
 */
const AGENT_OFFERED = DEMO_TOOLS && demoAgentOffered();

/** The page's agent around the demo shell, only with the demo's tools. */
export const LiveAgentProvider: ParentComponent = AGENT_OFFERED
  ? OfferedLiveAgent
  : NoLiveAgent;

/**
 * Everything the agent draws, mounted on the body like the app's dialogs and
 * menus: inside the app's root it would lie under them, and the cursor would
 * vanish whenever one opens. `data-kb-top-layer` keeps an open app dialog
 * from treating a press on the controls as a press outside it. A show moves
 * the whole body (`../show/stage.ts`): the layer then sits beside it, on the
 * document's root, and keeps its own place on screen.
 */
function OfferedLiveAgentLayer() {
  const agent = useLiveAgent();
  /** While visitors work by themselves, a second pointer would confuse. */
  const onlyTheirPointer = () =>
    turnState.phase === 'choosing' ||
    (showState.yours !== undefined && turnState.phase !== 'helping');
  const marker = { [AGENT_UI_ATTRIBUTE]: '' };

  return (
    <Portal mount={showState.on ? document.documentElement : document.body}>
      <div
        {...marker}
        data-kb-top-layer=""
        class="pointer-events-none fixed inset-0 z-custom-cursor-tooltip font-sans text-base text-ink antialiased"
      >
        <ShowLayer />
        <AgentFx />
        <AgentControls />
        <RecorderBar />
        <KeyboardPracticeBar />
        <AgentPanel />
        <Show when={!onlyTheirPointer()}>
          <AgentCursor stage={agent.stage.state} />
        </Show>
      </div>
    </Portal>
  );
}

function NoLiveAgentLayer() {
  return null;
}

/** The agent's layer; nothing without the demo's tools. */
export const LiveAgentLayer = AGENT_OFFERED
  ? OfferedLiveAgentLayer
  : NoLiveAgentLayer;
