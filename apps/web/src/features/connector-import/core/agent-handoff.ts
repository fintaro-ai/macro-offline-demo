import { match } from 'ts-pattern';
import type { ImportCategoryConfig, ImportProvider } from './providers';

/** What the agent chat that runs an import opens with. */
export type AgentImportHandoff = {
  /** Unsent composer text the user can adjust before sending. */
  input: string;
  /** Private guidance for the agent; never shown in the transcript. */
  instructions: string;
};

function createWith(config: ImportCategoryConfig): string {
  return match(config.category)
    .with(
      'files',
      () =>
        'Create each document with CreateDocument, converting its content to markdown. Keep the original title.'
    )
    .with(
      'tasks',
      () =>
        'Create each one with CreateDocument and isTask true. Keep the title, put the description in the body, and set status, assignee, and due date with SetEntityProperty when the source has them.'
    )
    .with(
      'crm',
      () =>
        'Check ListCompanies first so nothing is duplicated, then use CreateCompany and CreateContact. Set stage, owner, and other properties with SetEntityProperty when the source has them.'
    )
    .with(
      'channels',
      () =>
        'Create each channel with CreateChannel, keeping its name and purpose.'
    )
    .exhaustive();
}

/** Ledger bookkeeping, so neither the user nor a teammate imports twice. */
function ledgerSteps(provider: ImportProvider): string[] {
  if (!provider.ledger) return [];
  return [
    `Check macro.imports.list({source: '${provider.ledger}'}) first and leave out anything already imported or declined.`,
    `After creating each item, record it with macro.imports.recordImported, source ${provider.ledger}, and the new Macro item.`,
  ];
}

/**
 * Notion runs Macro's workspace importer: the agent asks who should see the
 * import, plans it with macro.imports.notion, and presents the plan for review.
 */
const NOTION_WORKSPACE_HANDOFF: AgentImportHandoff = {
  input: 'Import my Notion workspace into Macro.',
  instructions: [
    "The user started this from Macro's import dialog and has just connected Notion.",
    'Import their workspace with macro.imports.notion: ask who should see it if planning says to, plan it, and present the plan for review right away.',
    'Never recreate Notion pages as documents or one page at a time, and never edit or delete anything in Notion.',
  ].join(' '),
};

/**
 * HubSpot runs Macro's CRM importer: companies, contacts, deal pipelines and
 * deals, planned with ImportFromHubspot and presented for review.
 */
const HUBSPOT_HANDOFF: AgentImportHandoff = {
  input: 'Import my HubSpot CRM into Macro.',
  instructions: [
    "The user started this from Macro's import dialog and has just connected HubSpot.",
    'Use ImportFromHubspot to plan it and present the import review right away.',
    'Never recreate companies, contacts or deals with other tools, and never edit or delete anything in HubSpot.',
  ].join(' '),
};

/**
 * Salesforce runs Macro's CRM importer: accounts, contacts, opportunity stages
 * and opportunities, planned with ImportFromSalesforce and presented for review.
 */
const SALESFORCE_HANDOFF: AgentImportHandoff = {
  input: 'Import my Salesforce CRM into Macro.',
  instructions: [
    "The user started this from Macro's import dialog and has just connected Salesforce.",
    'Use ImportFromSalesforce to plan it and present the import review right away.',
    'Never recreate accounts, contacts or opportunities with other tools, and never edit or delete anything in Salesforce.',
  ].join(' '),
};

/**
 * Fusion runs Macro's Fusion importer: the agent browses the user's hubs,
 * projects and folders with ImportFromFusion, imports the designs they pick,
 * and keeps syncing until every version is in.
 */
const FUSION_HANDOFF: AgentImportHandoff = {
  input: 'Import my Fusion designs into Macro.',
  instructions: [
    "The user started this from Macro's import dialog and has just connected Autodesk.",
    'Use ImportFromFusion: browse to show their hubs, projects and folders, and ask which designs to bring over.',
    'Import the ones they pick, then keep calling sync as each report says (with its nextCursor, or the same itemIds while remaining is above 0) until nothing is left.',
    'Never recreate Fusion files with other tools, and never edit or delete anything in Autodesk.',
  ].join(' '),
};

export function agentImportHandoff(
  config: ImportCategoryConfig,
  provider: ImportProvider
): AgentImportHandoff {
  if (provider.ledger === 'notion') return NOTION_WORKSPACE_HANDOFF;
  if (provider.ledger === 'hubspot') return HUBSPOT_HANDOFF;
  if (provider.ledger === 'salesforce') return SALESFORCE_HANDOFF;
  if (provider.importer === 'fusion') return FUSION_HANDOFF;
  if (provider.ledger === 'linear' || provider.ledger === 'jira') {
    return {
      input: `Import my ${provider.name} workspace into Macro.`,
      instructions: [
        `The user started this from Macro's import dialog and has just connected ${provider.name}.`,
        `Use macro.imports.${provider.ledger} to plan their workspace, ask who should see it if required, and present the import review right away.`,
        `Never recreate plan items with other tools, and never edit or delete anything in ${provider.name}.`,
      ].join(' '),
    };
  }
  return {
    input: `Import my most recent ${config.items} from ${provider.name} into ${config.destination}.`,
    instructions: [
      `The user started this from Macro's import dialog and has just connected ${provider.name}.`,
      `Use the ${provider.name} connector tools to find their most relevant recent ${config.items}.`,
      ...ledgerSteps(provider),
      `Before creating anything, show a short numbered list and ask which ones to bring over.`,
      createWith(config),
      `Only read from ${provider.name}; never edit or delete anything there.`,
      'Finish with links to everything you created.',
    ].join(' '),
  };
}
