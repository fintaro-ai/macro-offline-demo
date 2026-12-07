/**
 * The answers of the simulation's agent sessions: the scripted answer for
 * the prompt's intent, paced by the simulation clock. Every beat waits on
 * the clock first, so a pause freezes a running turn between tool steps
 * without cancelling it, and a tool "runs" for its time at the chosen
 * speed. Any other session is left to the next provider.
 */
import {
  type AiProvider,
  type Beat,
  registerAiProvider,
} from '../handlers/ai-agents-routines-search/ai/provider';
import { scriptedBeats } from '../handlers/ai-agents-routines-search/ai/scripted';
import type { SimClock } from './clock';

/** The pause before each beat at 1x: reading, deciding the next tool. */
const BEAT_GAP_MS = 700;

function paced(beat: Beat, clock: SimClock): Beat {
  if (beat.kind === 'tool') {
    return {
      ...beat,
      ms: clock.manual ? 0 : Math.round((beat.ms ?? 600) / clock.speed),
    };
  }
  if (beat.kind === 'pause') {
    return {
      ...beat,
      ms: clock.manual ? 0 : Math.round(beat.ms / clock.speed),
    };
  }
  return beat;
}

async function* pacedBeats(
  beats: readonly Beat[],
  clock: SimClock
): AsyncGenerator<Beat> {
  for (const beat of beats) {
    await clock.wait(BEAT_GAP_MS, 'beat');
    yield paced(beat, clock);
  }
}

export function createSimulationProvider(
  clock: SimClock,
  owns: (sessionId: string) => boolean
): AiProvider {
  return {
    id: 'simulation',
    priority: 1_000,
    answer(turn) {
      if (!owns(turn.sessionId)) return undefined;
      return pacedBeats(scriptedBeats(turn), clock);
    },
  };
}

export function registerSimulationProvider(
  clock: SimClock,
  owns: (sessionId: string) => boolean
): () => void {
  return registerAiProvider(createSimulationProvider(clock, owns));
}
