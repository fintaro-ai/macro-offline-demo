/**
 * A wait that answers instead of failing: a `call` step asks whether a
 * target shows up in time and takes another way when it does not, where a
 * failed `waitFor` would end the run.
 */
import type { CallContext } from '../core/script';
import type { TargetSpec } from '../core/target';

const POLL_MS = 150;

/** True as soon as `target` is on screen, false when `ms` pass without it. */
export async function appears(
  screen: CallContext,
  target: () => TargetSpec,
  ms: number
): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (screen.find(target())) return true;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return false;
}
