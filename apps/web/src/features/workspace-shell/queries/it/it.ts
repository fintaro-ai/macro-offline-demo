/**
 * The IT's own area (level 2) over `/workspace/it/…`: one read per page and
 * the writes those pages make. Every route answers 403 to anyone outside the
 * IT; `isNoAccess` tells a page to show its no-access state.
 */
import { thrownResultErrorHasCode, throwOnErr } from '@core/util/result';
import { queryClient } from '@queries/client';
import { workspaceClient } from '@service-storage/workspace';
import { keepPreviousData, queryOptions } from '@tanstack/solid-query';
import { itKeys } from './keys';
import type {
  ItApproval,
  ItApprovalAction,
  ItApprovalsPage,
  ItCalculation,
  ItCeoMessage,
  ItCeoPage,
  ItOrderPage,
  ItOverview,
  ItRightsPage,
  ItRightsState,
  ItSetupPage,
  ItSetupPlan,
  ItSuggestion,
  ItTeamPage,
} from './types';

/** The IT pages always read fresh: the team keeps working in between. */
const FRESH = { staleTime: 0 } as const;

/** Whether a failed read or write was refused because this person is not IT. */
export function isNoAccess(error: unknown): boolean {
  return thrownResultErrorHasCode(error, 'FORBIDDEN');
}

export function itOverviewQueryOptions() {
  return queryOptions({
    ...FRESH,
    queryKey: itKeys.overview.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<ItOverview>('/it/page/overview')),
  });
}

export function itCeoPageQueryOptions() {
  return queryOptions({
    ...FRESH,
    queryKey: itKeys.ceoPage.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<ItCeoPage>('/it/page/ceo')),
  });
}

export function itCeoMessagesQueryOptions() {
  return queryOptions({
    ...FRESH,
    queryKey: itKeys.ceoMessages.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<ItCeoMessage[]>('/it/ceo')),
  });
}

export function itTeamQueryOptions() {
  return queryOptions({
    ...FRESH,
    queryKey: itKeys.team.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<ItTeamPage>('/it/page/team')),
  });
}

export function itApprovalsQueryOptions() {
  return queryOptions({
    ...FRESH,
    queryKey: itKeys.approvals.queryKey,
    queryFn: () =>
      throwOnErr(() =>
        workspaceClient.get<ItApprovalsPage>('/it/page/approvals')
      ),
  });
}

export function itRightsQueryOptions() {
  return queryOptions({
    ...FRESH,
    queryKey: itKeys.rights.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<ItRightsPage>('/it/page/rights')),
  });
}

export function itOrderQueryOptions() {
  return queryOptions({
    ...FRESH,
    queryKey: itKeys.order.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<ItOrderPage>('/it/bestellung')),
  });
}

export function itSetupQueryOptions() {
  return queryOptions({
    ...FRESH,
    queryKey: itKeys.setup.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<ItSetupPage>('/it/page/setup')),
  });
}

/** The package and price for a size, data volume and agent budget. */
export function itCalculationQueryOptions(
  groesse: 50 | 100,
  datenGb: number,
  budget: number
) {
  return queryOptions({
    queryKey: itKeys.calculation(groesse, datenGb, budget).queryKey,
    placeholderData: keepPreviousData,
    queryFn: () =>
      throwOnErr(() =>
        workspaceClient.get<ItCalculation>(
          `/it/kalkulation?groesse=${groesse}&datenGb=${datenGb}&budget=${budget}`
        )
      ),
  });
}

/** Every IT read again: a write in one page shows on the others. */
function refreshIt() {
  queryClient.invalidateQueries({ queryKey: itKeys._def });
}

export function sendCeoMessageMutationOptions() {
  return {
    mutationFn: (text: string) =>
      throwOnErr(() =>
        workspaceClient.post<ItCeoMessage[]>('/it/ceo', { text })
      ),
    onSuccess: (sent: ItCeoMessage[]) => {
      queryClient.setQueryData<ItCeoMessage[]>(
        itKeys.ceoMessages.queryKey,
        (list) => [...(list ?? []), ...sent]
      );
      refreshIt();
    },
  };
}

export type AgentChange = { id: string; pause?: boolean; budgetEuro?: number };

export function changeAgentMutationOptions() {
  return {
    mutationFn: (change: AgentChange) =>
      throwOnErr(() =>
        workspaceClient.post<{ ok: boolean }>('/it/agent', change)
      ),
    onSettled: refreshIt,
  };
}

export type ApprovalDecision = {
  id: string;
  aktion: ItApprovalAction;
  notiz: string;
  /** How the hardware-key confirmation went, when it was asked for. */
  bestaetigt?: string;
};

export function decideApprovalMutationOptions() {
  return {
    mutationFn: (decision: ApprovalDecision) =>
      throwOnErr(() =>
        workspaceClient.post<ItApproval>('/it/freigaben', decision)
      ),
    onSettled: refreshIt,
  };
}

export function saveRightsMutationOptions() {
  return {
    mutationFn: (stand: ItRightsState) =>
      throwOnErr(() =>
        workspaceClient.put<{ ok: boolean; stand: ItRightsState }>(
          '/it/rechte',
          stand
        )
      ),
    onSuccess: refreshIt,
  };
}

export function advanceOrderMutationOptions() {
  return {
    mutationFn: () =>
      throwOnErr(() =>
        workspaceClient.post<ItOrderPage>('/it/bestellung', { weiter: true })
      ),
    onSettled: refreshIt,
  };
}

export type ItSuggestionRequest = {
  name: string;
  beschreibung: string;
  groesse: 50 | 100;
};

export function suggestSetupMutationOptions() {
  return {
    mutationFn: (input: ItSuggestionRequest) =>
      throwOnErr(() =>
        workspaceClient.post<ItSuggestion>('/it/vorschlag', input)
      ),
  };
}

export type ItSetupRequest = {
  plan: ItSetupPlan;
  order: {
    firma: string;
    groesse: 50 | 100;
    datenGb: number;
    agentenBudget: number;
  };
};

/** Sets the company up, then orders the server for it. */
export function runSetupMutationOptions() {
  return {
    mutationFn: async (input: ItSetupRequest) => {
      const result = await throwOnErr(() =>
        workspaceClient.post<{ ok: boolean }>('/it/einrichten', input.plan)
      );
      await throwOnErr(() =>
        workspaceClient.post<ItOrderPage>('/it/bestellung', input.order)
      );
      return result;
    },
    onSettled: refreshIt,
  };
}

/** The demo's fill button: a full working day for the digital team. */
export function fillDemoMutationOptions() {
  return {
    mutationFn: () =>
      throwOnErr(() =>
        workspaceClient.post<{
          agenten?: number;
          aufgaben?: number;
          anfragen?: number;
        }>('/demo/befuellen')
      ),
    onSettled: refreshWorkspace,
  };
}

/** The fill changes every workspace area, not only the IT's. */
function refreshWorkspace() {
  queryClient.invalidateQueries({
    predicate: (query) =>
      String(query.queryKey[0] ?? '').startsWith('workspace-'),
  });
}
