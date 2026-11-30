/**
 * The REST face of the property system (`/properties/*` on the document
 * storage host): entity properties with definitions (metadata reads and USER
 * entities), removing an assignment, and bulk tag writes when a document is
 * created with tags. Placeholders, like the GraphQL side.
 */
import { defineSharedRoutes } from '../../runtime/router';
import { asArray, OWNER, viewerId } from './model';
import {
  type DefinitionRow,
  definitions,
  optionsOf,
  propsTable,
  removeAssignment,
  selectIds,
  setValue,
  taggedValue,
  V,
  valueOf,
} from './properties';

function restDefinition(definition: DefinitionRow) {
  const owner =
    definition.scope === 'USER'
      ? { scope: 'user', user_id: definition.principalId }
      : definition.scope === 'TEAM'
        ? { scope: 'team', team_id: definition.principalId }
        : definition.scope === 'DATABASE'
          ? { scope: 'database', database_id: definition.principalId }
          : { scope: 'system' };
  return {
    id: definition.id,
    display_name: definition.displayName,
    data_type: definition.dataType,
    owner,
    is_multi_select: definition.isMultiSelect,
    specific_entity_type: definition.specificEntityType,
    is_system: definition.isSystem,
    is_metadata: definition.isMetadata,
    created_at: definition.createdAt,
    updated_at: definition.updatedAt,
  };
}

defineSharedRoutes('dss', (r) => {
  r.get('/properties/entities/:entityType/:entityId', (ctx) => {
    const entityId = ctx.params.entityId ?? '';
    const row = propsTable(ctx.store).get(entityId);
    const stamp = new Date().toISOString();
    return {
      entity_id: entityId,
      properties: Object.entries(row?.values ?? {}).flatMap(([definitionId, assignment]) => {
        const definition = definitions(ctx.store).get(definitionId);
        if (!definition) return [];
        return [
          {
            definition: restDefinition(definition),
            property: {
              id: assignment.aid,
              entity_id: entityId,
              entity_type: ctx.params.entityType?.toUpperCase(),
              property_definition_id: definitionId,
              created_at: stamp,
              updated_at: stamp,
            },
            value: taggedValue(assignment.value),
            options: optionsOf(ctx.store, definitionId).map((option) => ({
              id: option.id,
              property_definition_id: option.propertyDefinitionId,
              display_order: option.displayOrder,
              value: { type: 'string', value: option.value.string ?? '' },
              color: option.color,
              created_at: option.createdAt,
              updated_at: option.updatedAt,
            })),
          },
        ];
      }),
    };
  });

  r.delete('/properties/entity_properties/:id', (ctx) => {
    const id = ctx.params.id ?? '';
    for (const row of propsTable(ctx.store).list()) {
      if (removeAssignment(ctx.store, row.id, (_definitionId, assignment) => assignment.aid === id).length) break;
    }
    return {};
  });

  r.post('/properties/entities/:entityType/:entityId/options/bulk', async (ctx) => {
    const body = (await ctx.json<{ properties?: Record<string, unknown>[] }>()) ?? {};
    const entityId = ctx.params.entityId ?? '';
    const entityType = (ctx.params.entityType ?? 'document').toUpperCase();
    const result = asArray(body.properties).map((change) => {
      const definitionId = String(change.property_id ?? change.property_definition_id ?? '');
      const current = selectIds(valueOf(ctx.store, entityId, definitionId));
      const remove = asArray(change.remove_option_ids as string[]);
      const next = [...new Set([...current.filter((id) => !remove.includes(id)), ...asArray(change.add_option_ids as string[])])];
      setValue(ctx.store, entityType, entityId, definitionId, next.length ? V.select(...next) : null, viewerId(ctx));
      return { property_id: definitionId, option_ids: next };
    });
    return { properties: result };
  });
}, OWNER);
