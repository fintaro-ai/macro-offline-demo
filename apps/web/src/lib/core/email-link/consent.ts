import type { ConsentScopes } from '@service-auth/client';
import type { Link } from '@service-email/generated/schemas';

type CalendarAccess = Pick<
  Link,
  | 'needs_reauth'
  | 'needs_calendar_permission'
  | 'calendar_disabled'
  | 'has_calendar_data'
>;

/**
 * Repair the capabilities an inbox used before its Google grant expired. A link
 * that is no longer a mailbox (see `isMailboxLink`) repairs its calendar alone.
 */
export function reconnectScopes(
  link: CalendarAccess,
  mailbox = true
): ConsentScopes {
  if (!mailbox) return 'calendar';
  return !link.calendar_disabled &&
    (!link.needs_calendar_permission || link.has_calendar_data)
    ? 'gmail_and_calendar'
    : 'gmail';
}

/**
 * A revoked mailbox needs email permission as well as calendar permission. A
 * link that is not a mailbox only ever needs the calendar.
 */
export function calendarConsentScopes(
  link: Pick<Link, 'needs_reauth'>,
  mailbox = true
): ConsentScopes {
  return mailbox && link.needs_reauth ? 'gmail_and_calendar' : 'calendar';
}

/** Preselect the account named by the reconnect/enable action at Google. */
export function inboxAuthorizationUrl(
  url: string,
  emailAddress?: string
): string {
  if (!emailAddress) return url;
  const authorizationUrl = new URL(url);
  authorizationUrl.searchParams.set('login_hint', emailAddress);
  return authorizationUrl.toString();
}
