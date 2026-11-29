import { SettingsSelect } from '@app/features/settings/components/settings-select';
import { t } from '@app/lib/i18n';
import { createMemo, Show } from 'solid-js';
import type { BrandKit } from '../../engine/types';
import { EditNotice } from '../components/edit-notice';
import { KitTextField } from '../components/kit-field';
import { KitMark, KitWordmark } from '../components/kit-logo';
import { StudioPage, StudioSection } from '../components/studio-page';
import { useStudioUi } from '../context';
import { sourceLabel, statusLabel } from '../kit-text';
import { sectionById } from '../section-list';

const STATUSES: readonly BrandKit['status'][] = [
  'approved',
  'proposal',
  'imported',
  'custom',
];

function lines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Names, claim, status and tone of voice of the applied kit. */
export function BrandSection() {
  const ui = useStudioUi();
  const section = sectionById('brand');
  const kit = () => ui.kit();
  // Stable options: a new array per render makes the select report again.
  const statusOptions = createMemo(() =>
    STATUSES.map((status) => ({ id: status, name: statusLabel(status) }))
  );

  return (
    <StudioPage title={section.label} description={section.description}>
      <EditNotice />
      {/* Remount per kit (not per edit), so each field starts from the kit it edits. */}
      <Show when={kit().id} keyed>
        {(_kitId) => (
          <>
            <div class="flex flex-wrap items-center gap-4 rounded-xl border border-edge-muted bg-panel p-4">
              <span
                class="flex size-12 items-center justify-center rounded-xl"
                style={{
                  background: kit().themes.light.primary,
                  color: kit().themes.light.onPrimary,
                }}
                data-brand-keep
              >
                <KitMark kit={kit()} class="size-7" />
              </span>
              <div class="flex min-w-0 flex-col gap-1" data-brand-keep>
                <KitWordmark kit={kit()} class="h-6 text-xl text-ink" />
                <span class="text-xs text-ink-muted">{sourceLabel(kit())}</span>
              </div>
            </div>

            <StudioSection title={t('brandingStudio.brandIdentity')}>
              <div
                class="grid gap-4 @[640px]/studio:grid-cols-2"
                data-brand-keep
              >
                <KitTextField
                  label={t('brandingStudio.brandName')}
                  description={t('brandingStudio.brandNameHint')}
                  value={kit().name}
                  disabled={!ui.editable()}
                  onCommit={(name) => ui.edit((kit) => ({ ...kit, name }))}
                />
                <KitTextField
                  label={t('brandingStudio.appName')}
                  description={t('brandingStudio.appNameHint')}
                  value={kit().appName}
                  disabled={!ui.editable()}
                  onCommit={(appName) =>
                    ui.edit((kit) => ({
                      ...kit,
                      appName: appName.trim() || kit.appName,
                    }))
                  }
                />
                <KitTextField
                  label={t('brandingStudio.claimDe')}
                  value={kit().claim?.de ?? ''}
                  disabled={!ui.editable()}
                  onCommit={(de) =>
                    ui.edit((kit) => ({ ...kit, claim: { ...kit.claim, de } }))
                  }
                />
                <KitTextField
                  label={t('brandingStudio.claimEn')}
                  value={kit().claim?.en ?? ''}
                  disabled={!ui.editable()}
                  onCommit={(en) =>
                    ui.edit((kit) => ({ ...kit, claim: { ...kit.claim, en } }))
                  }
                />
                <div class="flex flex-col gap-1.5">
                  <span class="text-sm text-ink">
                    {t('brandingStudio.status')}
                  </span>
                  <SettingsSelect
                    label={t('brandingStudio.status')}
                    disabled={!ui.editable()}
                    options={statusOptions()}
                    value={
                      kit().status === 'original' ? 'custom' : kit().status
                    }
                    onChange={(status) => {
                      const next = STATUSES.find((value) => value === status);
                      // The select reports its value again when it re-renders;
                      // only a real change edits the kit.
                      if (next && next !== kit().status) {
                        ui.edit((kit) => ({ ...kit, status: next }));
                      }
                    }}
                  />
                </div>
                <KitTextField
                  label={t('brandingStudio.statusNoteDe')}
                  value={kit().statusNote?.de ?? ''}
                  disabled={!ui.editable()}
                  onCommit={(de) =>
                    ui.edit((kit) => ({
                      ...kit,
                      statusNote: { ...kit.statusNote, de },
                    }))
                  }
                />
                <KitTextField
                  label={t('brandingStudio.statusNoteEn')}
                  value={kit().statusNote?.en ?? ''}
                  disabled={!ui.editable()}
                  onCommit={(en) =>
                    ui.edit((kit) => ({
                      ...kit,
                      statusNote: { ...kit.statusNote, en },
                    }))
                  }
                />
              </div>
            </StudioSection>

            <StudioSection title={t('brandingStudio.brandVoice')}>
              <div class="grid gap-4 @[640px]/studio:grid-cols-2">
                <KitTextField
                  multiline
                  label={t('brandingStudio.toneDe')}
                  value={kit().voice?.tone?.de ?? ''}
                  disabled={!ui.editable()}
                  onCommit={(de) =>
                    ui.edit((kit) => ({
                      ...kit,
                      voice: { ...kit.voice, tone: { ...kit.voice?.tone, de } },
                    }))
                  }
                />
                <KitTextField
                  multiline
                  label={t('brandingStudio.toneEn')}
                  value={kit().voice?.tone?.en ?? ''}
                  disabled={!ui.editable()}
                  onCommit={(en) =>
                    ui.edit((kit) => ({
                      ...kit,
                      voice: { ...kit.voice, tone: { ...kit.voice?.tone, en } },
                    }))
                  }
                />
                <KitTextField
                  multiline
                  label={t('brandingStudio.doList')}
                  description={t('brandingStudio.oneItemPerLine')}
                  value={(kit().voice?.doList ?? []).join('\n')}
                  disabled={!ui.editable()}
                  onCommit={(text) =>
                    ui.edit((kit) => ({
                      ...kit,
                      voice: { ...kit.voice, doList: lines(text) },
                    }))
                  }
                />
                <KitTextField
                  multiline
                  label={t('brandingStudio.dontList')}
                  description={t('brandingStudio.oneItemPerLine')}
                  value={(kit().voice?.dontList ?? []).join('\n')}
                  disabled={!ui.editable()}
                  onCommit={(text) =>
                    ui.edit((kit) => ({
                      ...kit,
                      voice: { ...kit.voice, dontList: lines(text) },
                    }))
                  }
                />
              </div>
            </StudioSection>
          </>
        )}
      </Show>
    </StudioPage>
  );
}
