/**
 * The communication page over `/workspace/chat/…`: the page's header data,
 * the conversation with the assistant (answers from the brain, with sources),
 * and the hook that turns a message in a Macro room into a task for an agent
 * (agent rooms, `@Agent` mentions). The rooms and their messages are Macro's
 * own channel queries; nothing here reads or writes them.
 */
import { fireAndForget } from '@core/util/fireAndForget';
import { throwOnErr } from '@core/util/result';
import { refreshChannelDirectory } from '@queries/channel/directory';
import { queryClient } from '@queries/client';
import { workspaceClient } from '@service-storage/workspace';
import { queryOptions } from '@tanstack/solid-query';
import { chatKeys } from './keys';
import type { AssistantMessage, ChatPageData, RoomPostResult } from './types';

export function chatPageQueryOptions() {
  return queryOptions({
    queryKey: chatKeys.page.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<ChatPageData>('/chat/seite')),
    staleTime: 60_000,
  });
}

export function assistantChatQueryOptions() {
  return queryOptions({
    queryKey: chatKeys.assistant.queryKey,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<AssistantMessage[]>('/chat')),
  });
}

/** Ask the assistant; the answer comes back with the question as sent. */
export function askAssistantMutationOptions() {
  return {
    mutationFn: (text: string) =>
      throwOnErr(() =>
        workspaceClient.post<AssistantMessage[]>('/chat', { text })
      ),
    onSuccess: (sent: AssistantMessage[]) => {
      queryClient.setQueryData<AssistantMessage[]>(
        chatKeys.assistant.queryKey,
        (list) => [
          ...(list ?? []).filter(
            (message) => !sent.some((next) => next.id === message.id)
          ),
          ...sent,
        ]
      );
    },
  };
}

export function clearAssistantMutationOptions() {
  return {
    mutationFn: () =>
      throwOnErr(() => workspaceClient.delete<{ ok: boolean }>('/chat')),
    onSuccess: () => {
      queryClient.setQueryData<AssistantMessage[]>(
        chatKeys.assistant.queryKey,
        []
      );
    },
  };
}

/** What went out in a Macro room, for the workspace to hand to an agent. */
export type RoomPost = { id: string; text: string };

/**
 * Tells the workspace a message went out in a Macro room. In a conversation
 * with an agent of the team, or with `@Agent` in it, the agent takes it as a
 * task and confirms in the room; the answer says so.
 */
export function roomPostMutationOptions() {
  return {
    mutationFn: (post: RoomPost) =>
      throwOnErr(() =>
        workspaceClient.post<RoomPostResult>('/chat/raum', post)
      ),
    onSuccess: (result: RoomPostResult) => {
      // A first task makes the agent's room; Macro's channel list learns of it here.
      if (result.raum && !result.raum.startsWith('new-agent:'))
        fireAndForget(refreshChannelDirectory([result.raum]), 'workspace-chat');
      queryClient.invalidateQueries({ queryKey: chatKeys.page.queryKey });
    },
  };
}
