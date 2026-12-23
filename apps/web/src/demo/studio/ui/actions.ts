import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { downloadFile } from '@filesystem/download';
import { confirmDialog } from '@ui';
import { ResultAsync } from 'neverthrow';
import { leaveDemoWorkspaceThemeFor } from '../../workspace-theme/state';
import type { KitParseError } from '../engine';
import type { BrandKit } from '../engine/types';
import type { StudioUi } from './context';

/** Why a brand.json was refused, in words. */
export function parseErrorText(error: KitParseError): string {
  if (error.kind === 'invalid-json')
    return t('brandingStudio.parseInvalidJson');
  return t('brandingStudio.parseInvalidKit', {
    issue: error.issues[0] ?? '',
  });
}

/** Adds the kits of a brand.json file (studio export or the CLI's output) and applies the first. */
export async function importKitFile(
  ui: StudioUi,
  file: File
): Promise<boolean> {
  const text = await ResultAsync.fromPromise(file.text(), () => undefined);
  if (text.isErr()) {
    toast.failure(t('brandingStudio.uploadFailed'));
    return false;
  }
  const added = ui.studio.importJson(text.value, { activate: true });
  if (added.isErr()) {
    toast.failure(
      t('brandingStudio.importJsonFailed', {
        reason: parseErrorText(added.error),
      })
    );
    return false;
  }
  toast.success(
    t('brandingStudio.importJsonDone', { count: added.value.length })
  );
  return true;
}

export function slugOf(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'brand'
  );
}

/** A Blob of bytes (copied into a plain ArrayBuffer, as Blob wants). */
export function bytesBlob(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes.slice()], { type });
}

export async function downloadText(
  text: string,
  name: string,
  type: string
): Promise<void> {
  await downloadFile(new Blob([text], { type }), name);
}

export async function exportKitJson(ui: StudioUi, kit: BrandKit) {
  const json = ui.studio.exportJson(kit.id);
  if (!json) return;
  await downloadText(
    json,
    `${slugOf(kit.name)}.brand.json`,
    'application/json'
  );
}

/** Asks before a custom kit is deleted for good. */
export async function deleteKit(ui: StudioUi, kit: BrandKit): Promise<void> {
  const confirmed = await confirmDialog({
    title: t('brandingStudio.deleteConfirmTitle', { name: kit.name }),
    body: t('brandingStudio.deleteConfirmBody'),
    confirmLabel: t('brandingStudio.deleteBrandShort'),
    cancelLabel: t('brandingStudio.cancel'),
    tone: 'danger',
  });
  if (!confirmed) return;
  ui.studio.remove(kit.id);
  toast.success(t('brandingStudio.deleted', { name: kit.name }));
}

export function applyKit(ui: StudioUi, kit: BrandKit): void {
  // Before the early return: Original Macro may be the kit under the theme.
  leaveDemoWorkspaceThemeFor(kit.id, false);
  if (ui.studio.activeKit().id === kit.id) return;
  ui.studio.activate(kit.id);
  toast.success(t('brandingStudio.kitApplied', { name: kit.name }));
}

export function duplicateKit(
  ui: StudioUi,
  kit: BrandKit
): BrandKit | undefined {
  const copy = ui.studio.duplicate(kit.id);
  if (copy) ui.studio.activate(copy.id);
  return copy;
}
