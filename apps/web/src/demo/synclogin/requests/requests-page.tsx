import { t } from '@app/lib/i18n';
import CaretRightIcon from '@icon/system/regular/caret-right.svg';
import ClockIcon from '@icon/system/regular/clock.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import { Key } from '@solid-primitives/keyed';
import { Badge, Card } from '@ui';
import { Show } from 'solid-js';
import {
  type AgentApprovalRow,
  viewerId,
} from '../../handlers/channels-calls-notifications/model';
import { DEMO_MODE } from '../../mode';
import { getDemoStore } from '../../store/current';
import { DEMO_TOOLS } from '../../tools';
import { syncloginRequestHref } from '../screen-list';
import { StoreReady } from '../store-ready';
import { approvalLists, createApprovalRows } from './live';
import {
  agentName,
  outcomeText,
  personName,
  RiskBadge,
  timeLeft,
} from './parts';

function RequestRow(props: { row: AgentApprovalRow }) {
  const details = () => props.row.details;
  return (
    <a
      href={syncloginRequestHref(props.row.id)}
      class="flex items-start gap-4 rounded-2xl border border-edge-muted p-4 outline-none not-touch:hover:border-edge focus-visible:outline-2 focus-visible:outline-ink"
    >
      <span class="flex size-10 shrink-0 items-center justify-center rounded-xl border border-dashed border-edge text-ink-muted">
        <RobotIcon class="size-5" />
      </span>
      <span class="flex min-w-0 flex-1 flex-col gap-1">
        <span class="font-semibold text-ink">{agentName(props.row)}</span>
        <span class="text-sm text-ink">
          {`${details().operation} · ${details().service}`}
        </span>
        <span class="font-mono text-xs text-ink-muted wrap-anywhere">
          {details().operationId}
        </span>
        <span class="text-sm text-ink-muted">{details().target}</span>
        <span class="mt-1.5 flex flex-wrap gap-1.5">
          <Show
            when={outcomeText(props.row)}
            fallback={
              <>
                <RiskBadge row={props.row} />
                <Badge variant="secondary">
                  {t(`demoSynclogin.reqAction_${details().action}`)}
                </Badge>
                <Badge class="gap-1 bg-warning-bg text-ink">
                  <ClockIcon class="size-3.5 text-warning-ink" />
                  {timeLeft(props.row)}
                </Badge>
              </>
            }
          >
            {(text) => <Badge variant="outline">{text()}</Badge>}
          </Show>
        </span>
      </span>
      <CaretRightIcon class="mt-3 size-4 shrink-0 text-ink-muted" />
    </a>
  );
}

/**
 * SyncLogin's list of what agents wait for (`#/demo-synclogin/requests`), each
 * row the request's own page. Demo tools only.
 */
export function RequestsScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  return (
    <StoreReady>
      <Requests />
    </StoreReady>
  );
}

function Requests() {
  const rows = createApprovalRows();
  const lists = () => approvalLists(rows());
  return (
    <Card class="gap-6 rounded-2xl bg-panel p-7 mobile:p-5">
      <header class="flex flex-col gap-2">
        <p class="text-sm text-ink-muted">
          {t('demoSynclogin.reqSignedInAs', {
            name: personName(viewerId(getDemoStore())),
          })}
        </p>
        <h1 class="text-3xl font-semibold text-ink">
          {t('demoSynclogin.reqListTitle')}
        </h1>
        <p class="text-lg text-ink-muted">{t('demoSynclogin.reqListLead')}</p>
      </header>
      <Show
        when={lists().waiting.length > 0}
        fallback={
          <div class="flex flex-col gap-1 rounded-2xl border border-dashed border-edge p-8 text-center text-sm">
            <p class="font-medium text-ink">
              {t('demoSynclogin.reqListEmpty')}
            </p>
            <p class="text-ink-muted">{t('demoSynclogin.reqListEmptyHint')}</p>
          </div>
        }
      >
        <div class="flex flex-col gap-3">
          <Key each={lists().waiting} by="id">
            {(row) => <RequestRow row={row()} />}
          </Key>
        </div>
      </Show>
      <Show when={lists().decided.length > 0}>
        <section class="flex flex-col gap-3">
          <h2 class="text-base font-semibold text-ink">
            {t('demoSynclogin.reqListDecided')}
          </h2>
          <Key each={lists().decided} by="id">
            {(row) => <RequestRow row={row()} />}
          </Key>
        </section>
      </Show>
    </Card>
  );
}
