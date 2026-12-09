/**
 * Seeds the AI, agents, routines and search domain: saved agents, agent
 * sessions with their conversations, routines with runs, the For you feed,
 * connections and runtimes. Runs after the other domains (order 200), so the
 * items its answers cite already exist.
 */
import { seedAgents, seedSessions } from './ai-agents-routines-search/agents';
import { seedRoutines } from './ai-agents-routines-search/routines';
import { registerSeed } from './registry';

registerSeed(
  'ai-agents-routines-search',
  (world, ctx) => {
    seedAgents(world, ctx);
    seedSessions(world, ctx);
    seedRoutines(world, ctx);
  },
  { order: 200, version: 2 }
);
