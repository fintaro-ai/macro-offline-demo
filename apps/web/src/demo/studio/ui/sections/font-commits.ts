import { fireAndForget } from '@core/util/fireAndForget';
import { Telemetry } from '@macro-inc/observability';
import { err, ok, type Result } from 'neverthrow';
import { createSignal } from 'solid-js';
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

/**
 * Puts a picked family into the kit. A bundled family or upload goes in at
 * once; a catalog family is downloaded and stored first. Only the latest
 * pick lands: a newer pick, `cancel` (another kit, leaving the section) or
 * the kit changing while a download runs drops the older one.
 */
export function createFontCommits(deps: FontCommitDeps) {
  const [adding, setAdding] = createSignal<string>();
  let pending: AbortController | undefined;

  const cancel = () => {
    pending?.abort();
    pending = undefined;
    setAdding(undefined);
  };

  const addCatalogFamily = async (
    forRole: FontRole,
    item: FontBrowserItem,
    family: CatalogFamily
  ) => {
    cancel();
    const run = new AbortController();
    pending = run;
    const kitId = deps.activeKitId();
    const stale = () => run.signal.aborted || deps.activeKitId() !== kitId;
    setAdding(family.family);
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
    pending = undefined;
    setAdding(undefined);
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
      // A second click on the family being downloaded would store it twice.
      if (adding() === entry.catalog.family) return;
      fireAndForget(
        addCatalogFamily(forRole, item, entry.catalog),
        'branding-font-catalog-add'
      );
      return;
    }
    cancel();
    const ref =
      entry?.source === 'bundled'
        ? bundledFontRef(entry.font)
        : item.previewRef;
    deps.edit((kit) => withFont(kit, forRole, ref));
  };

  return { commit, cancel, adding };
}
