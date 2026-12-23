import type { Result } from 'neverthrow';
import {
  type Accessor,
  createContext,
  type JSX,
  type ParentProps,
  useContext,
} from 'solid-js';
import type { ApprovalRequestState } from '../core/approval';

/**
 * Why an answer or a decline didn't land: not the viewer's to answer (or the
 * agent is no longer on the team), gone, already settled (answered or
 * expired: the card reads its state again), or anything else.
 */
export type RequestFailure = 'forbidden' | 'gone' | 'conflict' | 'failed';

/** A read made under the consuming owner. */
export type Read<T> =
  | { t: 'loading' }
  | { t: 'failed' }
  | { t: 'ready'; value: T };

/** The request's own page, and the code people compare on both sides. */
export type RequestDetails = { href: string; code?: string };

/** What an agent request card needs from the app. */
export type AgentRequestsContext = {
  /** An approval request's live state for the viewer; call under the consuming owner. */
  createApprovalState(
    requestId: Accessor<string>
  ): Accessor<Read<ApprovalRequestState>>;
  /** Approve what the agent asked to do. Repeating it is safe. */
  approve(
    requestId: string
  ): Promise<Result<ApprovalRequestState, RequestFailure>>;
  declineApproval(
    requestId: string
  ): Promise<Result<ApprovalRequestState, RequestFailure>>;
  /** Where an approval's screenshot loads from, at the card's size. */
  screenshotUrl(fileId: string): string;
  /** Where the request can be read in full, when the host has such a page. */
  details(requestId: string): RequestDetails | undefined;
  displayName(userId: string): string;
  /** The agent's face, sized by its container. */
  agentFace(userId: string): JSX.Element;
  showFailure(message: string): void;
  now(): number;
};

const Context = createContext<AgentRequestsContext>();

export function AgentRequestsProvider(
  props: ParentProps<{ value: AgentRequestsContext }>
) {
  return (
    <Context.Provider value={props.value}>{props.children}</Context.Provider>
  );
}

export function useAgentRequestsContext(): AgentRequestsContext {
  const context = useContext(Context);
  if (!context) throw new Error('AgentRequestsProvider is required');
  return context;
}
