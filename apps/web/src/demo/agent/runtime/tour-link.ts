/**
 * `?demo-tour` in a link starts the live agent once the demo is ready:
 * `?demo-tour` or `?demo-tour=tour` plays the whole tour, `?demo-tour=<id>`
 * one chapter (`einstellungen`, `tastatur`, … from `../scripts/index.ts`).
 * The agent is a demo tool, so the parameter also turns `?demo-tools` on
 * (`../../tools.ts`). The installer removes it from the URL and leaves the
 * agent the same note a reload leaves (`resume.ts`); a chapter this layout
 * cannot play ends with the agent's usual message.
 */
import { rememberAfterReload } from './resume';

export const DEMO_TOUR_PARAM = 'demo-tour';

/** The chapter a link's value names; undefined plays the whole tour. */
export function tourChapterId(value: string | null): string | undefined {
  const id = value?.trim().toLowerCase();
  if (!id || id === 'tour' || !/^[a-z0-9-]{1,64}$/.test(id)) return undefined;
  return id;
}

export function applyTourBootParam(): void {
  const url = new URL(location.href);
  if (!url.searchParams.has(DEMO_TOUR_PARAM)) return;
  const chapterId = tourChapterId(url.searchParams.get(DEMO_TOUR_PARAM));
  url.searchParams.delete(DEMO_TOUR_PARAM);
  history.replaceState(history.state, '', url.href);
  rememberAfterReload({ kind: 'run', chapterId });
}
