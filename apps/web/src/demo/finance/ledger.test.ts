import { describe, expect, it } from 'vitest';
import {
  bookings,
  decide,
  emptyLedger,
  exportCsv,
  retrieve,
  setAccess,
  summarize,
} from './ledger';

describe('offline receipt review', () => {
  const q = 'Q4 2026';
  it('excludes credits and personal or exempt expenses from the denominator', () => {
    const data = emptyLedger();
    expect(summarize(bookings(q, data))).toEqual({
      matched: 13,
      total: 17,
      open: 4,
      percent: 76,
      pendingCents: 51180,
    });
    const personal = decide(
      data,
      q,
      'AB-4-120',
      { status: 'private' },
      'private'
    );
    expect(summarize(bookings(q, personal))).toMatchObject({
      total: 16,
      open: 3,
      pendingCents: 42280,
    });
    const restored = decide(
      personal,
      q,
      'AB-4-120',
      { status: 'missing' },
      'reopen'
    );
    expect(bookings(q, restored)).toEqual(bookings(q, data));
    expect(decide(data, q, 'AB-4-117', { status: 'private' }, 'private')).toBe(
      data
    );
  });
  it('requires a complete matching receipt, from this quarter, once', () => {
    const data = emptyLedger();
    const link = (receipt: string) => ({ status: 'matched' as const, receipt });
    expect(decide(data, q, 'AB-4-118', link('R-4-869A'), 'partial')).toBe(data);
    expect(decide(data, q, 'AB-4-119', link('R-4-870B'), 'wrong')).toBe(data);
    expect(decide(data, 'Q3 2026', 'AB-4-119', link('R-4-870'), 'other')).toBe(
      data
    );
    const success = decide(data, q, 'AB-4-119', link('R-4-870'), 'match');
    expect(success.events).toHaveLength(1);
    expect(decide(success, q, 'AB-4-119', link('R-4-870'), 'again')).toBe(
      success
    );
    expect(summarize(bookings(q, success))).toMatchObject({
      matched: 14,
      open: 3,
    });
  });
  it('restores the original filter and suggestions when a review is undone', () => {
    const data = emptyLedger();
    const linked = decide(
      data,
      q,
      'AB-4-119',
      { status: 'matched', receipt: 'R-4-870' },
      'match'
    );
    const marked = decide(linked, q, 'AB-4-118', { status: 'private' }, 'hide');
    const reopen = (ledger: typeof data, id: string) =>
      decide(ledger, q, id, { status: 'missing' }, 'reopen');
    const restored = reopen(reopen(marked, 'AB-4-119'), 'AB-4-118');
    expect(bookings(q, restored)).toEqual(bookings(q, data));
    expect(restored.events).toHaveLength(4);
    expect(bookings(q, reopen(data, 'AB-4-115'))[5].status).toBe('missing');
  });
  it('blocks unapproved retrieval and never automatically applies suggestions', () => {
    const data = emptyLedger();
    expect(retrieve(data, 'portal', 'fetch')).toBe(data);
    const denied = setAccess(data, 'portal', 'denied', 'deny');
    expect(retrieve(denied, 'portal', 'fetch')).toBe(denied);
    expect(setAccess(denied, 'portal', 'ready', 'skip')).toBe(denied);
    const pending = setAccess(denied, 'portal', 'pending', 'request');
    const approved = setAccess(pending, 'portal', 'ready', 'allow');
    const fetched = retrieve(approved, 'portal', 'fetch');
    expect(bookings(q, fetched)[0].receipts).toHaveLength(1);
    expect(
      bookings(q, retrieve(fetched, 'portal', 'again'))[0].receipts
    ).toHaveLength(1);
    expect(fetched.decisions).toEqual({});
  });
  it('exports only the requested rows with quoted fields and decimal commas', () => {
    const csv = exportCsv(
      bookings(q, emptyLedger()).slice(0, 1),
      (status) => status,
      ['ID', 'Date', 'Vendor', 'EUR', 'Status', 'Receipt']
    );
    expect(csv).toContain('"Formwerk Cloud";"-89,00";"missing"');
    expect(csv).not.toContain('Westufer Hotel');
  });
});
