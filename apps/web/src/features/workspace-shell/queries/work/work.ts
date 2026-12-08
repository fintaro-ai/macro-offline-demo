/**
 * The work pages over `/workspace/…`: the sandbox wall, the admin cockpit,
 * the workshop and the delivery notes. Each answers 403 when the person's
 * rights don't grant the page; `isNoAccess` tells a page to say so.
 */
import type {
  DeliveryNotesState,
  NoteHead,
} from '@app/features/workspace-shell/components/work/model/delivery-notes';
import type {
  SandboxAction,
  SandboxState,
} from '@app/features/workspace-shell/components/work/model/sandbox';
import type {
  WorkshopEntry,
  WorkshopPage,
} from '@app/features/workspace-shell/components/work/model/workshop';
import {
  ThrownResultError,
  thrownResultErrorHasCode,
  throwOnErr,
} from '@core/util/result';
import { queryClient } from '@queries/client';
import { workspaceClient } from '@service-storage/workspace';
import { queryOptions } from '@tanstack/solid-query';
import { workKeys } from './keys';
import type { CockpitState } from './types';

/** Whether a read or write was refused for missing rights. */
export function isNoAccess(error: unknown): boolean {
  return thrownResultErrorHasCode(error, 'FORBIDDEN');
}

export type WorkFailure = 'forbidden' | 'network' | 'unreadable' | 'refused';

/**
 * Why a write failed, for the page's message. The client keeps only the
 * status of a refusal, not the backend's wording.
 */
export function workFailure(error: unknown): WorkFailure {
  if (!(error instanceof ThrownResultError)) return 'refused';
  const first = error.errors[0];
  if (!first) return 'refused';
  if (first.code === 'FORBIDDEN') return 'forbidden';
  if (first.code === 'NETWORK_ERROR') return 'network';
  const status =
    first.status ?? Number(/status: (\d+)/.exec(first.message)?.[1]);
  return status === 422 ? 'unreadable' : 'refused';
}

/** How long a miniature (`poll` false) takes cached data as fresh, instead of reading on every mount. */
const PREVIEW_STALE_MS = 30_000;

/**
 * The wall polls while the page is visible (not as a miniature): agents keep
 * working.
 */
export function sandboxQueryOptions(poll: boolean) {
  return queryOptions({
    queryKey: workKeys.sandbox.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<SandboxState>('/sandbox')),
    staleTime: poll ? 0 : PREVIEW_STALE_MS,
    refetchInterval: poll ? 5000 : false,
  });
}

export type SandboxCommand = { id: string; tun: SandboxAction };

/** Pause, resume, take over, hand back, approve or reject a session. */
export function sandboxActionMutationOptions() {
  return {
    mutationFn: (command: SandboxCommand) =>
      throwOnErr(() => workspaceClient.post<SandboxState>('/sandbox', command)),
    onSuccess: (state: SandboxState) => {
      queryClient.setQueryData<SandboxState>(
        workKeys.sandbox.queryKey,
        (previous) => ({ ...previous, ...state })
      );
      queryClient.invalidateQueries({ queryKey: workKeys.cockpit.queryKey });
    },
  };
}

/** The cockpit refreshes itself, like the original's 15 s page refresh. */
export function cockpitQueryOptions(poll: boolean) {
  return queryOptions({
    queryKey: workKeys.cockpit.queryKey,
    queryFn: () => throwOnErr(() => workspaceClient.get<CockpitState>('/lage')),
    staleTime: poll ? 0 : PREVIEW_STALE_MS,
    refetchInterval: poll ? 15_000 : false,
  });
}

export function workshopQueryOptions() {
  return queryOptions({
    queryKey: workKeys.workshop.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<WorkshopPage>('/manufaktur/seite')),
    staleTime: 0,
  });
}

export type WorkshopCommand =
  | {
      tun: 'speichern';
      id?: string;
      art: WorkshopEntry['art'];
      name: string;
      auftrag: string;
      ausloeser: WorkshopEntry['ausloeser'];
      werkzeuge: string[];
      budgetEuro: number;
    }
  | { tun: 'probelauf'; id: string; eingabe: string }
  | { tun: 'einreichen' | 'zurueckholen' | 'loeschen'; id: string }
  | { tun: 'zurueckgeben'; id: string; notiz: string }
  | { tun: 'abnehmen'; id: string; notiz: string; wie: string };

/** Every workshop action; the list is read again afterwards. */
export function workshopActionMutationOptions() {
  return {
    mutationFn: (command: WorkshopCommand) =>
      throwOnErr(() =>
        workspaceClient.post<{ eintrag: WorkshopEntry | null }>(
          '/manufaktur',
          command
        )
      ),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: workKeys.workshop.queryKey });
      queryClient.invalidateQueries({ queryKey: workKeys.cockpit.queryKey });
    },
  };
}

export function deliveryNotesQueryOptions() {
  return queryOptions({
    queryKey: workKeys.deliveryNotes.queryKey,
    queryFn: () =>
      throwOnErr(() =>
        workspaceClient.get<DeliveryNotesState>('/lieferscheine')
      ),
    staleTime: 0,
  });
}

export type DeliveryNoteCommand =
  | { tun: 'beispiel'; id: string }
  | { tun: 'foto'; bild: string }
  | { tun: 'hand'; daten: NoteHead }
  | { tun: 'speichern'; id: string; daten: NoteHead }
  | { tun: 'buchen'; id: string };

/** Every delivery-note action answers the whole new state. */
export function deliveryNoteActionMutationOptions() {
  return {
    mutationFn: (command: DeliveryNoteCommand) =>
      throwOnErr(() =>
        workspaceClient.post<DeliveryNotesState>('/lieferscheine', command)
      ),
    onSuccess: (state: DeliveryNotesState) => {
      queryClient.setQueryData<DeliveryNotesState>(
        workKeys.deliveryNotes.queryKey,
        (previous) => ({ ...previous, ...state })
      );
    },
  };
}
