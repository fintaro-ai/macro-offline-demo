/**
 * The seeded artifact document answers every `/dss/artifacts` route the
 * artifact block calls, in both languages: the current version with its
 * scenes, the version list (newest first), one version, a restore that
 * publishes a new current version, and a view URL whose page is the scene's
 * dashboard.
 *
 *   bunx vitest run --project demo src/demo/handlers/documents-editors/dss
 */
import type { ArtifactResponse } from '@service-storage/generated/schemas/artifactResponse';
import type { ArtifactVersionsResponse } from '@service-storage/generated/schemas/artifactVersionsResponse';
import type { ArtifactViewUrlResponse } from '@service-storage/generated/schemas/artifactViewUrlResponse';
import { beforeAll, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '../../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../../seed';
import { setDemoStore } from '../../../store/current';
import { loadHooks } from '../../../store/hooks';
import { ids } from '../../../store/ids';
import { DemoStore } from '../../../store/store';
import type { DemoLocale } from '../../../store/types';
import { loadDemoDomains } from '../..';
import { cashflowArtifact } from '../generate/artifacts/cashflow';
import { projectsArtifact } from '../generate/artifacts/projects';
import { ARTIFACT_VERSIONS } from './artifacts';

const ID = ids.uuid('doc:management-cockpit');

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(failures).toEqual([]);
  }
}, 120_000);

describe.each(['de', 'en'] as const)('artifacts (%s)', (locale: DemoLocale) => {
  beforeAll(async () => {
    const store = new DemoStore(locale);
    const world = seedWorld(locale, new Date());
    await store.load({
      locale,
      version: world.version,
      seed: () => world,
      hooks: loadHooks(),
    });
    setDemoStore(store);
  }, 120_000);

  const call = async <T>(path: string, body?: unknown): Promise<T> => {
    const response = await handleDemoRequest(
      new Request(`https://demo.invalid/dss/artifacts/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    );
    expect(response.status).toBe(200);
    return (await response.json()) as T;
  };

  const pageOf = async (url: string) => (await fetch(url)).text();

  it('serves the current version with its scenes', async () => {
    const artifact = await call<ArtifactResponse>(ID);
    const seeds = ARTIFACT_VERSIONS['management-cockpit']!;
    expect(artifact.document_id).toBe(ID);
    expect(artifact.current?.number).toBe(seeds.length);
    expect(artifact.current?.scenes.map((scene) => scene.id)).toEqual([
      'pipeline',
      'support',
      'liquiditaet',
    ]);
    for (const file of artifact.current?.files ?? []) {
      expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(file.size).toBeGreaterThan(1000);
    }
  });

  it('lists versions newest first and reads an older one', async () => {
    const { versions } = await call<ArtifactVersionsResponse>(`${ID}/versions`);
    expect(versions.map((version) => version.number)).toEqual([2, 1]);
    expect(versions[0]?.message).toBeTruthy();
    const first = await call<{ scenes: unknown[] }>(`${ID}/versions/1`);
    expect(first.scenes).toHaveLength(1);
  });

  it('frames the index page, a scene, and a pinned version', async () => {
    const index = await call<ArtifactViewUrlResponse>(`${ID}/view_url`, {});
    expect(index.version).toBe(2);
    expect(await pageOf(index.url)).toBe(projectsArtifact(locale));

    const scene = await call<ArtifactViewUrlResponse>(`${ID}/view_url`, {
      scene: 'liquiditaet',
    });
    expect(await pageOf(scene.url)).toBe(cashflowArtifact(locale));

    const pinned = await call<ArtifactViewUrlResponse>(`${ID}/view_url`, {
      version: 1,
    });
    expect(pinned.version).toBe(1);
  });

  it('restores an older version as the new current one', async () => {
    const restored = await call<{ number: number; scenes: unknown[] }>(
      `${ID}/versions/1/restore`,
      {}
    );
    expect(restored.number).toBe(3);
    expect(restored.scenes).toHaveLength(1);
    const artifact = await call<ArtifactResponse>(ID);
    expect(artifact.current?.number).toBe(3);
  });

  it('answers 404 for a document that is no artifact', async () => {
    const response = await handleDemoRequest(
      new Request(
        `https://demo.invalid/dss/artifacts/${ids.uuid('doc:roadmap-2027')}`
      )
    );
    expect(response.status).toBe(404);
  });
});
