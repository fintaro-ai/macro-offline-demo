import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsPage,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import CalendarIcon from '@icon/system/regular/calendar-blank.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import CreditCardIcon from '@icon/system/regular/credit-card.svg';
import EnvelopeIcon from '@icon/system/regular/envelope-simple.svg';
import FilePdfIcon from '@icon/system/regular/file-pdf.svg';
import ProhibitIcon from '@icon/system/regular/prohibit.svg';
import SignatureIcon from '@icon/system/regular/signature.svg';
import WaveformIcon from '@icon/system/regular/waveform.svg';
import { Badge, Button, Card, EmptyStatePanel, Item } from '@ui';
import { type Component, For, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { match } from 'ts-pattern';
import { DEMO_VIEWER } from '../../seed/world';
import { SyncLoginMark } from '../mark';
import { ApprovalDecision } from './confirm';
import { levelBadgeVariant, levelLabel, methodLabel } from './labels';
import { compareApprovals, ladder } from './ladder';
import { ApprovalBody, formatEur } from './modalities';
import {
  type AgentId,
  type Approval,
  type ApprovalKind,
  type LedgerEntry,
  sampleApprovals,
  sampleLedger,
} from './sample';

/*
 * Settings › Freigaben (SyncLogin demo): what the person's agents wait for.
 * The open requests, most urgent first (priority, then level, then age);
 * one opens at a time in a card with its content and the decision row of
 * its level. Every decision lands in the history below: who confirmed
 * what, when, where and how. Settings primitives, Items and a filled Card
 * as the app's approval cards use. Sample data; the page keeps its state
 * until reload. Demo tools only.
 */

type PageState = {
  open: Approval[];
  ledger: LedgerEntry[];
  selected?: string;
};

const KIND_ICONS: Record<ApprovalKind, Component<{ class?: string }>> = {
  payment: CreditCardIcon,
  contract: SignatureIcon,
  call: WaveformIcon,
  document: FilePdfIcon,
  meeting: CalendarIcon,
  email: EnvelopeIcon,
};

export function approvalTitle(kind: ApprovalKind): string {
  return match(kind)
    .with('payment', () => t('demoSynclogin.apprPaymentTitle'))
    .with('contract', () => t('demoSynclogin.apprContractTitle'))
    .with('call', () => t('demoSynclogin.apprCallTitle'))
    .with('document', () => t('demoSynclogin.apprDocumentTitle'))
    .with('meeting', () => t('demoSynclogin.apprMeetingTitle'))
    .with('email', () => t('demoSynclogin.apprEmailTitle'))
    .exhaustive();
}

function agentName(agent: AgentId): string {
  return match(agent)
    .with('assistant', () => t('demoSynclogin.agentAssistant'))
    .with('bookkeeping', () => t('demoSynclogin.agentBookkeeping'))
    .exhaustive();
}

function KindIcon(props: { kind: ApprovalKind; class?: string }) {
  const Icon = KIND_ICONS[props.kind];
  return <Icon class={props.class} />;
}

function ApprovalsContent() {
  const [state, setState] = createStore<PageState>({
    open: sampleApprovals(),
    ledger: sampleLedger(),
  });

  const ranked = () => [...state.open].sort(compareApprovals);

  const relative = (at: Date) => {
    const minutes = Math.round((at.getTime() - Date.now()) / 60_000);
    const format = new Intl.RelativeTimeFormat(formatLocale(), {
      numeric: 'auto',
    });
    if (Math.abs(minutes) < 60) return format.format(minutes, 'minute');
    if (Math.abs(minutes) < 60 * 24)
      return format.format(Math.round(minutes / 60), 'hour');
    return format.format(Math.round(minutes / (60 * 24)), 'day');
  };

  const decide = (approval: Approval, result: LedgerEntry['result']) => {
    const method = ladder[approval.level];
    const entry: LedgerEntry = {
      id: `d-${approval.id}-${Date.now()}`,
      who: DEMO_VIEWER.name,
      title: () => approvalTitle(approval.kind),
      level: approval.level,
      method: () =>
        result === 'approved'
          ? methodLabel(method)
          : t('demoSynclogin.apprMethodUsedDecline'),
      place: () => t('demoSynclogin.apprPlaceLinz'),
      result,
      at: new Date(),
    };
    setState({
      open: state.open.filter((each) => each.id !== approval.id),
      ledger: [entry, ...state.ledger],
      selected: undefined,
    });
    const title = approvalTitle(approval.kind);
    if (result === 'approved') {
      toast.success(t('demoSynclogin.apprApproved', { title }));
    } else {
      toast.success(t('demoSynclogin.apprDeclined', { title }));
    }
  };

  const restart = () =>
    setState({ open: sampleApprovals(), selected: undefined });

  const toggle = (id: string) =>
    setState('selected', state.selected === id ? undefined : id);

  return (
    <SettingsPage
      title={t('demoSynclogin.apprTitle')}
      icon={<SyncLoginMark class="size-6" />}
      description={t('demoSynclogin.apprDescription')}
    >
      <SettingsSection
        title={t('demoSynclogin.apprOpenSection', { count: state.open.length })}
        target={t('demoSynclogin.apprTitle')}
      >
        <Show
          when={state.open.length > 0}
          fallback={
            <EmptyStatePanel
              title={t('demoSynclogin.apprEmptyTitle')}
              description={t('demoSynclogin.apprEmptyBody')}
              centered
              primaryActionContent={
                <Button variant="secondary" size="sm" onClick={restart}>
                  {t('demoSynclogin.apprRestart')}
                </Button>
              }
            />
          }
        >
          <SettingsCard>
            <For each={ranked()}>
              {(approval) => (
                <>
                  <Item data-synclogin-approval={approval.id}>
                    <Item.Icon>
                      <KindIcon kind={approval.kind} />
                    </Item.Icon>
                    <Item.Content>
                      <Item.Title>{approvalTitle(approval.kind)}</Item.Title>
                      <Item.Metadata>
                        <Badge
                          variant="outline"
                          size="xs"
                          aria-label={t('demoSynclogin.apprPriorityLabel', {
                            priority: approval.priority,
                          })}
                        >
                          {t('demoSynclogin.apprPriority', {
                            priority: approval.priority,
                          })}
                        </Badge>
                        <Badge
                          variant={levelBadgeVariant(approval.level)}
                          size="xs"
                        >
                          {levelLabel(approval.level)}
                        </Badge>
                        <Show when={approval.amountEur !== undefined}>
                          <span class="tabular-nums">
                            {formatEur(approval.amountEur ?? 0)}
                          </span>
                        </Show>
                        <span>{agentName(approval.agent)}</span>
                        <span>{relative(approval.requestedAt)}</span>
                      </Item.Metadata>
                    </Item.Content>
                    <Item.Actions>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-expanded={state.selected === approval.id}
                        onClick={() => toggle(approval.id)}
                      >
                        {state.selected === approval.id
                          ? t('demoSynclogin.apprClose')
                          : t('demoSynclogin.apprReview')}
                      </Button>
                    </Item.Actions>
                  </Item>
                  <Show when={state.selected === approval.id}>
                    <ApprovalCard
                      approval={approval}
                      onApprove={() => decide(approval, 'approved')}
                      onDecline={() => decide(approval, 'denied')}
                    />
                  </Show>
                </>
              )}
            </For>
          </SettingsCard>
        </Show>
      </SettingsSection>

      <SettingsSection
        title={t('demoSynclogin.apprLedgerSection')}
        description={t('demoSynclogin.apprLedgerDescription')}
      >
        <SettingsCard>
          <For each={state.ledger}>
            {(entry) => <LedgerRow entry={entry} relative={relative} />}
          </For>
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  );
}

/** One open approval, opened under its row: its content and decision row. */
function ApprovalCard(props: {
  approval: Approval;
  onApprove: () => void;
  onDecline: () => void;
}) {
  return (
    <Card
      variant="filled"
      depth={3}
      class="mx-3 mb-3"
      data-synclogin-approval-detail={props.approval.id}
    >
      <Card.Body>
        <div class="flex flex-col gap-3">
          <span class="text-xs text-ink-muted">
            {t('demoSynclogin.apprRequestedBy', {
              agent: agentName(props.approval.agent),
            })}
          </span>
          <ApprovalBody approval={props.approval} />
        </div>
      </Card.Body>
      <Card.Footer>
        <ApprovalDecision
          level={props.approval.level}
          method={ladder[props.approval.level]}
          onApprove={props.onApprove}
          onDecline={props.onDecline}
        />
      </Card.Footer>
    </Card>
  );
}

function LedgerRow(props: {
  entry: LedgerEntry;
  relative: (at: Date) => string;
}) {
  const approved = () => props.entry.result === 'approved';
  return (
    <Item data-synclogin-ledger={props.entry.id}>
      <Item.Icon>
        <Show when={approved()} fallback={<ProhibitIcon />}>
          <CheckCircleIcon />
        </Show>
      </Item.Icon>
      <Item.Content>
        <Item.Title>{props.entry.title()}</Item.Title>
        <Item.Description>
          {t('demoSynclogin.apprLedgerLine', {
            who: props.entry.who,
            method: props.entry.method(),
            place: props.entry.place(),
          })}
        </Item.Description>
        <Item.Metadata>
          <Badge variant={approved() ? 'success' : 'outline'} size="xs">
            {approved()
              ? t('demoSynclogin.apprResultApproved')
              : t('demoSynclogin.apprResultDenied')}
          </Badge>
          <Badge variant={levelBadgeVariant(props.entry.level)} size="xs">
            {levelLabel(props.entry.level)}
          </Badge>
          <span>{props.relative(props.entry.at)}</span>
        </Item.Metadata>
      </Item.Content>
    </Item>
  );
}

/**
 * Settings › Freigaben: open approvals by urgency, each confirmed at its
 * level, and the history of decisions. Renders nothing outside demo tools.
 */
export function SyncLoginApprovalsSettings() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <ApprovalsContent />
    </Show>
  );
}
