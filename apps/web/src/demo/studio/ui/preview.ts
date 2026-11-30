import { CALENDAR_VIEW_ID } from '@app/features/calendar-view/types';
import { t } from '@app/lib/i18n';
import { paneRoute } from '@app/routes/app-route';
import { globalSplitManager } from '@app/signal/splitLayout';
import type {
  SplitContent,
  SplitHandle,
} from '@components/app/split-layout/layoutManager';
import { findDemoItem } from './demo-items';

/** The views the studio's Preview menu opens beside it. */
export const PREVIEW_TARGETS = [
  'home',
  'mail',
  'calendar',
  'docs',
  'channels',
  'tasks',
  'crm',
  'databases',
  'canvas',
  'agents',
  'settings',
  'onboarding',
] as const;

export type PreviewTarget = (typeof PREVIEW_TARGETS)[number];

/** Pane views; Onboarding is a page of its own and opens in the device frames. */
export type PaneTarget = Exclude<PreviewTarget, 'onboarding'>;

export function previewLabel(target: PreviewTarget): string {
  const labels: Record<PreviewTarget, () => string> = {
    home: () => t('brandingStudio.previewHome'),
    mail: () => t('brandingStudio.previewMail'),
    calendar: () => t('brandingStudio.previewCalendar'),
    docs: () => t('brandingStudio.previewDocs'),
    channels: () => t('brandingStudio.previewChannels'),
    tasks: () => t('brandingStudio.previewTasks'),
    crm: () => t('brandingStudio.previewCrm'),
    databases: () => t('brandingStudio.previewDatabases'),
    canvas: () => t('brandingStudio.previewCanvas'),
    agents: () => t('brandingStudio.previewAgents'),
    settings: () => t('brandingStudio.previewSettings'),
    onboarding: () => t('brandingStudio.previewOnboarding'),
  };
  return labels[target]();
}

/** The hash route that shows `target` on its own, for the device frames. */
export function previewPath(target: PreviewTarget): string {
  const paths: Record<PreviewTarget, string> = {
    home: '/home',
    mail: '/mail',
    calendar: '/calendar',
    docs: '/drive',
    channels: '/channels',
    tasks: '/tasks',
    crm: '/companies',
    databases: '/drive',
    canvas: '/drive',
    agents: '/agents',
    settings: '/settings/appearance',
    onboarding: '/onboarding',
  };
  const item = itemFor(target);
  return item ? `/${item.type}/${item.id}` : paths[target];
}

function itemFor(
  target: PreviewTarget
): { type: 'database' | 'canvas'; id: string } | undefined {
  if (target !== 'databases' && target !== 'canvas') return undefined;
  const type = target === 'databases' ? 'database' : 'canvas';
  const id = findDemoItem(type);
  return id ? { type, id } : undefined;
}

const DOCS: SplitContent = { type: 'component', id: 'documents' };

/**
 * What a pane target shows. Databases and Canvas open the demo's first item
 * of that kind (Drive when the demo has none); `missing` says so.
 */
export function previewContent(target: PaneTarget): {
  content: SplitContent;
  missing: boolean;
} {
  const fixed: Partial<Record<PaneTarget, SplitContent>> = {
    home: { type: 'component', id: 'home' },
    mail: { type: 'component', id: 'mail' },
    calendar: { type: 'component', id: CALENDAR_VIEW_ID },
    docs: DOCS,
    channels: { type: 'component', id: 'channels' },
    tasks: { type: 'component', id: 'tasks' },
    crm: { type: 'component', id: 'companies' },
    agents: { type: 'component', id: 'agents' },
    settings: {
      type: 'component',
      id: 'settings',
      entryMetadata: {
        route: paneRoute({ id: 'settings', params: { tab: 'appearance' } }),
      },
    },
  };
  const direct = fixed[target];
  if (direct) return { content: direct, missing: false };

  const item = itemFor(target);
  if (!item) return { content: DOCS, missing: true };
  return { content: { type: item.type, id: item.id }, missing: false };
}

export type PreviewResult = 'opened' | 'replaced' | 'unavailable';

/**
 * Opens views in one split to the right of the studio and keeps reusing it,
 * so the controls and the live app stay side by side however often the
 * person switches views. A split they closed is replaced by a new one.
 */
export function createPreviewOpener(
  studioSplit: () => SplitHandle | undefined
) {
  let previewSplit: SplitHandle | undefined;

  const stillOpen = (handle: SplitHandle | undefined) => {
    const manager = globalSplitManager();
    if (!handle || !manager) return false;
    if (handle.id === studioSplit()?.id) return false;
    return manager.splits().some((split) => split.id === handle.id);
  };

  return (content: SplitContent): PreviewResult => {
    const manager = globalSplitManager();
    if (!manager) return 'unavailable';

    if (stillOpen(previewSplit)) {
      previewSplit?.replace({ next: content, mergeHistory: false });
      return 'replaced';
    }

    const studio = studioSplit();
    const result = manager.openWithSplit(content, {
      preferNewSplit: true,
      allowDuplicate: true,
      replaceWhenFull: false,
      activate: false,
      mergeHistory: false,
      beside: studio ? { split: studio.id, side: 'right' } : undefined,
      referredFrom: 'launcher',
    });
    if (result.status === 'opened') {
      previewSplit = result.split;
      return 'opened';
    }
    if (result.status === 'reused' && result.split) {
      previewSplit = result.split;
      return 'replaced';
    }
    return 'unavailable';
  };
}
