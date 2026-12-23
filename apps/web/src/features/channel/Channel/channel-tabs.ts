import { t } from '@app/lib/i18n';

export const CHANNEL_TABS = [
  {
    value: 'messages',
    get label() {
      return t('channelView.tabMessages');
    },
  },
  {
    value: 'attachments',
    get label() {
      return t('channelView.tabAttachments');
    },
  },
  {
    value: 'calls',
    get label() {
      return t('channelView.tabCalls');
    },
  },
  {
    value: 'participants',
    get label() {
      return t('channelView.tabParticipants');
    },
  },
  {
    value: 'call',
    get label() {
      return t('channelView.tabCall');
    },
  },
] as const;

export type ChannelTabId = (typeof CHANNEL_TABS)[number]['value'];

export const DEFAULT_CHANNEL_TAB: ChannelTabId = 'messages';
