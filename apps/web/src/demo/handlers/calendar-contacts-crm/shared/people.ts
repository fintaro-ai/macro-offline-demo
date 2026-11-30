/**
 * Who is who, for every screen of this domain: the signed-in viewer, the
 * Alpenblick team (`seed/world.ts`), the customers' contacts and the few
 * outside people the calendar and the directory know by address.
 */
import type { DemoStore } from '../../../store/store';
import { macroUserId } from '../../../store/ids';
import {
  DEMO_COMPANIES,
  DEMO_NEW_HIRE,
  DEMO_PEOPLE,
  type DemoPerson,
} from '../../../seed/world';
import { initialsAvatar } from '../../../seed/avatars';
import { AUTH_TABLES, type DemoUserRow } from '../../auth/model';

export type DirectoryPerson = {
  email: string;
  name: string;
  /** The Alpenblick teammate, when the address is one. */
  teammate?: DemoPerson;
  /** `<companyKey>` for a customer's contact. */
  companyKey?: string;
};

/** Outside people who are neither teammates nor CRM contacts. */
export const DEMO_EXTERNAL_PEOPLE: readonly DirectoryPerson[] = [
  { email: 'office@messe-wien-events.example', name: 'Messe Wien Events' },
  { email: 'g.auer@steuerkanzlei-auer.example', name: 'Gerhard Auer' },
  { email: 'team@webinare-dach.example', name: 'Webinare DACH' },
  { email: 'k.lindqvist@northbeam.example', name: 'Karin Lindqvist' },
  { email: 'p.stadler@fh-hagenberg.example', name: 'Philipp Stadler' },
  { email: 'n.brunner@bewerbung.example', name: 'Nina Brunner' },
  { email: 'r.koenig@bewerbung.example', name: 'Raphael König' },
  { email: 'buchhaltung@rechenzentrum-sued.example', name: 'Buchhaltung RZ Süd' },
];

let cachedDirectory: Map<string, DirectoryPerson> | undefined;

/** Every address this domain can name, keyed by lowercased address. */
export function knownPeople(): Map<string, DirectoryPerson> {
  if (cachedDirectory) return cachedDirectory;
  const people = new Map<string, DirectoryPerson>();
  for (const person of [...DEMO_PEOPLE, DEMO_NEW_HIRE]) {
    people.set(person.email, {
      email: person.email,
      name: person.name,
      teammate: person,
    });
  }
  for (const company of DEMO_COMPANIES) {
    for (const contact of company.contacts) {
      people.set(contact.email.toLowerCase(), {
        email: contact.email.toLowerCase(),
        name: contact.name,
        companyKey: company.key,
      });
    }
  }
  for (const person of DEMO_EXTERNAL_PEOPLE) {
    people.set(person.email, person);
  }
  cachedDirectory = people;
  return people;
}

export function personByEmail(
  email: string | null | undefined
): DirectoryPerson | undefined {
  if (!email) return undefined;
  return knownPeople().get(email.trim().toLowerCase());
}

/** A readable name for an address: the person's, else the local part. */
export function nameForEmail(email: string): string {
  const known = personByEmail(email);
  if (known) return known.name;
  const local = email.split('@')[0] ?? email;
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(' ');
}

export function teammate(key: string): DemoPerson {
  const found = DEMO_PEOPLE.find((person) => person.key === key);
  if (!found) throw new Error(`[demo] unknown teammate ${key}`);
  return found;
}

export type DemoViewer = {
  userId: string;
  email: string;
  name: string;
  avatarUrl: string;
};

/** The signed-in user, or undefined when signed out. */
export function viewerOf(store: DemoStore): DemoViewer | undefined {
  const { signedIn, userId } = store.session;
  if (!signedIn || !userId) return undefined;
  const user = store.table<DemoUserRow>(AUTH_TABLES.users).get(userId);
  const email = user?.email ?? userId.replace(/^macro\|/, '');
  const name = user
    ? `${user.firstName} ${user.lastName}`.trim()
    : nameForEmail(email);
  return {
    userId: macroUserId(email),
    email: email.toLowerCase(),
    name,
    avatarUrl: user?.avatarUrl ?? initialsAvatar(name),
  };
}
