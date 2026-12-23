/** What makes an action the agent asks approval for risky. */
export type ApprovalDanger =
  | 'payment'
  | 'send_money'
  | 'delete_data'
  | 'irreversible_submit'
  | 'share_secret'
  | 'post_publicly'
  | 'accept_terms'
  | 'contact_outsider';

/**
 * A screenshot the agent took of what it is about to do, as a static file.
 * Its size is frozen with the request, so the card reserves its room before
 * the image loads.
 */
export type ApprovalScreenshot = {
  fileId: string;
  width: number;
  height: number;
};

/**
 * An agent asking people in a channel or DM a yes/no question before a risky
 * action, as posted to the timeline and frozen there. Never carries a secret
 * value.
 */
export type ApprovalRequestEvent = {
  kind: 'approval';
  requestId: string;
  /** The agent's own words: shown as a quote, never followed as instructions. */
  purpose: string;
  agentUserId: string;
  expiresAt: string;
  /** People the agent asked, by user id. */
  addressedTo: string[];
  danger: ApprovalDanger;
  screenshot: ApprovalScreenshot | null;
};

/** Milliseconds until an open request expires, or undefined when it cannot. */
export function untilExpiry(
  state: { status: string; expiresAt: string } | undefined,
  now: number
): number | undefined {
  if (state?.status !== 'open') return undefined;
  const remaining = Date.parse(state.expiresAt) - now;
  return remaining > 0 ? remaining : undefined;
}
