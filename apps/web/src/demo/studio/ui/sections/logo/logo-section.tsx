import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { downloadFile } from '@filesystem/download';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button, Tabs } from '@ui';
import { createSignal, For, Match, Show, Switch } from 'solid-js';
import { dataUrlBytes } from '../../../engine';
import type { BrandLogo } from '../../../engine/types';
import { bytesBlob, slugOf } from '../../actions';
import { EditNotice } from '../../components/edit-notice';
import { LogoFile } from '../../components/kit-logo';
import { StudioPage, StudioSection } from '../../components/studio-page';
import { useStudioUi } from '../../context';
import { sectionById } from '../../section-list';
import { LogoGenerator } from './generator';
import { LOGO_SLOTS, type LogoSlot, logoSlotLabel } from './logo-slots';
import { LogoUpload } from './logo-upload';
import { VectorEditor } from './vector-editor';
import { WebsiteImport } from './website-import';

type LogoTab = 'import' | 'upload' | 'generator' | 'editor';

function hasFile(logo: BrandLogo | undefined): logo is BrandLogo {
  return Boolean(logo?.svg || logo?.dataUrl);
}

async function downloadLogo(name: string, logo: BrandLogo): Promise<void> {
  if (logo.svg) {
    await downloadFile(
      new Blob([logo.svg], { type: 'image/svg+xml' }),
      `${name}.svg`
    );
    return;
  }
  const decoded = logo.dataUrl ? dataUrlBytes(logo.dataUrl) : undefined;
  if (!decoded) return;
  const extension =
    decoded.mime.split('/')[1]?.replace('svg+xml', 'svg') ?? 'png';
  await downloadFile(
    bytesBlob(decoded.bytes, decoded.mime),
    `${name}.${extension}`
  );
}

/** The applied kit's logo files, slot by slot. */
function LogoSlots() {
  const ui = useStudioUi();
  const remove = (slot: LogoSlot) =>
    ui.edit((kit) => {
      const logos = { ...kit.logos };
      delete logos[slot];
      return { ...kit, logos };
    });
  return (
    <StudioSection title={t('brandingStudio.logoSlots')}>
      <div
        class="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3"
        data-brand-keep
      >
        <For each={LOGO_SLOTS}>
          {(slot) => {
            const logo = () => ui.kit().logos[slot];
            const label = () => logoSlotLabel(slot);
            return (
              <figure class="flex flex-col gap-1.5" data-logo-slot={slot}>
                <div
                  class="flex aspect-square items-center justify-center rounded-xl border border-edge-muted p-3"
                  style={
                    slot === 'inverted'
                      ? {
                          background: ui.kit().themes.dark.background,
                          color: ui.kit().themes.dark.text,
                        }
                      : {
                          background: ui.kit().themes.light.background,
                          color: ui.kit().themes.light.primary,
                        }
                  }
                >
                  <Switch
                    fallback={
                      <span class="text-xs opacity-60">
                        {t('brandingStudio.logoSlotEmpty')}
                      </span>
                    }
                  >
                    <Match when={hasFile(logo()) && logo()}>
                      {(file) => (
                        <LogoFile
                          logo={file()}
                          label={label()}
                          class="max-h-full max-w-full"
                        />
                      )}
                    </Match>
                    <Match when={logo()?.wordmark}>
                      {(wordmark) => (
                        <span
                          class="truncate text-lg"
                          style={{
                            'font-family': wordmark().fontFamily,
                            'font-weight': wordmark().weight ?? 700,
                          }}
                        >
                          {wordmark().text}
                        </span>
                      )}
                    </Match>
                  </Switch>
                </div>
                <figcaption class="flex items-center justify-between gap-1 text-xs text-ink-muted">
                  <span class="truncate">{label()}</span>
                  <span class="flex">
                    <Show when={hasFile(logo()) && logo()}>
                      {(file) => (
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={t('brandingStudio.downloadLogo', {
                            slot: label(),
                          })}
                          tooltip={t('brandingStudio.downloadLogo', {
                            slot: label(),
                          })}
                          onClick={() =>
                            fireAndForget(
                              downloadLogo(
                                `${slugOf(ui.kit().name)}-${slot}`,
                                file()
                              ),
                              'branding-logo-download'
                            )
                          }
                        >
                          <DownloadIcon class="size-3.5" />
                        </Button>
                      )}
                    </Show>
                    <Show when={logo()}>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        disabled={!ui.editable()}
                        aria-label={t('brandingStudio.removeLogo', {
                          slot: label(),
                        })}
                        tooltip={t('brandingStudio.removeLogo', {
                          slot: label(),
                        })}
                        onClick={() => remove(slot)}
                      >
                        <XIcon class="size-3.5" />
                      </Button>
                    </Show>
                  </span>
                </figcaption>
              </figure>
            );
          }}
        </For>
      </div>
    </StudioSection>
  );
}

/** Website import, upload, offline generator and vector editor, plus the kit's logo files. */
export function LogoSection() {
  const section = sectionById('logo');
  const [tab, setTab] = createSignal<LogoTab>('import');
  return (
    <StudioPage
      title={section.label}
      description={section.description}
      actions={
        <Tabs
          aria-label={section.label}
          size="sm"
          wrap
          options={[
            { value: 'import', label: t('brandingStudio.logoTabImport') },
            { value: 'upload', label: t('brandingStudio.logoTabUpload') },
            { value: 'generator', label: t('brandingStudio.logoTabGenerator') },
            { value: 'editor', label: t('brandingStudio.logoTabEditor') },
          ]}
          value={tab()}
          onChange={setTab}
        />
      }
    >
      <EditNotice />
      <LogoSlots />
      <Switch>
        <Match when={tab() === 'import'}>
          <WebsiteImport />
        </Match>
        <Match when={tab() === 'upload'}>
          <LogoUpload />
        </Match>
        <Match when={tab() === 'generator'}>
          <LogoGenerator />
        </Match>
        <Match when={tab() === 'editor'}>
          <VectorEditor />
        </Match>
      </Switch>
    </StudioPage>
  );
}
