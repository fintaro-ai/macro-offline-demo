/**
 * Makes the `documents` table visible to Soup lists when no other domain
 * registered documents (the Drive domain normally does). Registered from a
 * load hook, after every domain has loaded, so it never competes with the
 * Drive domain's mapper.
 */
import {
  registerSoupEntity,
  type SoupEntity,
  soupEntityMapper,
} from '../../graphql/soup/entities';
import { registerLoadHook } from '../../store/hooks';
import { documentsTable, graphqlSubType, normalizeDocument } from './model';

let registered = false;

registerLoadHook(() => {
  if (registered || soupEntityMapper('DOCUMENT')) return;
  registered = true;
  registerSoupEntity(
    'DOCUMENT',
    {
      filterKey: 'documentFilter',
      list: (context) =>
        documentsTable(context.store)
          .list()
          .flatMap((row): SoupEntity[] => {
            const doc = normalizeDocument(row, true, context.now.toISOString());
            if (!doc) return [];
            return [
              {
                ...row,
                __typename: 'GraphqlSoupDocument',
                entityType: 'DOCUMENT',
                id: doc.id,
                name: doc.name,
                ownerId: doc.ownerId,
                ownerType: 'USER',
                fileType: doc.fileType,
                projectId: doc.projectId,
                createdAt: doc.createdAt,
                updatedAt: doc.updatedAt,
                deletedAt: doc.deletedAt,
                subType: graphqlSubType(doc.subType),
                metadata: {
                  ownerId: doc.ownerId,
                  ownerType: 'USER',
                  createdAt: doc.createdAt,
                  updatedAt: doc.updatedAt,
                  viewedAt: row.viewedAt ?? null,
                  deletedAt: doc.deletedAt,
                },
              },
            ];
          }),
      literals: {
        fileType: (entity, value) => entity.fileType === value,
      },
    },
    { owner: 'documents-editors' }
  );
});
