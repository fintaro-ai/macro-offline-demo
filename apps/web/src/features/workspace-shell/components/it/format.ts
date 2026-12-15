/**
 * How the IT pages write money, times, states and protocol entries, in the
 * interface language. The values come from the digital team's API (status
 * ids, approval types, activity actions); unknown ones stay readable.
 */
import { formatLocale, t } from '@app/lib/i18n';
import { match } from 'ts-pattern';
import type { ItApprovalType } from '../../queries/it/types';

function money(euros: number): string {
  return new Intl.NumberFormat(formatLocale(), {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(euros);
}

/** Whole euros, e.g. `82 €`. */
export function euro(euros: number): string {
  return money(Math.round(euros));
}

/** Cents as whole euros. */
export function euroCent(cents: number): string {
  return money(Math.round(cents / 100));
}

/** A day, e.g. `25.11.2026`. */
export function day(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(formatLocale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/** How long ago: just now, minutes, hours, else the day. */
export function when(iso: string): string {
  const minutes = (Date.now() - new Date(iso).getTime()) / 60000;
  if (minutes < 1) return t('workspaceIt.justNow');
  if (minutes < 60)
    return t('workspaceIt.minutesAgo', { count: Math.round(minutes) });
  if (minutes < 60 * 24)
    return t('workspaceIt.hoursAgo', { count: Math.round(minutes / 60) });
  return day(iso);
}

/**
 * Whether an agent belongs to the team: one still waiting for its hiring
 * approval, or one rejected or let go, does not count.
 */
export function isHiredAgent(agent: { status: string }): boolean {
  return agent.status !== 'pending_approval' && agent.status !== 'terminated';
}

/** An agent's, task's or approval's state. */
export function statusText(status: string): string {
  return match(status)
    .with('active', 'idle', () => t('workspaceIt.statusReady'))
    .with('running', () => t('workspaceIt.statusRunning'))
    .with('paused', () => t('workspaceIt.statusPaused'))
    .with('error', () => t('workspaceIt.statusError'))
    .with('todo', 'backlog', 'pending', () => t('workspaceIt.statusOpen'))
    .with('in_progress', () => t('workspaceIt.statusInProgress'))
    .with('in_review', () => t('workspaceIt.statusInReview'))
    .with('done', () => t('workspaceIt.statusDone'))
    .with('blocked', () => t('workspaceIt.statusBlocked'))
    .with('cancelled', () => t('workspaceIt.statusCancelled'))
    .with('approved', () => t('workspaceIt.statusApproved'))
    .with('rejected', () => t('workspaceIt.statusRejected'))
    .with('revision_requested', () => t('workspaceIt.statusRevision'))
    .with('pending_approval', () => t('workspaceIt.statusPendingApproval'))
    .otherwise((other) => other);
}

export function approvalTypeText(type: ItApprovalType | string): string {
  return match(type)
    .with('hire_agent', () => t('workspaceIt.typeHireAgent'))
    .with('approve_ceo_strategy', () => t('workspaceIt.typeCeoStrategy'))
    .with('budget_override_required', () => t('workspaceIt.typeBudget'))
    .with('request_board_approval', () => t('workspaceIt.typeDecision'))
    .otherwise((other) => other);
}

/** Internal events that say nothing to people in the protocol. */
const QUIET_ACTION = /wakeup|identity|heartbeat|token|session/;

export function isQuietAction(action: string): boolean {
  return QUIET_ACTION.test(action);
}

function thingText(thing: string | undefined): string {
  return match(thing)
    .with('agent', () => t('workspaceIt.thingAgent'))
    .with('issue', () => t('workspaceIt.thingTask'))
    .with('approval', () => t('workspaceIt.thingApproval'))
    .with('goal', () => t('workspaceIt.thingGoal'))
    .with('company', () => t('workspaceIt.thingCompany'))
    .with('budget', () => t('workspaceIt.thingBudget'))
    .with('project', () => t('workspaceIt.thingProject'))
    .otherwise(() => t('workspaceIt.thingOther'));
}

function deedText(deed: string | undefined): string {
  return match(deed)
    .with('created', () => t('workspaceIt.deedCreated'))
    .with('updated', () => t('workspaceIt.deedUpdated'))
    .with('deleted', () => t('workspaceIt.deedDeleted'))
    .with('completed', () => t('workspaceIt.deedCompleted'))
    .otherwise(() => t('workspaceIt.deedOther'));
}

/** A protocol entry's event name as text; unknown ones are paraphrased. */
export function actionText(action: string): string {
  return match(action)
    .with('company.created', () => t('workspaceIt.actCompanyCreated'))
    .with('agent.created', () => t('workspaceIt.actAgentCreated'))
    .with('issue.created', () => t('workspaceIt.actIssueCreated'))
    .with('issue.completed', () => t('workspaceIt.actIssueCompleted'))
    .with('approval.requested', 'approval.created', () =>
      t('workspaceIt.actApprovalRequested')
    )
    .with('approval.approved', () => t('workspaceIt.actApproved'))
    .with('approval.rejected', () => t('workspaceIt.actRejected'))
    .with('approval.revision_requested', () => t('workspaceIt.actRevision'))
    .with('approval.decided', () => t('workspaceIt.actDecided'))
    .with('agent.paused', () => t('workspaceIt.actAgentPaused'))
    .with('agent.resumed', () => t('workspaceIt.actAgentResumed'))
    .with('goal.created', () => t('workspaceIt.actGoalCreated'))
    .with('goal.updated', () => t('workspaceIt.actGoalUpdated'))
    .with('issue.updated', () => t('workspaceIt.actIssueUpdated'))
    .with('issue.assigned', () => t('workspaceIt.actIssueAssigned'))
    .with('company.updated', () => t('workspaceIt.actCompanyUpdated'))
    .with('agent.updated', () => t('workspaceIt.actAgentUpdated'))
    .with('budget.policy_upserted', () => t('workspaceIt.actBudgetSet'))
    .otherwise(() => {
      const [thing, deed] = action.split('.');
      return t('workspaceIt.actGeneric', {
        thing: thingText(thing),
        deed: deedText(deed?.split('_')[0]),
      });
    });
}

/** Share of a budget spent, in whole percent. */
export function spentShare(spentCents: number, budgetCents: number): number {
  return budgetCents ? Math.round((spentCents / budgetCents) * 100) : 0;
}
