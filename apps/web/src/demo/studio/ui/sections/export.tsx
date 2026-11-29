import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import { downloadFile } from '@filesystem/download';
import CopyIcon from '@icon/system/regular/copy.svg';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import PrinterIcon from '@icon/system/regular/printer.svg';
import { Button, CopyButton, Spinner } from '@ui';
import { ResultAsync } from 'neverthrow';
import { createMemo, createSignal, For, Show } from 'solid-js';
import {
  appIconSvg,
  brandJson,
  buildBrandKitZip,
  cssVariables,
  designTokens,
  forkBranding,
  type RenderedIcons,
  renderSvgToPng,
  tailwindPreset,
  tailwindTheme,
} from '../../engine';
import type { BrandKit } from '../../engine/types';
import { findBundledFont, getBundledFont } from '../../fonts';
import {
  bundledFontFaceCss,
  bundledFontFileUrl,
  loadBundledFontLicense,
} from '../../fonts/font-faces';
import type { BundledFont } from '../../fonts/types';
import { bytesBlob, slugOf } from '../actions';
import { StudioPage, StudioSection } from '../components/studio-page';
import { useStudioUi } from '../context';
import { brandGuideHtml, printHtml } from '../core/guide-html';
import { brandGuide } from '../core/templates';
import { sectionById } from '../section-list';

const ICON_SIZES = [16, 32, 48, 192, 512] as const;

async function renderIcons(kit: BrandKit): Promise<RenderedIcons> {
  const svg = appIconSvg(kit);
  const icons: RenderedIcons = {};
  for (const size of ICON_SIZES) {
    const png = await ResultAsync.fromPromise(
      renderSvgToPng(svg, size),
      () => undefined
    );
    if (png.isOk()) icons[size] = png.value;
  }
  return icons;
}

/** The kit's bundled font families that ship their own files. */
function kitFonts(kit: BrandKit): BundledFont[] {
  const fonts = [
    kit.typography.heading,
    kit.typography.body,
    kit.typography.mono,
  ]
    .map(
      (ref) =>
        getBundledFont(ref.fileIds?.[0] ?? '') ?? findBundledFont(ref.family)
    )
    .filter((font): font is BundledFont => font?.provider === 'studio');
  return [...new Map(fonts.map((font) => [font.id, font])).values()];
}

async function fontFiles(
  kit: BrandKit
): Promise<Record<string, Uint8Array | string>> {
  const files: Record<string, Uint8Array | string> = {};
  for (const font of kitFonts(kit)) {
    for (const file of font.files) {
      const url = bundledFontFileUrl(font, file.file);
      if (!url) continue;
      const bytes = await ResultAsync.fromPromise(
        (async () => new Uint8Array(await (await fetch(url)).arrayBuffer()))(),
        () => undefined
      );
      if (bytes.isOk()) files[`fonts/${font.id}/${file.file}`] = bytes.value;
    }
    const license = await loadBundledFontLicense(font);
    if (license) files[`fonts/${font.id}/${font.license.file}`] = license;
  }
  return files;
}

/** `@font-face` rules for the guide inside the ZIP: the font files sit beside it. */
function zipFontCss(kit: BrandKit): string {
  return kitFonts(kit)
    .flatMap((font) =>
      font.files.map(
        (file) =>
          `@font-face{font-family:"${font.cssFamily}";font-style:${file.style};font-weight:${file.weight};src:url("../fonts/${font.id}/${file.file}") format("woff2");unicode-range:${file.unicodeRange};}`
      )
    )
    .join('\n');
}

type SingleFile = {
  label: () => string;
  file: (kit: BrandKit) => string;
  content: (kit: BrandKit) => string;
  type: string;
};

const SINGLE_FILES: readonly SingleFile[] = [
  {
    label: () => t('brandingStudio.exportBrandJson'),
    file: (kit) => `${slugOf(kit.name)}.brand.json`,
    content: brandJson,
    type: 'application/json',
  },
  {
    label: () => t('brandingStudio.exportCss'),
    file: () => 'variables.css',
    content: cssVariables,
    type: 'text/css',
  },
  {
    label: () => t('brandingStudio.exportTailwind'),
    file: () => 'tailwind.preset.js',
    content: tailwindPreset,
    type: 'text/javascript',
  },
  {
    label: () => t('brandingStudio.exportTailwindTheme'),
    file: () => 'tailwind.theme.css',
    content: tailwindTheme,
    type: 'text/css',
  },
  {
    label: () => t('brandingStudio.exportTokens'),
    file: () => 'tokens.json',
    content: (kit) => `${JSON.stringify(designTokens(kit), null, 2)}\n`,
    type: 'application/json',
  },
];

/** The brand kit ZIP, single files, the printable guide and the fork's .env lines. */
export function ExportSection() {
  const ui = useStudioUi();
  const section = sectionById('export');
  const [packing, setPacking] = createSignal(false);
  const env = createMemo(() => forkBranding(ui.kit()).env);

  const downloadZip = async () => {
    const kit = ui.kit();
    setPacking(true);
    const icons = await renderIcons(kit);
    const fonts = await fontFiles(kit);
    const guide = brandGuide(kit);
    const zip = await ResultAsync.fromPromise(
      buildBrandKitZip(kit, {
        icons,
        extraFiles: {
          ...fonts,
          'guide/brand-guide.html': brandGuideHtml(kit, zipFontCss(kit)),
          'guide/brand-guide.md': `# ${guide.title}\n\n${guide.markdown}\n`,
        },
      }),
      () => undefined
    );
    setPacking(false);
    if (zip.isErr()) {
      toast.failure(t('brandingStudio.zipFailed'));
      return;
    }
    const file = `${slugOf(kit.name)}-brand-kit.zip`;
    await downloadFile(bytesBlob(zip.value, 'application/zip'), file);
    toast.success(t('brandingStudio.zipReady', { file }));
  };

  const printGuide = () => {
    const kit = ui.kit();
    const css = kitFonts(kit).map(bundledFontFaceCss).join('\n');
    printHtml(brandGuideHtml(kit, css));
  };

  return (
    <StudioPage title={section.label} description={section.description}>
      <StudioSection
        title={t('brandingStudio.exportZip')}
        description={t('brandingStudio.exportZipHint')}
        actions={
          <Button
            size="sm"
            variant="primary"
            disabled={packing()}
            onClick={() => fireAndForget(downloadZip(), 'branding-zip')}
          >
            <Show when={packing()} fallback={<DownloadIcon class="size-4" />}>
              <Spinner size="sm" decorative />
            </Show>
            {packing()
              ? t('brandingStudio.buildingZip')
              : t('brandingStudio.downloadZip')}
          </Button>
        }
      />

      <StudioSection
        title={t('brandingStudio.exportGuide')}
        actions={
          <Button size="sm" variant="secondary" onClick={printGuide}>
            <PrinterIcon class="size-4" />
            {t('brandingStudio.printGuide')}
          </Button>
        }
      />

      <StudioSection title={t('brandingStudio.exportFiles')}>
        <ul class="flex flex-col divide-y divide-edge-muted rounded-xl border border-edge-muted bg-panel">
          <For each={SINGLE_FILES}>
            {(single) => (
              <li class="flex items-center justify-between gap-3 px-4 py-2">
                <span class="flex min-w-0 flex-col">
                  <span class="text-sm text-ink">{single.label()}</span>
                  <span class="truncate font-mono text-xs text-ink-muted">
                    {single.file(ui.kit())}
                  </span>
                </span>
                <Button
                  size="xs"
                  variant="secondary"
                  aria-label={t('brandingStudio.download', {
                    file: single.file(ui.kit()),
                  })}
                  onClick={() =>
                    fireAndForget(
                      downloadFile(
                        new Blob([single.content(ui.kit())], {
                          type: single.type,
                        }),
                        single.file(ui.kit())
                      ),
                      'branding-export-file'
                    )
                  }
                >
                  {t('brandingStudio.downloadShort')}
                </Button>
              </li>
            )}
          </For>
        </ul>
      </StudioSection>

      <StudioSection
        title={t('brandingStudio.exportEnv')}
        description={t('brandingStudio.exportEnvHint')}
        actions={
          <CopyButton
            variant="secondary"
            size="sm"
            aria-label={t('brandingStudio.copyEnv')}
            icon={<CopyIcon class="size-4" />}
            onClick={() => navigator.clipboard.writeText(env())}
          >
            {t('brandingStudio.copyEnv')}
          </CopyButton>
        }
      >
        <pre class="whitespace-pre-wrap wrap-anywhere rounded-xl border border-edge-muted bg-inset p-3 font-mono text-xs text-ink">
          {env()}
        </pre>
      </StudioSection>
    </StudioPage>
  );
}
