/**
 * Whether this page may show UI kit variants: demo builds only, while the
 * demo settings show the `demo-variants` part, and either with the demo's
 * tools (`?demo-tools`: every variant, and the demo controls list them) or
 * for the one variant a shared link asked for (`?demo-ui=<variant>`,
 * `ui-request.ts`), which needs no tools. Read it in a reactive scope.
 */
import { DEMO_MODE } from '../mode';
import { demoShows } from '../settings/access';
import { DEMO_TOOLS } from '../tools';
import { requestedUiKit } from './ui-request';

/**
 * With `variant`: whether that variant's route opens. Without: whether the
 * variants are offered as a demo tool (the controls' list).
 */
export function variantsAvailable(variant?: string): boolean {
  return variantAllowed({
    demoMode: DEMO_MODE,
    tools: DEMO_TOOLS,
    partShown: demoShows('demo-variants'),
    requested: requestedUiKit(),
    variant,
  });
}

/** The rule itself, over its inputs (`access.test.ts`). */
export function variantAllowed(input: {
  demoMode: boolean;
  tools: boolean;
  partShown: boolean;
  /** The variant a `?demo-ui=` link asked for. */
  requested: string | undefined;
  variant?: string;
}): boolean {
  if (!input.demoMode || !input.partShown) return false;
  if (input.tools) return true;
  return input.variant !== undefined && input.requested === input.variant;
}
