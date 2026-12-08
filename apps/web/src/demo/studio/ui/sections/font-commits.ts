import { fireAndForget } from '@core/util/fireAndForget';
import { Telemetry } from '@macro-inc/observability';
import { err, ok, type Result } from 'neverthrow';
import { createStore } from 'solid-js/store';
import type { BrandStudio } from '../../engine/store';
import type { BrandKit, FontRef, UploadedFont } from '../../engine/types';
import { bundledFontRef, FONT_FALLBACKS } from '../../fonts';
import { downloadCatalogFaces } from '../../fonts/browser-backend';
import { type CatalogFamily, catalogWeights } from '../../fonts/catalog';
import { type FontRole, withFont } from '../context';
import type { FontBrowserItem } from './font-browser';

type CatalogAddError =
  | { kind: 'download' }
  | { kind: 'store' }
  | { kind: 'aborted' };

/** What committing a font needs from the studio. */
export type FontCommitDeps = {
  activeKitId(): string;
  fonts(): readonly UploadedFont[];
  addFont: BrandStudio['addFont'];
  edit(change: (kit: BrandKit) => BrandKit): void;
  previewFont(role: FontRole, ref: FontRef | undefined): void;
  onAdded(family: string, role: FontRole): void;
  onFailed(family: string): void;
  /** Downloads a catalog family's faces; `downloadCatalogFaces` by default. */
  download?: typeof downloadCatalogFaces;
};

/**
 * Saves a catalog family's faces as uploads, so a kit that uses it works
 * offline from then on; a family saved before is reused.
 */
async function storeCatalogFamily(
  catalog: CatalogFamily,
  item: FontBrowserItem,
  deps: FontCommitDeps,
  signal: AbortSignal
): Promise<Result<FontRef, CatalogAddError>> {
  const fallback = FONT_FALLBACKS[catalog.category];
  const prefix = `${catalog.id}-latin-`;
  const kept = deps.fonts().filter((font) => font.fileName.startsWith(prefix));
  const weights = catalogWeights(catalog.weights);
  const ref = (fonts: readonly UploadedFont[]): FontRef => ({
    family: catalog.family,
    source: 'uploaded',
    fileIds: fonts.map((font) => font.id),
    weights,
    fallback,
  });
  if (kept.length > 0) return ok(ref(kept));
  if (!item.loadable) return err({ kind: 'download' });

  const download = deps.download ?? downloadCatalogFaces;
  const faces = await download(item.loadable, catalog.id, signal);
  // Once storing starts every face is kept: a half-stored family is reused.
  if (signal.aborted) return err({ kind: 'aborted' });
  if (faces.isErr() || faces.value.length === 0) {
    return err({ kind: 'download' });
  }
  const added: UploadedFont[] = [];
  for (const face of faces.value) {
    const font = await deps.addFont(face.file, {
      family: catalog.family,
      weight: face.weight,
    });
    if (font.isErr()) return err({ kind: 'store' });
    added.push(font.value);
  }
  return ok(ref(added));
}

const ROLES: readonly FontRole[] = ['heading', 'body', 'mono'];

/**
 * Puts a picked family into the kit. A bundled family or upload goes in at
 * once; a catalog family is downloaded and stored first. Each role keeps its
 * own pick: a newer pick for the same role, or the kit changing while a
 * download runs, drops the older one, and picks for other roles go on.
 * `cancel` (another kit, leaving the section) drops every role's download and
 * takes back the preview a catalog pick left on the page.
 */
export function createFontCommits(deps: FontCommitDeps) {
  const [adding, setAdding] = createStore<Partial<Record<FontRole, string>>>(
    {}
  );
  const pending: Partial<Record<FontRole, AbortController>> = {};

  const cancelRole = (forRole: FontRole) => {
    pending[forRole]?.abort();
    delete pending[forRole];
    setAdding(forRole, undefined);
  };

  const cancel = () => {
    for (const forRole of ROLES) {
      const downloading = pending[forRole] !== undefined;
      cancelRole(forRole);
      // A catalog pick keeps its family previewed while it downloads.
      if (downloading) deps.previewFont(forRole, undefined);
    }
  };

  const addCatalogFamily = async (
    forRole: FontRole,
    item: FontBrowserItem,
    family: CatalogFamily
  ) => {
    cancelRole(forRole);
    const run = new AbortController();
    pending[forRole] = run;
    const kitId = deps.activeKitId();
    const stale = () => run.signal.aborted || deps.activeKitId() !== kitId;
    setAdding(forRole, family.family);
    const stored = await Telemetry.span(
      'studio.font_catalog.add',
      async (span) => {
        span.setAttr('font.family', family.family);
        span.setAttr('font.role', forRole);
        const result = await storeCatalogFamily(family, item, deps, run.signal);
        span.setAttr(
          'font.outcome',
          stale() ? 'aborted' : result.isOk() ? 'added' : result.error.kind
        );
        return result;
      }
    );
    if (stale()) return;
    delete pending[forRole];
    setAdding(forRole, undefined);
    if (stored.isErr()) {
      deps.previewFont(forRole, undefined);
      deps.onFailed(family.family);
      return;
    }
    deps.edit((kit) => withFont(kit, forRole, stored.value));
    deps.onAdded(family.family, forRole);
  };

  const commit = (forRole: FontRole, item: FontBrowserItem) => {
    const entry = item.entry;
    if (entry?.source === 'catalog') {
      // A second click on the family this role downloads would store it twice.
      if (adding[forRole] === entry.catalog.family) return;
      fireAndForget(
        addCatalogFamily(forRole, item, entry.catalog),
        'branding-font-catalog-add'
      );
      return;
    }
    cancelRole(forRole);
    const ref =
      entry?.source === 'bundled'
        ? bundledFontRef(entry.font)
        : item.previewRef;
    deps.edit((kit) => withFont(kit, forRole, ref));
  };

  /** The family being downloaded for a role, or for any role. */
  const addingFamily = (forRole?: FontRole): string | undefined =>
    forRole
      ? adding[forRole]
      : ROLES.map((role) => adding[role]).find((family) => family);

  return { commit, cancel, adding: addingFamily };
}
