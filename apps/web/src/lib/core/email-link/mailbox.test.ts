import { describe, expect, it } from 'vitest';
import {
  connectableProviders,
  connectIntent,
  googleConsentScopes,
  isMailboxLink,
} from './mailbox';

const gmailMailbox = { provider: 'GMAIL', has_mailbox: true } as const;
const calendarOnly = { provider: 'GMAIL', has_mailbox: false } as const;
const outlook = { provider: 'OUTLOOK', has_mailbox: true } as const;

describe('isMailboxLink', () => {
  it('keeps Gmail mailboxes while Gmail is on', () => {
    expect(isMailboxLink(gmailMailbox, true)).toBe(true);
  });

  it('never counts a calendar-only link', () => {
    expect(isMailboxLink(calendarOnly, true)).toBe(false);
    expect(isMailboxLink(calendarOnly, false)).toBe(false);
  });

  it('drops even a Gmail link with mail history once Gmail is off', () => {
    expect(isMailboxLink(gmailMailbox, false)).toBe(false);
  });

  it('keeps Outlook either way', () => {
    expect(isMailboxLink(outlook, true)).toBe(true);
    expect(isMailboxLink(outlook, false)).toBe(true);
  });

  it('does not hide existing mail while the answer is unknown', () => {
    expect(isMailboxLink(gmailMailbox, undefined)).toBe(true);
    expect(isMailboxLink(calendarOnly, undefined)).toBe(false);
  });
});

describe('connectableProviders', () => {
  const gmailOff = { gmail: false, google_calendar: true, outlook: false };

  it('offers Google as a mailbox only while Gmail is on', () => {
    expect(connectableProviders(gmailOff, 'mailbox')).toEqual([]);
    expect(
      connectableProviders({ ...gmailOff, outlook: true }, 'mailbox')
    ).toEqual(['OUTLOOK']);
    expect(
      connectableProviders({ ...gmailOff, gmail: true }, 'mailbox')
    ).toEqual(['GMAIL']);
  });

  it('offers Google for its calendar alone when Gmail is off', () => {
    expect(connectableProviders(gmailOff, 'calendar')).toEqual(['GMAIL']);
    expect(
      connectableProviders({ ...gmailOff, outlook: true }, 'calendar')
    ).toEqual(['GMAIL', 'OUTLOOK']);
  });

  it('offers nothing for Google when neither Gmail nor its calendar is on', () => {
    expect(
      connectableProviders(
        { gmail: false, google_calendar: false, outlook: false },
        'calendar'
      )
    ).toEqual([]);
  });
});

describe('googleConsentScopes', () => {
  it('passes the requested scopes through while Gmail is on', () => {
    expect(googleConsentScopes('gmail', true)).toBe('gmail');
    expect(googleConsentScopes('gmail_and_calendar', true)).toBe(
      'gmail_and_calendar'
    );
  });

  it('asks for the calendar alone when Gmail is off', () => {
    expect(googleConsentScopes('gmail_and_calendar', false)).toBe('calendar');
    expect(googleConsentScopes('calendar', false)).toBe('calendar');
  });
});

describe('connectIntent', () => {
  it('reads plain scopes as a mailbox and anything with calendar as a calendar', () => {
    expect(connectIntent('gmail')).toBe('mailbox');
    expect(connectIntent('calendar')).toBe('calendar');
    expect(connectIntent('gmail_and_calendar')).toBe('calendar');
  });
});
