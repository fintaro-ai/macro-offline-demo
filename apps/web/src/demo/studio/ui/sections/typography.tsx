import { SettingsSelect } from '@app/features/settings/components/settings-select';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import TrashIcon from '@icon/system/regular/trash.svg';
import { Button, TextField } from '@ui';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { type FontUploadError, fontFamilyValue, typeScale } from '../../engine';
import type { BrandKit, FontRef, UploadedFont } from '../../engine/types';
import {
  BUNDLED_FONTS,
  bundledFontRef,
  FONT_FALLBACKS,
  findBundledFont,
  getBundledFont,
} from '../../fonts';
import type { BundledFontRole } from '../../fonts/types';
import { DropZone } from '../components/drop-zone';
import { EditNotice } from '../components/edit-notice';
import { LabeledSlider } from '../components/labeled-slider';
import { StudioPage, StudioSection } from '../components/studio-page';
import { useStudioUi } from '../context';
import { sectionById } from '../section-list';

type FontSlot = 'heading' | 'body' | 'mono';

const SYSTEM_OPTION = 'system';
const UPLOADED_PREFIX = 'uploaded:';

const RATIOS = [
  { value: 1.067, key: 'ratioMinorSecond' },
  { value: 1.125, key: 'ratioMajorSecond' },
  { value: 1.2, key: 'ratioMinorThird' },
  { value: 1.25, key: 'ratioMajorThird' },
  { value: 1.333, key: 'ratioPerfectFourth' },
  { value: 1.618, key: 'ratioGoldenRatio' },
] as const;

function ratioLabel(key: (typeof RATIOS)[number]['key']): string {
  const labels = {
    ratioMinorSecond: () => t('brandingStudio.ratioMinorSecond'),
    ratioMajorSecond: () => t('brandingStudio.ratioMajorSecond'),
    ratioMinorThird: () => t('brandingStudio.ratioMinorThird'),
    ratioMajorThird: () => t('brandingStudio.ratioMajorThird'),
    ratioPerfectFourth: () => t('brandingStudio.ratioPerfectFourth'),
    ratioGoldenRatio: () => t('brandingStudio.ratioGoldenRatio'),
  } as const;
  return labels[key]();
}

function slotLabel(slot: FontSlot): string {
  if (slot === 'heading') return t('brandingStudio.fontHeading');
  if (slot === 'body') return t('brandingStudio.fontBody');
  return t('brandingStudio.fontMono');
}

/** Which option a kit's font reference matches in the picker. */
function optionOf(ref: FontRef): string {
  if (ref.source === 'uploaded' && ref.fileIds?.[0]) {
    return `${UPLOADED_PREFIX}${ref.fileIds[0]}`;
  }
  if (ref.source === 'system') return SYSTEM_OPTION;
  const bundled =
    getBundledFont(ref.fileIds?.[0] ?? '') ?? findBundledFont(ref.family);
  return bundled?.id ?? SYSTEM_OPTION;
}

/** The font reference an option stands for. */
function refOf(
  option: string,
  slot: FontSlot,
  uploaded: readonly UploadedFont[]
): FontRef | undefined {
  const fallback =
    slot === 'mono' ? FONT_FALLBACKS.monospace : FONT_FALLBACKS['sans-serif'];
  if (option === SYSTEM_OPTION) {
    return {
      family: slot === 'mono' ? 'ui-monospace' : 'system-ui',
      source: 'system',
      fallback,
    };
  }
  if (option.startsWith(UPLOADED_PREFIX)) {
    const font = uploaded.find(
      (candidate) => `${UPLOADED_PREFIX}${candidate.id}` === option
    );
    return font
      ? {
          family: font.family,
          source: 'uploaded',
          fileIds: [font.id],
          fallback,
        }
      : undefined;
  }
  const bundled = getBundledFont(option);
  return bundled ? bundledFontRef(bundled) : undefined;
}

function uploadErrorText(error: FontUploadError): string {
  if (error.kind === 'too-large') return t('brandingStudio.fontTooLarge');
  if (error.kind === 'unsupported-format') {
    return t('brandingStudio.fontUnsupported');
  }
  return t('brandingStudio.fontInvalid');
}

/** A font picker for one slot: bundled families for that role, uploads, the system font. */
function FontPicker(props: {
  slot: FontSlot;
  kit: BrandKit;
  disabled: boolean;
}) {
  const ui = useStudioUi();
  const role = (): BundledFontRole => props.slot;
  const options = createMemo(() => [
    ...BUNDLED_FONTS.filter((font) => font.roles.includes(role())).map(
      (font) => ({ id: font.id, name: font.family })
    ),
    ...ui.studio.fonts().map((font) => ({
      id: `${UPLOADED_PREFIX}${font.id}`,
      name: `${font.family} · ${t('brandingStudio.fontUploaded')}`,
    })),
    { id: SYSTEM_OPTION, name: t('brandingStudio.fontSystem') },
  ]);
  const ref = () => props.kit.typography[props.slot];
  const bundled = () => getBundledFont(optionOf(ref()));

  return (
    <div class="flex min-w-0 flex-col gap-1.5">
      <span class="text-sm text-ink">{slotLabel(props.slot)}</span>
      <SettingsSelect
        label={t('brandingStudio.fontPick', { role: slotLabel(props.slot) })}
        options={options()}
        value={optionOf(ref())}
        disabled={props.disabled}
        onChange={(option) => {
          // The select reports its value again when it re-renders.
          if (option === optionOf(ref())) return;
          const next = refOf(option, props.slot, ui.studio.fonts());
          if (!next) return;
          ui.edit((kit) => ({
            ...kit,
            typography: { ...kit.typography, [props.slot]: next },
          }));
        }}
      />
      <Show when={bundled()}>
        {(font) => (
          <span class="text-xs text-ink-muted">
            {t('brandingStudio.license', { license: font().license.spdx })}
            {' · '}
            {t('brandingStudio.fontDesigners', {
              designers: font().designers.join(', '),
            })}
          </span>
        )}
      </Show>
    </div>
  );
}

/** Fonts, sizes and weights of the applied kit, with a live preview. */
export function TypographySection() {
  const ui = useStudioUi();
  const section = sectionById('typography');
  const kit = () => ui.kit();
  const disabled = () => !ui.editable();
  const [sample, setSample] = createSignal(
    t('brandingStudio.previewTextDefault')
  );

  const uploaded = (id: string) =>
    ui.studio.fonts().find((font) => font.id === id);
  const family = (slot: FontSlot) =>
    fontFamilyValue(kit().typography[slot], uploaded);
  const sizes = createMemo(() => typeScale(kit()));
  const ratioOptions = createMemo(() =>
    RATIOS.map((ratio) => ({
      id: String(ratio.value),
      name: ratioLabel(ratio.key),
    }))
  );
  const ratioValue = () =>
    String(
      RATIOS.find(
        (ratio) =>
          Math.abs(ratio.value - (kit().typography.scaleRatio ?? 1.2)) < 0.01
      )?.value ?? 1.2
    );
  const setTypography = (patch: Partial<BrandKit['typography']>) =>
    ui.edit((current) => ({
      ...current,
      typography: { ...current.typography, ...patch },
    }));

  const upload = async (file: File) => {
    const added = await ui.studio.addFont(file);
    if (added.isErr()) {
      toast.failure(uploadErrorText(added.error));
      return;
    }
    toast.success(
      t('brandingStudio.fontAdded', { family: added.value.family })
    );
  };

  return (
    <StudioPage title={section.label} description={section.description}>
      <EditNotice />

      <StudioSection title={t('brandingStudio.fonts')}>
        <div class="grid gap-4 rounded-xl border border-edge-muted bg-panel p-4 @[720px]/studio:grid-cols-3">
          <For each={['heading', 'body', 'mono'] as const}>
            {(slot) => (
              <FontPicker slot={slot} kit={kit()} disabled={disabled()} />
            )}
          </For>
        </div>
        <div class="grid gap-5 rounded-xl border border-edge-muted bg-panel p-4 @[720px]/studio:grid-cols-2">
          <LabeledSlider
            label={t('brandingStudio.baseSize')}
            value={kit().typography.baseSize ?? 14}
            min={12}
            max={18}
            step={1}
            valueText={t('brandingStudio.pixels', {
              value: kit().typography.baseSize ?? 14,
            })}
            disabled={disabled()}
            onChange={(baseSize) => setTypography({ baseSize })}
          />
          <div class="flex flex-col gap-1.5">
            <span class="text-sm text-ink">
              {t('brandingStudio.scaleRatio')}
            </span>
            <SettingsSelect
              label={t('brandingStudio.scaleRatio')}
              disabled={disabled()}
              options={ratioOptions()}
              value={ratioValue()}
              onChange={(value) => {
                if (value !== ratioValue()) {
                  setTypography({ scaleRatio: Number(value) });
                }
              }}
            />
          </div>
          <LabeledSlider
            label={t('brandingStudio.headingWeight')}
            value={kit().typography.headingWeight ?? 600}
            min={300}
            max={900}
            step={100}
            valueText={String(kit().typography.headingWeight ?? 600)}
            disabled={disabled()}
            onChange={(headingWeight) => setTypography({ headingWeight })}
          />
          <LabeledSlider
            label={t('brandingStudio.bodyWeight')}
            value={kit().typography.bodyWeight ?? 400}
            min={300}
            max={700}
            step={100}
            valueText={String(kit().typography.bodyWeight ?? 400)}
            disabled={disabled()}
            onChange={(bodyWeight) => setTypography({ bodyWeight })}
          />
        </div>
      </StudioSection>

      <StudioSection title={t('brandingStudio.previewText')}>
        <TextField
          value={sample()}
          onChange={setSample}
          class="flex flex-col gap-1.5"
        >
          <TextField.Label class="sr-only">
            {t('brandingStudio.previewText')}
          </TextField.Label>
          <TextField.TextArea autoResize rows={2} />
        </TextField>
        <div class="flex flex-col gap-3 rounded-xl border border-edge-muted bg-panel p-5 text-ink">
          <p
            style={{
              'font-family': family('heading'),
              'font-weight': kit().typography.headingWeight ?? 600,
              'font-size': `${sizes()['3xl']}px`,
              'line-height': 1.15,
            }}
          >
            {t('brandingStudio.previewHeading')}
          </p>
          <p
            style={{
              'font-family': family('heading'),
              'font-weight': kit().typography.headingWeight ?? 600,
              'font-size': `${sizes()['xl']}px`,
            }}
          >
            {sample()}
          </p>
          <p
            class="text-ink-muted"
            style={{
              'font-family': family('body'),
              'font-weight': kit().typography.bodyWeight ?? 400,
              'font-size': `${sizes().base}px`,
              'line-height': 1.55,
            }}
          >
            {t('brandingStudio.previewBody')}
          </p>
          <code
            class="rounded-md bg-inset px-2 py-1"
            style={{
              'font-family': family('mono'),
              'font-size': `${sizes().sm}px`,
            }}
          >
            {'const offer = { client: "Donautal", value: 113760 };'}
          </code>
        </div>
      </StudioSection>

      <StudioSection title={t('brandingStudio.uploadedFonts')}>
        <DropZone
          label={t('brandingStudio.fontUpload')}
          title={t('brandingStudio.fontUploadDrop')}
          hint={t('brandingStudio.fontUploadHint')}
          accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
          onFile={(file) => fireAndForget(upload(file), 'branding-font-upload')}
        />
        <Show when={ui.studio.fonts().length > 0}>
          <ul class="flex flex-col divide-y divide-edge-muted rounded-xl border border-edge-muted bg-panel">
            <For each={ui.studio.fonts()}>
              {(font) => (
                <li class="flex items-center justify-between gap-3 px-4 py-2">
                  <span
                    class="min-w-0 truncate text-sm text-ink"
                    style={{ 'font-family': `"${font.family}"` }}
                  >
                    {font.family}
                    <span class="ml-2 text-xs text-ink-muted">
                      {font.fileName}
                    </span>
                  </span>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('brandingStudio.removeFont', {
                      family: font.family,
                    })}
                    tooltip={t('brandingStudio.removeFont', {
                      family: font.family,
                    })}
                    onClick={() => ui.studio.removeFont(font.id)}
                  >
                    <TrashIcon class="size-4" />
                  </Button>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </StudioSection>
    </StudioPage>
  );
}
