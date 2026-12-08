import { ok, type Result } from 'neverthrow';
import { describe, expect, it } from 'vitest';
import { originalMacroKit } from '../../engine/original';
import type { BrandKit, UploadedFont } from '../../engine/types';
import { bundledEntries, catalogEntries } from '../../fonts/browse';
import type {
  CatalogLoadError,
  DownloadedFace,
} from '../../fonts/browser-backend';
import type { FontRole } from '../context';
import type { FontBrowserItem } from './font-browser';
import { createFontCommits, type FontCommitDeps } from './font-commits';

type Download = Result<DownloadedFace[], CatalogLoadError>;

function catalogItem(): FontBrowserItem {
  const [entry] = catalogEntries([
    {
      id: 'abel',
      family: 'Abel',
      category: 'sans-serif',
      license: 'OFL-1.1',
      weights: [400],
    },
  ]);
  if (!entry) throw new Error('no catalog entry');
  return {
    key: entry.key,
    family: entry.family,
    loadable: entry.loadable,
    previewRef: { family: entry.family, source: 'uploaded', fileIds: [] },
    entry,
  };
}

function bundledItem(id: string): FontBrowserItem {
  const entry = bundledEntries().find((candidate) => candidate.key === id);
  if (!entry) throw new Error(`no bundled entry ${id}`);
  return {
    key: entry.key,
    family: entry.family,
    loadable: entry.loadable,
    previewRef: { family: entry.family, source: 'bundled' },
    entry,
  };
}

function setup() {
  let kit: BrandKit = originalMacroKit();
  let kitId = 'kit-a';
  const downloads: Array<(result: Download) => void> = [];
  const stored: UploadedFont[] = [];
  const previews: Array<[FontRole, string | undefined]> = [];
  const deps: FontCommitDeps = {
    activeKitId: () => kitId,
    fonts: () => stored,
    addFont: async (file, options) => {
      const font: UploadedFont = {
        id: `font-${stored.length}`,
        family: options?.family ?? file.name,
        fileName: file.name,
        format: 'woff2',
        weight: options?.weight ?? '400',
        style: 'normal',
        base64: '',
        size: file.size,
        createdAt: '2026-01-01T00:00:00Z',
      };
      stored.push(font);
      return ok(font);
    },
    edit: (change) => {
      kit = change(kit);
    },
    previewFont: (role, ref) => {
      previews.push([role, ref?.family]);
    },
    onAdded: () => undefined,
    onFailed: () => undefined,
    download: () =>
      new Promise<Download>((resolve) => {
        downloads.push(resolve);
      }),
  };
  const face = (): Download =>
    ok([
      {
        weight: '400',
        file: new File(['x'], 'abel-latin-400-normal.woff2', {
          type: 'font/woff2',
        }),
      },
    ]);
  return {
    commits: createFontCommits(deps),
    kit: () => kit,
    setKitId: (id: string) => {
      kitId = id;
    },
    downloads,
    stored,
    previews,
    face,
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createFontCommits', () => {
  it('keeps a bundled pick made while a catalog family downloads', async () => {
    const run = setup();
    run.commits.commit('heading', catalogItem());
    expect(run.commits.adding()).toBe('Abel');
    run.commits.commit('heading', bundledItem('bundled:lora'));
    expect(run.kit().typography.heading.family).toBe('Lora');

    run.downloads[0]?.(run.face());
    await settle();
    expect(run.kit().typography.heading.family).toBe('Lora');
    expect(run.stored).toHaveLength(0);
    expect(run.commits.adding()).toBeUndefined();
  });

  it('drops a download when the kit changes', async () => {
    const run = setup();
    run.commits.commit('heading', catalogItem());
    run.setKitId('kit-b');
    run.downloads[0]?.(run.face());
    await settle();
    expect(run.kit().typography.heading.family).not.toBe('Abel');
  });

  it('stores a catalog family once however often it is clicked', async () => {
    const run = setup();
    run.commits.commit('heading', catalogItem());
    run.commits.commit('heading', catalogItem());
    expect(run.downloads).toHaveLength(1);
    run.downloads[0]?.(run.face());
    await settle();
    await settle();
    expect(run.stored).toHaveLength(1);
    expect(run.kit().typography.heading.family).toBe('Abel');
    expect(run.kit().typography.heading.fileIds).toEqual(['font-0']);
  });

  it('lands a catalog pick for one role and a bundled pick for another', async () => {
    const run = setup();
    run.commits.commit('heading', catalogItem());
    run.commits.commit('body', bundledItem('bundled:lora'));
    expect(run.kit().typography.body.family).toBe('Lora');
    expect(run.commits.adding('heading')).toBe('Abel');

    run.downloads[0]?.(run.face());
    await settle();
    await settle();
    expect(run.kit().typography.heading.family).toBe('Abel');
    expect(run.kit().typography.body.family).toBe('Lora');
    expect(run.commits.adding()).toBeUndefined();
  });

  it('downloads the same catalog family for two roles at once', async () => {
    const run = setup();
    run.commits.commit('heading', catalogItem());
    run.commits.commit('body', catalogItem());
    expect(run.downloads).toHaveLength(2);
    for (const resolve of run.downloads) resolve(run.face());
    await settle();
    await settle();
    expect(run.kit().typography.heading.family).toBe('Abel');
    expect(run.kit().typography.body.family).toBe('Abel');
  });

  it('takes back a downloading pick and its preview on cancel', async () => {
    const run = setup();
    run.commits.commit('heading', catalogItem());
    run.commits.cancel();
    expect(run.previews).toEqual([['heading', undefined]]);
    expect(run.commits.adding()).toBeUndefined();

    run.downloads[0]?.(run.face());
    await settle();
    expect(run.kit().typography.heading.family).not.toBe('Abel');
    expect(run.stored).toHaveLength(0);
  });

  it('leaves the preview alone when a newer pick replaces a download', () => {
    const run = setup();
    run.commits.commit('heading', catalogItem());
    run.commits.commit('heading', bundledItem('bundled:lora'));
    expect(run.previews).toEqual([]);
    run.commits.cancel();
    expect(run.previews).toEqual([]);
  });
});
