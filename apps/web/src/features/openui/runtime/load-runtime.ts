import { err, ResultAsync } from 'neverthrow';
import {
  invalidOpenUI,
  type OpenUIIssue,
  type OpenUIValidationResult,
} from './contract';
import type { OpenUIRuntime } from './runtime-types';

let runtimeLoad: ResultAsync<OpenUIRuntime, OpenUIIssue> | undefined;

/**
 * react-lang 1.2.0 otherwise auto-mounts development tools from a CDN.
 * Set its pinned bootstrap guard before evaluating ANY React/OpenUI module.
 * Re-audit this integration when upgrading the SDK.
 */
async function importRuntime(): Promise<OpenUIRuntime> {
  const guard = Symbol.for('openui.devtools.autoMount');
  if (!Reflect.set(globalThis, guard, true) || Reflect.get(globalThis, guard) !== true) {
    throw new Error('The OpenUI development bootstrap could not be disabled.');
  }
  const module = await import('./react-runtime');
  return module.OPENUI_RUNTIME;
}

export function loadOpenUIRuntime(): ResultAsync<OpenUIRuntime, OpenUIIssue> {
  if (runtimeLoad) return runtimeLoad;
  runtimeLoad = ResultAsync.fromPromise(
    importRuntime(),
    (): OpenUIIssue => ({ kind: 'runtime-unavailable' })
  ).orElse((issue) => {
    runtimeLoad = undefined;
    return err(issue);
  });
  return runtimeLoad;
}

/** Shared gate for previews and saves; importing this function stays cheap. */
export async function validateOpenUISource(
  source: string
): Promise<OpenUIValidationResult> {
  const loaded = await loadOpenUIRuntime();
  if (loaded.isErr()) return invalidOpenUI(loaded.error.kind);
  const validated = loaded.value.validate(source);
  if (validated.isErr()) return invalidOpenUI(validated.error.kind);
  return { valid: true };
}
