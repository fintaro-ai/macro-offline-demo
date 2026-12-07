/**
 * `?demo-tour` in a link starts the live agent once the demo is ready:
 * `?demo-tour` or `?demo-tour=tour` plays the whole tour, `?demo-tour=<id>`
 * one chapter (`einstellungen`, `tastatur`, … from `../scripts/index.ts`).
 * The agent is a demo tool, so the parameter also turns `?demo-tools` on
 * (`../../tools.ts`). The installer removes it from the URL and leaves the
 * agent the same note a reload leaves (`resume.ts`); a chapter this layout
 * cannot play ends with the agent's usual message.
 *
 * `?demo-tour-speed=slow|normal|fast` sets the agent's speed for this
 * viewer, as the speed control does (`speed.ts`); it is removed the same way
 * and needs no `?demo-tour` beside it.
 */
import { rememberAfterReload } from './resume';
import {
  DEMO_TOUR_SPEED_PARAM,
  parseAgentSpeed,
  rememberAgentSpeed,
} from './speed';

export const DEMO_TOUR_PARAM = 'demo-tour';

/** The chapter a link's value names; undefined plays the whole tour. */
export function tourChapterId(value: string | null): string | undefined {
  const id = value?.trim().toLowerCase();
  if (!id || id === 'tour' || !/^[a-z0-9-]{1,64}$/.test(id)) return undefined;
  return id;
}

export function applyTourBootParam(): void {
  const url = new URL(location.href);
  const hasTour = url.searchParams.has(DEMO_TOUR_PARAM);
  const hasSpeed = url.searchParams.has(DEMO_TOUR_SPEED_PARAM);
  if (!hasTour && !hasSpeed) return;

  const chapterId = tourChapterId(url.searchParams.get(DEMO_TOUR_PARAM));
  const speed = parseAgentSpeed(url.searchParams.get(DEMO_TOUR_SPEED_PARAM));
  url.searchParams.delete(DEMO_TOUR_PARAM);
  url.searchParams.delete(DEMO_TOUR_SPEED_PARAM);
  history.replaceState(history.state, '', url.href);

  if (speed !== undefined) rememberAgentSpeed(speed);
  if (hasTour) {
    rememberAfterReload({ kind: 'run', chapterId, speed, link: true });
  }
}
