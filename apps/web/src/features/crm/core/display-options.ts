import { t } from '@app/lib/i18n';

export type CrmListColumnId = 'stage' | 'owner' | 'revenue';

export type CrmDisplayOptions = {
  /** Visible list columns (order stays fixed; this only hides/shows). */
  listColumns: Record<CrmListColumnId, boolean>;
};

export const DEFAULT_CRM_DISPLAY_OPTIONS: CrmDisplayOptions = {
  listColumns: { stage: false, owner: true, revenue: true },
};

export const CRM_LIST_COLUMN_LABELS: Record<CrmListColumnId, string> = {
  get stage() {
    return t('crm.stage');
  },
  get owner() {
    return t('crm.owner');
  },
  get revenue() {
    return t('crm.revenue');
  },
};
