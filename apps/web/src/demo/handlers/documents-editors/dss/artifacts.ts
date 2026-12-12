/**
 * Artifacts (`/dss/artifacts/…`): documents of type `artifact`, the
 * agent-published pages the artifact block shows, with their versions,
 * scenes and the URL its frame loads. A seeded artifact's versions are listed
 * in `ARTIFACT_VERSIONS` (Drive key → versions, oldest first); their pages
 * are the HTML dashboards `generate/artifacts` builds per locale. Restoring a
 * version publishes its files again as a new current version (kept in the
 * store, `ARTIFACT_RESTORES_KEY`). The frame loads a blob URL on the page's
 * own origin, made once per page.
 */
import type { ArtifactFileResponse } from '@service-storage/generated/schemas/artifactFileResponse';
import type { ArtifactVersionResponse } from '@service-storage/generated/schemas/artifactVersionResponse';
import type { ArtifactVersionSummaryResponse } from '@service-storage/generated/schemas/artifactVersionSummaryResponse';
import { json, status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import type { DemoText } from '../../../seed/world';
import { ids } from '../../../store/ids';
import type { DemoLocale } from '../../../store/types';
import { cashflowArtifact } from '../generate/artifacts/cashflow';
import { pipelineArtifact } from '../generate/artifacts/pipeline';
import { projectsArtifact } from '../generate/artifacts/projects';
import { supportArtifact } from '../generate/artifacts/support';
import { findDocument } from '../model';
import { docRoutes } from '../routes';
import { dashboardRevisions, restoreDashboard } from './dashboard-artifacts';

type PageBuilder = (locale: DemoLocale) => string;

type ArtifactVersionSeed = {
  /** Days before now. */
  published: number;
  message: DemoText | null;
  /** Files by path; `index.html` is the page without a scene. */
  files: Readonly<Record<string, PageBuilder>>;
  scenes: readonly { id: string; path: string; title: DemoText }[];
};

const PIPELINE_SCENE = {
  id: 'pipeline',
  path: 'pipeline.html',
  title: { de: 'Pipeline', en: 'Pipeline' },
};

/** Drive key → published versions, oldest first. */
export const ARTIFACT_VERSIONS: Readonly<
  Record<string, readonly ArtifactVersionSeed[]>
> = {
  'management-cockpit': [
    {
      published: 9,
      message: {
        de: 'Erste Fassung: Projektportfolio und Pipeline',
        en: 'First draft: project portfolio and pipeline',
      },
      files: {
        'index.html': projectsArtifact,
        'pipeline.html': pipelineArtifact,
      },
      scenes: [PIPELINE_SCENE],
    },
    {
      published: 2,
      message: {
        de: 'Support-KPIs und Liquidität ergänzt',
        en: 'Added support KPIs and cash flow',
      },
      files: {
        'index.html': projectsArtifact,
        'pipeline.html': pipelineArtifact,
        'support.html': supportArtifact,
        'liquiditaet.html': cashflowArtifact,
      },
      scenes: [
        PIPELINE_SCENE,
        {
          id: 'support',
          path: 'support.html',
          title: { de: 'Support', en: 'Support' },
        },
        {
          id: 'liquiditaet',
          path: 'liquiditaet.html',
          title: { de: 'Liquidität', en: 'Cash flow' },
        },
      ],
    },
  ],
};

/** Store key prefix of the versions restored here (`<documentId>` appended). */
export const ARTIFACT_RESTORES_KEY = 'documents-editors:artifact-restores:';

type Restore = { from: number; at: string; by: string };

type Version = {
  number: number;
  seed: ArtifactVersionSeed;
  createdAt: string;
  createdBy: string;
  message: string | null;
};

function seedKeyOf(documentId: string): string | undefined {
  return Object.keys(ARTIFACT_VERSIONS).find(
    (key) => ids.uuid(`doc:${key}`) === documentId
  );
}

function versionsOf(ctx: DemoCtx, documentId: string): Version[] | undefined {
  const dashboards = dashboardRevisions(ctx, documentId);
  if (dashboards) {
    return dashboards.map((revision, index) => ({
      number: index + 1,
      createdAt: revision.createdAt,
      createdBy: revision.createdBy,
      message: revision.title,
      seed: {
        published: 0,
        message: null,
        files: { 'index.html': () => revision.html, ...Object.fromEntries((revision.pages??[]).map(page=>[page.path,()=>page.html])) },
        scenes: (revision.pages??[]).map(({id,path,title})=>({id,path,title})),
      },
    }));
  }
  const key = seedKeyOf(documentId);
  const doc = findDocument(ctx, documentId);
  if (!key || !doc || doc.deletedAt) return undefined;
  const seeds = ARTIFACT_VERSIONS[key] ?? [];
  const now = ctx.now().getTime();
  const versions: Version[] = seeds.map((seed, index) => ({
    number: index + 1,
    seed,
    createdAt: new Date(now - seed.published * 86_400_000).toISOString(),
    createdBy: doc.ownerId,
    message: seed.message?.[ctx.locale] ?? null,
  }));
  const restores =
    ctx.store.kv.get<Restore[]>(`${ARTIFACT_RESTORES_KEY}${documentId}`) ?? [];
  for (const restore of restores) {
    const source = versions[restore.from - 1];
    if (!source) continue;
    versions.push({
      number: versions.length + 1,
      seed: source.seed,
      createdAt: restore.at,
      createdBy: restore.by,
      message: source.message,
    });
  }
  return versions;
}

const ENCODER = new TextEncoder();

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', ENCODER.encode(text));
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function filesOf(
  version: Version,
  locale: DemoLocale
): Promise<ArtifactFileResponse[]> {
  return Promise.all(
    Object.entries(version.seed.files).map(async ([path, build]) => {
      const html = build(locale);
      return {
        path,
        content_type: 'text/html',
        sha256: await sha256(html),
        size: ENCODER.encode(html).length,
      };
    })
  );
}

async function versionBody(
  version: Version,
  locale: DemoLocale
): Promise<ArtifactVersionResponse> {
  return {
    number: version.number,
    created_at: version.createdAt,
    created_by: version.createdBy,
    message: version.message,
    files: await filesOf(version, locale),
    scenes: version.seed.scenes.map((scene) => ({
      id: scene.id,
      path: scene.path,
      title: scene.title[locale],
    })),
  };
}

async function summaryBody(
  version: Version,
  locale: DemoLocale
): Promise<ArtifactVersionSummaryResponse> {
  const files = await filesOf(version, locale);
  return {
    number: version.number,
    created_at: version.createdAt,
    created_by: version.createdBy,
    message: version.message,
    file_count: files.length,
    total_size: files.reduce((total, file) => total + file.size, 0),
  };
}

/** One blob URL per page and locale, kept for the page's lifetime. */
const PAGE_URLS = new Map<string, string>();

function pageUrl(
  documentId: string,
  version: number,
  build: PageBuilder,
  path: string,
  locale: DemoLocale
) {
  const key = `${documentId}:${version}:${path}:${locale}`;
  let url = PAGE_URLS.get(key);
  if (!url) {
    url = URL.createObjectURL(new Blob([build(locale)], { type: 'text/html' }));
    PAGE_URLS.set(key, url);
  }
  return url;
}

/**
 * A blob URL has the page's origin. From a file:// page that is "null",
 * which `postMessage` refuses as a target, so the frame then takes any.
 */
function frameOrigin(): string {
  const origin = globalThis.location?.origin;
  return origin && origin !== 'null' ? origin : '*';
}

const NOT_FOUND = () => status(404, { error: 'artifact not found' });

function versionNumber(ctx: DemoCtx): number {
  return Number(ctx.params.number);
}

docRoutes('dss', (r) => {
  r.get('/artifacts/:id', async (ctx) => {
    const id = ctx.params.id ?? '';
    const versions = versionsOf(ctx, id);
    const doc = findDocument(ctx, id);
    if (!versions || !doc) return NOT_FOUND();
    const current = versions.at(-1);
    return json({
      document_id: id,
      name: doc.name,
      owner: doc.ownerId,
      current: current ? await versionBody(current, ctx.locale) : null,
    });
  });

  r.get('/artifacts/:id/versions', async (ctx) => {
    const versions = versionsOf(ctx, ctx.params.id ?? '');
    if (!versions) return NOT_FOUND();
    return json({
      versions: await Promise.all(
        [...versions]
          .reverse()
          .map((version) => summaryBody(version, ctx.locale))
      ),
    });
  });

  r.get('/artifacts/:id/versions/:number', async (ctx) => {
    const version = versionsOf(ctx, ctx.params.id ?? '')?.[
      versionNumber(ctx) - 1
    ];
    if (!version) return NOT_FOUND();
    return json(await versionBody(version, ctx.locale));
  });

  r.post('/artifacts/:id/versions/:number/restore', async (ctx) => {
    const id = ctx.params.id ?? '';
    const versions = versionsOf(ctx, id);
    const from = versionNumber(ctx);
    if (!versions?.[from - 1]) return NOT_FOUND();
    if (restoreDashboard(ctx, id, from)) {
      const restored = versionsOf(ctx, id)?.at(-1);
      if (!restored) return NOT_FOUND();
      await ctx.store.flush();
      return json(await versionBody(restored, ctx.locale));
    }
    const key = `${ARTIFACT_RESTORES_KEY}${id}`;
    const restores = ctx.store.kv.get<Restore[]>(key) ?? [];
    ctx.store.kv.set(key, [
      ...restores,
      {
        from,
        at: ctx.now().toISOString(),
        by: ctx.store.session.userId ?? versions[0]!.createdBy,
      },
    ]);
    const restored = versionsOf(ctx, id)!.at(-1)!;
    return json(await versionBody(restored, ctx.locale));
  });

  r.post('/artifacts/:id/view_url', async (ctx) => {
    const id = ctx.params.id ?? '';
    const request = await ctx.json<{
      version?: number | null;
      scene?: string | null;
    }>().catch(() => undefined);
    const versions = versionsOf(ctx, id);
    if (!versions?.length) return NOT_FOUND();
    const version = request?.version == null
      ? versions.at(-1)
      : versions[request.version - 1];
    if (!version) return NOT_FOUND();
    const scene = version.seed.scenes.find((each) => each.id === request?.scene);
    const path = scene?.path ?? 'index.html';
    const build = version.seed.files[path];
    if (!build) return NOT_FOUND();
    return json({
      url: pageUrl(id, version.number, build, path, ctx.locale),
      // Chromium offsets touches twice for a blob frame under file://.
      // Only local, owner-checked dashboards get the isolated inline view.
      ...(globalThis.location?.protocol === 'file:' && dashboardRevisions(ctx, id)
        ? { demoPage: build(ctx.locale) }
        : {}),
      origin: frameOrigin(),
      version: version.number,
      expires_at: new Date(ctx.now().getTime() + 3_600_000).toISOString(),
    });
  });
});
