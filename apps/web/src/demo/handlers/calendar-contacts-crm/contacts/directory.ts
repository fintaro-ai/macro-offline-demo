/**
 * The people directory (`user.contacts…` on GraphQL, `/contacts` on the
 * contacts service): who the viewer can address in recipient pickers,
 * mentions and assignee menus. Teammates, the customers' contacts, a few
 * outside people, anyone added later (`POST /contacts/contacts`) and
 * everyone a CRM contact was created for.
 */
import { v5 as uuidv5 } from 'uuid';
import type { DemoGraphqlContext } from '../../../graphql/resolvers';
import { registerResolvers } from '../../../graphql/resolvers';
import { defineRoutes } from '../../../runtime/router';
import { DEMO_PEOPLE } from '../../../seed/world';
import { macroUserId } from '../../../store/ids';
import type { DemoStore } from '../../../store/store';
import {
  AUTH_TABLES,
  type DemoUserRow,
  teamMembers,
  teamOf,
} from '../../auth/model';
import { knownPeople, nameForEmail } from '../shared/people';

/** `uuid::Uuid::NAMESPACE_OID`, as `lib/queries/contacts/contact-key.ts` uses it. */
const OID_NAMESPACE = '6ba7b812-9dad-11d1-80b4-00c04fd430c8';

/** People added to the viewer's directory while the demo runs. */
export const DIRECTORY_TABLE = 'contacts_directory';

export type DirectoryRow = {
  /** `macro|<email>` */
  id: string;
  email: string;
  name: string | null;
  lists: string[];
  addedAt: string;
};

type GraphqlContact = {
  __typename: 'GraphqlContact';
  id: string;
  userId: string;
  email: string;
  name: string | null;
  lists: string[];
};

function contactId(viewerId: string, userId: string): string {
  return uuidv5(userId, uuidv5(viewerId, OID_NAMESPACE));
}

function directoryTable(store: DemoStore) {
  return store.table<DirectoryRow>(DIRECTORY_TABLE);
}

/** Additional people that other modules (CRM) make known to the directory. */
const EXTRA_SOURCES: ((
  store: DemoStore
) => { email: string; name: string | null }[])[] = [];

export function registerDirectorySource(
  source: (store: DemoStore) => { email: string; name: string | null }[]
): void {
  EXTRA_SOURCES.push(source);
}

function toContact(
  viewerId: string,
  email: string,
  name: string | null,
  lists: string[]
): GraphqlContact {
  const userId = macroUserId(email);
  return {
    __typename: 'GraphqlContact',
    id: contactId(viewerId, userId),
    userId,
    email: email.toLowerCase(),
    name,
    lists: userId === viewerId ? [] : lists,
  };
}

/** Every contact of the viewer, in contact-id order (the server's order). */
export function directoryOf(context: {
  store: DemoStore;
  viewerId: string;
}): GraphqlContact[] {
  const { store, viewerId } = context;
  const byEmail = new Map<string, GraphqlContact>();
  const add = (email: string, name: string | null, lists: string[]) => {
    const key = email.toLowerCase();
    const existing = byEmail.get(key);
    if (existing) {
      existing.lists = [...new Set([...existing.lists, ...lists])];
      existing.name ??= name;
      return;
    }
    byEmail.set(key, toContact(viewerId, key, name, lists));
  };

  const users = store.table<DemoUserRow>(AUTH_TABLES.users);
  const teamEmails = new Set(DEMO_PEOPLE.map((person) => person.email));
  // Members of the viewer's team, such as the brand's house AI, are teammates too.
  const team = teamOf(store, viewerId);
  const teamUserIds = new Set(
    team
      ? teamMembers(store)
          .list((member) => member.team_id === team.id)
          .map((member) => member.user_id)
      : []
  );
  for (const user of users.list()) {
    const name = `${user.firstName} ${user.lastName}`.trim() || null;
    const teammate = teamEmails.has(user.email) || teamUserIds.has(user.id);
    add(user.email, name, teammate ? ['teammates'] : ['invited']);
  }
  for (const person of knownPeople().values()) {
    if (person.teammate) continue;
    add(person.email, person.name, ['interacted', 'gmail']);
  }
  for (const source of EXTRA_SOURCES) {
    for (const person of source(store))
      add(person.email, person.name, ['interacted']);
  }
  for (const row of directoryTable(store).list())
    add(row.email, row.name, row.lists);

  return [...byEmail.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function isSubsequence(needle: string, haystack: string): boolean {
  let index = 0;
  for (const char of haystack) {
    if (char === needle[index]) index += 1;
    if (index === needle.length) return true;
  }
  return needle.length === 0;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function firstName(contact: GraphqlContact): string {
  return normalize(contact.name ?? contact.email).split(/\s+/)[0] ?? '';
}

function matches(
  contact: GraphqlContact,
  search: string,
  matching: string | null | undefined
): boolean {
  const query = normalize(search);
  if (!query) return true;
  const name = normalize(contact.name ?? '');
  const email = normalize(contact.email);
  if (matching === 'EXACT') {
    return (
      name === query || email === query || normalize(contact.userId) === query
    );
  }
  if (matching === 'FIRST_NAME') return firstName(contact) === query;
  if (matching === 'ANY_NAME') {
    return (
      name === query ||
      firstName(contact) === query ||
      email === query ||
      normalize(contact.userId) === query
    );
  }
  return isSubsequence(query, name) || isSubsequence(query, email);
}

/** How well a name answers a typed search: exact, word start, else none. */
function nameRank(contact: GraphqlContact, query: string): number | undefined {
  const name = normalize(contact.name ?? '');
  const email = normalize(contact.email);
  if (name === query || email === query) return 0;
  if (name.split(/\s+/).some((word) => word.startsWith(query))) return 1;
  if (email.startsWith(query)) return 2;
  return undefined;
}

function page(
  context: DemoGraphqlContext,
  args: Record<string, unknown>
): { nodes: GraphqlContact[]; nextCursor: string | null } {
  const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 500);
  const after = typeof args.after === 'string' ? args.after : undefined;
  const search = typeof args.search === 'string' ? args.search : '';
  const matching =
    typeof args.matching === 'string' ? args.matching : undefined;
  const all = directoryOf(context).filter((contact) =>
    matches(contact, search, matching)
  );
  const start = after ? all.findIndex((contact) => contact.id > after) : 0;
  const from = start < 0 ? all.length : start;
  const nodes = all.slice(from, from + limit);
  const last = nodes.at(-1);
  return {
    nodes,
    nextCursor: last && from + limit < all.length ? last.id : null,
  };
}

function byUserIds(
  context: DemoGraphqlContext,
  userIds: readonly string[]
): GraphqlContact[] {
  const directory = new Map(
    directoryOf(context).map((contact) => [contact.userId, contact])
  );
  return userIds.flatMap((raw) => {
    const userId = String(raw).toLowerCase();
    if (!userId.startsWith('macro|')) return [];
    const found = directory.get(userId);
    if (found) return [found];
    const email = userId.slice('macro|'.length);
    return [toContact(context.viewerId, email, nameForEmail(email), [])];
  });
}

registerResolvers(
  {
    GraphqlUser: {
      contacts: (_source, args, context) => page(context, args),
      contactsByUserIds: (_source, args, context) =>
        byUserIds(
          context,
          Array.isArray(args.userIds) ? args.userIds.map(String) : []
        ),
      contactsByEmails: (_source, args, context) =>
        byUserIds(
          context,
          (Array.isArray(args.emails) ? args.emails : []).map((email) =>
            macroUserId(String(email))
          )
        ),
      contactsNamedBy: (_source, args, context) => {
        const query = normalize(
          typeof args.search === 'string' ? args.search : ''
        );
        const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
        if (!query) return [];
        return directoryOf(context)
          .flatMap((contact) => {
            const rank = nameRank(contact, query);
            if (rank === undefined) return [];
            const teammate = contact.lists.includes('teammates') ? 0 : 1;
            return [{ contact, order: teammate * 10 + rank }];
          })
          .sort(
            (a, b) =>
              a.order - b.order ||
              (a.contact.name ?? a.contact.email).localeCompare(
                b.contact.name ?? b.contact.email
              )
          )
          .slice(0, limit)
          .map(({ contact }) => contact);
      },
    },
  },
  'calendar-contacts-crm'
);

defineRoutes(
  'contacts',
  (r) => {
    r.get('/contacts', (ctx) => {
      const viewerId = ctx.store.session.userId ?? '';
      return {
        contacts: directoryOf({ store: ctx.store, viewerId })
          .filter((contact) => contact.userId !== viewerId)
          .map((contact) => contact.userId),
      };
    });

    // A referred person becomes a contact (`lib/queries/team/referrals.ts`).
    r.post('/contacts', async (ctx) => {
      const body = await ctx.json<{ user_id?: string }>();
      const userId = body?.user_id?.toLowerCase();
      if (!userId?.startsWith('macro|')) return { added: false };
      const email = userId.slice('macro|'.length);
      directoryTable(ctx.store).upsert({
        id: userId,
        email,
        name: nameForEmail(email),
        lists: ['invited'],
        addedAt: ctx.now().toISOString(),
      });
      return undefined;
    });

    r.get('/contacts/search', (ctx) => {
      const viewerId = ctx.store.session.userId ?? '';
      const query = ctx.query.get('query') ?? ctx.query.get('q') ?? '';
      return {
        people: directoryOf({ store: ctx.store, viewerId })
          .filter((contact) => matches(contact, query, undefined))
          .slice(0, 50)
          .map((contact) => ({
            userId: contact.userId,
            name: contact.name,
            isTeammate: contact.lists.includes('teammates'),
            isAgent: false,
            lists: contact.lists,
          })),
      };
    });
  },
  'calendar-contacts-crm'
);
