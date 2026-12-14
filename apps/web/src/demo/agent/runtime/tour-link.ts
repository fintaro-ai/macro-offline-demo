/**
 * `?demo-tour` in a link starts the live agent once the demo is ready:
 * `?demo-tour` or `?demo-tour=tour` plays the whole tour, `?demo-tour=<id>`
 * one chapter (`einstellungen`, `tastatur`, … from `../scripts/index.ts`).
 * A valid tour enables the tools for this visit (`../../tools.ts`).
 * The installer removes the parameter from the URL and leaves the
 * agent the same note a reload leaves (`resume.ts`); a chapter this layout
 * cannot play ends with the agent's usual message.
 *
 * `?demo-tour-speed=slow|normal|fast` sets the agent's speed for this
 * viewer, as the speed control does (`speed.ts`); it is removed the same way
 * and needs no `?demo-tour` beside it.
 */
import { rememberAfterReload, takeResumeNote } from './resume';
import {
  DEMO_TOUR_SPEED_PARAM,
  parseAgentSpeed,
  rememberAgentSpeed,
} from './speed';
import { DEMO_TOUR_PARAM, requestedTour } from './tour-request';

export { DEMO_TOUR_PARAM, tourChapterId } from './tour-request';

export function applyTourBootParam(): void {
  const url = new URL(location.href);
  const hasTour = url.searchParams.has(DEMO_TOUR_PARAM);
  const hasSpeed = url.searchParams.has(DEMO_TOUR_SPEED_PARAM);
  if (!hasTour && !hasSpeed) return;

  const tour = requestedTour(url.searchParams);
  const speed = parseAgentSpeed(url.searchParams.get(DEMO_TOUR_SPEED_PARAM));
  url.searchParams.delete(DEMO_TOUR_PARAM);
  url.searchParams.delete(DEMO_TOUR_SPEED_PARAM);
  history.replaceState(history.state, '', url.href);

  if (hasTour && !tour) {
    // A rejected link must not fall through to a previously queued tour.
    takeResumeNote();
    return;
  }
  if (speed !== undefined) rememberAgentSpeed(speed);
  if (tour) rememberAfterReload({ kind: 'run', ...tour, speed, link: true });
}
