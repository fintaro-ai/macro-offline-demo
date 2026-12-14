/** The issued invoice stays at 45 seats until the customer confirms which order applies. */
export const invoice = {
  key: 'kaltenbach-rechnung',
  document: 'ausgangsrechnung-kaltenbach',
  attachment: 'rechnung-kaltenbach',
  number: '2026-1187',
  date: '2026-11-02',
  termDays: 30,
  seats: 45,
  requested: 52,
  order: 'PO-4410',
  agreement: 'rahmenvertrag-kaltenbach',
  extension: { document: 'bestellung-kaltenbach', number: 'BK-4471', seats: 8 },
  price: 948,
  vatPercent: 20,
} as const;

export const net = invoice.seats * invoice.price;
export const vat = (net * invoice.vatPercent) / 100;
export const gross = net + vat;
export const due = new Date(
  Date.parse(invoice.date) + invoice.termDays * 86400000
)
  .toISOString()
  .slice(0, 10);
