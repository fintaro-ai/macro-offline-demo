/** Where the example day stands now, read from the demo's data. */
import { commsTables } from '../../handlers/channels-calls-notifications/model';
import { emailTables } from '../../handlers/email/model';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { dayApprovalId, ownApprovalId } from './approval';
import type { DayStart, DayState } from './assistant';

function dayStart(store: DemoStore): DayStart {
  const { agentApprovals } = commsTables(store);
  if (agentApprovals.get(ownApprovalId(ids))?.status === 'approved')
    return 'all';
  // Before the request is there, the start is as open as while it waits.
  const status = agentApprovals.get(dayApprovalId(ids))?.status ?? 'open';
  if (status === 'open') return 'open';
  return status === 'approved' ? 'three' : 'declined';
}

export function dayState(store: DemoStore): DayState {
  return {
    start: dayStart(store),
    sent: (mail) => {
      const threadId = ids.uuid(`email-thread:${mail}`);
      return emailTables(store)
        .sends.list((send) => send.threadId === threadId)
        .some(({ status }) => status !== 'CANCELLED' && status !== 'FAILED');
    },
  };
}
