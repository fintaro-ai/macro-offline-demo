/** When a task counts as done: by its result in the app, never by a press. */
import { match, P } from 'ts-pattern';
import type { CallContext } from '../../core/script';
import type { Target } from '../../core/target';
import { resolveLazy } from '../../runtime/targets';

/** What the app shows or holds then. */
export type TaskDone =
  | { shows: Target }
  | { holds: (screen: CallContext) => boolean };

export function isDone(done: TaskDone, screen: CallContext): boolean {
  return match(done)
    .with(
      { shows: P.any },
      ({ shows }) => screen.find(resolveLazy(shows)) !== undefined
    )
    .with({ holds: P.any }, ({ holds }) => holds(screen))
    .exhaustive();
}
