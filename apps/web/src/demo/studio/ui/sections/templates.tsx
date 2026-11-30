import { t } from '@app/lib/i18n';
import { EntityIcon } from '@core/component/EntityIcon';
import { toast } from '@core/component/Toast/Toast';
import { createMarkdownFile } from '@core/util/create';
import { fireAndForget } from '@core/util/fireAndForget';
import { downloadFile } from '@filesystem/download';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import { Button, Spinner } from '@ui';
import { ResultAsync } from 'neverthrow';
import { createSignal, For, Show } from 'solid-js';
import { bytesBlob, downloadText, slugOf } from '../actions';
import { StudioPage, StudioSection } from '../components/studio-page';
import { useStudioUi } from '../context';
import { brandedDocx, brandedXlsx } from '../core/office';
import {
  brandGuide,
  TEMPLATE_IDS,
  type TemplateDocument,
  type TemplateId,
  templateDocument,
  templateLabel,
} from '../core/templates';
import { sectionById } from '../section-list';

const DOCX_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Writes the brand guide and templates as documents, and offers branded Office files. */
export function TemplatesSection() {
  const ui = useStudioUi();
  const section = sectionById('templates');
  const [busy, setBusy] = createSignal<string>();

  /** Creates one document through the app's own create path, so Docs and Drive list it. */
  const create = async (key: string, document: TemplateDocument) => {
    setBusy(key);
    const id = await ResultAsync.fromPromise(
      createMarkdownFile({
        title: document.title,
        content: document.markdown,
        source: 'branding_studio',
      }),
      () => undefined
    );
    setBusy(undefined);
    if (id.isErr() || !id.value) {
      toast.failure(t('brandingStudio.createFailed', { name: document.title }));
      return;
    }
    ui.rememberDocument({ id: id.value, name: document.title });
    toast.success(t('brandingStudio.created', { name: document.title }));
  };

  const downloadMarkdown = async (document: TemplateDocument) => {
    await downloadText(
      `# ${document.title}\n\n${document.markdown}\n`,
      `${slugOf(document.title)}.md`,
      'text/markdown'
    );
  };

  const createAll = async () => {
    for (const id of TEMPLATE_IDS) {
      await create(id, templateDocument(ui.kit(), id));
    }
  };

  const open = (id: string) => {
    const { result } = ui.openDocument(id);
    if (result === 'unavailable')
      toast.alert(t('brandingStudio.previewUnavailable'));
  };

  const downloadDocx = async () => {
    const document = templateDocument(ui.kit(), 'letterhead');
    const bytes = await brandedDocx(ui.kit(), document);
    await downloadFile(
      bytesBlob(bytes, DOCX_TYPE),
      `${slugOf(document.title)}.docx`
    );
  };

  const downloadXlsx = async () => {
    const title = templateLabel('offer');
    const bytes = await brandedXlsx(
      ui.kit(),
      title,
      [
        t('brandingStudio.tplPosition'),
        t('brandingStudio.tplService'),
        t('brandingStudio.tplQuantity'),
        t('brandingStudio.tplPrice'),
      ],
      [
        [1, t('brandingStudio.tplItemLicence'), 120, 94_800],
        [2, t('brandingStudio.tplItemOnboarding'), 1, 12_960],
        [3, t('brandingStudio.tplItemSupport'), 1, 6_000],
        ['', t('brandingStudio.tplTotal'), '', { formula: 'SUM(D2:D4)' }],
      ]
    );
    await downloadFile(
      bytesBlob(bytes, XLSX_TYPE),
      `${slugOf(`${title}-${ui.kit().appName}`)}.xlsx`
    );
  };

  return (
    <StudioPage title={section.label} description={section.description}>
      <StudioSection
        title={t('brandingStudio.templatesBrandGuide')}
        description={t('brandingStudio.templatesBrandGuideHint')}
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('brandingStudio.downloadMarkdown', {
                name: t('brandingStudio.templatesBrandGuide'),
              })}
              onClick={() =>
                fireAndForget(
                  downloadMarkdown(brandGuide(ui.kit())),
                  'branding-guide-md'
                )
              }
            >
              <DownloadIcon class="size-4" />
              {t('brandingStudio.markdownShort')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={busy() !== undefined}
              onClick={() =>
                fireAndForget(
                  create('guide', brandGuide(ui.kit())),
                  'branding-guide'
                )
              }
            >
              <Show when={busy() === 'guide'}>
                <Spinner size="sm" decorative />
              </Show>
              {t('brandingStudio.createBrandGuide')}
            </Button>
          </>
        }
      />

      <StudioSection
        title={t('brandingStudio.templatesSet')}
        description={t('brandingStudio.templatesSetHint')}
        actions={
          <Button
            size="sm"
            variant="secondary"
            disabled={busy() !== undefined}
            onClick={() => fireAndForget(createAll(), 'branding-templates')}
          >
            {t('brandingStudio.createAllTemplates')}
          </Button>
        }
      >
        <div class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
          <For each={TEMPLATE_IDS}>
            {(id: TemplateId) => (
              <div class="flex items-center justify-between gap-2 rounded-xl border border-edge-muted bg-panel p-3">
                <span class="flex min-w-0 items-center gap-2 text-sm text-ink">
                  <EntityIcon targetType="md" size="sm" />
                  <span class="truncate">{templateLabel(id)}</span>
                </span>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  class="ml-auto"
                  aria-label={t('brandingStudio.downloadMarkdown', {
                    name: templateLabel(id),
                  })}
                  tooltip={t('brandingStudio.downloadMarkdown', {
                    name: templateLabel(id),
                  })}
                  onClick={() =>
                    fireAndForget(
                      downloadMarkdown(templateDocument(ui.kit(), id)),
                      'branding-template-md'
                    )
                  }
                >
                  <DownloadIcon class="size-3.5" />
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={busy() !== undefined}
                  aria-label={t('brandingStudio.createTemplate', {
                    template: templateLabel(id),
                  })}
                  onClick={() =>
                    fireAndForget(
                      create(id, templateDocument(ui.kit(), id)),
                      'branding-template'
                    )
                  }
                >
                  <Show
                    when={busy() === id}
                    fallback={t('brandingStudio.createShort')}
                  >
                    <Spinner size="sm" decorative />
                  </Show>
                </Button>
              </div>
            )}
          </For>
        </div>
      </StudioSection>

      <Show when={ui.createdDocuments.length > 0}>
        <StudioSection title={t('brandingStudio.createdDocuments')}>
          <ul class="flex flex-col divide-y divide-edge-muted rounded-xl border border-edge-muted bg-panel">
            <For each={ui.createdDocuments}>
              {(document) => (
                <li class="flex items-center justify-between gap-3 px-4 py-2">
                  <span class="flex min-w-0 items-center gap-2 text-sm text-ink">
                    <EntityIcon targetType="md" size="sm" />
                    <span class="truncate">{document.name}</span>
                  </span>
                  <Button
                    size="xs"
                    variant="secondary"
                    aria-label={t('brandingStudio.openDocument', {
                      name: document.name,
                    })}
                    onClick={() => open(document.id)}
                  >
                    {t('brandingStudio.sampleOpen')}
                  </Button>
                </li>
              )}
            </For>
          </ul>
        </StudioSection>
      </Show>

      <StudioSection
        title={t('brandingStudio.officeFiles')}
        description={t('brandingStudio.officeFilesHint')}
      >
        <div class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
          <div class="flex items-center justify-between gap-2 rounded-xl border border-edge-muted bg-panel p-3">
            <span class="flex min-w-0 items-center gap-2 text-sm text-ink">
              <span class="flex size-8 shrink-0">
                <EntityIcon targetType="docx" size="md" useBackground />
              </span>
              <span class="truncate">{templateLabel('letterhead')} · DOCX</span>
            </span>
            <Button
              size="xs"
              variant="secondary"
              aria-label={t('brandingStudio.downloadFile', {
                name: `${templateLabel('letterhead')} · DOCX`,
              })}
              onClick={() => fireAndForget(downloadDocx(), 'branding-docx')}
            >
              {t('brandingStudio.downloadShort')}
            </Button>
          </div>
          <div class="flex items-center justify-between gap-2 rounded-xl border border-edge-muted bg-panel p-3">
            <span class="flex min-w-0 items-center gap-2 text-sm text-ink">
              <span class="flex size-8 shrink-0">
                <EntityIcon targetType="xlsx" size="md" useBackground />
              </span>
              <span class="truncate">{templateLabel('offer')} · XLSX</span>
            </span>
            <Button
              size="xs"
              variant="secondary"
              aria-label={t('brandingStudio.downloadFile', {
                name: `${templateLabel('offer')} · XLSX`,
              })}
              onClick={() => fireAndForget(downloadXlsx(), 'branding-xlsx')}
            >
              {t('brandingStudio.downloadShort')}
            </Button>
          </div>
        </div>
      </StudioSection>
    </StudioPage>
  );
}
