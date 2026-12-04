/**
 * Resolvers the domains register for fields the release this demo is built
 * on does not have yet (the demo started on a newer main). They answer
 * nothing today: the production client cannot query these fields. They stay
 * so the domains keep working when the schema gains the fields; the resolver
 * check (`executor.ts`) does not report them as typos.
 */
export const FIELDS_OF_NEWER_SCHEMAS: ReadonlySet<string> = new Set([
  'GraphqlUser.bots',
  'GraphqlUser.mentionableBots',
  'GraphqlUser.tagSets',
  'GraphqlUser.shareProvenance',
  'SoupQueryRoot.agentSession',
  'SoupQueryRoot.initiative',
  'SoupQueryRoot.initiativeTasks',
  'CompleteMutationRoot.setEmailThreadFolderStates',
  'CompleteMutationRoot.updateSoupEntityPropertyOptions',
  'CompleteMutationRoot.createPropertyDefinition',
  'CompleteMutationRoot.deletePropertyDefinition',
  'CompleteMutationRoot.addPropertyOption',
  'CompleteMutationRoot.updatePropertyOption',
  'CompleteMutationRoot.deletePropertyOption',
  'CompleteMutationRoot.ensureTagSet',
  'CompleteMutationRoot.promoteTag',
  'CompleteMutationRoot.mergeTag',
  'CompleteMutationRoot.setEntityAppearance',
  'CompleteMutationRoot.insertCrmPipelineRows',
]);
