/**
 * A personal dashboard is a private Drive artifact. The demo world keeps
 * its ordered block ids alongside each published page, never a blob URL.
 * An old version therefore survives a change to the HTML generator.
 */
import { z } from 'zod';
import { json, status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import { emitGateway } from '../../../runtime/ws/gateway';
import { documentsTable, NO_SHARING } from '../../storage-drive-projects/model';
import {
  DASHBOARD_BLOCKS,
  dashboardArtifact,
} from '../generate/artifacts/dashboard';
import {
  MODULE_BLOCKS,
  RECORD_MODULE_IDS,
} from '../generate/artifacts/dashboard-catalog';
import { docRoutes } from '../routes';
import { dashboardScenes } from './dashboard-scenes';
import { moduleMetrics, moduleRecords } from './module-metrics';

const versionKey = (id: string) => `documents-editors:dashboard-versions:${id}`;

const settingsKey = (id: string) =>
  `documents-editors:dashboard-settings:${id}`;

const releasesKey = (id: string) =>
  `documents-editors:dashboard-releases:${id}`;

/**
 * Who may open the published page. The audience is a stored label with a
 * release history; it does not change who can read the Drive artifact.
 */
export const DASHBOARD_AUDIENCES = ['private', 'team', 'signed-in'] as const;
export type DashboardAudience = (typeof DASHBOARD_AUDIENCES)[number];

// A local standalone preview always points to an explicit snapshot. Saving
// a draft or restoring a version never changes that pointer or Drive access.
const publication = z.strictObject({
  slug: z
    .string()
    .min(1)
    .max(63)
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/),
  version: z.number().int().positive(),
  audience: z.enum(DASHBOARD_AUDIENCES),
});

const settings = z.strictObject({
  published: publication.nullable(),
  pinned: z.boolean(),
});

const settingsInput = z
  .strictObject({
    expectedVersion: z.number().int().positive(),
    expectedSettings: settings.optional(),
    published: publication.nullable().optional(),
    pinned: z.boolean().optional(),
  })
  .refine(
    (patch) => patch.published !== undefined || patch.pinned !== undefined
  );

type DashboardSettings = z.infer<typeof settings>;

/** One publish, or an unpublish without slug, version and audience. */
export type DashboardRelease = {
  slug: string | null;
  version: number | null;
  audience: DashboardAudience | null;
  by: string;
  at: string;
};

type StoredPublication = Omit<
  NonNullable<DashboardSettings['published']>,
  'audience'
> & { audience?: DashboardAudience };

function settingsOf(ctx: DemoCtx, id: string): DashboardSettings {
  const stored = ctx.store.kv.get<{
    published: StoredPublication | null;
    pinned: boolean;
  }>(settingsKey(id));
  if (!stored) return { published: null, pinned: false };
  // Pages published before the audience choice existed stay private.
  const published = stored.published && {
    ...stored.published,
    audience: stored.published.audience ?? 'private',
  };
  return { published, pinned: stored.pinned };
}

function releasesOf(ctx: DemoCtx, id: string) {
  return ctx.store.kv.get<DashboardRelease[]>(releasesKey(id)) ?? [];
}

function refreshSidebar() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('macro-demo:dashboards-changed'));
  }
}

type DashboardRevision = {
  title: string;
  blocks: string[];
  html: string;
  metrics?: ReturnType<typeof moduleMetrics>;
  pages?: ReturnType<typeof dashboardScenes>;
  createdAt: string;
  createdBy: string;
};

const MODULE_IDS = new Set<string>(MODULE_BLOCKS.map((b) => b.id));
const previewInput = z.strictObject({
  blocks: z
    .array(z.string().refine((id) => MODULE_IDS.has(id)))
    .min(1)
    .max(MODULE_IDS.size),
});
const ALLOWED = new Set<string>(DASHBOARD_BLOCKS.map((block) => block.id));
const dashboardTitle = z.string().trim().min(1).max(120);
const revisionInput = z.strictObject({
  version: z.number().int().positive(),
  expectedVersion: z.number().int().positive(),
});
const copyInput = revisionInput.extend({ title: dashboardTitle });
const input = z
  .object({
    id: z.uuid().optional(),
    expectedVersion: z.number().int().positive().optional(),
    title: dashboardTitle,
    blocks: z
      .array(z.string().refine((value) => ALLOWED.has(value)))
      .min(1)
      .max(ALLOWED.size)
      .refine((values) => new Set(values).size === values.length),
  })
  .strict()
  .refine((body) => Boolean(body.id) === (body.expectedVersion !== undefined));

function signedInViewer(ctx: DemoCtx) {
  const session = ctx.store.session;
  return session.signedIn ? session.userId : null;
}

export function dashboardRevisions(ctx: DemoCtx, id: string) {
  const row = documentsTable(ctx.store).get(id);
  const viewer = signedInViewer(ctx);
  if (
    !viewer ||
    row?.ownerId !== viewer ||
    row.deletedAt ||
    row.fileType !== 'artifact'
  ) {
    return undefined;
  }
  return ctx.store.kv.get<DashboardRevision[]>(versionKey(id));
}

/** Check ownership + version before any writes, with no await between them. */
function saveRevision(
  ctx: DemoCtx,
  id: string,
  previous: DashboardRevision[],
  revision: DashboardRevision
) {
  const version = previous.length + 1;
  const { title, blocks, createdAt, createdBy } = revision;
  const table = documentsTable(ctx.store);
  const fields = {
    name: title,
    documentName: title,
    updatedAt: createdAt,
    documentVersionId: version,
    lastEditorId: createdBy,
    sizeBytes: new TextEncoder().encode(revision.html).length,
  };
  if (previous.length) {
    table.update(id, fields);
  } else {
    table.insert({
      id,
      ...fields,
      fileType: 'artifact',
      ownerId: createdBy,
      projectId: null,
      createdAt,
      deletedAt: null,
      share: { ...NO_SHARING, channels: [] },
      directAccess: [],
      drive: true,
    });
  }
  ctx.store.kv.set(versionKey(id), [...previous, revision]);
  emitGateway({
    type: 'artifact_published',
    data: JSON.stringify({ documentId: id }),
  });
  refreshSidebar();
  return { id, title, blocks, version };
}

export function restoreDashboard(ctx: DemoCtx, id: string, from: number) {
  const previous = dashboardRevisions(ctx, id);
  const source = previous?.[from - 1];
  if (!previous || !source) return false;
  saveRevision(ctx, id, previous, {
    ...source,
    createdAt: ctx.now().toISOString(),
  });
  return true;
}

async function writeDashboard(
  ctx: DemoCtx,
  viewer: string,
  { id, title, blocks, expectedVersion }: z.infer<typeof input>
) {
  const history = id ? dashboardRevisions(ctx, id) : [];
  if (!history) return status(404, { error: 'dashboard_not_found' });
  if (id && expectedVersion !== history.length) {
    return status(409, { error: 'version_conflict', version: history.length });
  }
  const createdAt = ctx.now().toISOString();
  const metrics = moduleMetrics(
    ctx,
    viewer,
    blocks.filter((id) => MODULE_IDS.has(id))
  );
  if (blocks.some((id) => MODULE_IDS.has(id) && !metrics[id]))
    return status(403);
  const result = saveRevision(ctx, id ?? ctx.ids.fresh(), history, {
    title,
    blocks,
    metrics,
    html: dashboardArtifact(ctx.locale, title, blocks, metrics, createdAt, {
      number: history.length + 1,
      previous: history.at(-1)?.blocks,
    }),
    pages: dashboardScenes(ctx.locale, blocks),
    createdAt,
    createdBy: viewer,
  });
  await ctx.store.flush();
  return json(result);
}

async function useRevision(ctx: DemoCtx, action: 'copy' | 'restore') {
  const viewer = signedInViewer(ctx);
  if (!viewer || ctx.headers.get('x-dashboard-viewer') !== viewer)
    return status(403);
  const schema = action === 'copy' ? copyInput : revisionInput;
  const parsed = schema.safeParse(await ctx.json().catch(() => null));
  if (signedInViewer(ctx) !== viewer) return status(403);
  if (!parsed.success) return status(400, { error: 'invalid_revision' });
  const id = ctx.params.id ?? '';
  const history = dashboardRevisions(ctx, id);
  if (!history?.length) return status(404, { error: 'dashboard_not_found' });
  const { version, expectedVersion } = parsed.data;
  if (expectedVersion !== history.length) {
    return status(409, { error: 'version_conflict', version: history.length });
  }
  const source = history[version - 1];
  if (!source) return status(404, { error: 'revision_not_found' });
  if ('title' in parsed.data) {
    // A copy is a fresh private dashboard. Only the ordered block list is
    // reused. Recheck that the layout is still supported and read current
    // data with today's permissions before generating the new page.
    const draft = input.safeParse({
      title: parsed.data.title,
      blocks: source.blocks,
    });
    if (!draft.success) return status(400, { error: 'invalid_dashboard' });
    return writeDashboard(ctx, viewer, draft.data);
  }
  if (!restoreDashboard(ctx, id, version))
    return status(404, { error: 'revision_not_found' });
  await ctx.store.flush();
  return json({ id, version: expectedVersion + 1 });
}

docRoutes('dss', (r) => {
  r.post('/my-dashboards/preview', async (ctx) => {
    const viewer = signedInViewer(ctx);
    if (!viewer || ctx.headers.get('x-dashboard-viewer') !== viewer)
      return status(403);
    const parsed = previewInput.safeParse(await ctx.json().catch(() => null));
    if (signedInViewer(ctx) !== viewer) return status(403);
    if (!parsed.success) return status(400);
    return json(moduleMetrics(ctx, viewer, parsed.data.blocks));
  });
  // Resolve the current user's records only in the native shell. A frame
  // cannot submit a route, user, search predicate or individual record id.
  r.post('/my-dashboards/:id/records', async (ctx) => {
    const viewer = signedInViewer(ctx);
    if (!viewer || ctx.headers.get('x-dashboard-viewer') !== viewer)
      return status(403);
    const input = z
      .strictObject({
        version: z.number().int().positive(),
        block: z.enum(RECORD_MODULE_IDS),
      })
      .safeParse(await ctx.json().catch(() => null));
    if (signedInViewer(ctx) !== viewer) return status(403);
    if (!input.success) return status(400);
    const { version, block } = input.data;
    const revision = dashboardRevisions(ctx, ctx.params.id ?? '')?.[
      version - 1
    ];
    if (!revision?.blocks.includes(block)) return status(404);
    const current = moduleRecords(ctx, viewer, block);
    if (!current) return status(403);
    return json({ ...current, snapshot: revision.metrics?.[block] });
  });

  r.get('/my-dashboards', (ctx) => {
    const viewer = signedInViewer(ctx);
    if (!viewer) return status(401);
    const dashboards = documentsTable(ctx.store)
      .list(
        (row) =>
          row.fileType === 'artifact' &&
          row.ownerId === viewer &&
          !row.deletedAt
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .flatMap((doc) => {
        const revisions = dashboardRevisions(ctx, doc.id);
        const current = revisions?.at(-1);
        if (!revisions || !current) return [];
        return [
          {
            id: doc.id,
            title: doc.name,
            blocks: current.blocks,
            version: revisions.length,
            ...settingsOf(ctx, doc.id),
          },
        ];
      });
    return json({ dashboards });
  });

  r.get('/my-dashboards/:id', (ctx) => {
    if (!signedInViewer(ctx)) return status(401);
    const id = ctx.params.id ?? '';
    const revisions = dashboardRevisions(ctx, id);
    const doc = documentsTable(ctx.store).get(id);
    if (!doc || !revisions?.length) {
      return status(404, { error: 'dashboard_not_found' });
    }
    const versions = revisions
      .map(({ createdAt, title, blocks, metrics }, index) => ({
        number: index + 1,
        createdAt,
        title,
        blocks,
        metrics,
      }))
      .reverse();
    return json({
      id,
      title: doc.name,
      version: revisions.length,
      versions,
      ...settingsOf(ctx, id),
      releases: releasesOf(ctx, id).toReversed(),
    });
  });

  r.get('/my-dashboards/:id/revisions/:version', (ctx) => {
    if (!signedInViewer(ctx)) return status(401);
    const version = ctx.params.version ?? '';
    if (!/^[1-9][0-9]*$/.test(version)) {
      return status(404, { error: 'revision_not_found' });
    }
    const revisions = dashboardRevisions(ctx, ctx.params.id ?? '');
    const revision = revisions?.[Number(version) - 1];
    if (!revision) return status(404, { error: 'revision_not_found' });
    return json({ html: revision.html });
  });

  r.post('/my-dashboards/:id/copy', (ctx) => useRevision(ctx, 'copy'));
  r.post('/my-dashboards/:id/restore', (ctx) => useRevision(ctx, 'restore'));
  r.post('/my-dashboards/:id/settings', async (ctx) => {
    const viewer = signedInViewer(ctx);
    if (!viewer) return status(401);
    const requestedViewer = ctx.headers.get('x-dashboard-viewer');
    if (requestedViewer && viewer !== requestedViewer) return status(403);
    const parsed = settingsInput.safeParse(await ctx.json().catch(() => null));
    if (signedInViewer(ctx) !== viewer) return status(401);
    const id = ctx.params.id ?? '';
    const revisions = dashboardRevisions(ctx, id);
    if (!revisions?.length)
      return status(404, { error: 'dashboard_not_found' });
    if (!parsed.success) return status(400, { error: 'invalid_settings' });
    const { expectedVersion, expectedSettings, published, pinned } =
      parsed.data;
    if (expectedVersion !== revisions.length) {
      return status(409, {
        error: 'version_conflict',
        version: revisions.length,
      });
    }
    // Pinning and publishing don't increment the dashboard revision.
    // A dialog in another panel may already have changed either setting.
    const current = settingsOf(ctx, id);
    if (
      expectedSettings &&
      (expectedSettings.pinned !== current.pinned ||
        expectedSettings.published?.slug !== current.published?.slug ||
        expectedSettings.published?.version !== current.published?.version ||
        expectedSettings.published?.audience !== current.published?.audience)
    ) {
      return status(409, { error: 'settings_conflict' });
    }
    if (published) {
      if (!revisions[published.version - 1]) {
        return status(400, { error: 'invalid_revision' });
      }
      // A slug belongs to one dashboard across this demo world, even
      // when the other owner is not visible in the current user's list.
      const taken = documentsTable(ctx.store)
        .list(
          (row) =>
            row.id !== id && row.fileType === 'artifact' && !row.deletedAt
        )
        .some(
          (row) => settingsOf(ctx, row.id).published?.slug === published.slug
        );
      if (taken) return status(409, { error: 'slug_taken' });
    }
    const next = {
      published: published === undefined ? current.published : published,
      pinned: pinned ?? current.pinned,
    };
    ctx.store.kv.set(settingsKey(id), next);
    // Record each change of the published page, so the dialog can show who
    // released which version to whom, and when.
    const changed =
      published !== undefined &&
      (published?.slug !== current.published?.slug ||
        published?.version !== current.published?.version ||
        published?.audience !== current.published?.audience);
    if (changed) {
      ctx.store.kv.set(releasesKey(id), [
        ...releasesOf(ctx, id),
        {
          slug: published?.slug ?? null,
          version: published?.version ?? null,
          audience: published?.audience ?? null,
          by: viewer,
          at: ctx.now().toISOString(),
        },
      ]);
    }
    refreshSidebar();
    await ctx.store.flush();
    return json(next);
  });

  r.post('/my-dashboards', async (ctx) => {
    const viewer = signedInViewer(ctx);
    if (!viewer) return status(401);
    const requestedViewer = ctx.headers.get('x-dashboard-viewer');
    if (requestedViewer && viewer !== requestedViewer) return status(403);
    const parsed = input.safeParse(await ctx.json().catch(() => null));
    if (!parsed.success) return status(400, { error: 'invalid_dashboard' });
    if (signedInViewer(ctx) !== viewer) return status(401);
    return writeDashboard(ctx, viewer, parsed.data);
  });
});
