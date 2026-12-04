import { t } from '@app/lib/i18n';
import {
  enableFusionImport,
  isFeatureEnabled,
  type RemoteFlag,
} from '@core/constant/featureFlags';
import IconAirtable from '@icon/import/airtable.svg';
import IconAsana from '@icon/import/asana.svg';
import IconAutodeskFusion from '@icon/import/autodesk-fusion.svg';
import IconBox from '@icon/import/box.svg';
import IconClose from '@icon/import/close.svg';
import IconConfluence from '@icon/import/confluence.svg';
import IconDropbox from '@icon/import/dropbox.svg';
import IconGoogleDrive from '@icon/import/google-drive.svg';
import IconHubSpot from '@icon/import/hubspot.svg';
import IconJira from '@icon/import/jira.svg';
import IconMonday from '@icon/import/monday.svg';
import IconNotion from '@icon/import/notion.svg';
import IconOneDrive from '@icon/import/onedrive.svg';
import IconSalesforce from '@icon/import/salesforce.svg';
import IconTrello from '@icon/import/trello.svg';
import IconGithub from '@icon/mcp-github.svg';
import IconLinear from '@icon/mcp-linear.svg';
import IconSlack from '@icon/slack-color.svg';
import type {
  ImportCategory,
  ImportCategoryConfig,
  ImportIcon,
  ImportProvider,
} from './providers';

// Order is promotion order: the sidebar card shows these left to right and
// its copy names the first few. Sources with an import ledger lead.
// Each pitch fills one line and most of a second at the default sidebar width.
export const IMPORT_CATEGORIES: Record<ImportCategory, ImportCategoryConfig> = {
  files: {
    category: 'files',
    get headline() {
      return t('connectorImport.filesHeadline');
    },
    get pitch() {
      return t('connectorImport.filesPitch');
    },
    get action() {
      return t('connectorImport.filesAction');
    },
    get dialogDescription() {
      return t('connectorImport.filesDialog');
    },
    items: 'documents and files',
    destination: 'my Macro Drive',
    providers: [
      {
        appSlug: 'notion',
        name: 'Notion',
        detail: 'Pages and wikis',
        icon: IconNotion as ImportIcon,
        ledger: 'notion',
      },
      {
        appSlug: 'google_drive',
        name: 'Google Drive',
        detail: 'Docs, PDFs, and files',
        icon: IconGoogleDrive as ImportIcon,
      },
      {
        appSlug: 'dropbox',
        name: 'Dropbox',
        detail: 'Files and folders',
        icon: IconDropbox as ImportIcon,
      },
      {
        appSlug: 'microsoft_onedrive',
        name: 'OneDrive',
        detail: 'Files and folders',
        icon: IconOneDrive as ImportIcon,
      },
      {
        appSlug: 'box',
        name: 'Box',
        detail: 'Files and folders',
        icon: IconBox as ImportIcon,
      },
      {
        appSlug: 'confluence',
        name: 'Confluence',
        detail: 'Spaces and pages',
        icon: IconConfluence as ImportIcon,
      },
      {
        appSlug: 'autodesk',
        name: 'Autodesk Fusion',
        detail: 'CAD designs and their versions',
        icon: IconAutodeskFusion as ImportIcon,
        importer: 'fusion',
        flag: enableFusionImport,
      },
    ],
  },
  tasks: {
    category: 'tasks',
    get headline() {
      return t('connectorImport.tasksHeadline');
    },
    get pitch() {
      return t('connectorImport.tasksPitch');
    },
    get action() {
      return t('connectorImport.tasksAction');
    },
    get dialogDescription() {
      return t('connectorImport.tasksDialog');
    },
    items: 'issues and tasks',
    destination: 'Macro tasks',
    providers: [
      {
        appSlug: 'linear',
        name: 'Linear',
        detail: 'Issues',
        icon: IconLinear as ImportIcon,
        ledger: 'linear',
      },
      {
        appSlug: 'jira',
        name: 'Jira',
        detail: 'Issues',
        icon: IconJira as ImportIcon,
        ledger: 'jira',
      },
      {
        appSlug: 'asana',
        name: 'Asana',
        detail: 'Tasks',
        icon: IconAsana as ImportIcon,
      },
      {
        appSlug: 'github',
        name: 'GitHub',
        detail: 'Issues',
        icon: IconGithub as ImportIcon,
        // Connects through the Macro GitHub account link.
      },
      {
        appSlug: 'trello',
        name: 'Trello',
        detail: 'Cards',
        icon: IconTrello as ImportIcon,
      },
      {
        appSlug: 'monday',
        name: 'monday.com',
        detail: 'Items',
        icon: IconMonday as ImportIcon,
      },
    ],
  },
  crm: {
    category: 'crm',
    get headline() {
      return t('crm.importHeadline');
    },
    get pitch() {
      return t('crm.importPitch');
    },
    get action() {
      return t('crm.importAction');
    },
    get dialogDescription() {
      return t('crm.importDialog');
    },
    items: 'companies and contacts',
    destination: 'the Macro CRM',
    providers: [
      {
        appSlug: 'hubspot',
        name: 'HubSpot',
        detail: 'Companies, contacts and deals',
        ledger: 'hubspot',
        icon: IconHubSpot as ImportIcon,
      },
      {
        appSlug: 'salesforce_rest_api',
        name: 'Salesforce',
        detail: 'Accounts, contacts and opportunities',
        ledger: 'salesforce',
        icon: IconSalesforce as ImportIcon,
      },
      {
        appSlug: 'close',
        name: 'Close',
        detail: 'Leads and contacts',
        icon: IconClose as ImportIcon,
      },
      {
        appSlug: 'airtable_oauth',
        name: 'Airtable',
        detail: 'Records from a base',
        icon: IconAirtable as ImportIcon,
      },
    ],
  },
  channels: {
    category: 'channels',
    get headline() {
      return t('connectorImport.channelsHeadline');
    },
    get pitch() {
      return t('connectorImport.channelsPitch');
    },
    get action() {
      return t('connectorImport.channelsAction');
    },
    get dialogDescription() {
      return t('connectorImport.channelsDialog');
    },
    items: 'channels',
    destination: 'Macro channels',
    providers: [
      {
        appSlug: 'slack',
        name: 'Slack',
        detail: 'Channels',
        icon: IconSlack as ImportIcon,
        ledger: 'slack',
      },
    ],
  },
};

/** An app's import provider and the category it imports into. */
export type ImportSourceMatch = {
  config: ImportCategoryConfig;
  provider: ImportProvider;
};

/**
 * A category with only the providers offered now: a row waiting on a rollout
 * flag shows once its flag is on. Read it in a reactive scope.
 */
export function offeredCategory(
  config: ImportCategoryConfig
): ImportCategoryConfig {
  return {
    ...config,
    providers: config.providers.filter(
      (provider) => !provider.flag || isFeatureEnabled(provider.flag)
    ),
  };
}

/** A category with only the providers `shown` keeps. */
export function withProviders(
  config: ImportCategoryConfig,
  shown: (provider: ImportProvider) => boolean
): ImportCategoryConfig {
  const providers = config.providers.filter(shown);
  return providers.length === config.providers.length
    ? config
    : { ...config, providers };
}

/** Every flag a catalog provider is gated on, once each. */
export function catalogFlags(): RemoteFlag[] {
  const flags = new Map<string, RemoteFlag>();
  for (const config of Object.values(IMPORT_CATEGORIES)) {
    for (const provider of config.providers) {
      if (provider.flag) flags.set(provider.flag.key, provider.flag);
    }
  }
  return [...flags.values()];
}

/** Where Macro can import an app's data from, if it can. */
export function importSourceFor(
  appSlug: string
): ImportSourceMatch | undefined {
  for (const category of Object.values(IMPORT_CATEGORIES)) {
    const config = offeredCategory(category);
    const provider = config.providers.find((row) => row.appSlug === appSlug);
    if (provider) return { config, provider };
  }
  return undefined;
}
