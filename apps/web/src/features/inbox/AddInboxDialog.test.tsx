import { render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ dialog: vi.fn() }));

vi.mock('@core/email-link', () => ({ useAddInboxFlow: () => vi.fn() }));
vi.mock('@core/email-link/ProviderDialog', () => ({
  EmailProviderDialog: (props: Record<string, unknown>) => {
    mocks.dialog(props);
    return null;
  },
}));
vi.mock('@queries/auth/outlook-link', () => ({
  fetchEmailConnectionProviders: async () => ({ outlook: false }),
}));

import { AddInboxDialog, openAddInboxDialog } from './AddInboxDialog';

describe('AddInboxDialog', () => {
  afterEach(() => mocks.dialog.mockReset());

  it('offers the calendar, not a Gmail mailbox, when retrying a calendar consent', () => {
    openAddInboxDialog({ scopes: 'calendar' });
    render(() => <AddInboxDialog />);

    expect(mocks.dialog.mock.calls[0][0]).toMatchObject({
      google: 'calendar',
      calendarConsent: true,
    });
  });
});
