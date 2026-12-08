import { throwOnErr } from '@core/util/result';
import { queryClient } from '@queries/client';
import { workspaceClient } from '@service-storage/workspace';
import { queryOptions } from '@tanstack/solid-query';
import { brainKeys } from './keys';
import type {
  ApprovalsPage,
  BrainFilterWahl,
  BrainHit,
  BrainNote,
  BrainPage,
  Decision,
  KnowledgeNet,
  Proposal,
} from './types';

export function brainPageOptions() {
  return queryOptions({
    ...brainKeys.page,
    queryFn: () => throwOnErr(() => workspaceClient.get<BrainPage>('/wissen')),
    staleTime: 30_000,
  });
}

export function brainApprovalsOptions() {
  return queryOptions({
    ...brainKeys.approvals,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<ApprovalsPage>('/freigaben/wissen')),
    staleTime: 30_000,
    // Proposals keep their objects across refetches, so each card keeps its
    // draft note, open sections and project choice.
    reconcile: 'id',
  });
}

export function knowledgeNetOptions() {
  return queryOptions({
    ...brainKeys.net,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<KnowledgeNet>('/wissen/netz')),
    staleTime: 60_000,
    retry: false,
  });
}

/** One note; fails for a note that is missing or outside the person's rights. */
export function brainNoteOptions(pfad: string) {
  return queryOptions({
    ...brainKeys.note(pfad),
    queryFn: () =>
      throwOnErr(() =>
        workspaceClient.post<BrainNote>('/brain/lesen', { pfad })
      ),
    retry: false,
  });
}

/** Search within what the person may see; runs once a question was sent. */
export function brainSearchOptions(frage: string, filter: BrainFilterWahl) {
  return queryOptions({
    ...brainKeys.search(frage, filter.abteilung ?? '', filter.projekt ?? ''),
    queryFn: () =>
      throwOnErr(() =>
        workspaceClient.post<BrainHit[]>('/brain/suche', {
          frage,
          ...(filter.abteilung ? { abteilung: filter.abteilung } : {}),
          ...(filter.projekt ? { projekt: filter.projekt } : {}),
        })
      ),
    enabled: frage.trim().length > 0,
    retry: false,
  });
}

function refreshBrain() {
  queryClient.invalidateQueries({ queryKey: brainKeys._def });
}

/** Release, reject, ask back or undo a proposal; the brain page and the notes follow. */
export function decideProposalMutationOptions() {
  return {
    mutationFn: (decision: Decision) =>
      throwOnErr(() =>
        workspaceClient.post<Proposal>('/brain/vorschlaege', decision)
      ),
    onSuccess: (v: Proposal) => {
      queryClient.setQueryData<ApprovalsPage>(
        brainKeys.approvals.queryKey,
        (page) =>
          page && {
            ...page,
            liste: page.liste.map((x) => (x.id === v.id ? v : x)),
          }
      );
    },
    onSettled: refreshBrain,
  };
}
