/**
 * The link a presenter copies from "Demo anpassen": the choice of parts
 * (`choiceLink`), plus what else the next visitor should land in. Every
 * parameter is one the installer reads once and removes:
 *
 * - `?demo-brand=<kit id>`: the Branding Studio kit (`studio/engine/brand-request.ts`)
 * - `?demo-start=onboarding|signed-in|signed-out`: how the demo starts (`lifecycle.ts`)
 * - `?demo-locale=<language>`: interface language and its world (`lifecycle.ts`)
 * - `?demo-tour[=<chapter>]`: the live agent plays the tour or one chapter
 *   (`agent/runtime/tour-link.ts`); it turns the demo tools on
 * - `?demo-tour-speed=slow|normal|fast`: the agent's speed, with a tour only
 * - `#/<route>`: the page the demo opens on
 */
import type { AgentSpeedId } from '../agent/runtime/speed';
import type { DemoStartFlow } from '../store/meta';
import { choiceLink, type DemoChoice } from './choice';

export type DemoLinkOptions = {
  brand?: string;
  start?: DemoStartFlow;
  language?: string;
  /** `tour` for the whole tour, else a chapter id. */
  tour?: string;
  /** How fast the agent plays `tour`; left out without a tour. */
  tourSpeed?: AgentSpeedId;
  /** A hash route such as `/mail`. */
  route?: string;
};

/** `?demo-clean` hides the demo controls, which a link with the agent needs. */
const CLEAN = 'demo-clean';

export function demoLink(
  href: string,
  choice: DemoChoice,
  options: DemoLinkOptions = {}
): string {
  const [base, query = ''] = choiceLink(href, choice).split('?');
  const parts = query
    .split('&')
    .filter((part) => part && !(options.tour && part === CLEAN));
  if (options.brand)
    parts.push(`demo-brand=${encodeURIComponent(options.brand)}`);
  if (options.start) parts.push(`demo-start=${options.start}`);
  if (options.language) {
    parts.push(`demo-locale=${encodeURIComponent(options.language)}`);
  }
  if (options.tour) {
    parts.push(
      options.tour === 'tour'
        ? 'demo-tour'
        : `demo-tour=${encodeURIComponent(options.tour)}`
    );
    if (options.tourSpeed) parts.push(`demo-tour-speed=${options.tourSpeed}`);
  }
  const route = options.route?.replace(/^#?\/?/, '');
  return `${base}?${parts.join('&')}${route ? `#/${route}` : ''}`;
}
