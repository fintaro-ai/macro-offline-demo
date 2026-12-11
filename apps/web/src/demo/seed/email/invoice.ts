/** The issued invoice stays at 45 seats until the customer confirms which order applies. */
export const invoice = {
  key: 'kaltenbach-rechnung',
  document: 'ausgangsrechnung-kaltenbach',
  attachment: 'rechnung-kaltenbach',
  number: '2026-1187',
  seats: 45,
  requested: 52,
  order: 'PO-4410',
  price: 948,
  vatPercent: 20,
} as const;
