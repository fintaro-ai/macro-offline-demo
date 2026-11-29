/**
 * GraphQL of the property system: catalog reads and writes, tag sets, and
 * entity property values. Registered as placeholders: they serve every
 * entity type from this domain's store, and give way silently should
 * another domain resolve one of these fields itself.
 */
import {
  registerPlaceholderResolvers,
  registerResolvers,
  type DemoGraphqlContext,
} from '../../graphql/resolvers';
import { soupEntityMappersOf } from '../../graphql/soup/entities';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { asArray, isRecord, OWNER } from './model';
import {
  type DefinitionRow,
  definitions,
  entityProperties,
  fromGraphqlInput,
  graphqlDefinition,
  graphqlOption,
  graphqlProperty,
  type OptionRow,
  options,
  optionsOf,
  propsTable,
  removeAssignment,
  selectIds,
  setValue,
  V,
  valueOf,
} from './properties';
import { dependencyState, tasksTable } from './tasks';
import { DEMO_TEAM } from '../../seed/world';

const TEAM_ID = ids.uuid(`team:${DEMO_TEAM.key}`);

/** The property entity type an id names, for literal scoping and storage. */
function storedType(store: DemoStore, entityType: string, entityId: string) {
  if (entityType === 'DOCUMENT' && tasksTable(store).get(entityId)) return 'DOCUMENT';
  return entityType;
}

function visibleDefinition(definition: DefinitionRow, viewer: string): boolean {
  if (definition.scope === 'SYSTEM' || definition.scope === 'TEAM') return true;
  if (definition.scope === 'USER') return definition.principalId === viewer;
  return false;
}

function listDefinitions(
  context: DemoGraphqlContext,
  scope: string,
  forEntityType: string | null
) {
  return definitions(context.store)
    .list(
      (definition) =>
        visibleDefinition(definition, context.viewerId) &&
        (scope === 'ALL' || definition.scope === scope) &&
        (!forEntityType ||
          !definition.isSystem ||
          (definition.appliesTo ?? []).includes(forEntityType))
    )
    .sort((a, b) => Number(b.isSystem) - Number(a.isSystem) || a.createdAt.localeCompare(b.createdAt))
    .map((definition) => graphqlDefinition(context.store, definition));
}

export function tagSetDefinition(
  store: DemoStore,
  scope: 'USER' | 'TEAM',
  viewer: string
): DefinitionRow | undefined {
  return definitions(store).list(
    (definition) =>
      definition.tagScope === scope &&
      (scope === 'TEAM' || definition.principalId === viewer)
  )[0];
}

function ensureTagSet(store: DemoStore, scope: 'USER' | 'TEAM', viewer: string) {
  const existing = tagSetDefinition(store, scope, viewer);
  if (existing) return existing;
  const now = new Date().toISOString();
  const row: DefinitionRow = {
    id: ids.uuid(`tpd:tagset:${scope}:${scope === 'TEAM' ? TEAM_ID : viewer}`),
    scope,
    principalId: scope === 'TEAM' ? TEAM_ID : viewer,
    displayName: store.locale === 'de' ? 'Labels' : 'Tags',
    dataType: 'TAG',
    isMultiSelect: true,
    specificEntityType: null,
    isSystem: false,
    isMetadata: false,
    createdAt: now,
    updatedAt: now,
    tagScope: scope,
  };
  return definitions(store).upsert(row);
}

function tagSet(store: DemoStore, scope: 'USER' | 'TEAM', viewer: string) {
  const definition = tagSetDefinition(store, scope, viewer);
  return {
    __typename: 'GraphqlTagSet',
    scope,
    definition: definition ? graphqlDefinition(store, definition) : null,
    options: definition ? optionsOf(store, definition.id).map(graphqlOption) : [],
  };
}

function deletion(graphqlTypeName: string, entityId: string) {
  return { __typename: 'GraphqlCacheDeletion', graphqlTypeName, entityId };
}

/** Rewrites every stored select value from one option to another. */
function replaceOption(store: DemoStore, fromId: string, toId: string | null) {
  for (const row of propsTable(store).list()) {
    for (const [definitionId, assignment] of Object.entries(row.values)) {
      const ids = selectIds(assignment.value);
      if (!ids.includes(fromId)) continue;
      const next = [...new Set(ids.flatMap((id) => (id === fromId ? (toId ? [toId] : []) : [id])))];
      const values = { ...row.values };
      const current = values[definitionId]!;
      values[definitionId] = { ...current, value: next.length ? V.select(...next) : null };
      propsTable(store).upsert({ ...row, values });
    }
  }
}

/** Moves a tag option's assignments to the definition its option now lives in. */
function moveTagAssignments(store: DemoStore, optionId: string, fromDef: string, toDef: string) {
  for (const row of propsTable(store).list()) {
    const from = row.values[fromDef];
    const ids = selectIds(from?.value);
    if (!ids.includes(optionId)) continue;
    const rest = ids.filter((id) => id !== optionId);
    const target = selectIds(row.values[toDef]?.value);
    setValue(store, row.entityType, row.id, fromDef, rest.length ? V.select(...rest) : null, 'system');
    setValue(store, row.entityType, row.id, toDef, V.select(...new Set([...target, optionId])), 'system');
  }
}

function updateOptions(
  context: DemoGraphqlContext,
  input: Record<string, unknown>
) {
  const store = context.store;
  const entityType = storedType(store, String(input.entityType), String(input.entityId));
  const entityId = String(input.entityId);
  const changed: string[] = [];
  for (const delta of asArray(input.properties as Record<string, unknown>[])) {
    const definitionId = String(delta.propertyDefinitionId);
    const current = selectIds(valueOf(store, entityId, definitionId));
    const removeIds = asArray(delta.removeOptionIds as string[]);
    const next = [
      ...new Set([
        ...current.filter((id) => !removeIds.includes(id)),
        ...asArray(delta.addOptionIds as string[]),
      ]),
    ];
    setValue(store, entityType, entityId, definitionId, next.length ? V.select(...next) : null, context.viewerId);
    changed.push(definitionId);
  }
  const row = propsTable(store).get(entityId);
  return changed.flatMap((definitionId) => {
    const assignment = row?.values[definitionId];
    return assignment ? [graphqlProperty(store, definitionId, assignment)] : [];
  });
}

function setProperty(context: DemoGraphqlContext, input: Record<string, unknown>) {
  const store = context.store;
  const entityId = String(input.entityId);
  const entityType = storedType(store, String(input.entityType), entityId);
  const definitionId = String(input.propertyDefinitionId);
  const assignment = setValue(
    store,
    entityType,
    entityId,
    definitionId,
    fromGraphqlInput(input.value),
    context.viewerId
  );
  return graphqlProperty(store, definitionId, assignment);
}

/** The entity as Soup returns it (for `SoupUpdated` effects). */
function soupItem(context: DemoGraphqlContext, entityId: string) {
  for (const type of ['DOCUMENT', 'INITIATIVE', 'DATABASE_ROW', 'FOREIGN_ENTITY', 'CRM_COMPANY', 'CRM_CONTACT']) {
    for (const mapper of soupEntityMappersOf(type)) {
      const found = mapper.list(context).find((entity) => entity.id === entityId);
      if (found) return found;
    }
  }
  return null;
}

registerPlaceholderResolvers({
  GraphqlUser: {
    propertyDefinitions: (_source, args, context) =>
      listDefinitions(context, String(args.scope ?? 'ALL'), (args.forEntityType as string | null) ?? null),
    propertyOptions: (_source, args, context) =>
      optionsOf(context.store, String(args.propertyDefinitionId)).map(graphqlOption),
    tagSets: (_source, _args, context) => {
      const sets = [tagSet(context.store, 'USER', context.viewerId)];
      if (tagSetDefinition(context.store, 'TEAM', context.viewerId) || context.viewerId) {
        sets.push(tagSet(context.store, 'TEAM', context.viewerId));
      }
      return sets;
    },
  },
  CompleteMutationRoot: {
    setEntityProperty: (_source, args, context) =>
      setProperty(context, args.input as Record<string, unknown>),
    updateEntityPropertyOptions: (_source, args, context) =>
      updateOptions(context, args.input as Record<string, unknown>),
    updateSoupEntityPropertyOptions: (_source, args, context) => {
      const input = args.input as Record<string, unknown>;
      updateOptions(context, input);
      const item = soupItem(context, String(input.entityId));
      return { effect: item ? { __typename: 'SoupUpdated', item } : null };
    },
    deleteEntityProperty: (_source, args, context) => {
      const entityId = String(args.entityId);
      const propertyId = String(args.entityPropertyId);
      removeAssignment(context.store, entityId, (_definitionId, assignment) => assignment.aid === propertyId);
      return deletion('GraphqlProperty', propertyId);
    },
    createPropertyDefinition: (_source, args, context) => {
      const input = args.input as Record<string, unknown>;
      const now = new Date().toISOString();
      const scope = input.scope === 'TEAM' ? 'TEAM' : 'USER';
      const row: DefinitionRow = {
        id: ids.fresh(),
        scope,
        principalId: scope === 'TEAM' ? TEAM_ID : context.viewerId,
        displayName: String(input.displayName ?? ''),
        dataType: String(input.dataType),
        isMultiSelect: Boolean(input.isMultiSelect),
        specificEntityType: (input.specificEntityType as string | null) ?? null,
        isSystem: false,
        isMetadata: false,
        createdAt: now,
        updatedAt: now,
      };
      definitions(context.store).insert(row);
      for (const seed of asArray(input.options as Record<string, unknown>[])) {
        const value = isRecord(seed.value) ? seed.value : {};
        options(context.store).insert({
          id: ids.fresh(),
          propertyDefinitionId: row.id,
          displayOrder: Number(seed.displayOrder ?? 0),
          value: { string: (value.string as string) ?? null, number: (value.number as number) ?? null },
          color: null,
          createdAt: now,
          updatedAt: now,
        });
      }
      return graphqlDefinition(context.store, row);
    },
    deletePropertyDefinition: (_source, args, context) => {
      const id = String(args.propertyDefinitionId);
      for (const option of optionsOf(context.store, id)) options(context.store).remove(option.id);
      definitions(context.store).remove(id);
      for (const row of propsTable(context.store).list((row) => id in row.values)) {
        removeAssignment(context.store, row.id, (definitionId) => definitionId === id);
      }
      return deletion('GraphqlPropertyDefinition', id);
    },
    addPropertyOption: (_source, args, context) => {
      const input = args.input as Record<string, unknown>;
      const id = typeof input.id === 'string' ? input.id : ids.fresh();
      const existing = options(context.store).get(id);
      if (existing) return graphqlOption(existing);
      const value = isRecord(input.value) ? input.value : {};
      const now = new Date().toISOString();
      const row: OptionRow = {
        id,
        propertyDefinitionId: String(input.propertyDefinitionId),
        displayOrder: Number(input.displayOrder ?? 0),
        value: { string: (value.string as string) ?? null, number: (value.number as number) ?? null },
        color: (input.color as string | null) ?? null,
        createdAt: now,
        updatedAt: now,
      };
      return graphqlOption(options(context.store).insert(row));
    },
    updatePropertyOption: (_source, args, context) => {
      const input = args.input as Record<string, unknown>;
      const id = String(input.optionId);
      const current = options(context.store).get(id);
      if (!current) throw new Error('Option not found');
      const next = options(context.store).update(id, {
        value: typeof input.value === 'string' ? { string: input.value } : current.value,
        color: typeof input.color === 'string' ? input.color : current.color,
        displayOrder: typeof input.displayOrder === 'number' ? input.displayOrder : current.displayOrder,
        updatedAt: new Date().toISOString(),
      });
      return graphqlOption(next!);
    },
    deletePropertyOption: (_source, args, context) => {
      const id = String(args.optionId);
      options(context.store).remove(id);
      replaceOption(context.store, id, null);
      return deletion('GraphqlPropertyOption', id);
    },
    ensureTagSet: (_source, args, context) => {
      const scope = args.scope === 'TEAM' ? 'TEAM' : 'USER';
      ensureTagSet(context.store, scope, context.viewerId);
      return tagSet(context.store, scope, context.viewerId);
    },
    promoteTag: (_source, args, context) => {
      const store = context.store;
      const option = options(store).get(String(args.optionId));
      if (!option) throw new Error('Tag not found');
      const team = ensureTagSet(store, 'TEAM', context.viewerId);
      const label = (option.value.string ?? '').toLocaleLowerCase();
      const conflict = optionsOf(store, team.id).find(
        (candidate) => (candidate.value.string ?? '').toLocaleLowerCase() === label
      );
      if (conflict) {
        return {
          __typename: 'GraphqlTagPromotionConflict',
          message: store.locale === 'de' ? 'Ein Team-Label mit diesem Namen gibt es bereits.' : 'The team already has a tag with this name.',
          conflictingOption: graphqlOption(conflict),
        };
      }
      const fromDef = option.propertyDefinitionId;
      const moved = options(store).update(option.id, {
        propertyDefinitionId: team.id,
        displayOrder: optionsOf(store, team.id).length,
        updatedAt: new Date().toISOString(),
      })!;
      moveTagAssignments(store, option.id, fromDef, team.id);
      return { __typename: 'GraphqlPromotedTag', option: graphqlOption(moved) };
    },
    mergeTag: (_source, args, context) => {
      const store = context.store;
      const fromId = String(args.optionId);
      const target = options(store).get(String(args.targetOptionId));
      if (!target) throw new Error('Tag not found');
      const source = options(store).get(fromId);
      if (source && source.propertyDefinitionId !== target.propertyDefinitionId) {
        moveTagAssignments(store, fromId, source.propertyDefinitionId, target.propertyDefinitionId);
      }
      replaceOption(store, fromId, target.id);
      options(store).remove(fromId);
      return {
        __typename: 'GraphqlTagMerge',
        option: graphqlOption(target),
        removedOption: deletion('GraphqlPropertyOption', fromId),
      };
    },
  },
});

// Task-only fields: dependency-aware writes and states.
registerResolvers(
  {
    GraphqlUser: {
      taskDependencyStates: (_source, args, context) =>
        asArray(args.taskIds as string[])
          .filter((id) => tasksTable(context.store).get(id))
          .map((id) => dependencyState(context.store, id)),
    },
    CompleteMutationRoot: {
      setTaskProperty: (_source, args, context) => {
        const input = args.input as Record<string, unknown>;
        const property = setProperty(context, input);
        const entityId = String(input.entityId);
        const related = new Set<string>([entityId]);
        for (const value of entityProperties(context.store, entityId)) {
          const references = (value.value?.references as { entityId: string }[] | undefined) ?? [];
          for (const reference of references) {
            if (tasksTable(context.store).get(reference.entityId)) related.add(reference.entityId);
          }
        }
        return {
          property,
          tasks: [...related].map((id) => dependencyState(context.store, id)),
          effectsComplete: true,
        };
      },
    },
  },
  OWNER
);
