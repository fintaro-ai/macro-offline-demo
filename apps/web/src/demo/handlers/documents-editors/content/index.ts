/**
 * Seeds a document's room on first open: the catalog's Markdown (with its
 * authors and comment marks), a canvas scene, a spreadsheet, a collab
 * surface's initial Markdown, or a body generated from the name for
 * documents other domains created without content. Binary documents start
 * empty and wait for their first editor's `/initialize`.
 */
import { MARKDOWN_GOLDEN } from '@macro-inc/lexical-core/markdown-golden.1';
import { expandMarkup } from '../../../seed/documents-editors/markup';
import {
  type DemoDocExtras,
  DOC_KEYS_KV,
} from '../../../seed/documents-editors/rows';
import { DEMO_VIEWER } from '../../../seed/world';
import { runtimeWorldText } from '../../../seed/world/rewrite';
import { ids } from '../../../store/ids';
import type { DemoStore } from '../../../store/store';
import { presignedUrlFor } from '../files/storage';
import {
  DOCS_TABLES,
  type DocInfo,
  documentsTable,
  storedMarkdown,
} from '../model';
import { type RoomSeed, setRoomSeeder } from '../sync/rooms';
import { generatedMarkdown } from './generated';
import { kindSeeder, registerKindSeeder, surfaceSeed } from './registry';

type ContentModule = { default: { de: string; en: string } };

const CONTENT = import.meta.glob<ContentModule>(
  '../../../seed/documents-editors/content/*.ts'
);

export async function catalogMarkdown(
  key: string,
  locale: 'de' | 'en'
): Promise<string | undefined> {
  const load = CONTENT[`../../../seed/documents-editors/content/${key}.ts`];
  if (!load) return undefined;
  const module = await load();
  // The seeded bodies were written for the default cast: a pack's cast shows.
  return runtimeWorldText(module.default[locale]);
}

function blockNameOf(fileType: string | null): string {
  if (!fileType) return 'md';
  if (fileType === 'docx') return 'write';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(fileType))
    return 'image';
  if (['mp4', 'mov', 'webm'].includes(fileType)) return 'video';
  if (['py', 'ts', 'js', 'json', 'csv'].includes(fileType)) return 'code';
  if (fileType === 'xlsx') return 'unknown';
  return fileType;
}

export function markupContext(store: DemoStore, now = new Date()) {
  const keys = store.world.kv[DOC_KEYS_KV] as Record<string, string> | undefined;
  return {
    locale: store.locale,
    now,
    document(key: string) {
      const id = keys?.[key];
      const row = id ? documentsTable(store).get(id) : undefined;
      if (!id || !row) return undefined;
      return { id, name: row.name, blockName: blockNameOf(row.fileType) };
    },
    image(key: string) {
      const id = ids.uuid(`doc:${key}`);
      if (!documentsTable(store).get(id)) return undefined;
      return { id, url: presignedUrlFor(id, 1) };
    },
  };
}

const MARKDOWN_TYPES = new Set(['md', 'markdown', null]);

async function seedMarkdown(
  store: DemoStore,
  id: string,
  doc: DocInfo
): Promise<RoomSeed> {
  const extras = store
    .table<DemoDocExtras>(DOCS_TABLES.extras)
    .get(id);
  const source =
    (doc.contentKey
      ? await catalogMarkdown(doc.contentKey, store.locale)
      : undefined) ??
    storedMarkdown(store, id) ??
    runtimeWorldText(generatedMarkdown(doc, store.locale));
  if (!source.trim()) return { kind: 'markdown', snapshot: MARKDOWN_GOLDEN };

  const now = new Date();
  const body = source.replace(/^#\s[^\n]*\n+/, '');
  const markdown = expandMarkup(body, markupContext(store, now));
  const steps = extras?.history.length
    ? extras.history
    : [{ userId: doc.ownerId, at: doc.createdAt }];
  const { buildMarkdownSnapshot } = await import('./markdown-loro');
  const built = await buildMarkdownSnapshot({
    key: `doc:${id}`,
    markdown,
    comments: extras?.marks ?? [],
    history: steps.map((step) => ({
      userId: step.userId,
      timestamp: Math.floor(Date.parse(step.at) / 1000),
      blocks: 'blocks' in step ? step.blocks : undefined,
    })),
  });

  // Blame per top-level block: who added it, from the history steps.
  const blame: Record<string, { userId: string; at: string }> = {};
  const { LoroDoc } = await import('loro-crdt');
  const loaded = new LoroDoc();
  loaded.import(built.snapshot);
  const children =
    (loaded.toJSON() as { root?: { children?: { $?: { id?: string } }[] } })
      .root?.children ?? [];
  let start = 0;
  for (const [position, step] of steps.entries()) {
    const last = position === steps.length - 1;
    const end = last
      ? children.length
      : Math.min(children.length, ('blocks' in step && step.blocks) || 0);
    for (const child of children.slice(start, end)) {
      const nodeId = child.$?.id;
      if (nodeId) blame[nodeId] = { userId: step.userId, at: step.at };
    }
    start = Math.max(start, end);
  }
  return { kind: 'markdown', snapshot: built.snapshot, peers: built.peers, blame };
}

setRoomSeeder(async (store, id, doc) => {
  const owned = await surfaceSeed(store, id);
  if (owned) return owned;
  const surface = store
    .table<{ id: string; initialMarkdown: string }>(DOCS_TABLES.surfaces)
    .get(id);
  if (surface) {
    const markdown = surface.initialMarkdown ?? '';
    if (!markdown.trim()) return { kind: 'markdown', snapshot: MARKDOWN_GOLDEN };
    const { buildMarkdownSnapshot } = await import('./markdown-loro');
    const built = await buildMarkdownSnapshot({
      key: `surface:${id}`,
      markdown,
      history: [
        {
          userId: store.session.userId ?? DEMO_VIEWER.userId,
          timestamp: Math.floor(Date.now() / 1000),
        },
      ],
    });
    return { kind: 'markdown', snapshot: built.snapshot, peers: built.peers };
  }
  if (!doc) return { kind: 'markdown', snapshot: MARKDOWN_GOLDEN };
  const custom = kindSeeder(doc.fileType);
  if (custom) return custom(store, id, doc);
  if (MARKDOWN_TYPES.has(doc.fileType)) return seedMarkdown(store, id, doc);
  return { kind: 'binary' };
});

// The editors' own modules load on first use, after the app has started:
// importing them while the demo installs would evaluate app modules early.
registerKindSeeder('canvas', async (store, id, doc) => {
  const { canvasSnapshot } = await import('./canvas');
  return { kind: 'canvas', snapshot: canvasSnapshot(id, store.locale, doc.contentKey) };
});

registerKindSeeder('spreadsheet', async (store, id, doc) => {
  const { spreadsheetSnapshot } = await import('./spreadsheet');
  return {
    kind: 'spreadsheet',
    snapshot: spreadsheetSnapshot(id, store.locale, doc.contentKey),
  };
});
