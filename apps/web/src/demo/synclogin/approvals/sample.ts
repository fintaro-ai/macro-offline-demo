/**
 * Sample approvals for Settings › Freigaben (demo tools only). Fictional
 * requests from the demo's AI agents, each in its own modality: a payment,
 * a contract that needs several signatures, a call transcript, a PDF offer,
 * a meeting and an email. Times are relative to now, so the list never ages.
 * People come from the active world pack by seed key, read inside functions.
 */
import { t } from '@app/lib/i18n';
import { DEMO_VIEWER, demoPersonOrViewer } from '../../seed/world';
import type { Level } from './ladder';

export type ApprovalKind =
  | 'payment'
  | 'contract'
  | 'call'
  | 'document'
  | 'meeting'
  | 'email';

export type AgentId = 'assistant' | 'bookkeeping';

export type Signer = { name: string; signed: boolean; you?: true };

export type Approval = {
  id: string;
  kind: ApprovalKind;
  level: Level;
  priority: 1 | 2 | 3 | 4 | 5;
  agent: AgentId;
  requestedAt: Date;
  /** Euro amount the request moves or commits, when it has one. */
  amountEur?: number;
};

const MINUTE = 60_000;

/** The open requests, unsorted; the page ranks them (`compareApprovals`). */
export function sampleApprovals(now: Date = new Date()): Approval[] {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * MINUTE);
  return [
    {
      id: 'email',
      kind: 'email',
      level: 'quick',
      priority: 5,
      agent: 'assistant',
      requestedAt: ago(4),
    },
    {
      id: 'meeting',
      kind: 'meeting',
      level: 'quick',
      priority: 4,
      agent: 'assistant',
      requestedAt: ago(12),
    },
    {
      id: 'call',
      kind: 'call',
      level: 'standard',
      priority: 3,
      agent: 'assistant',
      requestedAt: ago(26),
    },
    {
      id: 'document',
      kind: 'document',
      level: 'standard',
      priority: 3,
      agent: 'assistant',
      requestedAt: ago(41),
      amountEur: 9_800,
    },
    {
      id: 'contract',
      kind: 'contract',
      level: 'critical',
      priority: 2,
      agent: 'assistant',
      requestedAt: ago(75),
    },
    {
      id: 'payment',
      kind: 'payment',
      level: 'critical',
      priority: 1,
      agent: 'bookkeeping',
      requestedAt: ago(9),
      amountEur: 12_400,
    },
  ];
}

/** The contract's quorum: two have signed, the viewer completes it. */
export function contractSigners(): Signer[] {
  return [
    { name: demoPersonOrViewer('anna').name, signed: true },
    { name: demoPersonOrViewer('david').name, signed: true },
    { name: DEMO_VIEWER.name, signed: false, you: true },
  ];
}

export type LedgerResult = 'approved' | 'denied';

export type LedgerEntry = {
  id: string;
  /** Who confirmed: a person's name. */
  who: string;
  /** What was confirmed, in the interface language. */
  title: () => string;
  level: Level;
  /** The method and device used, in the interface language. */
  method: () => string;
  /** Where it was confirmed, in the interface language. */
  place: () => string;
  result: LedgerResult;
  at: Date;
};

/** Earlier confirmations, newest first. Relative to now; fictional. */
export function sampleLedger(now: Date = new Date()): LedgerEntry[] {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * MINUTE);
  return [
    {
      id: 'l-invoice',
      who: DEMO_VIEWER.name,
      title: () => t('demoSynclogin.apprLedgerInvoice'),
      level: 'critical',
      method: () => t('demoSynclogin.apprMethodUsedPasskeyFaceId'),
      place: () => t('demoSynclogin.apprPlaceLinz'),
      result: 'approved',
      at: ago(130),
    },
    {
      id: 'l-discount',
      who: demoPersonOrViewer('max').name,
      title: () => t('demoSynclogin.apprLedgerDiscountMail'),
      level: 'quick',
      method: () => t('demoSynclogin.apprMethodUsedTap'),
      place: () => t('demoSynclogin.apprPlaceVienna'),
      result: 'denied',
      at: ago(60 * 20),
    },
    {
      id: 'l-calendar',
      who: DEMO_VIEWER.name,
      title: () => t('demoSynclogin.apprLedgerCalendarAccess'),
      level: 'standard',
      method: () => t('demoSynclogin.apprMethodUsedSecurityKey'),
      place: () => t('demoSynclogin.apprPlaceLinz'),
      result: 'approved',
      at: ago(60 * 24 * 2 + 35),
    },
    {
      id: 'l-nda',
      who: demoPersonOrViewer('anna').name,
      title: () => t('demoSynclogin.apprLedgerNda'),
      level: 'standard',
      method: () => t('demoSynclogin.apprMethodUsedPasskey'),
      place: () => t('demoSynclogin.apprPlaceSalzburg'),
      result: 'approved',
      at: ago(60 * 24 * 4 + 210),
    },
  ];
}
