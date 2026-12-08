import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import { Button } from '@ui';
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
import type { FontRef } from '../../engine/types';
import { getBundledFont } from '../../fonts';
import {
  keepCatalogFamilies,
  loadCatalogList,
  pageFontLoader,
} from '../../fonts/browser-backend';
import {
  type CatalogFamily,
  readCatalogEnabled,
  writeCatalogEnabled,
} from '../../fonts/catalog';
import type { FontLoader } from '../../fonts/loader';
import { duplicateKit } from '../actions';
import { type FontRole, useStudioUi } from '../context';
import { FontBrowser, refKey, roleLabel } from './font-browser';
import { createFontCommits } from './font-commits';

type CatalogStatus = 'off' | 'loading' | 'ready' | 'failed';

type CatalogState = {
  status: CatalogStatus;
  families: CatalogFamily[];
};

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

  const commits = createFontCommits({
    activeKitId: () => ui.studio.activeKit().id,
    fonts: () => ui.studio.fonts(),
    addFont: (file, options) => ui.studio.addFont(file, options),
    edit: (change) => ui.edit(change),
    // Taking back one role's catalog preview leaves another role's alone.
    previewFont: (forRole, ref) => {
      if (!ref && ui.fontPreview()?.role !== forRole) return;
      ui.previewFont(forRole, ref);
    },
    onAdded: (family, forRole) =>
      toast.success(
        t('brandingStudio.fontCatalogAdded', {
          family,
          role: roleLabel(forRole),
        })
      ),
    onFailed: (family) =>
      toast.failure(t('brandingStudio.fontCatalogAddFailed', { family })),
  });
  // The kit's and the previewed family's catalog faces stay in memory.
  keepCatalogFamilies(() => {
    const kit = ui.kit().typography;
    const shown = ui.shownKit().typography;
    return [
      kit.heading,
      kit.body,
      kit.mono,
      shown.heading,
      shown.body,
      shown.mono,
    ].map((ref) => ref.family);
  });
  onCleanup(() => keepCatalogFamilies(() => []));
  // A download for one kit never lands in another, nor after leaving.
  createEffect(
    on(
      () => ui.studio.activeKit().id,
      () => commits.cancel(),
      { defer: true }
    )
  );
  onCleanup(() => commits.cancel());
  const status = () => {
    const family = commits.adding(role()) ?? commits.adding();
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
          loader={loader}
          onPreview={(forRole, ref) => ui.previewFont(forRole, ref)}
          onCommit={(forRole, item) => {
            // Original Macro is the app as it ships: a pick goes into a copy.
            if (!ui.editable() && !duplicateKit(ui, ui.kit())) return;
            commits.commit(forRole, item);
          }}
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
