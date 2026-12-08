import CalendarIcon from '@icon/system/regular/calendar-blank.svg';
import ChatIcon from '@icon/system/regular/chat-circle.svg';
import EnvelopeIcon from '@icon/system/regular/envelope-simple.svg';
import FileTextIcon from '@icon/system/regular/file-text.svg';
import FolderIcon from '@icon/system/regular/folder-simple.svg';
import UsersIcon from '@icon/system/regular/users-three.svg';
import type { Component } from 'solid-js';

/**
 * Demo data for the SyncLogin connector screens. Fictional and generic: brand
 * names are plain strings, every visible sentence is a translation key under
 * `demoSynclogin.` (resolved with `t()` inside render functions, never here).
 * Fields named `*Key`, and `name` / `holderName` on agents and sessions, hold
 * such a key without the namespace prefix.
 */

/** What a scope lets a connector or agent do: read data or change it. */
export type ConnectorLevel = 'read' | 'write';

/** The permission level an app or agent holds: Erlauben, Fragen or Nie. */
export type AccessLevel = 'always' | 'ask' | 'never';

/** The data processing agreement state for a connector. */
export type AvvStatus = 'signed' | 'pending' | 'none';

export type ConnectorScope = {
  id: string;
  /** Translation key of the scope's label. */
  labelKey: string;
  level: ConnectorLevel;
};

export type Connector = {
  id: string;
  /** Brand name, shown as written. */
  name: string;
  icon: Component<{ class?: string }>;
  /** Translation key of the category (CRM, Mail, Calendar, ...). */
  categoryKey: string;
  status: 'connected' | 'available';
  /** Whether the connection goes through SyncLogin. */
  viaSyncLogin: boolean;
  access: AccessLevel;
  /** Translation key of the sentence saying what the connector is used for. */
  purposeKey: string;
  scopes: ConnectorScope[];
  /** Days since the connector last served a request, or null if never. */
  lastUsedDaysAgo: number | null;
  avv: AvvStatus;
  /** Translation key of the processor's generic name. */
  processor: string;
};

export type AgentGrant = {
  id: string;
  /** Translation key of the agent's name. */
  name: string;
  connectorId: string;
  scopeIds: string[];
  lastUsedDaysAgo: number;
  access: AccessLevel;
};

export type Session = {
  id: string;
  connectorId: string;
  holderKind: 'agent' | 'device';
  /** Translation key of the agent's or device's name. */
  holderName: string;
  scopeIds: string[];
  startedHoursAgo: number;
  lastUsedMinutesAgo: number;
  /** Days until the session expires, or null when it does not expire. */
  expiresInDays: number | null;
};

export type ActivityEvent = {
  id: string;
  connectorId: string;
  /** Translation key of the sentence describing the event. */
  textKey: string;
  daysAgo: number;
};

export const CONNECTORS: readonly Connector[] = [
  {
    id: 'pipedrive',
    name: 'Pipedrive',
    icon: UsersIcon,
    categoryKey: 'connCategoryCrm',
    status: 'connected',
    viaSyncLogin: true,
    access: 'ask',
    purposeKey: 'connPurposeCrm',
    scopes: [
      { id: 'contacts', labelKey: 'connScopeContacts', level: 'read' },
      { id: 'deals', labelKey: 'connScopeDeals', level: 'write' },
    ],
    lastUsedDaysAgo: 0,
    avv: 'signed',
    processor: 'connProcessor',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    icon: EnvelopeIcon,
    categoryKey: 'connCategoryMail',
    status: 'connected',
    viaSyncLogin: true,
    access: 'always',
    purposeKey: 'connPurposeMail',
    scopes: [
      { id: 'mail-read', labelKey: 'connScopeMailRead', level: 'read' },
      { id: 'mail-send', labelKey: 'connScopeMailSend', level: 'write' },
    ],
    lastUsedDaysAgo: 0,
    avv: 'signed',
    processor: 'connProcessor',
  },
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    icon: CalendarIcon,
    categoryKey: 'connCategoryCalendar',
    status: 'connected',
    viaSyncLogin: true,
    access: 'ask',
    purposeKey: 'connPurposeCalendar',
    scopes: [
      {
        id: 'calendar-read',
        labelKey: 'connScopeCalendarRead',
        level: 'read',
      },
      {
        id: 'calendar-write',
        labelKey: 'connScopeCalendarWrite',
        level: 'write',
      },
    ],
    lastUsedDaysAgo: 2,
    avv: 'pending',
    processor: 'connProcessor',
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    icon: FolderIcon,
    categoryKey: 'connCategoryFiles',
    status: 'available',
    viaSyncLogin: false,
    access: 'ask',
    purposeKey: 'connPurposeFiles',
    scopes: [
      { id: 'files-read', labelKey: 'connScopeFilesRead', level: 'read' },
    ],
    lastUsedDaysAgo: null,
    avv: 'none',
    processor: 'connProcessor',
  },
  {
    id: 'slack',
    name: 'Slack',
    icon: ChatIcon,
    categoryKey: 'connCategoryChat',
    status: 'available',
    viaSyncLogin: false,
    access: 'ask',
    purposeKey: 'connPurposeChat',
    scopes: [
      {
        id: 'channels-read',
        labelKey: 'connScopeChannelsRead',
        level: 'read',
      },
      {
        id: 'messages-write',
        labelKey: 'connScopeMessagesWrite',
        level: 'write',
      },
    ],
    lastUsedDaysAgo: null,
    avv: 'none',
    processor: 'connProcessor',
  },
  {
    id: 'notion',
    name: 'Notion',
    icon: FileTextIcon,
    categoryKey: 'connCategoryKnowledge',
    status: 'available',
    viaSyncLogin: false,
    access: 'ask',
    purposeKey: 'connPurposeKnowledge',
    scopes: [
      { id: 'pages-read', labelKey: 'connScopePagesRead', level: 'read' },
    ],
    lastUsedDaysAgo: null,
    avv: 'none',
    processor: 'connProcessor',
  },
];

export const AGENT_GRANTS: readonly AgentGrant[] = [
  {
    id: 'grant-assistant-pipedrive',
    name: 'connAgentAssistant',
    connectorId: 'pipedrive',
    scopeIds: ['contacts', 'deals'],
    lastUsedDaysAgo: 0,
    access: 'always',
  },
  {
    id: 'grant-assistant-gmail',
    name: 'connAgentAssistant',
    connectorId: 'gmail',
    scopeIds: ['mail-read', 'mail-send'],
    lastUsedDaysAgo: 1,
    access: 'ask',
  },
  {
    id: 'grant-bookkeeping-drive',
    name: 'connAgentBookkeeping',
    connectorId: 'google-drive',
    scopeIds: ['files-read'],
    lastUsedDaysAgo: 12,
    access: 'never',
  },
];

export const SESSIONS: readonly Session[] = [
  {
    id: 'session-pipedrive-assistant',
    connectorId: 'pipedrive',
    holderKind: 'agent',
    holderName: 'connAgentAssistant',
    scopeIds: ['contacts', 'deals'],
    startedHoursAgo: 3,
    lastUsedMinutesAgo: 4,
    expiresInDays: null,
  },
  {
    id: 'session-pipedrive-laptop',
    connectorId: 'pipedrive',
    holderKind: 'device',
    holderName: 'connDeviceLaptop',
    scopeIds: ['contacts'],
    startedHoursAgo: 20,
    lastUsedMinutesAgo: 180,
    expiresInDays: 14,
  },
  {
    id: 'session-gmail-assistant',
    connectorId: 'gmail',
    holderKind: 'agent',
    holderName: 'connAgentAssistant',
    scopeIds: ['mail-read'],
    startedHoursAgo: 1,
    lastUsedMinutesAgo: 12,
    expiresInDays: null,
  },
  {
    id: 'session-gmail-phone',
    connectorId: 'gmail',
    holderKind: 'device',
    holderName: 'connDevicePhone',
    scopeIds: ['mail-read', 'mail-send'],
    startedHoursAgo: 72,
    lastUsedMinutesAgo: 600,
    expiresInDays: 30,
  },
  {
    id: 'session-calendar-tablet',
    connectorId: 'google-calendar',
    holderKind: 'device',
    holderName: 'connDeviceTablet',
    scopeIds: ['calendar-read'],
    startedHoursAgo: 48,
    lastUsedMinutesAgo: 2880,
    expiresInDays: 7,
  },
  {
    id: 'session-calendar-scheduler',
    connectorId: 'google-calendar',
    holderKind: 'agent',
    holderName: 'connAgentScheduler',
    scopeIds: ['calendar-read', 'calendar-write'],
    startedHoursAgo: 5,
    lastUsedMinutesAgo: 95,
    expiresInDays: 1,
  },
];

export const ACTIVITY: readonly ActivityEvent[] = [
  {
    id: 'activity-pipedrive-read',
    connectorId: 'pipedrive',
    textKey: 'connActivityPipedriveRead',
    daysAgo: 0,
  },
  {
    id: 'activity-gmail-read',
    connectorId: 'gmail',
    textKey: 'connActivityGmailRead',
    daysAgo: 0,
  },
  {
    id: 'activity-calendar-write',
    connectorId: 'google-calendar',
    textKey: 'connActivityCalendarWrite',
    daysAgo: 0,
  },
  {
    id: 'activity-pipedrive-deal',
    connectorId: 'pipedrive',
    textKey: 'connActivityPipedriveDeal',
    daysAgo: 1,
  },
  {
    id: 'activity-gmail-send',
    connectorId: 'gmail',
    textKey: 'connActivityGmailSend',
    daysAgo: 1,
  },
  {
    id: 'activity-calendar-read',
    connectorId: 'google-calendar',
    textKey: 'connActivityCalendarRead',
    daysAgo: 2,
  },
  {
    id: 'activity-phone-mail',
    connectorId: 'gmail',
    textKey: 'connActivityPhoneMail',
    daysAgo: 4,
  },
  {
    id: 'activity-drive-blocked',
    connectorId: 'google-drive',
    textKey: 'connActivityDriveBlocked',
    daysAgo: 12,
  },
];
