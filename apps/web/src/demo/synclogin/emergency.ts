import { queryClient } from '@app/lib/queries/client';
import { createSignal } from 'solid-js';
import { agentRequestKeys } from '../../features/agent-requests/queries/keys';

/**
 * SyncLogin's emergency stop, for this page load: while it is on, no agent
 * gets an answer to its requests, in the channel or in SyncLogin.
 */
const [paused, setPaused] = createSignal(false);

export const agentsPaused = paused;

/** A card in a channel reads again whether it may be answered. */
function refreshCards(): void {
  queryClient.invalidateQueries({ queryKey: agentRequestKeys.approval._def });
}

export function pauseAgents(value: boolean): void {
  setPaused(value);
  refreshCards();
}

/** Agents blocked one by one, for this page load; the others keep working. */
const [blocked, setBlocked] = createSignal<readonly string[]>([]);

export function agentBlocked(agentUserId: string): boolean {
  return blocked().includes(agentUserId);
}

/** Every agent works again. */
export function releaseAgents(): void {
  if (!paused() && blocked().length === 0) return;
  setPaused(false);
  setBlocked([]);
  refreshCards();
}

/** Only the mark; `blockAgent` (`requests/live.ts`) also ends what is open. */
export function markAgentBlocked(agentUserId: string, value: boolean): void {
  setBlocked((ids) => {
    const others = ids.filter((id) => id !== agentUserId);
    return value ? [...others, agentUserId] : others;
  });
  refreshCards();
}
