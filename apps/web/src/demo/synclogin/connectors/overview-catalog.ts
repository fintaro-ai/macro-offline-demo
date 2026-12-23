import { t } from '@app/lib/i18n';
import BrainIcon from '@icon/system/regular/brain.svg';
import CodeIcon from '@icon/system/regular/code.svg';
import DatabaseIcon from '@icon/system/regular/database.svg';
import GitBranchIcon from '@icon/system/regular/git-branch.svg';
import KanbanIcon from '@icon/system/regular/kanban.svg';
import TrayIcon from '@icon/system/regular/tray.svg';
import type { Component } from 'solid-js';
import { CONNECTORS, type Connector } from './sample';
import type { RowStatus } from './views-list';

/**
 * One row of the SyncLogin integrations overview: every app the user holds
 * and every app the catalog offers, plus the company's own MCP server. Apps that
 * the sample data already describes link to their connector, so their scopes,
 * badges and last-use line stay the same; the others carry their own
 * description. Names are brand names, shown as written; every sentence is a
 * translation key, read with `t()` only when a row renders.
 */
export type OverviewApp = {
  id: string;
  name: string;
  icon: Component<{ class?: string }>;
  status: RowStatus;
  /** The company's own MCP server: listed first, as Macro lists custom servers. */
  custom?: boolean;
  /** The sample connector behind this app, when there is one. */
  connector?: Connector;
  /** Category keys for apps without a sample connector, at most two shown. */
  categoryKeys: string[];
  /** Sentence saying what the app does in Macro, for apps without a connector. */
  description?: () => string;
  /** Says how it is connected, in place of the plain word. */
  connectedLabel?: () => string;
};

function sampleConnector(id: string): Connector {
  const found = CONNECTORS.find((connector) => connector.id === id);
  if (!found) throw new Error(`Unknown demo connector: ${id}`);
  return found;
}

/** An app the sample data describes: its icon, scopes and category come from it. */
function fromSample(id: string, status: RowStatus): OverviewApp {
  const connector = sampleConnector(id);
  return {
    id,
    name: connector.name,
    icon: connector.icon,
    status,
    connector,
    categoryKeys: [],
  };
}

/**
 * The overview in catalog order. The screen groups it: custom servers, then
 * connected, needing renewal, off, and available apps, keeping this order
 * within each group.
 */
export const OVERVIEW_APPS: readonly OverviewApp[] = [
  {
    id: 'second-brain',
    name: 'Second Brain',
    icon: BrainIcon,
    status: 'connected',
    custom: true,
    categoryKeys: ['connCategoryCustom'],
    description: () => t('demoSynclogin.ovDescSecondBrain'),
    connectedLabel: () => t('demoSynclogin.ovSignedInSyncLogin'),
  },
  fromSample('pipedrive', 'connected'),
  fromSample('gmail', 'connected'),
  fromSample('google-calendar', 'connected'),
  fromSample('notion', 'renewal'),
  {
    id: 'asana',
    name: 'Asana',
    icon: GitBranchIcon,
    status: 'off',
    categoryKeys: ['connCategoryTasks'],
    description: () => t('demoSynclogin.ovDescAsana'),
  },
  fromSample('google-drive', 'available'),
  fromSample('slack', 'available'),
  {
    id: 'linear',
    name: 'Linear',
    icon: KanbanIcon,
    status: 'available',
    categoryKeys: ['connCategoryTasks'],
    description: () => t('demoSynclogin.ovDescLinear'),
  },
  {
    id: 'github',
    name: 'GitHub',
    icon: CodeIcon,
    status: 'available',
    categoryKeys: ['connCategoryDev'],
    description: () => t('demoSynclogin.ovDescGithub'),
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    icon: DatabaseIcon,
    status: 'available',
    categoryKeys: ['connCategoryCrm'],
    description: () => t('demoSynclogin.ovDescHubspot'),
  },
  {
    id: 'jira',
    name: 'Jira',
    icon: TrayIcon,
    status: 'available',
    categoryKeys: ['connCategoryTasks'],
    description: () => t('demoSynclogin.ovDescJira'),
  },
];
