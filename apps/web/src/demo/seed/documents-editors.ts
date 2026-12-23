/**
 * Seeds the documents domain: the Alpenblick documents (Markdown with
 * history and comment threads, snippets, skills, a canvas, a spreadsheet,
 * PDFs, a deck, a Word file, a workbook, images) into the shared `documents`
 * table, plus their comments, threads and file versions. Runs after the
 * other domains (order 150) so it can join documents the Drive domain
 * already seeded under the same name and place its own in their folders.
 */
import type { DemoDocumentRow } from '../handlers/documents-editors/model';
import {
  DOCS_TABLES,
  DOCUMENTS_TABLE,
  graphqlSubType,
} from '../handlers/documents-editors/model';
import type { DemoWorld } from '../store/types';
import { DEMO_DOC_SPECS } from './documents-editors/catalog';
import { seedPdfAnnotations } from './documents-editors/pdf-annotations';
import {
  buildCommentRows,
  type DemoDocExtras,
  type DemoDocFile,
  DOC_KEYS_KV,
  FILE_CONTENT_TYPES,
} from './documents-editors/rows';
import { kiraDay } from './kira-day';
import { registerSeed } from './registry';
import { DEMO_PEOPLE, demoPerson } from './world';

function personId(key: string): string {
  return demoPerson(key)?.userId ?? DEMO_PEOPLE[0]!.userId;
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\.(pdf|docx|pptx|xlsx|png|jpg|mp4|md)$/i, '')
    .replace(/[„“”"]/g, '')
    .trim();
}

type Named = { id?: unknown; name?: unknown; documentName?: unknown };

function folderIndex(world: DemoWorld): Map<string, string> {
  const index = new Map<string, string>();
  for (const [table, rows] of Object.entries(world.tables)) {
    if (!/project|folder/i.test(table)) continue;
    for (const row of Object.values(rows) as Record<string, unknown>[]) {
      const typename = row.__typename;
      if (typename && typename !== 'GraphqlSoupProject') continue;
      if (row.deletedAt) continue;
      const name = typeof row.name === 'string' ? row.name : undefined;
      const id = typeof row.id === 'string' ? row.id : undefined;
      if (name && id && !index.has(name.toLowerCase())) {
        index.set(name.toLowerCase(), id);
      }
    }
  }
  return index;
}

registerSeed(
  'documents-editors',
  (world, ctx) => {
    const documents = (world.tables[DOCUMENTS_TABLE] ??= {}) as Record<
      string,
      Record<string, unknown>
    >;
    const byName = new Map<string, string>();
    for (const row of Object.values(documents) as Named[]) {
      const name =
        typeof row.name === 'string'
          ? row.name
          : typeof row.documentName === 'string'
            ? row.documentName
            : undefined;
      if (name && typeof row.id === 'string') {
        byName.set(normalizeName(name), row.id);
      }
    }
    const folders = folderIndex(world);
    const keys: Record<string, string> = {};
    const extras = (world.tables[DOCS_TABLES.extras] ??= {});
    const files = (world.tables[DOCS_TABLES.files] ??= {});
    const messages = (world.tables[DOCS_TABLES.messages] ??= {});
    const threads = (world.tables[DOCS_TABLES.threads] ??= {});

    const specs = [...DEMO_DOC_SPECS, ...(kiraDay(ctx.pack)?.documents ?? [])];
    for (const spec of specs) {
      const name = ctx.text(spec.name);
      // The Drive domain seeds the same documents under `doc:<key>`; join
      // its row (or one of the same name) instead of adding a duplicate.
      const ownId = ctx.ids.uuid(`doc:${spec.key}`);
      const existingId = documents[ownId]
        ? ownId
        : byName.get(normalizeName(name));
      const id = existingId ?? ownId;
      keys[spec.key] = id;
      const existing = existingId ? documents[existingId] : undefined;
      const folderId = spec.folder
        ?.map((candidate) => folders.get(candidate.toLowerCase()))
        .find(Boolean);
      const ownerId = personId(spec.owner);
      const subType = spec.subType ?? null;

      const row: DemoDocumentRow = {
        id,
        __typename: 'GraphqlSoupDocument',
        entityType: 'DOCUMENT',
        name,
        displayName: name,
        ownerId,
        ownerType: 'USER',
        fileType: spec.fileType,
        projectId: folderId ?? null,
        createdAt: ctx.at({ days: -spec.createdDaysAgo }),
        updatedAt: ctx.at({ hours: -spec.updatedHoursAgo }),
        viewedAt:
          spec.viewedHoursAgo === undefined
            ? null
            : ctx.at({ hours: -spec.viewedHoursAgo }),
        deletedAt: null,
        subType: graphqlSubType(subType),
        isFavorited: false,
        properties: [],
        documentSubType: subType,
        documentVersionId: 1,
        sha: null,
        contentKey: spec.content ?? spec.key,
        createdBy: ownerId,
        teamAccess: spec.teamAccess ?? 'edit',
        source: 'documents-editors',
      };
      // A Drive row of the same name keeps its folder, dates and flags.
      documents[id] = existing
        ? {
            ...row,
            ...existing,
            contentKey: row.contentKey,
            documentSubType: row.documentSubType,
            documentVersionId: row.documentVersionId,
            teamAccess: row.teamAccess,
          }
        : row;

      const commentRows = buildCommentRows(id, spec, ctx);
      const docExtras: DemoDocExtras = {
        id,
        key: spec.key,
        history: (spec.history ?? []).map((step) => ({
          userId: personId(step.person),
          at: ctx.at({ hours: -step.hoursAgo }),
          blocks: step.blocks,
        })),
        marks: commentRows.marks,
        skillDescription: spec.skillDescription
          ? ctx.text(spec.skillDescription)
          : null,
        viewLocation: null,
        modificationData: null,
      };
      extras[id] = docExtras;
      for (const message of commentRows.messages) {
        messages[message.id] = message;
      }
      for (const thread of commentRows.threads) threads[thread.id] = thread;

      const contentType = FILE_CONTENT_TYPES[spec.fileType];
      if (contentType) {
        const file: DemoDocFile = {
          id,
          versions: [
            {
              version: 1,
              asset: spec.key,
              contentType,
              createdAt: row.updatedAt,
            },
          ],
        };
        files[id] = file;
      }
    }
    world.kv[DOC_KEYS_KV] = keys;
    seedPdfAnnotations(world, ctx);
  },
  // 4: the example day's guide, in the Kira world only.
  { order: 150, version: 5 }
);
