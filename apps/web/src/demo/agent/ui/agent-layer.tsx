// The live agent in the demo shell: its provider, and the layer that draws
// the cursor, the controls and the panel above everything else. The agent is
// one of the demo's tools: without `?demo-tools` (`../../tools`) the page has
// no agent, no test hook and none of its UI.
import {
  createMemo,
  onCleanup,
  onMount,
  type ParentComponent,
  type ParentProps,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { demoAgentOffered } from '../../settings/access';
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
    kits: studio.kits().map((kit) => ({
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
  onMount(() => {
    onCleanup(exposeAgentApi(agent));
    onCleanup(exposeFintaroApi(agent, training, persona));
    onCleanup(exposeKeyboardApi());
    // The house AI's chat hands requests it can show to this agent.
    onCleanup(offerPersonaHandOver((request) => agent.ask(request)));
    // The WebMCP tools play the catalogue's commands through this agent.
    onCleanup(connectLiveAgent(agent));
    // Calling the agent from its conversation (`../call/`).
    const callDeps = liveAgentCallDeps(voice, () => studio.activeKit().appName);
    onCleanup(callDeps.dispose);
    onCleanup(connectAgentCalls(agent, callDeps));
    onCleanup(
      onDemoShellRequest((surface) => {
        if (surface === 'agent') agent.openPanel();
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
 * from treating a press on the controls as a press outside it.
 */
function OfferedLiveAgentLayer() {
  const agent = useLiveAgent();
  const marker = { [AGENT_UI_ATTRIBUTE]: '' };

  return (
    <>
      <Portal>
        <div
          {...marker}
          data-kb-top-layer=""
          class="pointer-events-none fixed inset-0 z-custom-cursor-tooltip"
        >
          <AgentFx />
          <AgentControls />
          <RecorderBar />
          <KeyboardPracticeBar />
          <AgentCursor stage={agent.stage.state} />
        </div>
      </Portal>
      <AgentPanel />
    </>
  );
}

function NoLiveAgentLayer() {
  return null;
}

/** The agent's layer; nothing without the demo's tools. */
export const LiveAgentLayer = AGENT_OFFERED
  ? OfferedLiveAgentLayer
  : NoLiveAgentLayer;
