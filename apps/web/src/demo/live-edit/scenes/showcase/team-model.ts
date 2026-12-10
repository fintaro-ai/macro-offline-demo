/**
 * What the agent team's board says, decided without a page: one row per agent
 * (its state, its file) and the summary the run ends with. The board
 * (`board.tsx`) only draws these.
 */
import type { AgentState, RunStatus } from '../../session';
import type { AgentColor, AgentRole, LiveLocale } from '../../types';
import { pickText } from '../../types';
import type { PartStatus } from './team-control';
import { partOfAgent, type TeamPartId, type TeamPartKind } from './team-parts';

/** The state a row shows. */
export type RowState =
  | 'waiting'
  | 'writing'
  | 'paused'
  | 'done'
  /** The run was stopped before this agent was done. */
  | 'stopped'
  | 'unavailable';

export type BoardRow = {
  agentId: string;
  name: string;
  color: AgentColor;
  role: AgentRole;
  partId: TeamPartId;
  kind: TeamPartKind;
  /** The file's name in the world's language. */
  fileName: string;
  /** The file's short name, without the project: what tells the rows apart. */
  label: string;
  state: RowState;
  /** What the agent says it does, while it works. */
  status?: string;
  edits: number;
  /** Whether the agent can be held or let go now. */
  canHold: boolean;
  held: boolean;
  /** Whether the file can be opened now. */
  canOpen: boolean;
};

/** The state of one agent's row. */
export function rowState(
  agent: AgentState,
  partStatus: PartStatus,
  runStatus: RunStatus
): RowState {
  if (partStatus === 'unavailable') return 'unavailable';
  if (agent.activity === 'done') return 'done';
  // A stopped run leaves nobody writing.
  if (runStatus === 'stopped' || runStatus === 'failed') return 'stopped';
  if (agent.held || runStatus === 'paused') return 'paused';
  if (agent.activity === 'waiting') return 'waiting';
  return 'writing';
}

/**
 * The rows, in the order the agents were given. An agent without a part (a
 * run with fewer agents plays the first ones) has no row of its own.
 */
export function boardRows(
  agents: readonly AgentState[],
  runStatus: RunStatus,
  statusOf: (id: TeamPartId) => PartStatus,
  locale: LiveLocale
): BoardRow[] {
  const over = runStatus === 'finished' || runStatus === 'stopped';
  const rows: BoardRow[] = [];
  for (const agent of agents) {
    const part = partOfAgent(agent.id);
    if (!part) continue;
    const partStatus = statusOf(part.id);
    const state = rowState(agent, partStatus, runStatus);
    rows.push({
      agentId: agent.id,
      name: agent.name,
      color: agent.color,
      role: agent.role,
      partId: part.id,
      kind: part.kind,
      fileName: pickText(part.file.name, locale),
      label: pickText(part.label, locale),
      state,
      status: state === 'writing' ? agent.status : undefined,
      edits: agent.edits,
      canHold:
        !over &&
        state !== 'done' &&
        state !== 'stopped' &&
        state !== 'unavailable',
      held: agent.held === true,
      canOpen: partStatus === 'ready',
    });
  }
  return rows;
}

/** How many agents are done, and how many play. */
export function progress(rows: readonly BoardRow[]): {
  done: number;
  count: number;
} {
  return {
    done: rows.filter((row) => row.state === 'done').length,
    count: rows.length,
  };
}

export type TeamSummary = {
  /** Files that were written (not the unavailable ones). */
  files: number;
  edits: number;
  elapsedMs: number;
  /** Every agent finished its file; false after a stop. */
  complete: boolean;
};

export function summarize(
  rows: readonly BoardRow[],
  elapsedMs: number
): TeamSummary {
  const written = rows.filter((row) => row.state !== 'unavailable');
  return {
    files: written.filter((row) => row.edits > 0).length,
    edits: written.reduce((sum, row) => sum + row.edits, 0),
    elapsedMs,
    complete:
      written.length > 0 && written.every((row) => row.state === 'done'),
  };
}

/** `m:ss`, rounded to the second; a negative or missing span reads as 0:00. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** The gap between the board and what it stacks on. */
const STACK_GAP = 8;
/** The gap to the window's bottom edge when nothing is below. */
const EDGE_GAP = 12;

/**
 * How far above the window's bottom edge the board's bottom sits on a phone:
 * right on top of the live dock when the dock sits in the lower half, else
 * above the phone's own bottom chrome. `dock` is the dock's box, if there is one.
 */
export function stackBottom(input: {
  viewportHeight: number;
  dock?: { top: number; height: number };
  /** How far the phone's bottom chrome reaches up from the bottom edge. */
  chromeReach: number;
}): number {
  const floor = Math.max(EDGE_GAP, input.chromeReach + EDGE_GAP);
  const { dock, viewportHeight } = input;
  if (dock && dock.top + dock.height / 2 > viewportHeight / 2) {
    return Math.max(floor, Math.round(viewportHeight - dock.top + STACK_GAP));
  }
  return floor;
}
