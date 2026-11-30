import { LoroManager } from '@macro-inc/collaboration/collab/manager';
import type { RawUpdate } from '@macro-inc/collaboration/collab/shared';
import type { LiveSyncSource } from '@macro-inc/collaboration/collab/source';
import {
  InMemoryWALStore,
  WALSyncer,
} from '@macro-inc/collaboration/collab/wal';
import type { SyncServiceSource } from '@macro-inc/collaboration/sync-service/source';
import { MARKDOWN_LORO_SCHEMA } from '@macro-inc/lexical-core/markdown-loro-schema';
import { $updateAllNodeIds } from '@macro-inc/lexical-core/plugins/nodeIdPlugin';
import { nanoid } from 'nanoid';
import { Doc } from '../ai-editing/doc';
import type { DocumentOp } from '../ai-editing/editor/ops';
import { canonicalCanvasJson } from '../canvas/revision';
import { EditingWorkspace } from '../editing-workspace';

/** Ops a caller may send. Insert ops carry a caller-chosen `ref` label that
 *  later ops in the same request may use in place of a node id. */
export type RequestOp = DocumentOp;

export type DocumentOpsRequest = {
  ops: RequestOp[];
  /** Revision the caller read. A mismatch refuses the whole request. */
  expectedRevision?: string;
};

export type DocumentOpsResult =
  | {
      ok: true;
      revision: string;
      applied: number;
      /** Caller ref label -> id of the node it inserted. */
      refs: Record<string, string>;
    }
  | { ok: false; reason: 'conflict'; message: string; revision: string }
  | {
      ok: false;
      reason: 'invalid_op';
      message: string;
      opIndex: number;
      revision: string;
    };

/** SHA-256 hex of the merged Loro state, stable across replicas. */
export async function documentRevision(state: unknown): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(canonicalCanvasJson(state))
  );
  return Array.from(new Uint8Array(digest), (v) =>
    v.toString(16).padStart(2, '0')
  ).join('');
}

const REF_KINDS = new Set<DocumentOp['kind']>([
  'insertNode',
  'insertListItemAfter',
  'insertListItemBefore',
  'appendListItem',
  'prependListItem',
]);

/** Swap caller ref labels for minted node ids, in every field that names a node. */
function resolveRefs(op: DocumentOp, refs: Record<string, string>): DocumentOp {
  const r = (id: string) => (Object.hasOwn(refs, id) ? refs[id]! : id);
  const out = { ...op } as Record<string, unknown>;
  if (typeof out.node === 'string') out.node = r(out.node);
  if (typeof out.table === 'string') out.table = r(out.table);
  if (typeof out.inline === 'string') out.inline = r(out.inline);
  if (Array.isArray(out.nodes)) out.nodes = (out.nodes as string[]).map(r);
  if (out.at && typeof out.at === 'object') {
    const at = { ...(out.at as Record<string, unknown>) };
    if (typeof at.after === 'string') at.after = r(at.after);
    if (typeof at.before === 'string') at.before = r(at.before);
    out.at = at;
  }
  if (REF_KINDS.has(op.kind)) {
    const label = (op as { ref: string }).ref;
    if (Object.hasOwn(refs, label))
      throw new Error(`ref "${label}" is used twice`);
    const id = nanoid();
    refs[label] = id;
    out.ref = id;
  }
  return out as DocumentOp;
}

/**
 * Join the document as a Loro peer, apply `ops` in order with no model in the
 * loop and push them out as one change. Either every op applies or none does:
 * the first op that fails restores the state from before the request.
 */
export async function runDocumentOps(
  source: SyncServiceSource,
  documentId: string,
  request: DocumentOpsRequest
): Promise<DocumentOpsResult> {
  const manager = new LoroManager(MARKDOWN_LORO_SCHEMA, { documentId });
  try {
    const initial = await source.doInitialSync();
    if (initial.isErr())
      throw new Error(
        `initial sync failed: ${initial.error.type} (${initial.error.duration}ms)`
      );
    const loaded = await manager.initializeFromSnapshot(initial.value.snapshot);
    if (loaded.isErr())
      throw new Error(
        `failed to initialize from snapshot: ${loaded.error[0]?.message}`
      );
    return await applyDocumentOps(manager, source, request);
  } finally {
    manager.dispose();
    source.cleanup();
  }
}

/** Apply `request` to the doc `manager` holds and push it out through `source`. */
export async function applyDocumentOps(
  manager: LoroManager<typeof MARKDOWN_LORO_SCHEMA>,
  source: LiveSyncSource,
  request: DocumentOpsRequest
): Promise<DocumentOpsResult> {
  const revision = await documentRevision(manager.mirror!.getState());
  if (
    request.expectedRevision !== undefined &&
    request.expectedRevision !== revision
  )
    return {
      ok: false,
      reason: 'conflict',
      message: 'the document changed since expectedRevision was read',
      revision,
    };
  if (request.ops.length === 0)
    return { ok: true, revision, applied: 0, refs: {} };

  const wal = new WALSyncer<RawUpdate>(
    new InMemoryWALStore<RawUpdate>(),
    (updates) => source.pushUpdate(updates)
  );
  const workspace = new EditingWorkspace(manager, source, wal);
  try {
    const { session } = workspace;
    // No await between here and the last op: remote state cannot land mid-batch.
    const before = session.editor.getEditorState();
    const doc = new Doc(session);
    // Null prototype: labels like `toString` must not hit Object.prototype.
    const refs: Record<string, string> = Object.create(null);
    for (const [opIndex, op] of request.ops.entries()) {
      try {
        doc.apply(resolveRefs(op, refs));
      } catch (e) {
        session.editor.setEditorState(before);
        session.editor.update(() => $updateAllNodeIds(session.ids), {
          discrete: true,
        });
        return {
          ok: false,
          reason: 'invalid_op',
          message: e instanceof Error ? e.message : String(e),
          opIndex,
          revision,
        };
      }
    }
    await workspace.flush();
    await wal.flushPending();
    // A flush the server never acknowledged resolves all the same; the caller
    // must not be told edits landed that nobody else has.
    const { count, dirty } = await wal.summary();
    if (dirty > 0)
      throw new Error(
        `sync service did not acknowledge ${dirty} document update(s)`
      );
    const currentRevision = await documentRevision(manager.mirror!.getState());
    if (count === 0 || currentRevision === revision)
      return { ok: true, revision: currentRevision, applied: 0, refs: {} };

    return {
      ok: true,
      revision: currentRevision,
      applied: request.ops.length,
      refs,
    };
  } finally {
    workspace.dispose();
    wal.destroy();
  }
}
