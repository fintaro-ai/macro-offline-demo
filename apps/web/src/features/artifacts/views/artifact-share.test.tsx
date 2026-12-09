/**
 * The Share pieces a Drive viewer header takes for an HTML document: with the
 * app's share dialog and the document queries stood in, an HTML code document
 * opens the artifact's dialog (with its Public page for those who may publish)
 * and offers a working Copy link, while any other document is left to the
 * app's own dialog. Outside demo builds nothing is added.
 */
import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  demo: true,
  fileType: 'html' as string | undefined,
  access: 'owner' as string,
  opened: [] as Array<Record<string, unknown> | undefined>,
}));

vi.mock('@app/demo/mode', () => ({
  get DEMO_MODE() {
    return state.demo;
  },
}));
vi.mock('@queries/storage/document-metadata', () => ({
  // Getters, like a query's fields: they follow the id the hook was given.
  useDocumentMetadataQuery: (id: () => string) => ({
    get isPending() {
      return id() === '';
    },
    get data() {
      return id() === ''
        ? undefined
        : {
            documentName: 'Pipeline',
            owner: 'owner',
            fileType: state.fileType,
          };
    },
  }),
  useDocumentAccessLevelQuery: (id: () => string) => ({
    get isPending() {
      return id() === '';
    },
    get data() {
      return id() === '' ? undefined : state.access;
    },
  }),
}));
vi.mock('@core/component/TopBar/shareModal', () => ({
  // The opener hands the dialog's input to the spy, as the real one does.
  useShareModal: (input: () => Record<string, unknown> | undefined) => () => {
    state.opened.push(input());
  },
}));
vi.mock('@core/component/SharePermissions', () => ({
  getPermissions: (level: string) => level,
}));

import { createArtifactHeaderShare } from './artifact-share';

function setup(target: { id: string; blockType?: string } | undefined) {
  return createRoot((dispose) => ({
    dispose,
    share: createArtifactHeaderShare(() => target),
  }));
}

describe('createArtifactHeaderShare', () => {
  beforeEach(() => {
    state.demo = true;
    state.fileType = 'html';
    state.access = 'owner';
    state.opened = [];
  });

  it('opens the artifact dialog for an HTML code document, with its public page', () => {
    const { share, dispose } = setup({ id: 'doc-1', blockType: 'code' });
    expect(share?.open()).toBe(true);
    expect(state.opened).toHaveLength(1);
    expect(state.opened[0]).toMatchObject({
      id: 'doc-1',
      blockAlias: 'code',
      itemType: 'document',
      name: 'Pipeline',
    });
    expect(state.opened[0]?.publicPage).toBeTypeOf('function');
    expect(state.opened[0]?.copyLink).toBeTypeOf('function');
    expect(share?.copyLink()).toBeTypeOf('function');
    dispose();
  });

  it('leaves the public page out for a viewer who may only read', () => {
    state.access = 'view';
    const { share, dispose } = setup({ id: 'doc-1', blockType: 'code' });
    expect(share?.open()).toBe(true);
    expect(state.opened[0]?.publicPage).toBeUndefined();
    dispose();
  });

  it('leaves other code files to the app dialog', () => {
    state.fileType = 'ts';
    const { share, dispose } = setup({ id: 'doc-1', blockType: 'code' });
    expect(share?.open()).toBe(false);
    expect(share?.copyLink()).toBeUndefined();
    expect(state.opened).toHaveLength(0);
    dispose();
  });

  it('leaves documents of other blocks to the app dialog', () => {
    const { share, dispose } = setup({ id: 'doc-2', blockType: 'md' });
    expect(share?.open()).toBe(false);
    expect(share?.copyLink()).toBeUndefined();
    dispose();
  });

  it('adds nothing outside demo builds', () => {
    state.demo = false;
    const { share, dispose } = setup({ id: 'doc-1', blockType: 'code' });
    expect(share).toBeUndefined();
    dispose();
  });
});
