/**
 * GraphQL fields every signed-in screen reads, answered from the shared
 * tables until a domain registers its own resolver (placeholders).
 */
import type { Link } from '@service-email/generated/schemas/link';
import { registerPlaceholderResolvers } from '../../graphql/resolvers';
import { EMAIL_LINKS_TABLE } from '../../seed/auth';

/** A REST email link (`GET /email/links`) as `GraphqlEmailLink`. */
function graphqlEmailLink(link: Link) {
  return {
    __typename: 'GraphqlEmailLink',
    id: link.id,
    macroId: link.macro_id,
    emailAddress: link.email_address,
    photoUrl: link.photo_url ?? null,
    provider: link.provider,
    isSyncActive: link.is_sync_active,
    syncStatus: link.sync_status,
    needsReauth: link.needs_reauth,
    settings: {
      signature: link.settings?.signature ?? null,
      signatureOnRepliesForwards: false,
    },
    isPrimary: link.is_primary,
    needsCalendarPermission: link.needs_calendar_permission,
    calendarDisabled: link.calendar_disabled,
    hasCalendarData: link.has_calendar_data,
    createdAt: link.created_at,
    updatedAt: link.updated_at,
    sendAs: [],
    draftIsSignal: true,
  };
}

registerPlaceholderResolvers({
  GraphqlUser: {
    emailLinks: (_source, _args, context) =>
      context.store
        .table<Link & { id: string }>(EMAIL_LINKS_TABLE)
        .list((link) => link.macro_id === context.viewerId)
        .map(graphqlEmailLink),
  },
});
