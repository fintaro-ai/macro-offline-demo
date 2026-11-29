import { interfaceLanguage, t } from '@app/lib/i18n';
import type { BrandKit } from '../engine/types';

/** German for German interfaces, English for every other language, either as fallback. */
export function localized(
  text: { de?: string; en?: string } | undefined
): string | undefined {
  if (!text) return undefined;
  const german = interfaceLanguage() === 'de';
  return (german ? (text.de ?? text.en) : (text.en ?? text.de)) || undefined;
}

export function statusLabel(status: BrandKit['status']): string {
  const labels: Record<BrandKit['status'], () => string> = {
    approved: () => t('brandingStudio.statusApproved'),
    proposal: () => t('brandingStudio.statusProposal'),
    imported: () => t('brandingStudio.statusImported'),
    custom: () => t('brandingStudio.statusCustom'),
    original: () => t('brandingStudio.statusOriginal'),
  };
  return labels[status]();
}

/** Where a kit came from, for the Brand section. */
export function sourceLabel(kit: BrandKit): string {
  const source = kit.source;
  if (!source) return t('brandingStudio.sourceManual');
  if (source.kind === 'website' && source.url) {
    return t('brandingStudio.sourceWebsite', { url: source.url });
  }
  const labels: Record<NonNullable<BrandKit['source']>['kind'], () => string> =
    {
      preset: () => t('brandingStudio.sourcePreset'),
      website: () => t('brandingStudio.sourceWebsite', { url: '' }),
      upload: () => t('brandingStudio.sourceUpload'),
      manual: () => t('brandingStudio.sourceManual'),
    };
  return labels[source.kind]();
}
