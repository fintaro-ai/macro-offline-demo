import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ openDialog: vi.fn() }));

vi.mock('@ui', () => ({
  Button: () => null,
  Dialog: () => null,
  Panel: () => null,
  openDialog: mocks.openDialog,
}));
vi.mock('./OutlookBetaBadge', () => ({ OutlookBetaBadge: () => null }));

import { selectEmailProvider } from './ProviderDialog';

function pickGoogleInDialog() {
  mocks.openDialog.mockImplementation((_dialog, props) => {
    const closed = Promise.resolve();
    const handle = { closed, close: vi.fn() };
    queueMicrotask(() => props.onSelect('GMAIL'));
    return handle;
  });
}

describe('selectEmailProvider', () => {
  it('shows the consent hint before Google even when it is the only calendar provider', async () => {
    mocks.openDialog.mockReset();
    pickGoogleInDialog();

    const provider = await selectEmailProvider(null, 'calendar', {
      gmail: false,
      google_calendar: true,
      outlook: false,
    });

    expect(provider).toBe('GMAIL');
    expect(mocks.openDialog).toHaveBeenCalledTimes(1);
    expect(mocks.openDialog.mock.calls[0][1]).toMatchObject({
      calendarConsent: true,
      outlookAvailable: false,
    });
  });

  it('keeps skipping the dialog for a single mailbox provider', async () => {
    mocks.openDialog.mockReset();

    const provider = await selectEmailProvider(null, 'mailbox', {
      gmail: true,
      google_calendar: true,
      outlook: false,
    });

    expect(provider).toBe('GMAIL');
    expect(mocks.openDialog).not.toHaveBeenCalled();
  });

  it('does not ask when only Outlook offers a calendar', async () => {
    mocks.openDialog.mockReset();

    const provider = await selectEmailProvider(null, 'calendar', {
      gmail: false,
      google_calendar: false,
      outlook: true,
    });

    expect(provider).toBe('OUTLOOK');
    expect(mocks.openDialog).not.toHaveBeenCalled();
  });
});
