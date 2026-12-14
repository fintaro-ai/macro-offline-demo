/**
 * The Netzplan (`netzplan/`) from the live start screen and the demo
 * controls: offered where its route opens (`?demo-map` or the demo tools,
 * `netzplanAllowed`), so a plain page never links to it.
 */
import { DEMO_MODE } from '../mode';
import {
  NETZPLAN_ROUTE_PATH,
  netzplanAllowed,
  netzplanLinked,
} from '../netzplan/request';
import { DEMO_TOOLS } from '../tools';

export function netzplanOffered(): boolean {
  return netzplanAllowed({
    demoMode: DEMO_MODE,
    tools: DEMO_TOOLS,
    linked: netzplanLinked(),
  });
}

/** Opens the Netzplan's hash route (`#/netzplan`). */
export function openNetzplan(): void {
  location.hash = `#${NETZPLAN_ROUTE_PATH}`;
}
