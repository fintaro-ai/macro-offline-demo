import { formatLocale, interfaceLanguage } from '@app/lib/i18n';

type DateValue = Date | string | number;

/** English keeps the US order these labels always had. */
const locale = () => (interfaceLanguage() === 'en' ? 'en-US' : formatLocale());

export function formatFullDate(date: DateValue): string {
  const full = new Date(date).toLocaleString(locale(), {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  return interfaceLanguage() === 'en' ? full.replace(',', '') : full;
}

export function formatShortDateTime(date: DateValue): string {
  return new Date(date).toLocaleString(locale(), {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatShortDate(date: DateValue): string {
  const d = new Date(date);
  if (d.getFullYear() !== new Date().getFullYear()) {
    return d.toLocaleDateString(locale(), {
      month: 'numeric',
      day: 'numeric',
      year: '2-digit',
    });
  }
  return d.toLocaleDateString(locale(), {
    month: 'short',
    day: 'numeric',
  });
}
