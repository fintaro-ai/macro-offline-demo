/**
 * Display text for the security ladder: one translation per level and
 * method, read where it renders so it follows the interface language.
 */
import { type TranslationKey, t } from '@app/lib/i18n';
import type { BadgeVariant } from '@ui';
import { match } from 'ts-pattern';
import type { Level, Method } from './ladder';

export function levelLabel(level: Level): string {
  return match(level)
    .with('quick', () => t('demoSynclogin.ladderQuick'))
    .with('standard', () => t('demoSynclogin.ladderStandard'))
    .with('critical', () => t('demoSynclogin.ladderCritical'))
    .exhaustive();
}

export function levelHint(level: Level): string {
  return match(level)
    .with('quick', () => t('demoSynclogin.ladderQuickHint'))
    .with('standard', () => t('demoSynclogin.ladderStandardHint'))
    .with('critical', () => t('demoSynclogin.ladderCriticalHint'))
    .exhaustive();
}

/** Quick stays quiet, Standard is marked, Critical stands out. */
export function levelBadgeVariant(level: Level): BadgeVariant {
  return match(level)
    .with('quick', () => 'ghost' as const)
    .with('standard', () => 'secondary' as const)
    .with('critical', () => 'accent' as const)
    .exhaustive();
}

const METHOD_KEYS: Record<Method, TranslationKey> = {
  tap: 'demoSynclogin.apprMethodTap',
  'email-link': 'demoSynclogin.apprMethodEmailLink',
  passkey: 'demoSynclogin.apprMethodPasskey',
  'face-id': 'demoSynclogin.apprMethodFaceId',
  'passkey-face-id': 'demoSynclogin.apprMethodPasskeyFaceId',
  'security-key': 'demoSynclogin.apprMethodSecurityKey',
};

export function methodLabel(method: Method): string {
  return t(METHOD_KEYS[method]);
}

/** What the simulated check asks the person to do. */
export function verifyPrompt(method: Method): string {
  return match(method)
    .with('tap', () => '')
    .with('email-link', () => t('demoSynclogin.apprVerifyEmailLink'))
    .with('passkey', () => t('demoSynclogin.apprVerifyPasskey'))
    .with('face-id', () => t('demoSynclogin.apprVerifyFaceId'))
    .with('passkey-face-id', () => t('demoSynclogin.apprVerifyPasskeyFaceId'))
    .with('security-key', () => t('demoSynclogin.apprVerifySecurityKey'))
    .exhaustive();
}
