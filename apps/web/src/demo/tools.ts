/**
 * Whether the demo's own tools show: the demo shell (start dialog, demo
 * controls, guide, live events, „Über diese Demo“), the live agent, the
 * Branding Studio's entry points, WebMCP and the local-AI panel. Off by
 * default, so the page is macro main and nothing else; `?demo-tools` turns
 * them on and remembers it in localStorage (shared by the origin's tabs),
 * `?demo-tools=off` turns them off again. The demo's wipes keep the choice
 * (`lifecycle.ts`), so it survives `?demo-locale`, `?demo-reset` and
 * `?demo-start` in the same URL. In a demo build a valid tour alone enables
 * tools only on this page, leaving the visitor's preference unchanged.
 */
import { requestedTour, toolsChoice } from './agent/runtime/tour-request';
import { DEMO_MODE } from './mode';

export const DEMO_TOOLS_STORAGE_KEY = 'macro-demo-tools';
const KEY = DEMO_TOOLS_STORAGE_KEY;

function read(): boolean {
  try {
    const params = new URLSearchParams(location.search);
    const on = toolsChoice(params);
    if (on !== undefined) {
      if (on) localStorage.setItem(KEY, '1');
      else localStorage.removeItem(KEY);
      return on;
    }
    // Only a demo build reads a tour, so other builds drop the chapter list.
    return (
      (DEMO_MODE && requestedTour(params) !== undefined) ||
      localStorage.getItem(KEY) === '1'
    );
  } catch {
    return false;
  }
}

export const DEMO_TOOLS = read();
