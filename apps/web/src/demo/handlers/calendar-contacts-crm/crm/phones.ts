/**
 * A CRM contact's phone numbers (`/crm/contacts/:id/phones`), E.164 with
 * where each came from. Numbers the contact called from or was called on
 * through the Dialpad import join as `call` numbers, as the server matches
 * them from imported calls. Saving the list (`PUT`) replaces it, including
 * those, and is kept per contact.
 */

import type { DemoStore } from '../../../store/store';
import { commsTables } from '../../channels-calls-notifications/model';
import { type CrmPhoneRow, contactsTable } from './model';

/** Saved lists, by contact id; untouched contacts are absent. */
export const CRM_CONTACT_PHONES_KV = 'crm:contact-phones';

type SavedPhones = Record<string, CrmPhoneRow[]>;

/** `+43 732 555 7711` → `+437325557711`. */
export function e164(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return phone.trim().startsWith('+') ? `+${digits}` : digits;
}

function sameName(a: string, b: string): boolean {
  const plain = (value: string) =>
    value
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .trim()
      .toLowerCase();
  return plain(a) === plain(b);
}

/** Numbers from imported phone calls with this contact. */
function callNumbers(
  store: DemoStore,
  name: string | null,
  known: readonly string[]
): string[] {
  const numbers: string[] = [];
  for (const call of commsTables(store).calls.list(
    (row) => row.provider === 'dialpad' && !row.unlisted
  )) {
    for (const guest of call.guests) {
      if (!guest.phone) continue;
      const phone = e164(guest.phone);
      const matches =
        (name !== null && sameName(guest.displayName, name)) ||
        known.includes(phone);
      if (matches) numbers.push(phone);
    }
  }
  return numbers;
}

/** The contact's numbers: saved list, else stored ones plus call numbers. */
export function contactPhones(
  store: DemoStore,
  contactId: string,
  fallback: { name?: string | null; phone?: string | null }
): CrmPhoneRow[] {
  const saved = store.kv.get<SavedPhones>(CRM_CONTACT_PHONES_KV)?.[contactId];
  if (saved) return saved;
  const contact = contactsTable(store).get(contactId);
  const stored: CrmPhoneRow[] = (
    contact?.phones ??
    (fallback.phone ? [{ phone: fallback.phone, source: 'manual' }] : [])
  ).map((entry) => ({ ...entry, phone: e164(entry.phone) }));
  const known = stored.map((entry) => entry.phone);
  const fromCalls = callNumbers(
    store,
    contact?.name ?? fallback.name ?? null,
    known
  ).filter((phone) => !known.includes(phone));
  return [
    ...stored,
    ...[...new Set(fromCalls)].map(
      (phone): CrmPhoneRow => ({ phone, source: 'call' })
    ),
  ];
}

/** Replaces the list; numbers kept keep their source, new ones are manual. */
export function saveContactPhones(
  store: DemoStore,
  contactId: string,
  current: readonly CrmPhoneRow[],
  phones: readonly string[]
): CrmPhoneRow[] {
  const next: CrmPhoneRow[] = [];
  for (const raw of phones) {
    const phone = e164(raw);
    if (phone.replace('+', '').length < 4) continue;
    if (next.some((entry) => entry.phone === phone)) continue;
    const before = current.find((entry) => entry.phone === phone);
    next.push({ phone, source: before?.source ?? 'manual' });
  }
  store.kv.set(CRM_CONTACT_PHONES_KV, {
    ...(store.kv.get<SavedPhones>(CRM_CONTACT_PHONES_KV) ?? {}),
    [contactId]: next,
  });
  return next;
}
