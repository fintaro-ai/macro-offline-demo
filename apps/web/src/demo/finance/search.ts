import { z } from 'zod';
import { quarters } from './ledger';
export const views = [
  'overview',
  'bookings',
  'sources',
  'activity',
  'quarter',
] as const;
export const filters = [
  'all',
  'open',
  'missing',
  'partial',
  'multiple',
  'matched',
  'private',
  'exempt',
  'income',
] as const;
export const paramsSchema = z.object({
  area: z.enum(['receipts', 'accounts']),
  section: z.enum(views),
  quarter: z.enum(quarters),
  filter: z.enum(filters),
  booking: z.string(),
  source: z.enum(['', 'mail', 'card', 'portal']),
});
export type Page = z.infer<typeof paramsSchema>;
export const defaults: Page = {
  area: 'receipts',
  section: 'overview',
  quarter: quarters[0],
  filter: 'all',
  booking: '',
  source: '',
};
