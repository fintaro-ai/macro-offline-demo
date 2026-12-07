import { describe, expect, it } from 'vitest';
import { recentsSectionShown } from './recents-visibility';

describe('recentsSectionShown', () => {
  it('hides an empty Recents with the unread filter off', () => {
    expect(
      recentsSectionShown({ rows: 0, unreadOnly: false, failed: false })
    ).toBe(false);
  });

  it('shows Recents with rows', () => {
    expect(
      recentsSectionShown({ rows: 3, unreadOnly: false, failed: false })
    ).toBe(true);
  });

  it('keeps an empty Recents while the unread filter is on', () => {
    expect(
      recentsSectionShown({ rows: 0, unreadOnly: true, failed: false })
    ).toBe(true);
  });

  it('keeps an empty Recents that offers Retry', () => {
    expect(
      recentsSectionShown({ rows: 0, unreadOnly: false, failed: true })
    ).toBe(true);
  });
});
