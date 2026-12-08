import { t } from '@app/lib/i18n';
import { match } from 'ts-pattern';
import { wordmarkName } from '../../components/kugel';
import type { ItOrderStep } from '../../queries/it/types';

/** The wordmark's name, for texts that name the product. */
export function productName(): string {
  return wordmarkName();
}

export function orderStepTitle(step: ItOrderStep): string {
  return match(step)
    .with('bestellt', () => t('workspaceIt.stepOrdered'))
    .with('vorbereitet', () => t('workspaceIt.stepPrepared'))
    .with('ausgeliefert', () => t('workspaceIt.stepDelivered'))
    .with('installiert', () => t('workspaceIt.stepInstalled'))
    .with('eingeladen', () => t('workspaceIt.stepInvited'))
    .exhaustive((unknown) => String(unknown));
}

export function orderStepText(step: ItOrderStep): string {
  const name = productName();
  return match(step)
    .with('bestellt', () => t('workspaceIt.stepOrderedText', { name }))
    .with('vorbereitet', () => t('workspaceIt.stepPreparedText', { name }))
    .with('ausgeliefert', () => t('workspaceIt.stepDeliveredText'))
    .with('installiert', () => t('workspaceIt.stepInstalledText'))
    .with('eingeladen', () => t('workspaceIt.stepInvitedText'))
    .exhaustive((unknown) => String(unknown));
}
