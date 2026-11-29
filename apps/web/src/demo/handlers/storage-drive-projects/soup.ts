/**
 * Drive documents (`DOCUMENT`) and folders (`PROJECT`) as Soup entities.
 * Property values come from the tasks domain's property store when it is
 * loaded (`entityProperties`), so a value set on a file shows in Drive.
 */
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import {
  registerSoupEntity,
  type SoupEntity,
  type SoupLiteralEvaluator,
} from '../../graphql/soup/entities';
import type { DemoStore } from '../../store/store';
import {
  allDocuments,
  documentEntity,
  folderEntity,
  foldersTable,
} from './model';

export const OWNER = 'storage-drive-projects';

type PropertyModule = {
  entityProperties?: (store: DemoStore, entityId: string) => unknown[];
  matchesPropertyLiteral?: (
    store: DemoStore,
    entityId: string,
    kind: string,
    literal: unknown
  ) => boolean;
  propertySortValue?: (
    store: DemoStore,
    entityId: string,
    definitionId: string | undefined
  ) => string | number | null;
};

// Optional: the tasks domain may not be there (or may move the file).
const PROPERTY_MODULES = import.meta.glob<PropertyModule>(
  '../tasks-projects-databases/properties.ts',
  { eager: true }
);
const PROPERTIES: PropertyModule = Object.values(PROPERTY_MODULES)[0] ?? {};

export function propertiesOf(store: DemoStore, entityId: string): unknown[] {
  try {
    return PROPERTIES.entityProperties?.(store, entityId) ?? [];
  } catch {
    return [];
  }
}

function notificationStates(entity: SoupEntity, context: DemoGraphqlContext) {
  const value =
    typeof entity.notifications === 'function'
      ? entity.notifications({}, context)
      : entity.notifications;
  return Array.isArray(value)
    ? value.flatMap((item: { state?: unknown }) =>
        typeof item?.state === 'string' ? [item.state] : []
      )
    : [];
}

/** `GraphqlEmailValue`: `{ partial }`, `{ complete }` or `{ domain }`. */
export function matchesEmailValue(address: unknown, value: unknown): boolean {
  if (typeof address !== 'string' || !address) return false;
  if (typeof value !== 'object' || value === null) return false;
  const email = address.toLowerCase();
  const match = value as Record<string, unknown>;
  if (typeof match.complete === 'string') {
    return email === match.complete.toLowerCase();
  }
  if (typeof match.domain === 'string') {
    return email.endsWith(`@${match.domain.toLowerCase().replace(/^@/, '')}`);
  }
  if (typeof match.partial === 'string') {
    return email.includes(match.partial.toLowerCase());
  }
  return false;
}

function referencedIds(entity: SoupEntity): string[] {
  const properties = Array.isArray(entity.properties) ? entity.properties : [];
  return properties.flatMap((property: { value?: unknown }) => {
    const value = property?.value as
      | { references?: { entityId?: string }[] }
      | undefined;
    return (value?.references ?? []).flatMap((reference) =>
      reference.entityId ? [reference.entityId] : []
    );
  });
}

const SUB_TYPE_LITERALS: Record<string, string> = {
  TASK: 'GraphqlTaskSubType',
  SNIPPET: 'GraphqlSnippetSubType',
  SKILL: 'GraphqlSkillSubType',
  INITIATIVE_DESCRIPTION: 'GraphqlInitiativeDescriptionSubType',
};

const shared: Record<string, SoupLiteralEvaluator> = {
  importance: (entity, value, context) => {
    const states = notificationStates(entity, context);
    const important = states.some((state) => state !== 'DONE');
    return important === Boolean(value);
  },
  shareSource: (entity, value) => entity.shareSource === value,
};

const DOCUMENT_LITERALS: Record<string, SoupLiteralEvaluator> = {
  ...shared,
  projectId: (entity, value) => entity.projectId === value,
  fileType: (entity, value) =>
    String(entity.fileType ?? '').toLowerCase() === String(value).toLowerCase(),
  fileAssoc: (entity, value) =>
    String(entity.fileType ?? '').toLowerCase() === String(value).toLowerCase(),
  subType: (entity, value) => {
    const typename = (entity.subType as { __typename?: string } | null)
      ?.__typename;
    return typename === SUB_TYPE_LITERALS[String(value)];
  },
  isEmailAttachment: (entity, value) =>
    Boolean(entity.isEmailAttachment) === Boolean(value),
  emailAttachmentParticipant: (entity, value) =>
    Boolean(entity.isEmailAttachment) &&
    matchesEmailValue(entity.attachmentFrom, value),
  includeCbmAtmNc: (entity, value, context) =>
    !value ||
    entity.ownerId === context.viewerId ||
    notificationStates(entity, context).length > 0,
  crmAssociated: (entity, value) => {
    if (typeof value !== 'object' || value === null) return false;
    const association = value as Record<string, unknown>;
    const ids = referencedIds(entity);
    if (typeof association.company === 'string') {
      return ids.includes(association.company);
    }
    if (typeof association.contact === 'string') {
      return ids.includes(association.contact);
    }
    return ids.length > 0;
  },
  property: (entity, value, context) =>
    PROPERTIES.matchesPropertyLiteral?.(
      context.store,
      entity.id,
      'DOCUMENT',
      value
    ) ?? false,
};

const PROJECT_LITERALS: Record<string, SoupLiteralEvaluator> = {
  ...shared,
  projectId: (entity, value) => entity.parentId === value,
  projectIdSelf: (entity, value) => entity.id === value,
};

function propertySort(
  entity: SoupEntity,
  method: string,
  context: DemoGraphqlContext,
  definitionId: string | undefined
) {
  if (method !== 'PROPERTY') return undefined;
  return (
    PROPERTIES.propertySortValue?.(context.store, entity.id, definitionId) ??
    null
  );
}

function propertyGroupKeys(
  entity: SoupEntity,
  groupBy: { field: string; propertyDefinitionId?: string | null }
): string[] {
  const properties = Array.isArray(entity.properties) ? entity.properties : [];
  const property = properties.find(
    (candidate: { propertyDefinitionId?: string }) =>
      candidate?.propertyDefinitionId === groupBy.propertyDefinitionId
  ) as { value?: Record<string, unknown> } | undefined;
  const value = property?.value;
  if (!value) return [];
  if (Array.isArray(value.optionIds)) return value.optionIds.map(String);
  if (Array.isArray(value.references)) {
    return (value.references as { entityId?: string }[]).flatMap((reference) =>
      reference.entityId ? [reference.entityId] : []
    );
  }
  return [];
}

registerSoupEntity(
  'DOCUMENT',
  {
    filterKey: 'documentFilter',
    list: (context) =>
      allDocuments(context.store).flatMap((row) => {
        // Tasks are listed by the tasks domain.
        if (row.subType === 'task') return [];
        const entity = documentEntity(
          context.store,
          row,
          context.viewerId,
          () => propertiesOf(context.store, row.id)
        );
        return entity ? [entity] : [];
      }),
    literals: DOCUMENT_LITERALS,
    sortValue: propertySort,
    groupKeys: (entity, groupBy) =>
      groupBy.field === 'PROPERTY' ? propertyGroupKeys(entity, groupBy) : [],
  },
  { owner: OWNER }
);

registerSoupEntity(
  'PROJECT',
  {
    filterKey: 'projectFilter',
    list: (context) =>
      foldersTable(context.store)
        .list()
        .flatMap((folder) => {
          const entity = folderEntity(context.store, folder, context.viewerId);
          return entity ? [entity] : [];
        }),
    literals: PROJECT_LITERALS,
    sortValue: propertySort,
    groupKeys: (entity, groupBy) =>
      groupBy.field === 'PROPERTY' ? propertyGroupKeys(entity, groupBy) : [],
  },
  { owner: OWNER }
);
