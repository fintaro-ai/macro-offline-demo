// The live agent in the demo shell: its provider, and the layer that draws
// the cursor, the controls and the panel above everything else.
import { onCleanup, onMount, type ParentProps } from 'solid-js';
import { isOriginalKit, useBrandStudio } from '../../studio/engine';
import { onDemoShellRequest } from '../../ui/visibility';
import { connectLiveAgent } from '../../webmcp/agent-bridge';
import type { BrandsSnapshot } from '../core/script';
import { AgentFx } from '../fx/agent-fx';
import { createLiveAgent, exposeAgentApi } from '../runtime/agent';
import { AGENT_UI_ATTRIBUTE } from '../runtime/targets';
import { AgentPanel } from './agent-panel';
import { LiveAgentContext, useLiveAgent } from './context';
import { AgentControls } from './controls';
import { AgentCursor } from './cursor';

/** Creates the page's agent and offers it to the shell and to tests. */
export function LiveAgentProvider(props: ParentProps) {
  const studio = useBrandStudio();
  const brands = (): BrandsSnapshot => ({
    activeId: studio.activeKit().id,
    kits: studio.kits().map((kit) => ({
      id: kit.id,
      name: kit.name,
      featured: kit.status === 'proposal' || isOriginalKit(kit),
    })),
  });

  const agent = createLiveAgent({ brands });
  onMount(() => {
    onCleanup(exposeAgentApi(agent));
    onCleanup(
    // The WebMCP tools play the catalogue's commands through this agent.
    onCleanup(connectLiveAgent(agent));
      onDemoShellRequest((surface) => {
        if (surface === 'agent') agent.openPanel();
      })
    );
  });

  return (
    <LiveAgentContext.Provider value={agent}>
      {props.children}
    </LiveAgentContext.Provider>
  );
}

/**
 * Everything the agent draws. `data-kb-top-layer` keeps an open app dialog
 * from treating a press on the controls as a press outside it.
 */
export function LiveAgentLayer() {
  const agent = useLiveAgent();
  const marker = { [AGENT_UI_ATTRIBUTE]: '' };

  return (
    <>
      <div
        {...marker}
        data-kb-top-layer=""
        class="pointer-events-none fixed inset-0 z-custom-cursor-tooltip"
      >
        <AgentFx />
        <AgentControls />
        <AgentCursor stage={agent.stage.state} />
      </div>
      <AgentPanel />
    </>
  );
}
