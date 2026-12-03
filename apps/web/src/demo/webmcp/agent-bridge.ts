/**
 * Where the live agent offers itself to the WebMCP tools. The agent exists
 * only while the demo shell is mounted, so the action tools come and go with
 * it; the read tools need no agent.
 */
import { inEnglish } from '@app/lib/i18n';
import { createSignal } from 'solid-js';
import type { AgentCommand, CommandParams } from '../agent/core/catalogue';
import type { LiveAgent } from '../agent/runtime/agent';
import type { AgentBridge, PerformResult } from './command-tools';

/**
 * Commands whose scenes end in a reload of the page when the parameter
 * differs from what the page has: the run cannot report its end.
 */
const RELOADING_PARAMS: Readonly<Record<string, string>> = {
  'switch-language': 'locale',
};

const ACTIVE_RUNS: ReadonlySet<string> = new Set([
  'running',
  'paused',
  'takeover',
]);

/** The live agent as the tools see it. */
export function bridgeOf(agent: LiveAgent): AgentBridge {
  // Tool calls take turns: a second run would stop the first.
  let turn: Promise<unknown> = Promise.resolve();
  let performing = false;

  const busy = () => ACTIVE_RUNS.has(agent.state.run?.status ?? '');

  const performNow = async (
    command: AgentCommand,
    params: CommandParams
  ): Promise<PerformResult> => {
    // What the agent says it does, in English for the calling agent.
    const reply = inEnglish(() =>
      command.reply(params, agent.catalogue().context)
    );
    // The visitor is watching a tour or a request of their own.
    if (busy()) return { status: 'busy', reply };

    const answer = await agent.perform(command.id, params);
    if (answer.kind !== 'match') {
      return { status: 'failed', reply, error: 'the command is not offered' };
    }
    if (!answer.result) return { status: 'nothing-to-do', reply };
    return {
      status: answer.result.status,
      reply,
      error: answer.result.error,
    };
  };

  return {
    commands: () => agent.catalogue().commands,
    world: () => agent.catalogue().context.world,
    now: () => new Date(),
    busy: () => performing || busy(),
    perform: (command, params) => {
      const result = turn.then(async () => {
        performing = true;
        try {
          return await performNow(command, params);
        } finally {
          performing = false;
        }
      });
      // A failed turn does not hold up the next one.
      turn = result.catch(() => undefined);
      return result;
    },
    reloads: (command, params) => {
      const param = RELOADING_PARAMS[command.id];
      if (!param) return false;
      const wanted = params[param];
      return (
        wanted !== undefined && wanted !== agent.catalogue().context.locale
      );
    },
    stop: () => agent.stop(),
  };
}

const [bridge, setBridge] = createSignal<AgentBridge | undefined>();

/** The live agent's bridge, or undefined while no agent is on the page. Reactive. */
export const liveAgentBridge = bridge;

/** Offers an agent to the tools; returns the function that takes it away. */
export function connectLiveAgent(agent: LiveAgent): () => void {
  const next = bridgeOf(agent);
  setBridge(() => next);
  return () => {
    setBridge((current) => (current === next ? undefined : current));
  };
}
