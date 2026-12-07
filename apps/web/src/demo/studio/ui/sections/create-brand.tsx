import { SettingsSelect } from '@app/features/settings/components/settings-select';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import MagicWandIcon from '@icon/system/regular/magic-wand.svg';
import WarningIcon from '@icon/system/regular/warning.svg';
import WrenchIcon from '@icon/system/regular/wrench.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Badge, Button, Spinner, TextField } from '@ui';
import { ResultAsync } from 'neverthrow';
import { createSignal, For, type JSX, Match, Show, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import { formatRatio, sanitizeSvg } from '../../engine';
import type { BrandLogo, ColorHex } from '../../engine/types';
import { BUNDLED_FONTS, type BundledFontId, getBundledFont } from '../../fonts';
import {
  type BrandCheck,
  type BrandColorInput,
  type BrandFix,
  type BrandLogoInput,
  type CheckStatus,
  type CreatedBrand,
  createBrandKit,
} from '../../import/create';
import { normalizeSiteUrl } from '../../import/site';
import { ColorPopover } from '../components/color-popover';
import { DropZone } from '../components/drop-zone';
import { KitCard } from '../components/kit-card';
import { LogoFile } from '../components/kit-logo';
import { StudioSection } from '../components/studio-page';
import { useStudioUi } from '../context';
import {
  decodeImage,
  extractPalette,
  silhouette,
  squareIcon,
} from '../core/raster';
import { colorRoleLabel, modeLabel, tokenLabel } from '../labels';
import { browserFetch, importErrorText, noteText } from './logo/website-import';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const RASTER_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const AUTO_FONT = 'auto';
const COLOR_INPUTS: readonly BrandColorInput[] = [
  'primary',
  'secondary',
  'accent',
];
const FALLBACK_COLOR: ColorHex = '#2f5bd3';

type LogoUpload = { name: string; input: BrandLogoInput; palette: ColorHex[] };

type CreateState =
  | { step: 'form' }
  | { step: 'running' }
  | { step: 'result'; created: CreatedBrand };

function readAsDataUrl(file: File): Promise<string | undefined> {
  const reader = new FileReader();
  return new Promise((resolve) => {
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

/**
 * Reads a logo file for the kit: SVG sanitized (the engine recolours it for
 * dark mode itself), a raster with its colours, white and black
 * silhouettes (the kit uses one only when the logo cannot be seen on that
 * surface) and a square icon, which need the canvas.
 */
async function readLogo(
  file: File
): Promise<LogoUpload | 'unsupported' | 'failed'> {
  const isSvg =
    file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
  if (!isSvg && !RASTER_TYPES.includes(file.type)) return 'unsupported';

  if (isSvg) {
    const text = await ResultAsync.fromPromise(file.text(), () => undefined);
    const svg = text.isOk() ? sanitizeSvg(text.value) : null;
    if (!svg) return 'failed';
    const image = await decodeImage(
      `data:image/svg+xml,${encodeURIComponent(svg)}`
    );
    return {
      name: file.name,
      input: { logo: { svg } },
      palette: image.isOk() ? extractPalette(image.value) : [],
    };
  }

  const dataUrl = await readAsDataUrl(file);
  if (!dataUrl) return 'failed';
  const image = await decodeImage(dataUrl);
  if (image.isErr()) return 'failed';
  const width = image.value.naturalWidth;
  const height = image.value.naturalHeight;
  const palette = extractPalette(image.value);
  const logo: BrandLogo = { dataUrl, width, height };
  return {
    name: file.name,
    palette,
    input: {
      logo,
      colors: palette,
      aspect: height > 0 ? width / height : undefined,
      white: {
        dataUrl: silhouette(image.value, 'white'),
        width,
        height,
      },
      dark: {
        dataUrl: silhouette(image.value, 'black'),
        width,
        height,
      },
      icon: {
        dataUrl: squareIcon(image.value, 512, { padding: 0.08 }),
        width: 512,
        height: 512,
      },
    },
  };
}

function uploadError(result: 'unsupported' | 'failed'): string {
  return result === 'unsupported'
    ? t('brandingStudio.uploadUnsupported')
    : t('brandingStudio.uploadFailed');
}

function checkText(entry: BrandCheck): string {
  return match(entry)
    .with({ id: 'logo', status: 'warn' }, (logo) =>
      t('brandingStudio.createCheckLogoWeak', {
        ratio: formatRatio(logo.ratio),
      })
    )
    .with({ id: 'logo', file: false }, () =>
      t('brandingStudio.createCheckLogoText')
    )
    .with({ id: 'logo' }, (logo) =>
      t('brandingStudio.createCheckLogo', { ratio: formatRatio(logo.ratio) })
    )
    .with({ id: 'primary', source: 'default' }, () =>
      t('brandingStudio.createCheckPrimaryMissing')
    )
    .with({ id: 'primary', status: 'warn' }, (primary) =>
      t('brandingStudio.createCheckPrimaryMoved', { color: primary.color })
    )
    .with({ id: 'primary' }, (primary) =>
      t('brandingStudio.createCheckPrimary', { color: primary.color })
    )
    .with({ id: 'font', source: 'default' }, (font) =>
      t('brandingStudio.createCheckFontMissing', { family: font.family })
    )
    .with({ id: 'font', source: 'substitute' }, (font) =>
      t('brandingStudio.createCheckFontSubstitute', { family: font.family })
    )
    .with({ id: 'font' }, (font) =>
      t('brandingStudio.createCheckFont', { family: font.family })
    )
    .with({ id: 'contrastText', status: 'warn' }, (contrast) =>
      t('brandingStudio.createCheckTextFailing', { count: contrast.failing })
    )
    .with({ id: 'contrastText' }, (contrast) =>
      t('brandingStudio.createCheckText', {
        ratio: formatRatio(contrast.ratio),
      })
    )
    .with({ id: 'contrastUi', status: 'warn' }, (contrast) =>
      t('brandingStudio.createCheckUiFailing', { count: contrast.failing })
    )
    .with({ id: 'contrastUi' }, (contrast) =>
      t('brandingStudio.createCheckUi', { ratio: formatRatio(contrast.ratio) })
    )
    .exhaustive();
}

function checkTitle(id: BrandCheck['id']): string {
  return match(id)
    .with('logo', () => t('brandingStudio.createCheckLogoTitle'))
    .with('primary', () => t('brandingStudio.createCheckPrimaryTitle'))
    .with('font', () => t('brandingStudio.createCheckFontTitle'))
    .with('contrastText', () => t('brandingStudio.createCheckTextTitle'))
    .with('contrastUi', () => t('brandingStudio.createCheckUiTitle'))
    .exhaustive();
}

function fixText(fix: BrandFix): string {
  return match(fix)
    .with({ kind: 'invertedLogo' }, () => t('brandingStudio.createFixInverted'))
    .with({ kind: 'darkLogo' }, () => t('brandingStudio.createFixDarkLogo'))
    .with({ kind: 'primaryButton' }, () =>
      t('brandingStudio.createFixPrimaryButton')
    )
    .with({ kind: 'wordmarkFont' }, (wordmark) =>
      t('brandingStudio.createFixWordmarkFont', { family: wordmark.family })
    )
    .with({ kind: 'contrast' }, (contrast) =>
      t('brandingStudio.createFixContrast', {
        mode: modeLabel(contrast.mode),
        token: tokenLabel(contrast.token),
        from: contrast.from,
        to: contrast.to,
        before: formatRatio(contrast.before),
        after: formatRatio(contrast.after),
        target: formatRatio(contrast.target),
      })
    )
    .exhaustive();
}

function StatusBadge(props: { status: CheckStatus }) {
  return (
    <Switch>
      <Match when={props.status === 'pass'}>
        <Badge size="xs" variant="success">
          <CheckCircleIcon />
          {t('brandingStudio.createStatusPass')}
        </Badge>
      </Match>
      <Match when={props.status === 'fixed'}>
        <Badge size="xs" variant="accent">
          <WrenchIcon />
          {t('brandingStudio.createStatusFixed')}
        </Badge>
      </Match>
      <Match when={props.status === 'warn'}>
        <Badge size="xs" variant="outline" class="text-warning">
          <WarningIcon />
          {t('brandingStudio.createStatusWarn')}
        </Badge>
      </Match>
    </Switch>
  );
}

function Field(props: { label: string; hint?: string; children: JSX.Element }) {
  return (
    <div class="flex min-w-0 flex-col gap-1.5">
      <span class="text-sm text-ink">{props.label}</span>
      {props.children}
      <Show when={props.hint}>
        <span class="text-xs text-ink-muted">{props.hint}</span>
      </Show>
    </div>
  );
}

/** The created kit, what the checks found and changed, and Apply / Discard. */
function CreateResult(props: {
  created: CreatedBrand;
  onApply: () => void;
  onDiscard: () => void;
}) {
  const report = () => props.created.report;
  return (
    <div
      class="flex flex-col gap-4 rounded-xl border border-accent bg-panel p-4"
      data-create-brand-result
    >
      <h3 class="text-sm font-medium text-ink">
        {t('brandingStudio.createResult', { name: props.created.kit.name })}
      </h3>
      <Show when={report().websiteError}>
        {(error) => (
          <p role="status" class="text-sm text-ink-muted">
            {t('brandingStudio.createWebsiteOffline')}{' '}
            {importErrorText(error())}
          </p>
        )}
      </Show>
      <div class="grid gap-4 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        <KitCard
          kit={props.created.kit}
          active={false}
          onApply={props.onApply}
        />
        <div class="flex min-w-0 flex-col gap-3">
          <h4 class="text-xs font-medium text-ink-muted">
            {t('brandingStudio.createChecks')}
          </h4>
          <ul class="flex flex-col gap-2">
            <For each={report().checks}>
              {(entry) => (
                <li class="flex flex-col gap-0.5" data-brand-check={entry.id}>
                  <span class="flex flex-wrap items-center gap-2 text-sm text-ink">
                    {checkTitle(entry.id)}
                    <StatusBadge status={entry.status} />
                  </span>
                  <span class="text-xs text-ink-muted">{checkText(entry)}</span>
                </li>
              )}
            </For>
          </ul>
        </div>
      </div>
      <Show when={report().fixes.length > 0}>
        <div class="flex flex-col gap-1">
          <h4 class="text-xs font-medium text-ink-muted">
            {t('brandingStudio.createFixes')}
          </h4>
          <ul class="list-disc pl-5 text-sm text-ink-muted" data-brand-fixes>
            <For each={report().fixes}>{(fix) => <li>{fixText(fix)}</li>}</For>
          </ul>
        </div>
      </Show>
      <Show when={props.created.notes.length > 0}>
        <div class="flex flex-col gap-1">
          <h4 class="text-xs font-medium text-ink-muted">
            {t('brandingStudio.importNotes')}
          </h4>
          <ul class="list-disc pl-5 text-sm text-ink-muted">
            <For each={props.created.notes}>
              {(note) => <li>{noteText(note)}</li>}
            </For>
          </ul>
        </div>
      </Show>
      <div class="flex gap-2">
        <Button size="sm" variant="primary" onClick={props.onApply}>
          {t('brandingStudio.importApply')}
        </Button>
        <Button size="sm" variant="ghost" onClick={props.onDiscard}>
          {t('brandingStudio.importDiscard')}
        </Button>
      </div>
    </div>
  );
}

/**
 * Create brand: a complete kit from a website (or its pasted source), a logo
 * file, brand colours and a font, checked so the brand is recognised at a
 * glance (logo top left, brand colour on primary, brand font) and readable
 * (text 4.5:1, UI 3:1), with every automatic fix listed.
 */
export function CreateBrand(props: { onClose: () => void }) {
  const ui = useStudioUi();
  const [name, setName] = createSignal('');
  const [url, setUrl] = createSignal('');
  const [html, setHtml] = createSignal('');
  const [logo, setLogo] = createSignal<LogoUpload>();
  const [colors, setColors] = createSignal<
    Partial<Record<BrandColorInput, ColorHex>>
  >({});
  const [font, setFont] = createSignal<string>(AUTO_FONT);
  const [state, setState] = createSignal<CreateState>({ step: 'form' });

  const fontOptions = () => [
    { id: AUTO_FONT, name: t('brandingStudio.createFontAuto') },
    ...BUNDLED_FONTS.filter((entry) => entry.roles.includes('heading')).map(
      (entry) => ({ id: entry.id, name: entry.family })
    ),
  ];

  const takeLogo = async (file: File) => {
    if (file.size > MAX_LOGO_BYTES) {
      toast.failure(t('brandingStudio.uploadTooLarge'));
      return;
    }
    const result = await readLogo(file);
    if (result === 'unsupported' || result === 'failed') {
      toast.failure(uploadError(result));
      return;
    }
    setLogo(result);
  };

  const setColor = (role: BrandColorInput, value: ColorHex | undefined) =>
    setColors((current) => {
      const next = { ...current };
      if (value) next[role] = value;
      else delete next[role];
      return next;
    });

  const run = async () => {
    const site = url().trim();
    if (site && !normalizeSiteUrl(site)) {
      toast.failure(t('brandingStudio.importErrorInvalidUrl', { url: site }));
      return;
    }
    setState({ step: 'running' });
    const chosenFont = getBundledFont(font())?.id as BundledFontId | undefined;
    const created = await ResultAsync.fromPromise(
      createBrandKit({
        name: name().trim() || undefined,
        url: site || undefined,
        html: html().trim() || undefined,
        // Pasted source is read as it is; only a bare address is fetched,
        // which in the offline demo fails by design and is reported.
        fetcher: html().trim() ? undefined : browserFetch,
        logo: logo()?.input,
        colors: colors(),
        font: chosenFont,
      }),
      () => undefined
    );
    if (created.isErr()) {
      setState({ step: 'form' });
      toast.failure(t('brandingStudio.createBrandFailed'));
      return;
    }
    setState({ step: 'result', created: created.value });
  };

  const apply = (created: CreatedBrand) => {
    const added = ui.studio.add(created.kit);
    ui.studio.activate(added.id);
    toast.success(t('brandingStudio.importAdded', { name: added.name }));
    props.onClose();
  };

  return (
    <StudioSection
      title={t('brandingStudio.createTitle')}
      description={t('brandingStudio.createHint')}
      actions={
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t('brandingStudio.createClose')}
          tooltip={t('brandingStudio.createClose')}
          onClick={props.onClose}
        >
          <XIcon class="size-4" />
        </Button>
      }
    >
      <div class="flex flex-col gap-4" data-create-brand>
        <Switch>
          <Match
            when={(() => {
              const current = state();
              return current.step === 'result' ? current.created : undefined;
            })()}
          >
            {(created) => (
              <CreateResult
                created={created()}
                onApply={() => apply(created())}
                onDiscard={() => setState({ step: 'form' })}
              />
            )}
          </Match>
          <Match when={true}>
            <div class="grid gap-4 md:grid-cols-2">
              <TextField
                value={name()}
                onChange={setName}
                class="flex min-w-0 flex-col gap-1.5"
              >
                <TextField.Label class="text-sm text-ink">
                  {t('brandingStudio.createName')}
                </TextField.Label>
                <TextField.Input
                  placeholder={t('brandingStudio.createNamePlaceholder')}
                />
              </TextField>
              <TextField
                value={url()}
                onChange={setUrl}
                class="flex min-w-0 flex-col gap-1.5"
              >
                <TextField.Label class="text-sm text-ink">
                  {t('brandingStudio.createWebsite')}
                </TextField.Label>
                <TextField.Input
                  inputMode="url"
                  placeholder={t('brandingStudio.importUrlPlaceholder')}
                />
              </TextField>
            </div>

            <TextField
              value={html()}
              onChange={setHtml}
              class="flex flex-col gap-1.5"
            >
              <TextField.Label class="text-sm text-ink">
                {t('brandingStudio.createSource')}
              </TextField.Label>
              <TextField.TextArea rows={3} class="font-mono text-xs" />
              <TextField.Description class="text-xs text-ink-muted">
                {t('brandingStudio.createSourceHint')}
              </TextField.Description>
            </TextField>

            <Field label={t('brandingStudio.createLogo')}>
              <Show
                when={logo()}
                fallback={
                  <DropZone
                    label={t('brandingStudio.createLogo')}
                    title={t('brandingStudio.uploadDrop')}
                    hint={t('brandingStudio.uploadHint')}
                    accept=".svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp"
                    onFile={(file) =>
                      fireAndForget(takeLogo(file), 'branding-create-logo')
                    }
                  />
                }
              >
                {(current) => (
                  <div class="flex items-center gap-3 rounded-xl border border-edge-muted p-3">
                    <div class="flex h-12 w-32 items-center justify-center rounded-lg bg-[#ffffff] p-2">
                      <LogoFile
                        logo={current().input.logo}
                        label={current().name}
                        class="max-h-full max-w-full"
                      />
                    </div>
                    <span class="min-w-0 flex-1 truncate text-sm text-ink">
                      {current().name}
                    </span>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t('brandingStudio.createLogoRemove')}
                      tooltip={t('brandingStudio.createLogoRemove')}
                      onClick={() => setLogo(undefined)}
                    >
                      <XIcon class="size-4" />
                    </Button>
                  </div>
                )}
              </Show>
            </Field>

            <Field
              label={t('brandingStudio.createColors')}
              hint={t('brandingStudio.createColorsHint')}
            >
              <div class="flex flex-wrap items-center gap-2">
                <For each={COLOR_INPUTS}>
                  {(role) => (
                    <Show
                      when={colors()[role]}
                      fallback={
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setColor(
                              role,
                              logo()?.palette[0] ??
                                ui.kit().colors.primary ??
                                FALLBACK_COLOR
                            )
                          }
                        >
                          {t('brandingStudio.createColorAdd', {
                            role: colorRoleLabel(role),
                          })}
                        </Button>
                      }
                    >
                      {(value) => (
                        <span class="flex items-center gap-1">
                          <ColorPopover
                            value={value()}
                            label={t('brandingStudio.editColor', {
                              role: colorRoleLabel(role),
                            })}
                            showValue
                            swatches={logo()?.palette ?? []}
                            onChange={(next) => setColor(role, next)}
                          />
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={t('brandingStudio.createColorRemove', {
                              role: colorRoleLabel(role),
                            })}
                            tooltip={t('brandingStudio.createColorRemove', {
                              role: colorRoleLabel(role),
                            })}
                            onClick={() => setColor(role, undefined)}
                          >
                            <XIcon class="size-4" />
                          </Button>
                        </span>
                      )}
                    </Show>
                  )}
                </For>
              </div>
            </Field>

            <Field label={t('brandingStudio.createFont')}>
              <SettingsSelect
                label={t('brandingStudio.createFont')}
                options={fontOptions()}
                value={font()}
                onChange={(option) => {
                  if (option !== font()) setFont(option);
                }}
                class="w-full max-w-72"
              />
            </Field>

            <div class="flex flex-wrap items-center gap-3">
              <Button
                size="md"
                variant="primary"
                disabled={state().step === 'running'}
                onClick={() => fireAndForget(run(), 'branding-create')}
              >
                <MagicWandIcon class="size-4" />
                {t('brandingStudio.createRun')}
              </Button>
              <Show when={state().step === 'running'}>
                <span
                  class="flex items-center gap-2 text-sm text-ink-muted"
                  aria-live="polite"
                >
                  <Spinner size="sm" decorative />
                  {t('brandingStudio.createRunning')}
                </span>
              </Show>
            </div>
          </Match>
        </Switch>
      </div>
    </StudioSection>
  );
}
