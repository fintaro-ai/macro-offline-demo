/** Keep the same terminology in the pane, its details and the CSV. */
export function presentation(language: 'de' | 'en') {
  const de = language === 'de';
  const tr = (german: string, english: string) => (de ? german : english);
  const locale = tr('de-AT', 'en-IE');
  const money = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
  });
  const amount = (cents: number) => money.format(cents / 100);
  const date = (day: string) =>
    new Date(day + 'T12:00:00').toLocaleDateString(locale, {
      day: '2-digit',
      month: 'short',
    });
  const stamp = (at: number) =>
    new Date(at).toLocaleString(locale, {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  const titles = {
    overview: tr('Übersicht', 'Overview'),
    bookings: tr('Buchungen', 'Bookings'),
    sources: tr('Quellen', 'Sources'),
    activity: tr('Aktivität', 'Activity'),
    quarter: tr('Quartal', 'Quarter'),
  };
  const labels = {
    missing: tr('Beleg fehlt', 'Missing receipt'),
    matched: tr('Belegt', 'Matched'),
    partial: tr('Beleg unvollständig', 'Incomplete receipt'),
    multiple: tr('Mehrere Treffer', 'Multiple matches'),
    exempt: tr('Kein Beleg nötig', 'Receipt not required'),
    private: tr('Privat', 'Personal'),
    income: tr('Einnahme', 'Income'),
    all: tr('Alle Buchungen', 'All bookings'),
    open: tr('Zu prüfen', 'To review'),
  };
  const accessLabel = {
    ready: tr('Verbunden', 'Connected'),
    pending: tr('Freigabe nötig', 'Approval needed'),
    denied: tr('Zugriff abgelehnt', 'Access denied'),
  };
  return { tr, amount, date, stamp, titles, labels, accessLabel };
}
