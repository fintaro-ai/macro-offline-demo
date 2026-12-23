import { formatLocale, t } from '@app/lib/i18n';
import CaretRightIcon from '@icon/system/regular/caret-right.svg';
import { Badge } from '@ui';
import { cn } from '@ui/utils/classname';
import type { JSX, ParentProps } from 'solid-js';
import { match } from 'ts-pattern';
import {
  approvalStatus,
  approvedUntil,
} from '../../handlers/channels-calls-notifications/agent-approvals';
import {
  type AgentApprovalRow,
  displayNameOf,
  personOf,
} from '../../handlers/channels-calls-notifications/model';
import { DEMO_PACK } from '../../seed/world';

const MINUTE_MS = 60_000;

/** The agent's name as the channel shows it; a sample's is the demo's assistant. */
export function agentName(row: AgentApprovalRow): string {
  return row.channelId
    ? displayNameOf(row.agentUserId)
    : t('demoSynclogin.agentAssistant');
}

/** A person's name; a brand's own team goes by first names. */
export function personName(userId: string | null): string {
  if (!userId) return '';
  const person = personOf(userId);
  if (!person) return displayNameOf(userId);
  return DEMO_PACK.rewrite ? person.firstName : person.name;
}

/** "3 h left", or minutes in the last hour. */
export function timeLeft(row: AgentApprovalRow): string {
  const minutes = Math.max(
    1,
    Math.round((Date.parse(row.expiresAt) - Date.now()) / MINUTE_MS)
  );
  return minutes < 60
    ? t('demoSynclogin.reqMinutesLeft', { count: minutes })
    : t('demoSynclogin.reqHoursLeft', { count: Math.round(minutes / 60) });
}

export function dateTime(iso: string): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

/** One line for a settled request; undefined while it is open. */
export function outcomeText(row: AgentApprovalRow): string | undefined {
  return match(approvalStatus(row))
    .with('open', () => undefined)
    .with('expired', () => t('demoSynclogin.reqExpired'))
    .with('declined', () => t('demoSynclogin.reqDeclined'))
    .with('revoked', () => t('demoSynclogin.reqRevoked'))
    .with('approved', () => approvedText(row))
    .exhaustive();
}

function approvedText(row: AgentApprovalRow): string {
  const until = approvedUntil(row);
  if (until === undefined) return t('demoSynclogin.reqApprovedOnce');
  if (until <= Date.now()) return t('demoSynclogin.reqWindowOver');
  return t('demoSynclogin.reqApprovedUntil', {
    time: dateTime(new Date(until).toISOString()),
  });
}

/** Who decided a request, and when; nothing while open or once expired. */
export function decisionText(row: AgentApprovalRow): string | undefined {
  if (row.answeredBy === null || row.answeredAt === null) return undefined;
  return t('demoSynclogin.reqDecision', {
    name: personName(row.answeredBy),
    time: dateTime(row.answeredAt),
  });
}

export function windowLabel(minutes: number): string {
  return minutes < 60
    ? t('demoSynclogin.reqWindowMinutes', { count: minutes })
    : t('demoSynclogin.reqWindowHours', { count: minutes / 60 });
}

const RISK_CLASS: Record<AgentApprovalRow['details']['risk'], string> = {
  low: 'bg-success-bg',
  medium: 'bg-warning-bg',
  high: 'bg-failure-bg',
  very_high: 'bg-failure-bg',
};

export function RiskBadge(props: { row: AgentApprovalRow }) {
  return (
    <Badge
      class={cn('shrink-0 text-ink', RISK_CLASS[props.row.details.risk])}
      data-request-risk={props.row.details.risk}
    >
      {t(`demoSynclogin.reqRisk_${props.row.details.risk}`)}
    </Badge>
  );
}

/** A disclosure in a card of its own, or as a quiet line without one. */
export function Disclosure(
  props: ParentProps<{ label: JSX.Element; quiet?: boolean }>
) {
  return (
    <details
      class={cn(
        'group/disclosure',
        !props.quiet && 'rounded-xl border border-edge-muted bg-panel'
      )}
    >
      <summary
        class={cn(
          'flex list-none items-center gap-2 rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden touch:min-h-11',
          props.quiet
            ? 'w-fit py-1 text-sm text-ink-muted not-touch:hover:text-ink'
            : 'px-5 py-3.5 text-sm font-medium text-ink'
        )}
      >
        <CaretRightIcon class="size-3.5 shrink-0 text-ink-muted transition-transform group-open/disclosure:rotate-90" />
        {props.label}
      </summary>
      <div class={props.quiet ? 'pt-2 pl-5.5' : 'px-5 pb-5'}>
        {props.children}
      </div>
    </details>
  );
}
