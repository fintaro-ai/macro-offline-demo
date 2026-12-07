import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import { Telemetry } from '@macro-inc/observability';
import { Button } from '@ui';
import { err, ok, type Result } from 'neverthrow';
import {
  createEffect,
  createSignal,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { createStore } from 'solid-js/store';
import { fontFamilyValue, registerAllUploadedFonts } from '../../engine';
import type { FontRef, UploadedFont } from '../../engine/types';
import { bundledFontRef, FONT_FALLBACKS, getBundledFont } from '../../fonts';
import {
  downloadCatalogFaces,
  loadCatalogList,
  pageFontLoader,
} from '../../fonts/browser-backend';
import {
  type CatalogFamily,
  catalogWeights,
  readCatalogEnabled,
  writeCatalogEnabled,
} from '../../fonts/catalog';
import type { FontLoader } from '../../fonts/loader';
import { type FontRole, useStudioUi, withFont } from '../context';
import {
  FontBrowser,
  type FontBrowserItem,
  refKey,
  roleLabel,
} from './font-browser';

type CatalogStatus = 'off' | 'loading' | 'ready' | 'failed';

type CatalogState = {
  status: CatalogStatus;
  families: CatalogFamily[];
};

type CatalogAddError = { kind: 'download' } | { kind: 'store' };

/**
 * Saves a catalog family's faces as uploads, so a kit that uses it works
 * offline from then on; a family saved before is reused.
 */
async function storeCatalogFamily(
  catalog: CatalogFamily,
  item: FontBrowserItem,
  uploaded: readonly UploadedFont[],
  addFont: ReturnType<typeof useStudioUi>['studio']['addFont']
): Promise<Result<FontRef, CatalogAddError>> {
  const fallback = FONT_FALLBACKS[catalog.category];
  const prefix = `${catalog.id}-latin-`;
  const kept = uploaded.filter((font) => font.fileName.startsWith(prefix));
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

  const faces = await downloadCatalogFaces(item.loadable, catalog.id);
  if (faces.isErr() || faces.value.length === 0) {
    return err({ kind: 'download' });
  }
  const added: UploadedFont[] = [];
  for (const face of faces.value) {
    const font = await addFont(face.file, {
      family: catalog.family,
      weight: face.weight,
    });
    if (font.isErr()) return err({ kind: 'store' });
    added.push(font.value);
  }
  return ok(ref(added));
}

/** The licence, designers and package of a bundled family, under the list. */
function FontFacts(props: { fontRef: FontRef }) {
  const font = () => {
    const key = refKey(props.fontRef);
    return key.startsWith('bundled:')
      ? getBundledFont(key.slice('bundled:'.length))
      : undefined;
  };
  return (
    <Show when={font()}>
      {(bundled) => (
        <p class="text-xs text-ink-muted">
          {props.fontRef.family}
          {' · '}
          {t('brandingStudio.license', { license: bundled().license.spdx })}
          <Show when={bundled().designers.length > 0}>
            {' · '}
            {t('brandingStudio.fontDesigners', {
              designers: bundled().designers.join(', '),
            })}
          </Show>
          <Show when={bundled().source}>
            {(source) => (
              <>
                {' · '}
                {t('brandingStudio.fontPackage', { source: source() })}
              </>
            )}
          </Show>
        </p>
      )}
    </Show>
  );
}

/** Headings over body text in the fonts the app shows now, preview included. */
function FontPairing() {
  const ui = useStudioUi();
  const uploaded = (id: string) =>
    ui.studio.fonts().find((font) => font.id === id);
  const typography = () => ui.shownKit().typography;
  return (
    <div class="flex min-w-0 flex-col gap-2 rounded-xl border border-edge-muted bg-panel p-4 text-ink">
      <span class="text-xs font-medium text-ink-muted">
        {t('brandingStudio.fontPairing')}
      </span>
      <p
        class="text-2xl leading-tight"
        style={{
          'font-family': fontFamilyValue(typography().heading, uploaded),
          'font-weight': typography().headingWeight ?? 600,
        }}
      >
        {t('brandingStudio.fontPairingHeading', {
          family: typography().heading.family,
        })}
      </p>
      <p
        class="text-sm leading-relaxed text-ink-muted"
        style={{
          'font-family': fontFamilyValue(typography().body, uploaded),
          'font-weight': typography().bodyWeight ?? 400,
        }}
      >
        {t('brandingStudio.fontPairingBody', {
          family: typography().body.family,
        })}
      </p>
    </div>
  );
}

/** The opt-in online catalog: the offer, its progress, and turning it off. */
function CatalogControls(props: {
  state: CatalogState;
  onLoad(): void;
  onOff(): void;
}) {
  return (
    <div
      class="flex flex-col gap-2 rounded-xl border border-edge-muted bg-panel p-4"
      aria-live="polite"
    >
      <Switch>
        <Match when={props.state.status === 'off'}>
          <p class="text-sm text-ink">{t('brandingStudio.fontCatalogOffer')}</p>
          <p class="text-xs text-ink-muted">
            {t('brandingStudio.fontCatalogOfferHint')}
          </p>
          <div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => props.onLoad()}
            >
              {t('brandingStudio.fontCatalogLoad')}
            </Button>
          </div>
        </Match>
        <Match when={props.state.status === 'loading'}>
          <p class="text-sm text-ink-muted">
            {t('brandingStudio.fontCatalogLoading')}
          </p>
        </Match>
        <Match when={props.state.status === 'failed'}>
          <p class="text-sm text-ink">
            {t('brandingStudio.fontCatalogFailed')}
          </p>
          <div class="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => props.onLoad()}
            >
              {t('brandingStudio.fontCatalogRetry')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => props.onOff()}>
              {t('brandingStudio.fontCatalogOff')}
            </Button>
          </div>
        </Match>
        <Match when={props.state.status === 'ready'}>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm text-ink-muted">
              {t('brandingStudio.fontCatalogLoaded', {
                count: props.state.families.length,
              })}
            </p>
            <Button size="sm" variant="ghost" onClick={() => props.onOff()}>
              {t('brandingStudio.fontCatalogOff')}
            </Button>
          </div>
        </Match>
      </Switch>
    </div>
  );
}

/**
 * The Branding Studio's font library: every bundled family (and, once turned
 * on, the online catalog) in a browser that previews over the whole app,
 * with the pairing and the picked family's licence beside it.
 */
export function FontLibrary(props: { loader?: FontLoader }) {
  const ui = useStudioUi();
  const loader = props.loader ?? pageFontLoader();
  const [role, setRole] = createSignal<FontRole>('heading');
  const [adding, setAdding] = createSignal<string>();
  const [catalog, setCatalog] = createStore<CatalogState>({
    status: 'off',
    families: [],
  });
  let disposed = false;
  onCleanup(() => {
    disposed = true;
  });

  // Rows show uploads in their own face.
  createEffect(
    on(
      () => ui.studio.fonts(),
      (fonts) =>
        fireAndForget(registerAllUploadedFonts(fonts), 'branding-font-uploads')
    )
  );

  const loadCatalog = async () => {
    setCatalog('status', 'loading');
    const list = await loadCatalogList();
    if (disposed || !readCatalogEnabled()) return;
    if (list.isErr()) {
      setCatalog('status', 'failed');
      return;
    }
    setCatalog({ status: 'ready', families: list.value });
  };
  const turnOn = () => {
    writeCatalogEnabled(true);
    fireAndForget(loadCatalog(), 'branding-font-catalog');
  };
  const turnOff = () => {
    writeCatalogEnabled(false);
    setCatalog({ status: 'off', families: [] });
  };
  onMount(() => {
    if (readCatalogEnabled()) {
      fireAndForget(loadCatalog(), 'branding-font-catalog');
    }
  });

  const addCatalogFamily = async (
    forRole: FontRole,
    item: FontBrowserItem,
    family: CatalogFamily
  ) => {
    setAdding(family.family);
    const stored = await Telemetry.span(
      'studio.font_catalog.add',
      async (span) => {
        span.setAttr('font.family', family.family);
        span.setAttr('font.role', forRole);
        const result = await storeCatalogFamily(
          family,
          item,
          ui.studio.fonts(),
          ui.studio.addFont
        );
        span.setAttr(
          'font.outcome',
          result.isOk() ? 'added' : result.error.kind
        );
        return result;
      }
    );
    setAdding(undefined);
    if (stored.isErr()) {
      ui.previewFont(forRole, undefined);
      toast.failure(
        t('brandingStudio.fontCatalogAddFailed', { family: family.family })
      );
      return;
    }
    ui.edit((kit) => withFont(kit, forRole, stored.value));
    toast.success(
      t('brandingStudio.fontCatalogAdded', {
        family: family.family,
        role: roleLabel(forRole),
      })
    );
  };

  const commit = (forRole: FontRole, item: FontBrowserItem) => {
    const entry = item.entry;
    if (entry?.source === 'catalog') {
      fireAndForget(
        addCatalogFamily(forRole, item, entry.catalog),
        'branding-font-catalog-add'
      );
      return;
    }
    const ref =
      entry?.source === 'bundled'
        ? bundledFontRef(entry.font)
        : item.previewRef;
    ui.edit((kit) => withFont(kit, forRole, ref));
  };

  const status = () => {
    const family = adding();
    if (family) return t('brandingStudio.fontCatalogAdding', { family });
    const preview = ui.fontPreview();
    return preview
      ? t('brandingStudio.fontPreviewing', {
          family: preview.ref.family,
          role: roleLabel(preview.role),
        })
      : '';
  };

  return (
    <div class="grid min-w-0 gap-4 @[880px]/studio:grid-cols-[minmax(0,1fr)_18rem]">
      <div class="flex min-w-0 flex-col gap-3">
        <p class="text-sm text-ink-muted">
          {t('brandingStudio.fontLibraryHint')}
        </p>
        <FontBrowser
          kit={ui.kit()}
          uploaded={ui.studio.fonts()}
          catalog={catalog.families}
          disabled={!ui.editable()}
          loader={loader}
          onPreview={(forRole, ref) => ui.previewFont(forRole, ref)}
          onCommit={commit}
          onRoleChange={setRole}
          footer={
            <CatalogControls state={catalog} onLoad={turnOn} onOff={turnOff} />
          }
        />
      </div>
      <div class="flex min-w-0 flex-col gap-3">
        <FontPairing />
        <p class="min-h-4 text-xs text-ink-muted" aria-live="polite">
          {status()}
        </p>
        <FontFacts fontRef={ui.shownKit().typography[role()]} />
      </div>
    </div>
  );
}
