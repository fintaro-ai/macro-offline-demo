import { useIsAuthenticated } from '@core/context/user';
import { throwOnErr } from '@core/util/result';
import { getWebOrigin } from '@core/util/webOrigin';
import { authServiceClient } from '@service-auth/client';
import type { EmailConnectionProviders } from '@service-auth/generated/schemas';
import { queryOptions, useMutation, useQuery } from '@tanstack/solid-query';
import type { Accessor } from 'solid-js';
import { queryClient } from '../client';
import { queryReadyGate } from '../gate';
import { authKeys } from './keys';

/** OAuth transport stays in the auth client, shared query orchestration here. */
export function useInitOutlookLink() {
  return useMutation(() => ({
    mutationFn: (params: {
      originalUrl: string;
      calendar: boolean;
      reconnectLinkId?: string;
    }) => authServiceClient.initOutlookLink(params.originalUrl, params),
  }));
}

/**
 * Where a Microsoft administrator lands after approving Macro. Always the web
 * app: the link is copied for someone else, often on another device, so a
 * desktop deep link or native callback would not reach them.
 */
const adminConsentReturnUrl = () => `${getWebOrigin()}/app/inbox-link-callback`;

/** Per user: Outlook follows the server's `enable-outlook` flag. */
const emailConnectionProvidersQuery = () =>
  queryOptions({
    queryKey: authKeys.emailConnectionProviders.queryKey,
    queryFn: () =>
      throwOnErr(() =>
        authServiceClient.emailConnectionProviders(adminConsentReturnUrl())
      ),
    staleTime: 0,
  });

/** Fetch on opening the chooser, without suspending unrelated application UI. */
export function fetchEmailConnectionProviders() {
  return queryClient.fetchQuery(emailConnectionProvidersQuery());
}

/**
 * Whether to offer a new Outlook connection. False until the server says
 * this user may start one, so Outlook never shows while loading or after a
 * failed read. `enabled` defers the read for surfaces mounted before they open.
 */
export function useOutlookAvailable(
  enabled: Accessor<boolean> = () => true
): Accessor<boolean> {
  const authenticated = useIsAuthenticated();
  const query = useQuery(() => ({
    ...emailConnectionProvidersQuery(),
    enabled: authenticated() === true && enabled(),
  }));
  // Gate the read: a pending query's data suspends the caller's boundary.
  return () => queryReadyGate(query) && query.data.outlook;
}

/** Provider availability changes with a deployment, not within a session. */
const PROVIDER_AVAILABILITY_STALE_TIME = 5 * 60 * 1000;

/**
 * What this deployment lets the user connect: Gmail as a mailbox, Google for
 * its calendar alone, Outlook. Every flag is false until the server answers,
 * so no connect option shows while loading or after a failed read.
 * `gmailMailbox` is `undefined` until known, for callers that must not hide
 * existing mail before they can tell (see `isMailboxLink`).
 */
export function useEmailProviderAvailability(
  enabled: Accessor<boolean> = () => true
) {
  const authenticated = useIsAuthenticated();
  const query = useQuery(() => ({
    ...emailConnectionProvidersQuery(),
    staleTime: PROVIDER_AVAILABILITY_STALE_TIME,
    enabled: authenticated() === true && enabled(),
  }));
  const read = (pick: (data: EmailConnectionProviders) => boolean) =>
    queryReadyGate(query) && pick(query.data);
  return {
    gmail: () => read((data) => data.gmail),
    googleCalendar: () => read((data) => data.google_calendar),
    outlook: () => read((data) => data.outlook),
    /** A new mailbox can be connected: Gmail, or Outlook. */
    mailbox: () => read((data) => data.gmail || data.outlook),
    /**
     * The server answered that no mailbox can be connected. False while
     * unknown, so connect prompts for mail do not flash away on load.
     */
    mailboxUnavailable: () =>
      queryReadyGate(query) && !query.data.gmail && !query.data.outlook,
    /** Whether Gmail mailboxes are enabled; `undefined` while unknown. */
    gmailMailbox: (): boolean | undefined =>
      queryReadyGate(query) ? query.data.gmail : undefined,
  };
}
