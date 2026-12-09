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
  runPaused: boolean
): RowState {
  if (partStatus === 'unavailable') return 'unavailable';
  if (agent.activity === 'done') return 'done';
  if (agent.held || runPaused) return 'paused';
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
  const runPaused = runStatus === 'paused';
  const over = runStatus === 'finished' || runStatus === 'stopped';
  const rows: BoardRow[] = [];
  for (const agent of agents) {
    const part = partOfAgent(agent.id);
    if (!part) continue;
    const partStatus = statusOf(part.id);
    const state = rowState(agent, partStatus, runPaused);
    rows.push({
      agentId: agent.id,
      name: agent.name,
      color: agent.color,
      role: agent.role,
      partId: part.id,
      kind: part.kind,
      fileName: pickText(part.file.name, locale),
      state,
      status: state === 'writing' ? agent.status : undefined,
      edits: agent.edits,
      canHold: !over && state !== 'done' && state !== 'unavailable',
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
