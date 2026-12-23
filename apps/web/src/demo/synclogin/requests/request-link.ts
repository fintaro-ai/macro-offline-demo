import type { AgentApprovalRow } from '../../handlers/channels-calls-notifications/model';
import { getDemoStore } from '../../store/current';
import { syncloginRequestHref } from '../screen-list';

/** What the channel's card adds with the demo tools: the page and its code. */
export function syncloginRequestLink(requestId: string) {
  const row = getDemoStore()
    .table<AgentApprovalRow>('comms_agent_approvals')
    .get(requestId);
  return (
    row && { href: syncloginRequestHref(requestId), code: row.details.code }
  );
}
