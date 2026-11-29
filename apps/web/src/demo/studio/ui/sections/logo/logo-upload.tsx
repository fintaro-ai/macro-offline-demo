import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import { Button, Dropdown, ToggleSwitch } from '@ui';
import { ResultAsync } from 'neverthrow';
import { createSignal, For, type JSX, Show } from 'solid-js';
import { completeKit, rederiveKit, sanitizeSvg } from '../../../engine';
import type { BrandKit, BrandLogo, ColorHex } from '../../../engine/types';
import { slugOf } from '../../actions';
import { DropZone } from '../../components/drop-zone';
import { LogoFile } from '../../components/kit-logo';
import { StudioSection } from '../../components/studio-page';
import { ColorDot } from '../../components/swatch';
import { useStudioUi } from '../../context';
import {
  brandColorsOf,
  decodeImage,
  extractPalette,
  monoSvg,
  silhouette,
  squareIcon,
} from '../../core/raster';
import { colorRoleLabel } from '../../labels';
import { type LogoSlot, logoSlotLabel } from './logo-slots';

const MAX_BYTES = 2 * 1024 * 1024;
const RASTER_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

type Upload = {
  name: string;
  /** The logo as the kit stores it. */
  logo: BrandLogo;
  /** A URL the canvas can draw. */
  src: string;
  image: HTMLImageElement;
  palette: ColorHex[];
};

type Variant = { slot: LogoSlot; logo: BrandLogo; dark?: boolean };

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

async function readFile(
  file: File
): Promise<Upload | 'unsupported' | 'failed'> {
  const isSvg =
    file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
  if (!isSvg && !RASTER_TYPES.includes(file.type)) return 'unsupported';

  if (isSvg) {
    const text = await ResultAsync.fromPromise(file.text(), () => undefined);
    const clean = text.isOk() ? sanitizeSvg(text.value) : null;
    if (!clean) return 'failed';
    const src = svgDataUrl(clean);
    const image = await decodeImage(src);
    if (image.isErr()) return 'failed';
    return {
      name: file.name,
      logo: { svg: clean },
      src,
      image: image.value,
      palette: extractPalette(image.value),
    };
  }

  const reader = new FileReader();
  const dataUrl = await new Promise<string | undefined>((resolve) => {
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
  if (!dataUrl) return 'failed';
  const image = await decodeImage(dataUrl);
  if (image.isErr()) return 'failed';
  return {
    name: file.name,
    logo: {
      dataUrl,
      width: image.value.naturalWidth,
      height: image.value.naturalHeight,
    },
    src: dataUrl,
    image: image.value,
    palette: extractPalette(image.value),
  };
}

/** The variants a brand needs, made from one upload. */
function variantsOf(upload: Upload, primary: string): Variant[] {
  const square = squareIcon(upload.image, 512, { padding: 0.08 });
  const mono: BrandLogo = upload.logo.svg
    ? { svg: monoSvg(upload.logo.svg) }
    : { dataUrl: silhouette(upload.image, 'black') };
  const inverted: BrandLogo = { dataUrl: silhouette(upload.image, 'white') };
  return [
    { slot: 'icon', logo: upload.logo.svg ? upload.logo : { dataUrl: square } },
    { slot: 'wordmark', logo: upload.logo },
    { slot: 'mono', logo: mono },
    { slot: 'inverted', logo: inverted, dark: true },
    {
      slot: 'favicon',
      logo: { dataUrl: squareIcon(upload.image, 64, { padding: 0.04 }) },
    },
    {
      slot: 'appIcon192',
      logo: {
        dataUrl: squareIcon(upload.image, 192, {
          padding: 0.2,
          background: primary,
        }),
      },
    },
    {
      slot: 'appIcon512',
      logo: {
        dataUrl: squareIcon(upload.image, 512, {
          padding: 0.2,
          background: primary,
        }),
      },
    },
  ];
}

/** A logo on a light or dark tile, with the optional safe zone drawn over it. */
function LogoTile(props: {
  logo: BrandLogo;
  label: string;
  dark?: boolean;
  safeZone: boolean;
  children?: JSX.Element;
}) {
  return (
    <figure class="flex flex-col gap-1.5">
      <div
        class="relative flex aspect-square items-center justify-center rounded-xl border border-edge-muted p-4"
        // A logo is judged on plain white or near-black, whatever the theme.
        style={
          props.dark
            ? { background: '#111111', color: '#ffffff' }
            : { background: '#ffffff', color: '#111111' }
        }
      >
        <LogoFile
          logo={props.logo}
          label={props.label}
          class="max-h-full max-w-full"
        />
        <Show when={props.safeZone}>
          <span
            aria-hidden="true"
            class="pointer-events-none absolute inset-[12.5%] rounded-md border border-dashed border-accent"
          />
        </Show>
      </div>
      <figcaption class="flex items-center justify-between gap-1 text-xs text-ink-muted">
        {props.label}
        {props.children}
      </figcaption>
    </figure>
  );
}

/** Upload a logo: its colors, the variants a brand needs, and where to use them. */
export function LogoUpload() {
  const ui = useStudioUi();
  const [upload, setUpload] = createSignal<Upload>();
  const [safeZone, setSafeZone] = createSignal(false);

  const take = async (file: File) => {
    if (file.size > MAX_BYTES) {
      toast.failure(t('brandingStudio.uploadTooLarge'));
      return;
    }
    const result = await readFile(file);
    if (result === 'unsupported') {
      toast.failure(t('brandingStudio.uploadUnsupported'));
      return;
    }
    if (result === 'failed') {
      toast.failure(t('brandingStudio.uploadFailed'));
      return;
    }
    setUpload(result);
  };

  const variants = () => {
    const current = upload();
    return current ? variantsOf(current, ui.kit().themes.light.primary) : [];
  };

  const useFor = (slots: readonly Variant[]) => {
    ui.edit((kit) => ({
      ...kit,
      logos: {
        ...kit.logos,
        ...Object.fromEntries(
          slots.map((variant) => [variant.slot, variant.logo])
        ),
      },
    }));
    const first = slots[0];
    if (slots.length === 1 && first) {
      toast.success(
        t('brandingStudio.uploadApplied', { slot: logoSlotLabel(first.slot) })
      );
    } else {
      toast.success(t('brandingStudio.uploadIconsDone'));
    }
  };

  const useColor = (
    role: 'primary' | 'secondary' | 'accent',
    color: ColorHex
  ) =>
    ui.edit((kit) =>
      rederiveKit({ ...kit, colors: { ...kit.colors, [role]: color } })
    );

  const newBrand = () => {
    const current = upload();
    if (!current) return;
    const colors = brandColorsOf(current.palette);
    const name = current.name.replace(/\.[^.]+$/, '');
    const base = ui.kit();
    const stamp = new Date().toISOString();
    const kit: BrandKit = completeKit({
      ...structuredClone(base),
      id: slugOf(name),
      name,
      appName: name,
      status: 'custom',
      statusNote: undefined,
      source: { kind: 'upload', importedAt: stamp },
      colors: {
        primary: colors[0] ?? base.colors.primary,
        ...(colors[1] && { accent: colors[1] }),
      },
      themes: undefined,
      logos: Object.fromEntries(
        variantsOf(current, colors[0] ?? base.themes.light.primary).map(
          (variant) => [variant.slot, variant.logo]
        )
      ),
      createdAt: stamp,
      updatedAt: stamp,
    });
    const added = ui.studio.add(kit);
    ui.studio.activate(added.id);
    toast.success(t('brandingStudio.importAdded', { name: added.name }));
  };

  return (
    <div class="flex flex-col gap-6">
      <StudioSection title={t('brandingStudio.uploadTitle')}>
        <DropZone
          label={t('brandingStudio.uploadTitle')}
          title={t('brandingStudio.uploadDrop')}
          hint={t('brandingStudio.uploadHint')}
          accept=".svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp"
          onFile={(file) => fireAndForget(take(file), 'branding-logo-upload')}
        />
      </StudioSection>

      <Show when={upload()}>
        {(current) => (
          <>
            <StudioSection title={t('brandingStudio.uploadPalette')}>
              <div class="flex flex-wrap gap-2">
                <For each={current().palette}>
                  {(color) => (
                    <Dropdown>
                      <Dropdown.Trigger
                        variant="secondary"
                        size="sm"
                        aria-label={t('brandingStudio.useAs', { color })}
                      >
                        <ColorDot color={color} />
                        <span class="font-mono text-xs uppercase">{color}</span>
                      </Dropdown.Trigger>
                      <Dropdown.Content class="min-w-48 max-w-72">
                        <Dropdown.Group>
                          <For
                            each={['primary', 'secondary', 'accent'] as const}
                          >
                            {(role) => (
                              <Dropdown.Item
                                disabled={!ui.editable()}
                                onSelect={() => useColor(role, color)}
                              >
                                {colorRoleLabel(role)}
                              </Dropdown.Item>
                            )}
                          </For>
                        </Dropdown.Group>
                      </Dropdown.Content>
                    </Dropdown>
                  )}
                </For>
              </div>
            </StudioSection>

            <StudioSection
              title={t('brandingStudio.uploadVariants')}
              actions={
                <>
                  <ToggleSwitch
                    label={t('brandingStudio.uploadSafeZone')}
                    labelClass="text-sm text-ink"
                    checked={safeZone()}
                    onChange={setSafeZone}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!ui.editable()}
                    onClick={() =>
                      useFor(
                        variants().filter((variant) =>
                          ['favicon', 'appIcon192', 'appIcon512'].includes(
                            variant.slot
                          )
                        )
                      )
                    }
                  >
                    {t('brandingStudio.uploadMakeIcons')}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!ui.editable()}
                    onClick={() => useFor(variants())}
                  >
                    {t('brandingStudio.uploadUseEverywhere')}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={newBrand}>
                    {t('brandingStudio.uploadNewBrand')}
                  </Button>
                </>
              }
            >
              <div class="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
                <For each={variants()}>
                  {(variant) => (
                    <LogoTile
                      logo={variant.logo}
                      label={logoSlotLabel(variant.slot)}
                      dark={variant.dark}
                      safeZone={safeZone()}
                    >
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={!ui.editable()}
                        aria-label={t('brandingStudio.uploadUseFor', {
                          slot: logoSlotLabel(variant.slot),
                        })}
                        onClick={() => useFor([variant])}
                      >
                        {t('brandingStudio.apply')}
                      </Button>
                    </LogoTile>
                  )}
                </For>
              </div>
            </StudioSection>
          </>
        )}
      </Show>
    </div>
  );
}
