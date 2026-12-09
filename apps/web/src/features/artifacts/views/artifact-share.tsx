import { DEMO_MODE } from '@app/demo/mode';
import { getPermissions } from '@core/component/SharePermissions';
import {
  type ShareModalInput,
  useShareModal,
} from '@core/component/TopBar/shareModal';
import { queryReadyGate } from '@queries/gate';
import {
  useDocumentAccessLevelQuery,
  useDocumentMetadataQuery,
} from '@queries/storage/document-metadata';
import { type Accessor, type Component, createSignal } from 'solid-js';
import { PublicPageSection } from '../components/public-page-section';
import { canMakePublicPage, isPublicPageDocument } from '../core/share-link';
import { createArtifactLinkActions } from '../primitives/artifact-link-actions';

/** What an artifact adds to the app's Share dialog (demo builds only). */
type ArtifactShareExtras = {
  /** Copy link: the document's link inside the page the demo runs in. */
  copyLink: () => void;
  /** The Public page section; absent for those who may not publish. */
  publicPage?: Component;
};

/**
 * The parts of the Share dialog an HTML document adds in the demo: a Copy
 * link that works from a page opened from disk or a static site (the app's own
 * link is a path no such host answers), and the Public page section for those
 * who can publish. Nothing in other builds: the dialog is the app's.
 */
export function createArtifactShareExtras(options: {
  documentId: Accessor<string>;
  /** Whether this viewer may make the page public (owner or editor). */
  canPublish: Accessor<boolean>;
  /** Whether the document is an HTML page at all. */
  enabled: Accessor<boolean>;
}): Accessor<Partial<ArtifactShareExtras>> {
  if (!DEMO_MODE) return () => ({});
  const actions = createArtifactLinkActions(options.documentId);
  // One component for the owner's lifetime, so the dialog never remounts it.
  const PublicPage: Component = () => {
    const url = () => actions.publicUrl();
    return (
      <PublicPageSection
        url={url() ?? ''}
        onCopy={actions.copyPublicLink}
        onOpen={actions.openPublicPage}
      />
    );
  };
  return () => {
    if (!options.enabled()) return {};
    return {
      copyLink: actions.copyDocumentLink,
      publicPage: options.canPublish() ? PublicPage : undefined,
    };
  };
}

/**
 * An opener for the Share dialog of any artifact in a list: `share(id)` reads
 * the document's metadata and the viewer's access first (nothing is read per
 * row), then opens the app's dialog with the artifact's extras. Call it inside
 * a component: the dialog belongs to it.
 */
export function createArtifactShareDialog(): (documentId: string) => void {
  const [documentId, setDocumentId] = createSignal('');
  const metadata = useDocumentMetadataQuery(documentId);
  const access = useDocumentAccessLevelQuery(documentId);
  const extras = createArtifactShareExtras({
    documentId,
    enabled: () => true,
    canPublish: () => queryReadyGate(access) && canMakePublicPage(access.data),
  });
  const open = useShareModal((): ShareModalInput | undefined => {
    const id = documentId();
    if (id === '' || !queryReadyGate(metadata) || !queryReadyGate(access)) {
      return undefined;
    }
    return {
      id,
      blockAlias: 'code',
      itemType: 'document',
      name: metadata.data.documentName,
      owner: metadata.data.owner,
      userPermissions: getPermissions(access.data),
      ...extras(),
    };
  });
  return (id) => {
    setDocumentId(id);
    open();
  };
}

/**
 * The Share pieces of a Drive viewer header for an HTML document (demo builds
 * only; `undefined` elsewhere): `open()` shows the artifact's Share dialog and
 * returns true, or returns false for any other document so the header falls
 * back to the app's own dialog; `copyLink()` is the header's Copy link, absent
 * for other documents. The header knows a document's block, not its file type,
 * so a code document's metadata (already loaded by its viewer) decides. Call it
 * inside a component: the dialog belongs to it.
 */
export function createArtifactHeaderShare(
  target: Accessor<{ id: string; blockType?: string } | undefined>
):
  | {
      open: () => boolean;
      copyLink: () => (() => void) | undefined;
    }
  | undefined {
  if (!DEMO_MODE) return undefined;
  const codeId = () => {
    const current = target();
    return current?.blockType === 'code' ? current.id : undefined;
  };
  const metadata = useDocumentMetadataQuery(() => codeId() ?? '');
  const artifactId = () => {
    const id = codeId();
    if (id === undefined || !queryReadyGate(metadata)) return undefined;
    return isPublicPageDocument(metadata.data.fileType) ? id : undefined;
  };
  const share = createArtifactShareDialog();
  const actions = createArtifactLinkActions(() => artifactId() ?? '');
  return {
    open: () => {
      const id = artifactId();
      if (id === undefined) return false;
      share(id);
      return true;
    },
    copyLink: () =>
      artifactId() === undefined ? undefined : actions.copyDocumentLink,
  };
}
