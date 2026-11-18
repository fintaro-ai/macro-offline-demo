import { toast } from '@core/component/Toast/Toast';
import { throwOnErr } from '@core/util/result';
import { authServiceClient } from '@service-auth/client';
import type { TaskStandardResponse } from '@service-auth/generated/schemas/taskStandardResponse';
import { cognitionApiServiceClient } from '@service-cognition/client';
import type { SkillListing } from '@service-cognition/generated/schemas/skillListing';
import { queryOptions, useMutation, useQuery } from '@tanstack/solid-query';
import type { Accessor } from 'solid-js';
import { queryClient } from '../client';
import { teamKeys } from './keys';

function fetchTeamTaskStandard() {
  return throwOnErr(() => authServiceClient.getTeamTaskStandard());
}

async function fetchSkillOptions(): Promise<SkillListing[]> {
  const { skills } = await throwOnErr(() =>
    cognitionApiServiceClient.listSkills()
  );
  // Built-in skills have no document a team setting can point to.
  return skills.filter((skill) => !skill.builtIn);
}

export const teamTaskStandardQueryOptions = (teamId: string) =>
  queryOptions({
    queryKey: teamKeys.taskStandard(teamId).queryKey,
    queryFn: fetchTeamTaskStandard,
    enabled: !!teamId,
  });

export const taskStandardSkillOptionsQueryOptions = () =>
  queryOptions({
    queryKey: teamKeys.skillOptions.queryKey,
    queryFn: fetchSkillOptions,
  });

/** The skill AI agents follow for the team's tasks; `skill` is null when unset. */
export function useTeamTaskStandardQuery(teamId: Accessor<string>) {
  return useQuery(() => teamTaskStandardQueryOptions(teamId()));
}

/** The caller's skill documents a task standard can point to. */
export function useTaskStandardSkillOptionsQuery() {
  return useQuery(taskStandardSkillOptionsQueryOptions);
}

type PatchTaskStandardArgs = { teamId: string; documentId: string | null };

/** Set or clear the team's task standard skill (admins only). */
export function usePatchTeamTaskStandardMutation() {
  return useMutation(() => ({
    mutationFn: ({ documentId }: PatchTaskStandardArgs) =>
      throwOnErr(() => authServiceClient.patchTeamTaskStandard({ documentId })),
    onSuccess: (data: TaskStandardResponse, { teamId }) => {
      queryClient.setQueryData(teamKeys.taskStandard(teamId).queryKey, data);
      toast.success(
        data.skill ? 'Task standard updated' : 'Task standard cleared'
      );
    },
    onError: (error) => {
      console.error('Failed to update the task standard', error);
      toast.failure('Failed to update the task standard');
    },
  }));
}
