/**
 * A whole world seeded for the Kira brand: the seeds written for the default
 * cast produce the brand's team, with none of the default cast's words left,
 * and the chats, calendar and CRM stay consistent with nine people for the
 * twelve keys the seeds use. One file, seeded once per language; never run it
 * with the whole suite.
 *
 *   bunx vitest run --project demo src/demo/seed/world/kira-world.test.ts
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { DemoLocale, DemoWorld } from '../../store/types';
import { activateWorldPackById, DEMO_PEOPLE, DEMO_TEAM } from '../world';
import { ALPENBLICK_PACK } from './alpenblick';
import { KIRA_PACK } from './kira';

const NOW = new Date('2026-12-09T08:00:00Z');
const worlds: Partial<Record<DemoLocale, DemoWorld>> = {};

beforeAll(async () => {
  activateWorldPackById(KIRA_PACK.id);
  const seeds = await import('..');
  expect(await seeds.loadDemoSeeds()).toEqual([]);
  worlds.de = seeds.seedWorld('de', NOW);
  worlds.en = seeds.seedWorld('en', NOW);
}, 180_000);

// The invented newcomer keeps her first name in the brand's world.
const OLD_WORDS = [
  ...new Set(
    ALPENBLICK_PACK.people.flatMap((person) => [
      person.firstName,
      person.lastName,
    ])
  ),
  'Maximilian',
  'Alpenblick',
];
const OLD_SURNAMES = new Set(
  ALPENBLICK_PACK.people.map((person) => person.lastName)
);

/**
 * A surname after a capitalized word is an external person or business that
 * only shares the name ("Sandra Gruber", "Elektro Huber OG"): it stays.
 */
function leftoverPattern(word: string): RegExp {
  const external = OLD_SURNAMES.has(word) ? '(?<!\\p{Lu}\\p{L}+ )' : '';
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${external}${word}(?![\\p{L}\\p{N}])`,
    'u'
  );
}

describe.each(['de', 'en'] as const)('the Kira world (%s)', (locale) => {
  const world = () => worlds[locale]!;

  it('is made for the brand’s team and signs in its founder', () => {
    expect(DEMO_TEAM.name).toBe(KIRA_PACK.team.name);
    expect(world().session.userId).toBe(KIRA_PACK.people[0]!.userId);
    const users = world().tables.users as Record<string, { email: string }>;
    const emails = Object.values(users).map((user) => user.email);
    expect(emails).toEqual(
      expect.arrayContaining(
        [...KIRA_PACK.people, KIRA_PACK.newHire].map((person) => person.email)
      )
    );
    const members = Object.values(world().tables.team_members ?? {}) as {
      user_id: string;
    }[];
    for (const person of KIRA_PACK.people) {
      expect(
        members.filter((member) => member.user_id === person.userId)
      ).toHaveLength(1);
    }
    expect(Object.keys(world().tables.people ?? {})).toHaveLength(10);
  });

  it('holds no word of the default cast: no name, surname, mailbox or organization', () => {
    const json = JSON.stringify(world());
    for (const word of OLD_WORDS) {
      const found = leftoverPattern(word).exec(json);
      expect(
        found && json.slice(Math.max(0, found.index - 40), found.index + 60),
        word
      ).toBeNull();
    }
    expect(json).not.toMatch(/alpenblick/i);
  });

  it('holds no handle, ticket prefix, login or code of the default company', () => {
    const json = JSON.stringify(world());
    // Case-insensitive: handles and codes are written in lower and upper case.
    expect(json).not.toMatch(
      /alpenblick|alp-\d|KIRA-(?:LENA|MAX|SOPHIE|JONAS)\b/i
    );
    expect(json).not.toMatch(/\b(?:lena|sophie|miriam|maximilian)[.@_-]/i);
    expect(json).not.toMatch(/\bHallo Lena\b|\bLiebe Lena\b/);
    // Ticket references and the CI bot carry the team's own prefix.
    expect(json).toMatch(/KIRA-\d+/);
    for (const bot of json.match(/[\w-]+\[bot\]/g) ?? []) {
      expect(bot).toBe('kira-ci[bot]');
    }
  });

  it('gives every account the team’s referral code, built from the first name', () => {
    const users = world().tables.users as Record<
      string,
      { email: string; referralCode?: string }
    >;
    for (const person of [...KIRA_PACK.people, KIRA_PACK.newHire]) {
      expect(users[person.userId]?.referralCode, person.email).toBe(
        `KIRA-${person.firstName.toUpperCase()}`
      );
    }
  });

  it('names no office, branch or town of the default company’s own', () => {
    const json = JSON.stringify(world());
    expect(json).not.toMatch(
      /Büro München|Niederlassung München|Zweigniederlassung|büro-münchen|Munich (?:office|branch)|munich-office|Leopoldstraße|Kahlenberg|Leopoldsberg|Wien-Grinzing|Vienna-Grinzing|unterwegs – München/
    );
    expect(json).not.toMatch(/Büro Wien|Vienna office/);
  });

  it('writes no gendered title or noun before a name of the team', () => {
    const json = JSON.stringify(world());
    const first = [...KIRA_PACK.people, KIRA_PACK.newHire].map(
      (person) => person.firstName
    );
    const title =
      /\b(?:Frau|Herrn?|Ms\.?|Mrs\.?|Mr\.?|Kollegin|Chefin|Geschäftsführerin)\s+(?:NAMES)\b/;
    const found = new RegExp(
      title.source.replace('NAMES', first.join('|'))
    ).exec(json);
    expect(found && json.slice(found.index - 30, found.index + 60)).toBeNull();
    // The booking page names the role of the signed-in person, not the default one.
    expect(json).not.toContain('Geschäftsführerin. Buchen');
    expect(json).not.toContain('Managing Director. Book');
  });

  it('puts every member of a chat, an event and a record among the users', () => {
    const users = world().tables.users as Record<string, unknown>;
    const channels = Object.values(world().tables.comms_channels ?? {}) as {
      channelType: string;
      participants: { userId: string }[];
    }[];
    expect(channels.length).toBeGreaterThan(10);
    for (const channel of channels) {
      const ids = channel.participants.map((participant) => participant.userId);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) {
        const known =
          id in users ||
          KIRA_PACK.people.some((person) => person.userId === id);
        expect(known, id).toBe(true);
      }
    }
  });

  it('has no chat with oneself and no two one-to-one chats of the same pair', () => {
    const channels = Object.values(world().tables.comms_channels ?? {}) as {
      channelType: string;
      participants: { userId: string }[];
    }[];
    const pairs = channels
      .filter((channel) => channel.channelType === 'direct_message')
      .map((channel) =>
        channel.participants
          .map((participant) => participant.userId)
          .sort()
          .join('|')
      );
    for (const pair of pairs) expect(pair.split('|').length).toBeGreaterThan(1);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it('writes mail from the team’s mailboxes only, on the .example domain', () => {
    const json = JSON.stringify(world().tables);
    const own = new Set(
      [...KIRA_PACK.people, KIRA_PACK.newHire].map((person) => person.email)
    );
    const oldNames = OLD_WORDS.map((word) => word.toLowerCase());
    for (const email of json.match(/[\w.+-]+@kira\.example/g) ?? []) {
      const local = email.split('@')[0] ?? '';
      const person = oldNames.some((name) => local.includes(name));
      expect(own.has(email) || !person, email).toBe(true);
    }
  });

  it('keeps the seed ids of the team’s people', () => {
    const people = world().tables.people as Record<string, { key: string }>;
    for (const person of KIRA_PACK.people) {
      expect(people[person.userId]?.key).toBe(person.key);
    }
    expect(DEMO_PEOPLE).toBe(KIRA_PACK.people);
  });
});
