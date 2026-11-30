import { useEmailProviderAvailability } from '@queries/auth/outlook-link';
import type { ConsentScopes } from '@service-auth/client';
import type { EmailConnectionProviders } from '@service-auth/generated/schemas';
import type { Link } from '@service-email/generated/schemas';

export type EmailProvider = 'GMAIL' | 'OUTLOOK';

type MailboxCandidate = Pick<Link, 'has_mailbox' | 'provider'>;

/**
 * Whether an email link is a mailbox, as opposed to a Google account connected
 * for its calendar alone. With Gmail mailboxes switched off for the deployment,
 * even a Gmail link that still holds mail history stops being one; its calendar
 * keeps working. Outlook links follow `has_mailbox` alone.
 *
 * `gmailMailbox` is the providers answer for Gmail; `undefined` (not yet known)
 * is read as enabled so existing mail does not vanish while it loads. A link
 * from a server that predates `has_mailbox` (field absent) is a mailbox.
 */
export function isMailboxLink(
  link: MailboxCandidate,
  gmailMailbox: boolean | undefined
): boolean {
  return (
    link.has_mailbox !== false &&
    (link.provider !== 'GMAIL' || gmailMailbox !== false)
  );
}

/** Reactive `isMailboxLink` for mail surfaces; calendar surfaces keep all links. */
export function useIsMailboxLink(): (link: MailboxCandidate) => boolean {
  const providers = useEmailProviderAvailability();
  return (link) => isMailboxLink(link, providers.gmailMailbox());
}

/** What the user is connecting: an inbox to read mail in, or a calendar. */
export type ConnectIntent = 'mailbox' | 'calendar';

export function connectIntent(scopes: ConsentScopes): ConnectIntent {
  return scopes === 'gmail' ? 'mailbox' : 'calendar';
}

/**
 * The providers a connect flow may start for this intent. Google connects as a
 * mailbox only while Gmail is enabled; for a calendar it also connects when
 * only the calendar is.
 */
export function connectableProviders(
  providers: Pick<
    EmailConnectionProviders,
    'gmail' | 'google_calendar' | 'outlook'
  >,
  intent: ConnectIntent
): EmailProvider[] {
  const google =
    intent === 'mailbox'
      ? providers.gmail
      : providers.gmail || providers.google_calendar;
  return [
    ...(google ? (['GMAIL'] as const) : []),
    ...(providers.outlook ? (['OUTLOOK'] as const) : []),
  ];
}

/**
 * Google consent scopes for a deployment. With Gmail off the grant can only
 * carry the calendar, whatever the caller asked for.
 */
export function googleConsentScopes(
  scopes: ConsentScopes,
  gmailEnabled: boolean
): ConsentScopes {
  return gmailEnabled ? scopes : 'calendar';
}
