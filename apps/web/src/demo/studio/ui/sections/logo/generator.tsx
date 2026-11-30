import { SettingsSelect } from '@app/features/settings/components/settings-select';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import { downloadFile } from '@filesystem/download';
import { Button, Tabs, TextField } from '@ui';
import { ResultAsync } from 'neverthrow';
import { createMemo, createSignal, For, onMount } from 'solid-js';
import { renderSvgToPng } from '../../../engine';
import type { BrandKit, ColorHex, FontRef } from '../../../engine/types';
import {
  BUNDLED_FONTS,
  bundledFontRef,
  fontStack,
  getBundledFont,
} from '../../../fonts';
import { bytesBlob, slugOf } from '../../actions';
import { ColorPopover } from '../../components/color-popover';
import { LogoFile } from '../../components/kit-logo';
import { LabeledSlider } from '../../components/labeled-slider';
import { StudioSection } from '../../components/studio-page';
import { useStudioUi } from '../../context';
import { embeddedFontCss } from '../../core/font-embed';
import {
  buildMarkSvg,
  MARK_ICON_IDS,
  type MarkIcon,
  type MarkOptions,
  type MarkShape,
  type MarkStyle,
  markIconSvg,
  measureText,
  withEmbeddedFont,
} from '../../core/mark-svg';

const SHAPES: readonly { value: MarkShape; label: () => string }[] = [
  { value: 'none', label: () => t('brandingStudio.shapeNone') },
  { value: 'circle', label: () => t('brandingStudio.shapeCircle') },
  { value: 'rounded', label: () => t('brandingStudio.shapeRounded') },
  { value: 'square', label: () => t('brandingStudio.shapeSquare') },
  { value: 'hexagon', label: () => t('brandingStudio.shapeHexagon') },
];

// Font names are not translated, so one list serves every render.
const FONT_OPTIONS = BUNDLED_FONTS.map((font) => ({
  id: font.id,
  name: font.family,
}));

/** The bundled font a kit's heading uses, or the first heading font. */
function headingFontId(kit: BrandKit): string {
  const id = kit.typography.heading.fileIds?.[0];
  if (id && getBundledFont(id)) return id;
  return BUNDLED_FONTS.find((font) => font.roles.includes('heading'))?.id ?? '';
}

/** Monograms, wordmarks and icon marks from the brand's name, offline. */
export function LogoGenerator() {
  const ui = useStudioUi();
  const kit = () => ui.kit();
  const [text, setText] = createSignal(kit().appName);
  const [style, setStyle] = createSignal<MarkStyle>('monogram');
  const [fontId, setFontId] = createSignal(headingFontId(kit()));
  const [weight, setWeight] = createSignal(
    kit().typography.headingWeight ?? 700
  );
  const [spacing, setSpacing] = createSignal(0);
  const [shape, setShape] = createSignal<MarkShape>('rounded');
  const [fill, setFill] = createSignal<'solid' | 'gradient'>('solid');
  const [color, setColor] = createSignal<ColorHex>(kit().themes.light.primary);
  const [icon, setIcon] = createSignal<MarkIcon>('sparkle');
  // Bumped when a font finishes loading, so the wordmark is measured again.
  const [fontsReady, setFontsReady] = createSignal(0);

  const font = () => getBundledFont(fontId());
  const family = () => {
    const current = font();
    return current ? fontStack(current) : 'system-ui, sans-serif';
  };
  const loadFont = async () => {
    const current = font();
    if (!current) return;
    await ResultAsync.fromPromise(
      document.fonts.load(`${weight()} 64px "${current.cssFamily}"`),
      () => undefined
    );
    setFontsReady((value) => value + 1);
  };
  onMount(() => fireAndForget(loadFont(), 'branding-generator-font'));

  const options = createMemo((): MarkOptions => {
    fontsReady();
    return {
      text: text().trim() || kit().appName,
      style: style(),
      fontFamily: family(),
      weight: weight(),
      spacing: spacing(),
      shape: shape(),
      fill: fill(),
      color: color(),
      color2: kit().themes.light.accent,
      ink: kit().themes.light.onPrimary,
      icon: icon(),
      textWidth: measureText(
        text().trim() || kit().appName,
        family(),
        weight()
      ),
    };
  });
  const svg = createMemo(() => buildMarkSvg(options()));

  const fontRef = (): FontRef | undefined => {
    const current = font();
    return current ? bundledFontRef(current) : undefined;
  };
  const portableSvg = async () => {
    const ref = fontRef();
    const css =
      ref && options().style !== 'icon' ? await embeddedFontCss(ref) : '';
    return withEmbeddedFont(svg(), css);
  };
  const fileName = () => slugOf(`${text()}-${style()}`);

  const downloadSvg = async () => {
    await downloadFile(
      new Blob([await portableSvg()], { type: 'image/svg+xml' }),
      `${fileName()}.svg`
    );
  };
  const downloadPng = async () => {
    const png = await renderSvgToPng(await portableSvg(), 1024);
    await downloadFile(bytesBlob(png, 'image/png'), `${fileName()}.png`);
  };

  const useAs = (slots: readonly ('icon' | 'wordmark')[]) => {
    const markup = svg();
    ui.edit((current) => {
      const logos = { ...current.logos };
      for (const slot of slots) {
        if (slot === 'wordmark' && style() !== 'wordmark') {
          // A monogram or icon is no wordmark: set the name as text instead.
          logos.wordmark = {
            wordmark: {
              text: text().trim() || current.appName,
              fontFamily: family(),
              weight: weight(),
              letterSpacing: spacing(),
            },
          };
        } else {
          logos[slot] = { svg: markup };
        }
      }
      return { ...current, logos };
    });
    toast.success(
      t('brandingStudio.uploadApplied', {
        slot: slots
          .map((slot) =>
            slot === 'icon'
              ? t('brandingStudio.logoSlotIcon')
              : t('brandingStudio.logoSlotWordmark')
          )
          .join(' + '),
      })
    );
  };

  return (
    <StudioSection title={t('brandingStudio.generatorTitle')}>
      <div class="grid gap-4 @[760px]/studio:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div class="flex flex-col gap-4 rounded-xl border border-edge-muted bg-panel p-4">
          <TextField
            value={text()}
            onChange={setText}
            class="flex flex-col gap-1.5"
          >
            <TextField.Label class="text-sm text-ink">
              {t('brandingStudio.generatorText')}
            </TextField.Label>
            <TextField.Input />
          </TextField>
          <Tabs
            aria-label={t('brandingStudio.generatorStyle')}
            size="sm"
            options={[
              {
                value: 'monogram',
                label: t('brandingStudio.generatorMonogram'),
              },
              {
                value: 'wordmark',
                label: t('brandingStudio.generatorWordmark'),
              },
              { value: 'icon', label: t('brandingStudio.generatorIcon') },
            ]}
            value={style()}
            onChange={setStyle}
          />
          <div class="flex flex-col gap-1.5">
            <span class="text-sm text-ink">
              {t('brandingStudio.generatorFont')}
            </span>
            <SettingsSelect
              label={t('brandingStudio.generatorFont')}
              options={FONT_OPTIONS}
              value={fontId()}
              onChange={(id) => {
                if (id === fontId()) return;
                setFontId(id);
                fireAndForget(loadFont(), 'branding-generator-font');
              }}
            />
          </div>
          <LabeledSlider
            label={t('brandingStudio.generatorWeight')}
            value={weight()}
            min={300}
            max={900}
            step={100}
            valueText={String(weight())}
            onChange={(value) => {
              setWeight(value);
              fireAndForget(loadFont(), 'branding-generator-font');
            }}
          />
          <LabeledSlider
            label={t('brandingStudio.generatorSpacing')}
            value={Math.round(spacing() * 100)}
            min={-5}
            max={30}
            step={1}
            valueText={`${(spacing()).toFixed(2)} em`}
            onChange={(value) => setSpacing(value / 100)}
          />
          <Tabs
            aria-label={t('brandingStudio.generatorShape')}
            size="sm"
            wrap
            options={SHAPES.map((entry) => ({
              value: entry.value,
              label: entry.label(),
            }))}
            value={shape()}
            onChange={setShape}
          />
          <div class="flex flex-wrap items-center gap-3">
            <Tabs
              aria-label={t('brandingStudio.generatorFill')}
              size="sm"
              options={[
                { value: 'solid', label: t('brandingStudio.fillSolid') },
                { value: 'gradient', label: t('brandingStudio.fillGradient') },
              ]}
              value={fill()}
              onChange={setFill}
            />
            <span class="flex items-center gap-2 text-sm text-ink">
              {t('brandingStudio.generatorColor')}
              <ColorPopover
                value={color()}
                label={t('brandingStudio.generatorColor')}
                swatches={[
                  kit().themes.light.primary,
                  kit().themes.light.accent,
                  kit().themes.dark.primary,
                  kit().themes.light.text,
                ]}
                onChange={setColor}
              />
            </span>
          </div>
          <div class="flex flex-col gap-1.5">
            <span class="text-sm text-ink">
              {t('brandingStudio.generatorIconChoice')}
            </span>
            <div
              class="flex flex-wrap gap-0.5"
              role="group"
              aria-label={t('brandingStudio.generatorIconChoice')}
            >
              <For each={MARK_ICON_IDS}>
                {(id, index) => (
                  <Button
                    variant="ghost"
                    size="icon-md"
                    aria-label={t('brandingStudio.iconOption', {
                      n: index() + 1,
                    })}
                    aria-pressed={icon() === id}
                    onClick={() => {
                      setIcon(id);
                      setStyle('icon');
                    }}
                  >
                    <LogoFile
                      logo={{ svg: markIconSvg(id) }}
                      label={t('brandingStudio.iconOption', { n: index() + 1 })}
                      class="size-5"
                    />
                  </Button>
                )}
              </For>
            </div>
          </div>
        </div>

        <div class="flex flex-col gap-3">
          <div class="grid grid-cols-2 gap-3">
            <div
              class="flex aspect-square items-center justify-center rounded-xl border border-edge-muted p-6"
              style={{ background: '#ffffff' }}
            >
              <LogoFile
                logo={{ svg: svg() }}
                label={text()}
                class="max-h-full max-w-full"
              />
            </div>
            <div
              class="flex aspect-square items-center justify-center rounded-xl border border-edge-muted p-6"
              style={{ background: kit().themes.dark.background }}
            >
              <LogoFile
                logo={{ svg: svg() }}
                label={text()}
                class="max-h-full max-w-full"
              />
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={!ui.editable()}
              onClick={() => useAs(['icon'])}
            >
              {t('brandingStudio.generatorUseIcon')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!ui.editable()}
              onClick={() => useAs(['wordmark'])}
            >
              {t('brandingStudio.generatorUseWordmark')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!ui.editable()}
              onClick={() => useAs(['icon', 'wordmark'])}
            >
              {t('brandingStudio.generatorUseBoth')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                fireAndForget(downloadSvg(), 'branding-generator-svg')
              }
            >
              {t('brandingStudio.downloadSvg')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                fireAndForget(downloadPng(), 'branding-generator-png')
              }
            >
              {t('brandingStudio.downloadPng')}
            </Button>
          </div>
        </div>
      </div>
    </StudioSection>
  );
}
