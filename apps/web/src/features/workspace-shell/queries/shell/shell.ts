import { throwOnErr } from '@core/util/result';
import { queryClient } from '@queries/client';
import { workspaceClient } from '@service-storage/workspace';
import { queryOptions } from '@tanstack/solid-query';
import type {
  InselStand,
  Meldung,
  Persona,
  TeamDaten,
  WorkspaceMe,
} from '../../core/shell-types';
import { shellKeys } from './keys';

/** How often the island asks for news while the page is visible. */
const ISLAND_POLL_MS = 12_000;

/** Polls only while the page is visible (the original's `sollAktualisieren`). */
function whileVisible(): number | false {
  return document.visibilityState === 'visible' ? ISLAND_POLL_MS : false;
}

export function workspaceMeOptions() {
  return queryOptions({
    ...shellKeys.me,
    queryFn: () => throwOnErr(() => workspaceClient.get<WorkspaceMe>('/me')),
    staleTime: 60_000,
  });
}

type PersonasReply = { personas: Persona[] };

export function workspacePersonasOptions() {
  return queryOptions({
    ...shellKeys.personas,
    queryFn: async () =>
      (await throwOnErr(() => workspaceClient.get<PersonasReply>('/personas')))
        .personas,
    staleTime: 5 * 60_000,
  });
}

export function workspaceTeamOptions() {
  return queryOptions({
    ...shellKeys.team,
    queryFn: () => throwOnErr(() => workspaceClient.get<TeamDaten>('/team')),
    staleTime: 30_000,
  });
}

export function workspaceInselOptions() {
  return queryOptions({
    ...shellKeys.insel,
    queryFn: () => throwOnErr(() => workspaceClient.get<InselStand>('/insel')),
    refetchInterval: whileVisible,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

/** Signs in as another demo person; the caller reloads the page afterwards. */
export async function switchPersona(userId: string) {
  return throwOnErr(() => workspaceClient.post<Meldung>('/switch', { userId }));
}

export type InselAktion =
  | { aktion: 'delegieren'; ziel: string; text: string }
  | { aktion: 'freigeben' | 'ablehnen'; sitzung: string }
  | { aktion: 'anfrage-erledigt'; id: string };

/** An action from the island; refreshes the island and the team. */
export async function inselAction(body: InselAktion) {
  const reply = await workspaceClient.post<Meldung>('/insel', body);
  queryClient.invalidateQueries({ queryKey: shellKeys.insel.queryKey });
  queryClient.invalidateQueries({ queryKey: shellKeys.team.queryKey });
  return reply;
}

/** A task for a colleague (`an`) or an agent (`agentId`) of the own team. */
export async function teamTask(
  body: { an: string; text: string } | { agentId: string; text: string }
) {
  const path = 'agentId' in body ? '/team/delegieren' : '/team/aufgabe';
  const reply = await workspaceClient.post<Meldung>(path, body);
  queryClient.invalidateQueries({ queryKey: shellKeys.team.queryKey });
  queryClient.invalidateQueries({ queryKey: shellKeys.insel.queryKey });
  return reply;
}
