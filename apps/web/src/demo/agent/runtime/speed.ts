/**
 * The live agent's speed: four steps the visitor picks in the agent's
 * controls (slow, normal, fast, turbo), remembered per viewer in localStorage
 * under the demo's prefix (kept by resets and language switches), and readable
 * from a link: `?demo-tour-speed=slow|normal|fast|turbo` (`tour-link.ts`). The
 * runner divides every scripted wait by the speed (`core/runner.ts`): pauses,
 * caption holds, cursor flights, clicks and each key typed.
 */
import { DEMO_STORAGE_PREFIX } from '../../store/meta';

export const AGENT_SPEED_STEPS = [
  { id: 'slow', speed: 0.5, labelKey: 'demo.agentSpeedSlow' },
  { id: 'normal', speed: 1, labelKey: 'demo.agentSpeedNormal' },
  { id: 'fast', speed: 1.5, labelKey: 'demo.agentSpeedFast' },
  { id: 'turbo', speed: 2.5, labelKey: 'demo.agentSpeedTurbo' },
] as const;

export type AgentSpeedStep = (typeof AGENT_SPEED_STEPS)[number];
export type AgentSpeedId = AgentSpeedStep['id'];

export const DEFAULT_AGENT_SPEED = 1;
export const AGENT_SPEED_STORAGE_KEY = `${DEMO_STORAGE_PREFIX}agent-speed`;
export const DEMO_TOUR_SPEED_PARAM = 'demo-tour-speed';

/** Numbers outside this range are no speed anyone asked for. */
const SLOWEST = 0.25;
const FASTEST = 4;

/** Words a link may carry, in the languages the user writes. */
const NAMED: Record<string, AgentSpeedId> = {
  slow: 'slow',
  langsam: 'slow',
  normal: 'normal',
  fast: 'fast',
  schnell: 'fast',
  turbo: 'turbo',
  sehrschnell: 'turbo',
};

/** The step nearest to `speed`. */
export function speedStep(speed: number): AgentSpeedStep {
  let nearest: AgentSpeedStep = AGENT_SPEED_STEPS[1];
  for (const step of AGENT_SPEED_STEPS) {
    if (Math.abs(step.speed - speed) < Math.abs(nearest.speed - speed)) {
      nearest = step;
    }
  }
  return nearest;
}

export function speedOf(id: AgentSpeedId): number {
  return AGENT_SPEED_STEPS.find((step) => step.id === id)?.speed ?? 1;
}

/**
 * The speed a link or the storage names: `slow`, `normal`, `fast` (also
 * `langsam`, `schnell`), or a number such as `1.5`, `1,5x`, taken to the
 * nearest step. Undefined for anything else.
 */
export function parseAgentSpeed(
  value: string | null | undefined
): number | undefined {
  const text = value?.trim().toLowerCase();
  if (!text) return undefined;
  const named = NAMED[text];
  if (named) return speedOf(named);

  const number = Number(text.replace(',', '.').replace(/[x×]$/, ''));
  if (!Number.isFinite(number) || number < SLOWEST || number > FASTEST) {
    return undefined;
  }
  return speedStep(number).speed;
}

/** What `ms` of script time takes at `speed`. */
export function atSpeed(ms: number, speed: number): number {
  return ms / Math.max(speed, 0.1);
}

/** The speed this viewer chose last, or normal. */
export function rememberedAgentSpeed(): number {
  try {
    const stored = localStorage.getItem(AGENT_SPEED_STORAGE_KEY);
    return parseAgentSpeed(stored) ?? DEFAULT_AGENT_SPEED;
  } catch {
    return DEFAULT_AGENT_SPEED;
  }
}

/** Remembers the step nearest to `speed` for this viewer. */
export function rememberAgentSpeed(speed: number): void {
  if (!(speed > 0)) return;
  try {
    localStorage.setItem(AGENT_SPEED_STORAGE_KEY, speedStep(speed).id);
  } catch {
    // Without storage the choice lasts as long as the page.
  }
}
