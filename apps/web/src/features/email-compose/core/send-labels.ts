import {
  formatLocale,
  interfaceLanguage,
  type TranslationKey,
  t,
} from '@app/lib/i18n';
import { format } from 'date-fns';

const DRAFT_FAILURE = {
  save: 'emailCompose.draftSaveFailed',
  delete: 'emailCompose.draftDeleteFailed',
} as const satisfies Record<'save' | 'delete', TranslationKey>;

export const draftFailureMessage = (operation: 'save' | 'delete') =>
  t(DRAFT_FAILURE[operation]);

/** A time in the composer: the given pattern in English, else the interface's own format. */
export const sendTimeText = (
  time: Date,
  englishPattern: string,
  options: Intl.DateTimeFormatOptions
): string =>
  interfaceLanguage() === 'en'
    ? format(time, englishPattern)
    : time.toLocaleString(formatLocale(), options);

export const shortSendTime = (time: Date): string =>
  sendTimeText(time, 'MMM d, yyyy  h:mm a', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
