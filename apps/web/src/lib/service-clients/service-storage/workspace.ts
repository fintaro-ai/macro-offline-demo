/**
 * The `/workspace` routes behind the workspace shell (`features/workspace-shell`):
 * profile and roles, the digital team, approvals, the brain, the sandbox and
 * the shell's other pages. The offline demo answers them in the page
 * (`demo/handlers/workspace`); a deployment answers them from the gateway in
 * front of the agent, brain and access services.
 */
import { SERVER_HOSTS } from '@core/constant/servers';
import {
  type FetchWithTokenErrorCode,
  fetchWithToken,
} from '@core/util/fetchWithToken';
import type { ObjectLike, ResultError } from '@core/util/result';
import { ResultAsync } from 'neverthrow';

export type WorkspaceFetchError = ResultError<FetchWithTokenErrorCode>;

const host = () => `${SERVER_HOSTS['document-storage-service']}/workspace`;

/** One `/workspace` request as the signed-in user; `path` starts with `/`. */
function request<Data extends ObjectLike | null>(
  path: string,
  init: { method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown }
): ResultAsync<Data, WorkspaceFetchError[]> {
  return new ResultAsync(
    fetchWithToken<Data>(`${host()}${path}`, {
      method: init.method,
      headers:
        init.body === undefined
          ? undefined
          : { 'content-type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  );
}

export const workspaceClient = {
  get<Data extends ObjectLike | null>(path: string) {
    return request<Data>(path, { method: 'GET' });
  },
  post<Data extends ObjectLike | null>(path: string, body?: unknown) {
    return request<Data>(path, { method: 'POST', body: body ?? {} });
  },
  put<Data extends ObjectLike | null>(path: string, body?: unknown) {
    return request<Data>(path, { method: 'PUT', body: body ?? {} });
  },
  patch<Data extends ObjectLike | null>(path: string, body?: unknown) {
    return request<Data>(path, { method: 'PATCH', body: body ?? {} });
  },
  delete<Data extends ObjectLike | null>(path: string) {
    return request<Data>(path, { method: 'DELETE' });
  },
};
