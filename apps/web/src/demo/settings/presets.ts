/**
 * Presets "per demo": named sets of hidden parts a presenter picks in one
 * click. Data only: a preset lists what it hides, everything else shows.
 */
import type { TranslationKey } from '@app/lib/i18n';
import { DEMO_PARTS, isDemoPartId } from './parts';

export type DemoPreset = {
  id: string;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
  /** Part ids the preset hides. */
  hidden: readonly string[];
};

export const ORIGINAL_PRESET_ID = 'original';
export const DASHBOARDS_PRESET_ID = 'dashboards';
export const SYNCLOGIN_PRESET_ID = 'synclogin';

/** Connectors, tutorials, onboarding and upgrade hints: noise in any demo. */
const SETUP_NOISE = [
  'connect-tools',
  'invite-team',
  'tutorial-videos',
  'view-tours',
  'setup-prompts',
  'download-app',
  'billing',
  'integrations-settings',
  'import-cards',
] as const;

/** Areas for people who build software, and the rarely shown ones. */
const DEVELOPER_AREAS = [
  'reviews',
  'activity',
  'external',
  'passwords',
  'databases',
] as const;

export const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: ORIGINAL_PRESET_ID,
    labelKey: 'demoSettings.presetOriginal',
    descriptionKey: 'demoSettings.presetOriginalHint',
    hidden: [],
  },
  {
    // CRM, mail, calendar and booking; no developer areas.
    id: 'sales',
    labelKey: 'demoSettings.presetSales',
    descriptionKey: 'demoSettings.presetSalesHint',
    hidden: [
      ...DEVELOPER_AREAS,
      'agents',
      'routines',
      'contracts',
      'for-you',
      'model-picker',
      'tutorial-videos',
      'view-tours',
      'setup-prompts',
      'download-app',
      'billing',
      'import-cards',
    ],
  },
  {
    // Mail, channels and calendar.
    id: 'communication',
    labelKey: 'demoSettings.presetCommunication',
    descriptionKey: 'demoSettings.presetCommunicationHint',
    hidden: [
      ...DEVELOPER_AREAS,
      'tasks',
      'drive',
      'crm',
      'agents',
      'routines',
      'contracts',
      'scheduling',
      'for-you',
      'home-composer',
      'model-picker',
      'ai-entries',
      'tutorial-videos',
      'view-tours',
      'setup-prompts',
      'download-app',
      'billing',
      'import-cards',
    ],
  },
  {
    // The whole app, without connectors, tutorials, onboarding and upgrades.
    id: 'minimal',
    labelKey: 'demoSettings.presetMinimal',
    descriptionKey: 'demoSettings.presetMinimalHint',
    hidden: [...SETUP_NOISE],
  },
  {
    // The dashboard demos (`gallery/dashboard-cards.ts`): Agents with its
    // dashboard builder, Drive with the HTML dashboards and every area a
    // dashboard block counts stay; setup noise goes, and so do the three
    // areas a dashboard block only links to without a figure.
    id: DASHBOARDS_PRESET_ID,
    labelKey: 'demoSettings.presetDashboards',
    descriptionKey: 'demoSettings.presetDashboardsHint',
    hidden: [...SETUP_NOISE, 'for-you', 'passwords', 'activity'],
  },
  {
    // SyncLogin on its own (needs `?demo-tools`, which turns SyncLogin on):
    // no Macro module, only the settings SyncLogin owns. Open
    // `#/settings/synclogin` with it.
    id: SYNCLOGIN_PRESET_ID,
    labelKey: 'demoSettings.presetSynclogin',
    descriptionKey: 'demoSettings.presetSyncloginHint',
    hidden: [
      'connect-tools',
      'invite-team',
      'tutorial-videos',
      'view-tours',
      'setup-prompts',
      'download-app',
      'billing',
      'mail',
      'calendar',
      'tasks',
      'drive',
      'databases',
      'drive-types',
      'channels',
      'crm',
      'agents',
      'routines',
      'notifications',
      'scheduling',
      'calls',
      'for-you',
      'contracts',
      'passwords',
      'reviews',
      'activity',
      'external',
      'favorites',
      'recents',
      'home-composer',
      'model-picker',
      'voice-input',
      'ai-entries',
      'import-cards',
      'macro-settings',
    ],
  },
];

export function demoPreset(id: string): DemoPreset | undefined {
  return DEMO_PRESETS.find((preset) => preset.id === id);
}

/** Known part ids only, each once, in the order of the parts list. */
export function normalizeHidden(ids: Iterable<string>): string[] {
  const wanted = new Set([...ids].filter(isDemoPartId));
  return DEMO_PARTS.flatMap((part) => (wanted.has(part.id) ? [part.id] : []));
}

export function sameHidden(
  left: readonly string[],
  right: readonly string[]
): boolean {
  const a = normalizeHidden(left);
  const b = normalizeHidden(right);
  return a.length === b.length && a.every((id, index) => id === b[index]);
}
