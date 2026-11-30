import { Result } from 'neverthrow';
import type { OpenUIHostProps, OpenUIHostStatus } from './contract';
import { loadOpenUIRuntime } from './load-runtime';
import type { OpenUIMount, OpenUIRuntimeLoader } from './runtime-types';
import { copyOpenUIState } from './state';

export type OpenUIController = {
  update: (input: OpenUIHostProps) => Promise<void>;
  dispose: () => void;
};

/**
 * Own one renderer lifetime. Only code is cached globally; document state and
 * callbacks stay with this owner. The generation fences every async completion.
 */
export function createOpenUIController(
  target: HTMLElement,
  loadRuntime: OpenUIRuntimeLoader = loadOpenUIRuntime
): OpenUIController {
  let current: OpenUIHostProps | undefined;
  let mounted: OpenUIMount | undefined;
  let generation = 0;
  let disposed = false;

  function releaseMount() {
    const previous = mounted;
    mounted = undefined;
    previous?.dispose();
  }

  function report(status: OpenUIHostStatus) {
    if (!disposed) current?.onStatusChange?.(status);
  }

  function isCurrent(ownGeneration: number) {
    return !disposed && ownGeneration === generation;
  }

  async function update(input: OpenUIHostProps) {
    if (disposed) return;
    const unchanged =
      current !== undefined &&
      current.identityKey === input.identityKey &&
      current.source === input.source;
    current = input;
    if (unchanged) {
      if (mounted) {
        const changed = Result.fromThrowable(() => {
          mounted?.updateMode(input.mode);
        })();
        if (changed.isErr()) {
          releaseMount();
          report({ kind: 'error' });
        }
      }
      return;
    }

    generation += 1;
    const ownGeneration = generation;
    releaseMount();
    const initialState = copyOpenUIState(input.initialState ?? {});
    if (initialState.isErr()) {
      report({ kind: 'invalid', code: initialState.error.kind });
      return;
    }
    report({ kind: 'loading' });
    const loaded = await loadRuntime();
    if (!isCurrent(ownGeneration)) return;
    if (loaded.isErr()) {
      report({ kind: 'error' });
      return;
    }
    const validated = loaded.value.validate(input.source);
    if (validated.isErr()) {
      report({ kind: 'invalid', code: validated.error.kind });
      return;
    }
    // Same-source theme/callback updates may have arrived while importing.
    const latest = current;
    if (!latest) return;
    const result = loaded.value.mount(target, {
      source: input.source,
      mode: latest.mode,
      initialState: initialState.value,
      onReady: () => {
        if (isCurrent(ownGeneration)) report({ kind: 'ready' });
      },
      onError: () => {
        if (isCurrent(ownGeneration)) report({ kind: 'error' });
      },
      onStateChange: (rawState) => {
        if (!isCurrent(ownGeneration)) return;
        const state = copyOpenUIState(rawState);
        if (state.isErr()) {
          report({ kind: 'invalid', code: state.error.kind });
          // A store subscriber may run during React's commit. Unmount afterward.
          queueMicrotask(() => {
            if (isCurrent(ownGeneration)) releaseMount();
          });
          return;
        }
        current?.onStateChange?.(state.value);
      },
    });
    if (result.isErr()) {
      report({ kind: 'error' });
      return;
    }
    if (!isCurrent(ownGeneration)) {
      result.value.dispose();
      return;
    }
    mounted = result.value;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    generation += 1;
    current = undefined;
    releaseMount();
  }

  return { update, dispose };
}
