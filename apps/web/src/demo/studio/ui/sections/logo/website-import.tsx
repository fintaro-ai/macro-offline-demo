import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import CopyIcon from '@icon/system/regular/copy.svg';
import GlobeIcon from '@icon/system/regular/globe.svg';
import { Button, CopyButton, Input, Spinner, TextField } from '@ui';
import { ResultAsync } from 'neverthrow';
import { createSignal, For, Match, Show, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import { completeKit } from '../../../engine';
import type { BrandKit } from '../../../engine/types';
import type { ImportNote } from '../../../import/kit';
import {
  type BrandImportError,
  type FetchedResource,
  importBrandFromHtml,
  importBrandFromUrl,
  normalizeSiteUrl,
} from '../../../import/site';
import { importKitFile } from '../../actions';
import { DropZone } from '../../components/drop-zone';
import { KitCard } from '../../components/kit-card';
import { StudioSection } from '../../components/studio-page';
import { useStudioUi } from '../../context';

const CLI = 'bun apps/web/src/demo/studio/scripts/brand-from-url.ts';

/** The page's own fetch: in the demo it answers other hosts with a stub, never the network. */
export async function browserFetch(url: string): Promise<FetchedResource> {
  const response = await fetch(url, { redirect: 'follow' });
  return {
    url: response.url || url,
    ok: response.ok,
    status: response.status,
    contentType: response.headers.get('content-type') ?? '',
    text: () => response.text(),
    bytes: async () => new Uint8Array(await response.arrayBuffer()),
  };
}

function slotName(slot: 'heading' | 'body' | 'mono'): string {
  if (slot === 'heading') return t('brandingStudio.slotHeading');
  if (slot === 'body') return t('brandingStudio.slotBody');
  return t('brandingStudio.slotMono');
}

function primarySourceName(
  source: Extract<ImportNote, { kind: 'primaryFrom' }>['source']
): string {
  const names = {
    logo: () => t('brandingStudio.primarySourceLogo'),
    'theme-color': () => t('brandingStudio.primarySourceThemeColor'),
    css: () => t('brandingStudio.primarySourceCss'),
    neutral: () => t('brandingStudio.primarySourceNeutral'),
  } as const;
  return names[source]();
}

/** One importer decision, in words. */
export function noteText(note: ImportNote): string {
  return match(note)
    .with({ kind: 'fontSubstituted' }, (font) =>
      t('brandingStudio.noteFontSubstituted', {
        slot: slotName(font.slot),
        found: font.found,
        used: font.used,
      })
    )
    .with({ kind: 'fontSystem' }, (font) =>
      t('brandingStudio.noteFontSystem', {
        slot: slotName(font.slot),
        used: font.used,
      })
    )
    .with({ kind: 'fontDefault' }, (font) =>
      t('brandingStudio.noteFontDefault', {
        slot: slotName(font.slot),
        used: font.used,
      })
    )
    .with({ kind: 'logoText' }, (logo) =>
      t('brandingStudio.noteLogoText', { text: logo.text })
    )
    .with({ kind: 'logoFound' }, (logo) =>
      t('brandingStudio.noteLogoFound', { slot: logo.slot, from: logo.from })
    )
    .with({ kind: 'primaryFrom' }, (primary) =>
      t('brandingStudio.notePrimaryFrom', {
        source: primarySourceName(primary.source),
      })
    )
    .with({ kind: 'assetFailed' }, (asset) =>
      t('brandingStudio.noteAssetFailed', { url: asset.url })
    )
    .with({ kind: 'stylesheetFailed' }, (sheet) =>
      t('brandingStudio.noteStylesheetFailed', { url: sheet.url })
    )
    .exhaustive();
}

/** Why the website could not be read, in words. */
export function importErrorText(error: BrandImportError): string {
  if (error.kind === 'invalidUrl') {
    return t('brandingStudio.importErrorInvalidUrl', { url: error.url });
  }
  if (error.kind === 'notHtml') {
    return t('brandingStudio.importErrorNotHtml', {
      url: error.url,
      type: error.contentType,
    });
  }
  return t('brandingStudio.importErrorFetch', { url: error.url });
}

type ImportState =
  | { step: 'idle' }
  | { step: 'running' }
  | { step: 'offline'; url: string; reason: string }
  | { step: 'result'; kit: BrandKit; notes: ImportNote[]; site: string };

/**
 * Website → brand kit. The browser tries the site first; in the offline
 * demo that fails by design, and the person runs the bundled CLI and drops
 * its JSON here, or pastes the page source.
 */
export function WebsiteImport() {
  const ui = useStudioUi();
  const [url, setUrl] = createSignal('');
  const [html, setHtml] = createSignal('');
  const [baseUrl, setBaseUrl] = createSignal('');
  const [state, setState] = createSignal<ImportState>({ step: 'idle' });

  const command = () => {
    const site = normalizeSiteUrl(url()) ?? 'https://example.com';
    return `${CLI} ${site} --out kit.json`;
  };

  const runUrl = async () => {
    const site = normalizeSiteUrl(url());
    if (!site) {
      toast.failure(t('brandingStudio.importErrorInvalidUrl', { url: url() }));
      return;
    }
    setState({ step: 'running' });
    const result = await importBrandFromUrl(site, browserFetch);
    if (result.isErr()) {
      setState({
        step: 'offline',
        url: site,
        reason: importErrorText(result.error),
      });
      return;
    }
    setState({
      step: 'result',
      kit: completeKit(result.value.kit),
      notes: result.value.notes,
      site,
    });
  };

  const runHtml = async () => {
    if (!html().trim()) {
      toast.failure(t('brandingStudio.importErrorEmpty'));
      return;
    }
    setState({ step: 'running' });
    const base = normalizeSiteUrl(baseUrl()) ?? normalizeSiteUrl(url());
    const result = await ResultAsync.fromPromise(
      importBrandFromHtml(html(), { baseUrl: base }),
      () => undefined
    );
    if (result.isErr()) {
      setState({ step: 'idle' });
      toast.failure(t('brandingStudio.uploadFailed'));
      return;
    }
    setState({
      step: 'result',
      kit: completeKit(result.value.kit),
      notes: result.value.notes,
      site: base ?? result.value.kit.name,
    });
  };

  const useKit = (kit: BrandKit) => {
    const added = ui.studio.add(kit);
    ui.studio.activate(added.id);
    setState({ step: 'idle' });
    toast.success(t('brandingStudio.importAdded', { name: added.name }));
  };

  return (
    <div class="flex flex-col gap-6">
      <StudioSection title={t('brandingStudio.logoTabImport')}>
        <form
          noValidate
          class="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            fireAndForget(runUrl(), 'branding-import-url');
          }}
        >
          <Input
            class="min-w-56 flex-1"
            type="text"
            inputMode="url"
            autocomplete="url"
            aria-label={t('brandingStudio.importUrl')}
            placeholder={t('brandingStudio.importUrlPlaceholder')}
            value={url()}
            onInput={(event) => setUrl(event.currentTarget.value)}
          />
          <Button
            type="submit"
            size="md"
            variant="primary"
            disabled={state().step === 'running'}
          >
            <GlobeIcon class="size-4" />
            {t('brandingStudio.importRun')}
          </Button>
        </form>

        <Switch>
          <Match when={state().step === 'running'}>
            <p
              class="flex items-center gap-2 text-sm text-ink-muted"
              aria-live="polite"
            >
              <Spinner size="sm" decorative />
              {t('brandingStudio.importRunning')}
            </p>
          </Match>
          <Match
            when={(() => {
              const current = state();
              return current.step === 'offline' ? current : undefined;
            })()}
          >
            {(offline) => (
              <div
                role="status"
                class="flex flex-col gap-1 rounded-xl border border-edge-muted bg-inset p-4 text-sm"
              >
                <p class="text-ink">
                  {t('brandingStudio.importOffline', {
                    host: new URL(offline().url).host,
                  })}
                </p>
                <p class="text-xs text-ink-muted">{offline().reason}</p>
              </div>
            )}
          </Match>
          <Match
            when={(() => {
              const current = state();
              return current.step === 'result' ? current : undefined;
            })()}
          >
            {(result) => (
              <div class="flex flex-col gap-3 rounded-xl border border-accent bg-panel p-4">
                <h3 class="text-sm font-medium text-ink">
                  {t('brandingStudio.importResult', { site: result().site })}
                </h3>
                <div class="max-w-sm">
                  <KitCard
                    kit={result().kit}
                    active={false}
                    onApply={() => useKit(result().kit)}
                  />
                </div>
                <Show when={result().notes.length > 0}>
                  <div class="flex flex-col gap-1">
                    <h4 class="text-xs font-medium text-ink-muted">
                      {t('brandingStudio.importNotes')}
                    </h4>
                    <ul class="list-disc pl-5 text-sm text-ink-muted">
                      <For each={result().notes}>
                        {(note) => <li>{noteText(note)}</li>}
                      </For>
                    </ul>
                  </div>
                </Show>
                <div class="flex gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => useKit(result().kit)}
                  >
                    {t('brandingStudio.importApply')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setState({ step: 'idle' })}
                  >
                    {t('brandingStudio.importDiscard')}
                  </Button>
                </div>
              </div>
            )}
          </Match>
        </Switch>
      </StudioSection>

      <StudioSection
        title={t('brandingStudio.importCliTitle')}
        description={t('brandingStudio.importCliHint')}
      >
        <div class="flex items-center gap-2 rounded-xl border border-edge-muted bg-inset p-3">
          <code class="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-xs text-ink">
            {command()}
          </code>
          <CopyButton
            variant="ghost"
            size="icon-sm"
            aria-label={t('brandingStudio.copyCommand')}
            tooltip={t('brandingStudio.copyCommand')}
            icon={<CopyIcon class="size-4" />}
            onClick={() => navigator.clipboard.writeText(command())}
          />
        </div>
        <DropZone
          label={t('brandingStudio.importDropTitle')}
          title={t('brandingStudio.importDropTitle')}
          hint={t('brandingStudio.importDropHint')}
          accept="application/json,.json"
          onFile={(file) =>
            fireAndForget(importKitFile(ui, file), 'branding-import-cli')
          }
        />
      </StudioSection>

      <StudioSection
        title={t('brandingStudio.importPasteTitle')}
        description={t('brandingStudio.importPasteHint')}
      >
        <TextField
          value={html()}
          onChange={setHtml}
          class="flex flex-col gap-1.5"
        >
          <TextField.Label class="text-sm text-ink">
            {t('brandingStudio.importPasteLabel')}
          </TextField.Label>
          <TextField.TextArea rows={6} class="font-mono text-xs" />
        </TextField>
        <div class="flex flex-wrap items-end gap-2">
          <TextField
            value={baseUrl()}
            onChange={setBaseUrl}
            class="flex min-w-56 flex-1 flex-col gap-1.5"
          >
            <TextField.Label class="text-sm text-ink">
              {t('brandingStudio.importBaseUrl')}
            </TextField.Label>
            <TextField.Input placeholder="https://example.com" />
          </TextField>
          <Button
            size="md"
            variant="secondary"
            disabled={state().step === 'running'}
            onClick={() => fireAndForget(runHtml(), 'branding-import-html')}
          >
            {t('brandingStudio.importReadSource')}
          </Button>
        </div>
      </StudioSection>
    </div>
  );
}
