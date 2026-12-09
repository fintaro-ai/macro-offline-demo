/**
 * What the agent team's board can ask of the run that plays it: which files
 * are available, and to open one of them. The composite adapter owns the
 * controller (it holds the editors); the board reads it through a signal, so
 * it needs no import of the adapter and the adapter none of the board.
 */
import { createSignal } from 'solid-js';
import type { TeamPartId } from './team-parts';

/** Whether a part's editor could be prepared; an unavailable one is skipped by the run. */
export type PartStatus = 'ready' | 'unavailable';

export type TeamController = {
  /** The state of each part, by id. */
  status(id: TeamPartId): PartStatus;
  /**
   * Shows the part's file in the app and resolves once its editor is on
   * screen: `true` when it is, `false` when it could not be opened (the part
   * is unavailable, the page left it, or the wait ran out).
   */
  open(id: TeamPartId): Promise<boolean>;
};

const [controller, setController] = createSignal<TeamController | undefined>(
  undefined
);

/** The controller of the team run on the page, while there is one (reactive). */
export function teamController(): TeamController | undefined {
  return controller();
}

export function setTeamController(next: TeamController | undefined): void {
  setController(() => next);
}

export type TeamControllerHandle = TeamController & {
  /** The adapter says a part could not be prepared, or failed while playing. */
  setStatus(id: TeamPartId, status: PartStatus): void;
};

/** A controller whose part states are signals, so the board follows them. */
export function createTeamController(
  openPart: (id: TeamPartId) => Promise<boolean>
): TeamControllerHandle {
  const [statuses, setStatuses] = createSignal<
    Partial<Record<TeamPartId, PartStatus>>
  >({});
  return {
    status: (id) => statuses()[id] ?? 'ready',
    setStatus: (id, status) =>
      setStatuses((current) => ({ ...current, [id]: status })),
    open: openPart,
  };
}
